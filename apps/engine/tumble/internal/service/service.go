package service

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"fmt"
	"log/slog"
	"time"

	"connectrpc.com/connect"
	pb "wagerweave/libs/contracts/generated/go/tumble/v1"
	"wagerweave/libs/engine-runtime/rng"
	tumble "wagerweave/libs/games/tumble/math"
)

// Service evaluates Tumble rounds using the configured math profile.
type Service struct {
	engine      *tumble.Engine
	version     string
	fingerprint string
	logger      *slog.Logger
	slots       chan struct{}
}

func New(cfg tumble.Config, logger *slog.Logger) (*Service, error) {
	engine, err := tumble.New(cfg)
	if err != nil {
		return nil, err
	}
	return &Service{engine: engine, version: cfg.Meta.Version, fingerprint: cfg.Fingerprint(), logger: logger, slots: make(chan struct{}, 16)}, nil
}

func (s *Service) Health(_ context.Context, _ *connect.Request[pb.HealthRequest]) (*connect.Response[pb.HealthResponse], error) {
	return connect.NewResponse(&pb.HealthResponse{Ok: true, Demo: true, Version: s.version, Fingerprint: s.fingerprint}), nil
}

func (s *Service) Spin(ctx context.Context, req *connect.Request[pb.SpinRequest]) (*connect.Response[pb.SpinResponse], error) {
	if !validBet(req.Msg.Bet) || req.Msg.Mode < pb.GameMode_GAME_MODE_NORMAL || req.Msg.Mode > pb.GameMode_GAME_MODE_FEATURE_BUY {
		return nil, connect.NewError(connect.CodeInvalidArgument, fmt.Errorf("unsupported mode or bet; allowed base bets: 0.20, 0.50, 1, 2, 5, 10"))
	}
	result, err := s.play(ctx, req.Msg.Mode, req.Msg.Bet)
	if err != nil {
		return nil, err
	}
	var id [16]byte
	if _, err := rand.Read(id[:]); err != nil {
		return nil, connect.NewError(connect.CodeInternal, fmt.Errorf("could not allocate round ID"))
	}
	return connect.NewResponse(s.playback(result, req.Msg.Bet, hex.EncodeToString(id[:]))), nil
}

func (s *Service) play(ctx context.Context, mode pb.GameMode, bet float64) (tumble.Round, error) {
	select {
	case s.slots <- struct{}{}:
		defer func() { <-s.slots }()
	default:
		return tumble.Round{}, connect.NewError(connect.CodeResourceExhausted, fmt.Errorf("engine is busy"))
	}
	ctx, cancel := context.WithTimeout(ctx, 5*time.Second)
	defer cancel()
	result, err := s.engine.PlayRound(ctx, tumble.Mode(mode), bet, rng.Secure{})
	if err != nil {
		if ctx.Err() != nil {
			return tumble.Round{}, connect.NewError(connect.CodeDeadlineExceeded, ctx.Err())
		}
		s.logger.Error("round evaluation failed", "error", err)
		return tumble.Round{}, connect.NewError(connect.CodeInternal, fmt.Errorf("round evaluation failed; no settlement occurred"))
	}
	return result, nil
}

func (s *Service) playback(result tumble.Round, bet float64, id string) *pb.SpinResponse {
	out := response(result, bet)
	out.SpinId = id
	out.MathVersion = s.version
	out.MathFingerprint = s.fingerprint
	return out
}

func validBet(bet float64) bool {
	for _, allowed := range []float64{0.2, 0.5, 1, 2, 5, 10} {
		if bet == allowed {
			return true
		}
	}
	return false
}
