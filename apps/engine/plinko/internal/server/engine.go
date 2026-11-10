package server

import (
	"context"
	"crypto/rand"
	"crypto/subtle"
	"encoding/hex"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"time"

	"connectrpc.com/connect"
	"github.com/jackc/pgx/v5/pgxpool"
	"google.golang.org/protobuf/proto"
	pb "wagerweave/libs/contracts/generated/go/plinko/v1"
	"wagerweave/libs/engine-runtime/credentials"
	"wagerweave/libs/engine-runtime/postgres"
	"wagerweave/libs/engine-runtime/rng"
	plinko "wagerweave/libs/games/plinko/math"
)

type engine struct {
	db     *pgxpool.Pool
	digest []byte
	log    *slog.Logger
}

func board(rows int, risk plinko.Risk, fingerprint string) *pb.Board {
	result := &pb.Board{
		Rows: uint32(rows), Risk: pb.Risk(risk), MultipliersHundredths: plinko.Multipliers(rows, risk),
		MathVersion: plinko.Version, MathFingerprint: plinko.Fingerprint(),
	}
	switch fingerprint {
	case plinko.WholeBetFingerprint():
		result.MathVersion, result.MathFingerprint = plinko.WholeBetVersion, fingerprint
	case plinko.LegacyFingerprint():
		result.Risk = pb.Risk_RISK_UNSPECIFIED
		result.MathVersion, result.MathFingerprint = plinko.LegacyVersion, plinko.LegacyFingerprint()
	}
	return result
}

func catalog(fingerprint string) *pb.Board {
	result := board(plinko.Rows, plinko.Medium, fingerprint)
	if fingerprint != plinko.LegacyFingerprint() {
		for rows := plinko.MinRows; rows <= plinko.MaxRows; rows++ {
			for risk := plinko.Low; risk <= plinko.High; risk++ {
				result.Paytables = append(result.Paytables, &pb.Paytable{
					Rows: uint32(rows), Risk: pb.Risk(risk), MultipliersHundredths: plinko.Multipliers(rows, risk),
				})
			}
		}
	}
	return result
}

func (e *engine) GetBoard(context.Context, *connect.Request[pb.GetBoardRequest]) (*connect.Response[pb.Board], error) {
	return connect.NewResponse(catalog("")), nil
}

func (e *engine) Drop(ctx context.Context, req *connect.Request[pb.DropRequest]) (*connect.Response[pb.DropResponse], error) {
	outcome, err := play(ctx, rand.Text(), req.Msg.BetMinor, "", req.Msg.Options)
	if err != nil {
		return nil, err
	}
	return connect.NewResponse(outcome), nil
}

func (e *engine) Quote(_ context.Context, req *connect.Request[pb.QuoteRequest]) (*connect.Response[pb.Board], error) {
	if err := e.authorize(req.Header()); err != nil {
		return nil, err
	}
	if err := quote(req.Msg.BetMinor, req.Msg.MathFingerprint, nil); err != nil {
		return nil, err
	}
	return connect.NewResponse(catalog(req.Msg.MathFingerprint)), nil
}

