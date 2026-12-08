package server

import (
	"context"
	"errors"

	"connectrpc.com/connect"
	"google.golang.org/protobuf/proto"
	pb "wagerweave/libs/contracts/generated/go/shell/v1"
	"wagerweave/libs/engine-common/postgres"
	shell "wagerweave/libs/games/shell/math"
)

type engine struct{ source shell.Source }

func (e engine) Quote(_ context.Context, req *connect.Request[pb.QuoteRequest]) (*connect.Response[pb.QuoteResponse], error) {
	if err := validateWager(req.Msg.GetBetMinor(), req.Msg.GetMathFingerprint()); err != nil {
		return nil, err
	}
	return connect.NewResponse(&pb.QuoteResponse{MathVersion: shell.MathVersion(), MathFingerprint: shell.MathFingerprint()}), nil
}

func (e engine) Open(ctx context.Context, req *connect.Request[pb.OpenRequest]) (*connect.Response[pb.OpenResponse], error) {
	in := req.Msg
	if !postgres.ValidID(in.GetRoundId()) || !shell.ValidBallCount(in.GetBallCount()) || in.GetMathFingerprint() == "" {
		return nil, connect.NewError(connect.CodeInvalidArgument, errors.New("valid round, ball count, and math fingerprint required"))
	}
	if err := validateWager(in.GetBetMinor(), in.GetMathFingerprint()); err != nil {
		return nil, err
	}
	if err := ctx.Err(); err != nil {
		return nil, err
	}
	hitPayout, err := shell.HitPayout(in.GetBetMinor(), in.GetBallCount())
	if err != nil {
		return nil, connect.NewError(connect.CodeInvalidArgument, err)
	}
	balls, err := shell.Draw(in.GetBallCount(), e.source)
	if err != nil {
		return nil, connect.NewError(connect.CodeInternal, errors.New("Shell draw unavailable"))
	}
	return connect.NewResponse(&pb.OpenResponse{State: &pb.State{
		RoundId: in.GetRoundId(), BetMinor: in.GetBetMinor(), BallCount: in.GetBallCount(),
		MathFingerprint: in.GetMathFingerprint(), BallCups: balls, HitPayoutMinor: hitPayout,
	}}), nil
}

func (e engine) Pick(_ context.Context, req *connect.Request[pb.PickRequest]) (*connect.Response[pb.PickResponse], error) {
	in := req.Msg
	state := in.GetState()
	if !postgres.ValidID(state.GetRoundId()) || state.GetMathFingerprint() == "" || in.Cup == nil {
		return nil, connect.NewError(connect.CodeInvalidArgument, errors.New("valid round state and cup required"))
	}
	if err := validateWager(state.GetBetMinor(), state.GetMathFingerprint()); err != nil {
		return nil, err
	}
	hitPayout, err := shell.HitPayout(state.GetBetMinor(), state.GetBallCount())
	if err != nil || hitPayout != state.GetHitPayoutMinor() {
		return nil, connect.NewError(connect.CodeInvalidArgument, errors.New("invalid Shell payout quote"))
	}
	payout, err := shell.Payout(state.GetBetMinor(), state.GetBallCount(), state.GetBallCups(), in.GetCup())
	if err != nil {
		return nil, connect.NewError(connect.CodeInvalidArgument, err)
	}
	outcome := &pb.Outcome{
		RoundId: state.GetRoundId(), BetMinor: state.GetBetMinor(), MathFingerprint: state.GetMathFingerprint(),
		PickedCup: in.GetCup(), BallCups: state.GetBallCups(), PayoutMinor: payout,
	}
	if state.Outcome != nil {
		if !proto.Equal(state.Outcome, outcome) {
			return nil, connect.NewError(connect.CodeFailedPrecondition, errors.New("this Shell round already has a cup selection"))
		}
		return connect.NewResponse(&pb.PickResponse{State: state}), nil
	}
	next := proto.CloneOf(state)
	next.Outcome = outcome
	return connect.NewResponse(&pb.PickResponse{State: next}), nil
}

func validateWager(stake int64, fingerprint string) error {
	if !shell.ValidBet(stake) {
		return connect.NewError(connect.CodeInvalidArgument, errors.New("unsupported Shell stake"))
	}
	if fingerprint != "" && fingerprint != shell.MathFingerprint() {
		return connect.NewError(connect.CodeFailedPrecondition, errors.New("Shell math release is unavailable"))
	}
	return nil
}
