package service

import (
	"bytes"
	"context"
	"crypto/subtle"
	"encoding/hex"
	"errors"
	"fmt"
	"time"

	"connectrpc.com/connect"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"google.golang.org/protobuf/proto"
	pb "wagerweave/libs/contracts/generated/go/tumble/v1"
	"wagerweave/libs/engine-runtime/credentials"
	"wagerweave/libs/engine-runtime/postgres"
	tumble "wagerweave/libs/games/tumble/math"
)

// Settlement exposes authenticated, durable game outcomes to the RGS.
type Settlement struct {
	game        *Service
	db          *pgxpool.Pool
	tokenDigest []byte
}

func NewSettlement(game *Service, cfg tumble.Config, db *pgxpool.Pool, token string) (*Settlement, error) {
	if !credentials.Valid(token) {
		return nil, errors.New("TUMBLE_ENGINE_TOKEN must be a high-entropy, URL-safe token of 32 to 128 characters")
	}
	if err := validateSettlementProfile(cfg); err != nil {
		return nil, err
	}
	return &Settlement{game: game, db: db, tokenDigest: credentials.Digest(token)}, nil
}

func (s *Settlement) authorize(header string) error {
	token, valid := credentials.Bearer(header)
	if !valid || subtle.ConstantTimeCompare(s.tokenDigest, credentials.Digest(token)) != 1 {
		return connect.NewError(connect.CodeUnauthenticated, errors.New("engine credential required"))
	}
	return nil
}

func (s *Settlement) QuoteWager(_ context.Context, req *connect.Request[pb.QuoteWagerRequest]) (*connect.Response[pb.QuoteWagerResponse], error) {
	if err := s.authorize(req.Header().Get("Authorization")); err != nil {
		return nil, err
	}
	wager, err := s.quote(req.Msg.Mode, req.Msg.BaseBetMinor, req.Msg.MathFingerprint)
	if err != nil {
		return nil, err
	}
	return connect.NewResponse(&pb.QuoteWagerResponse{
		WagerMinor: wager, MathVersion: s.game.version, MathFingerprint: s.game.fingerprint,
	}), nil
}

func (s *Settlement) quote(mode pb.GameMode, base int64, fingerprint string) (int64, error) {
	if !validBet(float64(base)/100) || mode < pb.GameMode_GAME_MODE_NORMAL || mode > pb.GameMode_GAME_MODE_FEATURE_BUY {
		return 0, connect.NewError(connect.CodeInvalidArgument, errors.New("unsupported sandbox wager"))
	}
	if fingerprint != "" && fingerprint != s.game.fingerprint {
		return 0, connect.NewError(connect.CodeFailedPrecondition, errors.New("math release is unavailable"))
	}
	rate, err := s.game.engine.Cost(tumble.Mode(mode), 1)
	if err != nil {
		return 0, err
	}
	units, err := fixedUnits(rate, 100)
	if err != nil {
		return 0, err
	}
	return (base*units + 50) / 100, nil
}

func (s *Settlement) ResolveRound(ctx context.Context, req *connect.Request[pb.ResolveRoundRequest]) (*connect.Response[pb.ResolveRoundResponse], error) {
	if err := s.authorize(req.Header().Get("Authorization")); err != nil {
		return nil, err
	}
	result, err := s.resolve(ctx, req.Msg.GetRound(), false)
	if err != nil {
		return nil, err
	}
	return connect.NewResponse(&pb.ResolveRoundResponse{Resolution: result}), nil
}

func (s *Settlement) VoidRound(ctx context.Context, req *connect.Request[pb.VoidRoundRequest]) (*connect.Response[pb.VoidRoundResponse], error) {
	if err := s.authorize(req.Header().Get("Authorization")); err != nil {
		return nil, err
	}
	result, err := s.resolve(ctx, req.Msg.GetRound(), true)
	if err != nil {
		return nil, err
	}
	return connect.NewResponse(&pb.VoidRoundResponse{Resolution: result}), nil
}