func (e *engine) Resolve(ctx context.Context, req *connect.Request[pb.ResolveRequest]) (*connect.Response[pb.Resolution], error) {
	if err := e.authorize(req.Header()); err != nil {
		return nil, err
	}
	input := req.Msg
	fingerprint, err := hex.DecodeString(input.MathFingerprint)
	if !postgres.ValidID(input.RoundId) || !plinko.ValidBet(input.BetMinor) || err != nil || len(fingerprint) != 32 {
		return nil, connect.NewError(connect.CodeInvalidArgument, errors.New("invalid Plinko round"))
	}
	key := fmt.Sprintf("%d:%s", input.BetMinor, input.MathFingerprint)
	if options := input.Options; options != nil {
		key += fmt.Sprintf(":%d:%d:%d", options.Rows, options.Risk, options.Balls)
	}
	digest := credentials.Digest(key)
	ctx, cancel := context.WithTimeout(ctx, 7*time.Second)
	defer cancel()
	payload, err := postgres.Resolve(ctx, e.db, "plinko_engine", input.RoundId, digest, func() ([]byte, error) {
		if input.VoidRound {
			return proto.Marshal(&pb.Resolution{Voided: true})
		}
		outcome, err := play(ctx, input.RoundId, input.BetMinor, input.MathFingerprint, input.Options)
		if err != nil {
			return nil, err
		}
		return proto.Marshal(&pb.Resolution{Outcome: outcome})
	})
	if err != nil {
		var rpcErr *connect.Error
		switch {
		case errors.Is(err, postgres.ErrRoundConflict):
			return nil, connect.NewError(connect.CodeAlreadyExists, err)
		case errors.As(err, &rpcErr):
			return nil, rpcErr
		case ctx.Err() != nil:
			return nil, ctx.Err()
		default:
			e.log.Error("store Plinko round", "round_id", input.RoundId, "error", err)
			return nil, connect.NewError(connect.CodeUnavailable, errors.New("engine storage unavailable"))
		}
	}
	resolution := &pb.Resolution{}
	if err := proto.Unmarshal(payload, resolution); err != nil {
		return nil, connect.NewError(connect.CodeInternal, errors.New("invalid stored Plinko resolution"))
	}
	return connect.NewResponse(resolution), nil
}

func (e *engine) authorize(headers http.Header) error {
	token, valid := credentials.Bearer(headers.Get("Authorization"))
	if !valid || subtle.ConstantTimeCompare(e.digest, credentials.Digest(token)) != 1 {
		return connect.NewError(connect.CodeUnauthenticated, errors.New("engine credential required"))
	}
	return nil
}

func quote(bet int64, fingerprint string, options *pb.DropOptions) error {
	if !plinko.ValidBet(bet) || (fingerprint == plinko.LegacyFingerprint() || fingerprint == plinko.WholeBetFingerprint()) && !plinko.ValidWholeBet(bet) {
		return connect.NewError(connect.CodeInvalidArgument, errors.New("unsupported Plinko stake"))
	}
	if fingerprint != "" && fingerprint != plinko.Fingerprint() && fingerprint != plinko.WholeBetFingerprint() && fingerprint != plinko.LegacyFingerprint() {
		return connect.NewError(connect.CodeFailedPrecondition, errors.New("math release is unavailable"))
	}
	if options != nil && (fingerprint == plinko.LegacyFingerprint() ||
		plinko.Multipliers(int(options.Rows), plinko.Risk(options.Risk)) == nil || !plinko.ValidBallCount(options.Balls)) {
		return connect.NewError(connect.CodeInvalidArgument, errors.New("unsupported Plinko configuration"))
	}
	return nil
}

func play(ctx context.Context, id string, bet int64, fingerprint string, options *pb.DropOptions) (*pb.DropResponse, error) {
	if err := quote(bet, fingerprint, options); err != nil {
		return nil, err
	}
	if err := ctx.Err(); err != nil {
		return nil, err
	}
	rows, risk, count := plinko.Rows, plinko.Medium, uint32(1)
	if options != nil {
		rows, risk, count = int(options.Rows), plinko.Risk(options.Risk), options.Balls
	}
	drops, err := plinko.Play(bet, rows, risk, count, rng.Secure{})
	if err != nil {
		return nil, connect.NewError(connect.CodeInternal, errors.New("Plinko outcome unavailable"))
	}
	outcome := &pb.DropResponse{
		RoundId: id, BetMinor: bet, RightSteps: drops[0].RightSteps, Bucket: uint32(drops[0].Bucket),
		Board: board(rows, risk, fingerprint),
	}
	for _, drop := range drops {
		outcome.PayoutMinor += drop.Payout
		if options != nil {
			outcome.Balls = append(outcome.Balls, &pb.Ball{
				RightSteps: drop.RightSteps, Bucket: uint32(drop.Bucket), PayoutMinor: drop.Payout,
			})
		}
	}
	return outcome, nil
}
