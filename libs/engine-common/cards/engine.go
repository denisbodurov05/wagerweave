package cards

import (
	"context"
	"crypto/subtle"
	"errors"

	"connectrpc.com/connect"
	pb "wagerweave/libs/contracts/generated/go/cards/v1"
	"wagerweave/libs/engine-common/credentials"
	"wagerweave/libs/engine-common/postgres"
	"wagerweave/libs/engine-common/rng"
)

type engine struct {
	digest []byte
	game   Game
}

func (e engine) authorize(header string) error {
	token, valid := credentials.Bearer(header)
	if !valid || subtle.ConstantTimeCompare(e.digest, credentials.Digest(token)) != 1 {
		return connect.NewError(connect.CodeUnauthenticated, errors.New("engine credential required"))
	}
	return nil
}

func (e engine) Quote(_ context.Context, req *connect.Request[pb.QuoteRequest]) (*connect.Response[pb.QuoteResponse], error) {
	if err := e.authorize(req.Header().Get("Authorization")); err != nil {
		return nil, err
	}
	version, fingerprint, err := e.game.Quote(req.Msg.Game, req.Msg.BetMinor)
	if err != nil {
		return nil, cardError(err)
	}
	return connect.NewResponse(&pb.QuoteResponse{Version: version, Fingerprint: fingerprint}), nil
}

func (e engine) Open(_ context.Context, req *connect.Request[pb.OpenRequest]) (*connect.Response[pb.OpenResponse], error) {
	if err := e.authorize(req.Header().Get("Authorization")); err != nil {
		return nil, err
	}
	msg := req.Msg
	if !postgres.ValidID(msg.RoundId) {
		return nil, connect.NewError(connect.CodeInvalidArgument, errors.New("valid round ID required"))
	}
	state, err := e.game.Open(msg.RoundId, msg.Game, msg.BetMinor, msg.Fingerprint, rng.Secure{}, msg.BlackjackWagers)
	if err != nil {
		return nil, cardError(err)
	}
	return connect.NewResponse(&pb.OpenResponse{State: state}), nil
}

func (e engine) Apply(_ context.Context, req *connect.Request[pb.ApplyRequest]) (*connect.Response[pb.ApplyResponse], error) {
	if err := e.authorize(req.Header().Get("Authorization")); err != nil {
		return nil, err
	}
	state, err := e.game.Apply(req.Msg.State, req.Msg.Move, req.Msg.Fingerprint, rng.Secure{})
	if err != nil {
		return nil, cardError(err)
	}
	return connect.NewResponse(&pb.ApplyResponse{State: state}), nil
}

func cardError(err error) error {
	switch {
	case errors.Is(err, ErrWager):
		return connect.NewError(connect.CodeInvalidArgument, err)
	case errors.Is(err, ErrFingerprint), errors.Is(err, ErrMove):
		return connect.NewError(connect.CodeFailedPrecondition, err)
	default:
		return connect.NewError(connect.CodeInternal, errors.New("card round could not be evaluated"))
	}
}