func (s *Settlement) resolve(ctx context.Context, input *pb.RoundInput, void bool) (*pb.RoundResolution, error) {
	fingerprint, hexErr := hex.DecodeString(input.GetMathFingerprint())
	if !postgres.ValidID(input.GetRoundId()) || hexErr != nil || len(fingerprint) != 32 ||
		input.GetBaseBetMinor() <= 0 || input.GetWagerMinor() <= 0 ||
		input.GetMode() < pb.GameMode_GAME_MODE_NORMAL || input.GetMode() > pb.GameMode_GAME_MODE_FEATURE_BUY {
		return nil, connect.NewError(connect.CodeInvalidArgument, errors.New("invalid round input"))
	}
	digest := credentials.Digest(fmt.Sprintf("%d:%d:%d:%s", input.Mode, input.BaseBetMinor, input.WagerMinor, input.MathFingerprint))
	ctx, cancel := context.WithTimeout(ctx, 7*time.Second)
	defer cancel()
	var resolution *pb.RoundResolution
	err := pgx.BeginFunc(ctx, s.db, func(tx pgx.Tx) error {
		// Serialize resolution and voiding across engine replicas, including the first write.
		if _, err := tx.Exec(ctx, `SELECT pg_advisory_xact_lock(hashtextextended($1::uuid::text, 8129))`, input.RoundId); err != nil {
			return err
		}
		var storedDigest, payload []byte
		err := tx.QueryRow(ctx, `SELECT input_digest, resolution FROM tumble_engine.round_resolutions WHERE round_id = $1`, input.RoundId).Scan(&storedDigest, &payload)
		switch {
		case err == nil:
			if !bytes.Equal(digest, storedDigest) {
				return connect.NewError(connect.CodeAlreadyExists, errors.New("round ID is bound to a different wager"))
			}
			resolution = &pb.RoundResolution{}
			return proto.Unmarshal(payload, resolution)
		case !errors.Is(err, pgx.ErrNoRows):
			return err
		}

		if void {
			resolution = &pb.RoundResolution{Voided: true}
		} else {
			resolution, err = s.evaluate(ctx, input)
			if err != nil {
				return err
			}
		}
		payload, err = proto.Marshal(resolution)
		if err != nil {
			return err
		}
		_, err = tx.Exec(ctx, `INSERT INTO tumble_engine.round_resolutions (round_id, input_digest, resolution) VALUES ($1, $2, $3)`, input.RoundId, digest, payload)
		return err
	})
	if err != nil {
		var rpcErr *connect.Error
		if errors.As(err, &rpcErr) {
			return nil, rpcErr
		}
		if ctx.Err() != nil {
			return nil, ctx.Err()
		}
		s.game.logger.Error("store engine resolution", "round_id", input.RoundId, "error", err)
		return nil, connect.NewError(connect.CodeUnavailable, errors.New("engine storage unavailable"))
	}
	return resolution, nil
}

func (s *Settlement) evaluate(ctx context.Context, input *pb.RoundInput) (*pb.RoundResolution, error) {
	quoted, err := s.quote(input.Mode, input.BaseBetMinor, input.MathFingerprint)
	if err != nil {
		return nil, err
	}
	if quoted != input.WagerMinor {
		return nil, connect.NewError(connect.CodeFailedPrecondition, errors.New("wager differs from the engine quote"))
	}
	bet := float64(input.BaseBetMinor) / 100
	result, err := s.game.play(ctx, input.Mode, bet)
	if err != nil {
		return nil, err
	}
	payout, err := settlementPayout(result, input.BaseBetMinor)
	if err != nil {
		return nil, connect.NewError(connect.CodeInternal, err)
	}
	playback := s.game.playback(result, bet, input.RoundId)
	playback.BetCharged = float64(quoted) / 100
	playback.TotalWin = float64(payout) / 100
	return &pb.RoundResolution{Playback: playback, PayoutMinor: payout}, nil
}
