package server

import (
	"context"
	"crypto/rand"
	"crypto/subtle"
	"errors"
	"fmt"
	"log/slog"
	"time"

	"connectrpc.com/connect"
	"github.com/jackc/pgx/v5/pgxpool"
	"google.golang.org/protobuf/proto"
	pb "wagerweave/libs/contracts/generated/go/wheel/v1"
	"wagerweave/libs/engine-common/credentials"
	"wagerweave/libs/engine-common/postgres"
	"wagerweave/libs/engine-common/rng"
	wheel "wagerweave/libs/games/wheel/math"
)

type engine struct {
	db     *pgxpool.Pool
	digest []byte
	log    *slog.Logger
}

func paytable(release wheel.Release) *pb.Paytable {
	whole, hundredths := release.Multipliers()
	return &pb.Paytable{
		Multipliers: whole, MultipliersHundredths: hundredths, StakesMinor: wheel.StakesMinor(),
		MathVersion: release.Version, MathFingerprint: release.Fingerprint,
	}
}

func (e *engine) GetPaytable(context.Context, *connect.Request[pb.GetPaytableRequest]) (*connect.Response[pb.GetPaytableResponse], error) {
	return connect.NewResponse(&pb.GetPaytableResponse{Paytable: paytable(wheel.CurrentRelease())}), nil
}

func (e *engine) Spin(ctx context.Context, req *connect.Request[pb.SpinRequest]) (*connect.Response[pb.SpinResponse], error) {
	release, err := wagerRelease(req.Msg.BetMinor, req.Msg.MathFingerprint)
	if err != nil {
		return nil, err
	}
	outcome, err := spin(ctx, rand.Text(), req.Msg.BetMinor, release)
	if err != nil {
		return nil, err
	}
	return connect.NewResponse(&pb.SpinResponse{Outcome: outcome}), nil
}

func (e *engine) Quote(_ context.Context, req *connect.Request[pb.QuoteRequest]) (*connect.Response[pb.QuoteResponse], error) {
	if err := e.authorize(req.Header().Get("Authorization")); err != nil {
		return nil, err
	}
	release, err := wagerRelease(req.Msg.BetMinor, req.Msg.MathFingerprint)
	if err != nil {
		return nil, err
	}
	return connect.NewResponse(&pb.QuoteResponse{Paytable: paytable(release)}), nil
}

func (e *engine) Resolve(ctx context.Context, req *connect.Request[pb.ResolveRequest]) (*connect.Response[pb.ResolveResponse], error) {
	if err := e.authorize(req.Header().Get("Authorization")); err != nil {
		return nil, err
	}
	input := req.Msg
	if !postgres.ValidID(input.RoundId) || input.MathFingerprint == "" {
		return nil, connect.NewError(connect.CodeInvalidArgument, errors.New("valid round ID and math fingerprint required"))
	}
	release, err := wagerRelease(input.BetMinor, input.MathFingerprint)
	if err != nil {
		return nil, err
	}
	digest := credentials.Digest(fmt.Sprintf("%d:%s", input.BetMinor, input.MathFingerprint))
	ctx, cancel := context.WithTimeout(ctx, 7*time.Second)
	defer cancel()
	payload, err := postgres.Resolve(ctx, e.db, "wheel_engine", input.RoundId, digest, func() ([]byte, error) {
		if input.VoidRound {
			return proto.Marshal(&pb.ResolveResponse{Voided: true})
		}
		outcome, err := spin(ctx, input.RoundId, input.BetMinor, release)
		if err != nil {
			return nil, err
		}
		return proto.Marshal(&pb.ResolveResponse{Outcome: outcome})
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
			e.log.Error("store Wheel round", "round_id", input.RoundId, "error", err)
			return nil, connect.NewError(connect.CodeUnavailable, errors.New("engine storage unavailable"))
		}
	}
	response := &pb.ResolveResponse{}
	if err := proto.Unmarshal(payload, response); err != nil {
		return nil, connect.NewError(connect.CodeInternal, errors.New("invalid stored Wheel resolution"))
	}
	return connect.NewResponse(response), nil
}

func (e *engine) authorize(header string) error {
	token, valid := credentials.Bearer(header)
	if !valid || subtle.ConstantTimeCompare(e.digest, credentials.Digest(token)) != 1 {
		return connect.NewError(connect.CodeUnauthenticated, errors.New("engine credential required"))
	}
	return nil
}

func wagerRelease(bet int64, fingerprint string) (wheel.Release, error) {
	if !wheel.ValidBet(bet) {
		return wheel.Release{}, connect.NewError(connect.CodeInvalidArgument, wheel.ErrStake)
	}
	release, found := wheel.FindRelease(fingerprint)
	if !found {
		return wheel.Release{}, connect.NewError(connect.CodeFailedPrecondition, errors.New("math release is unavailable"))
	}
	return release, nil
}

func spin(ctx context.Context, id string, bet int64, release wheel.Release) (*pb.Outcome, error) {
	if err := ctx.Err(); err != nil {
		return nil, err
	}
	result, err := release.Spin(bet, rng.Secure{})
	if err != nil {
		return nil, connect.NewError(connect.CodeInternal, errors.New("Wheel outcome unavailable"))
	}
	return &pb.Outcome{
		RoundId: id, BetMinor: bet, SectorIndex: uint32(result.SectorIndex), PayoutMinor: result.PayoutMinor,
		Paytable: paytable(release),
	}, nil
}
