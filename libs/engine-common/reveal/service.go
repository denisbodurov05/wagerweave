// Package reveal serves the shared RPC envelope for independent tile-reveal engines.
package reveal

import (
	"context"
	"crypto/subtle"
	"errors"
	"sync"
	"time"

	"connectrpc.com/connect"
	pb "wagerweave/libs/contracts/generated/go/mines/v1"
	"wagerweave/libs/engine-common/credentials"
)

type Rules interface {
	Variant() pb.Variant
	ValidBet(int64) bool
	Profile(string, *pb.SpireRisk) (string, string, error)
	Open(string, int64, uint32, pb.Variant, *pb.SpireRisk) (*pb.State, error)
	Apply(*pb.State, *pb.MoveRequest) (*pb.State, error)
}

func Problem(code connect.Code, description string) error {
	return connect.NewError(code, errors.New(description))
}

type Sandbox struct {
	Digest []byte
	Rules  Rules
}

func (s Sandbox) authorize(header string) error {
	token, valid := credentials.Bearer(header)
	if !valid || subtle.ConstantTimeCompare(s.Digest, credentials.Digest(token)) != 1 {
		return Problem(connect.CodeUnauthenticated, "engine credential required")
	}
	return nil
}

func (s Sandbox) Quote(_ context.Context, request *connect.Request[pb.QuoteRequest]) (*connect.Response[pb.QuoteResponse], error) {
	if err := s.authorize(request.Header().Get("Authorization")); err != nil {
		return nil, err
	}
	if request.Msg.Variant != s.Rules.Variant() {
		return nil, Problem(connect.CodeInvalidArgument, "request belongs to a different game")
	}
	if !s.Rules.ValidBet(request.Msg.BetMinor) {
		return nil, Problem(connect.CodeInvalidArgument, "unsupported stake")
	}
	version, fingerprint, err := s.Rules.Profile("", nil)
	if err != nil {
		return nil, err
	}
	return connect.NewResponse(&pb.QuoteResponse{Version: version, Fingerprint: fingerprint}), nil
}

func (s Sandbox) Open(_ context.Context, request *connect.Request[pb.OpenRequest]) (*connect.Response[pb.OpenResponse], error) {
	if err := s.authorize(request.Header().Get("Authorization")); err != nil {
		return nil, err
	}
	if request.Msg.Variant != s.Rules.Variant() {
		return nil, Problem(connect.CodeInvalidArgument, "request belongs to a different game")
	}
	msg := request.Msg
	_, fingerprint, err := s.Rules.Profile(msg.Fingerprint, msg.SpireRisk)
	if err != nil {
		return nil, err
	}
	if msg.Fingerprint != fingerprint {
		return nil, Problem(connect.CodeFailedPrecondition, "math profile unavailable")
	}
	state, err := s.Rules.Open(msg.RoundId, msg.BetMinor, msg.MineCount, msg.Variant, msg.SpireRisk)
	if err != nil {
		return nil, err
	}
	return connect.NewResponse(&pb.OpenResponse{State: state}), nil
}

func (s Sandbox) Apply(_ context.Context, request *connect.Request[pb.ApplyRequest]) (*connect.Response[pb.ApplyResponse], error) {
	if err := s.authorize(request.Header().Get("Authorization")); err != nil {
		return nil, err
	}
	if request.Msg.State.GetRound().GetVariant() != s.Rules.Variant() {
		return nil, Problem(connect.CodeInvalidArgument, "request belongs to a different game")
	}
	if request.Msg.State.GetRound() == nil {
		return nil, Problem(connect.CodeInvalidArgument, "round state required")
	}
	_, fingerprint, err := s.Rules.Profile(request.Msg.Fingerprint, request.Msg.State.GetRound().SpireRisk)
	if err != nil {
		return nil, err
	}
	if request.Msg.Fingerprint != fingerprint {
		return nil, Problem(connect.CodeFailedPrecondition, "math profile unavailable")
	}
	state, err := s.Rules.Apply(request.Msg.State, request.Msg.Move)
	if err != nil {
		return nil, err
	}
	return connect.NewResponse(&pb.ApplyResponse{State: state}), nil
}

type demoRound struct {
	state   *pb.State
	expires time.Time
}

type Demo struct {
	Rules  Rules
	mu     sync.Mutex
	rounds map[string]demoRound
}

func (d *Demo) Start(_ context.Context, request *connect.Request[pb.StartRequest]) (*connect.Response[pb.StartResponse], error) {
	d.mu.Lock()
	defer d.mu.Unlock()
	if request.Msg.Variant != d.Rules.Variant() {
		return nil, Problem(connect.CodeInvalidArgument, "request belongs to a different game")
	}
	if d.rounds == nil {
		d.rounds = make(map[string]demoRound)
	}
	now := time.Now()
	for id, entry := range d.rounds {
		if !entry.expires.After(now) {
			delete(d.rounds, id)
		}
	}
	msg := request.Msg
	if entry, ok := d.rounds[msg.RequestId]; ok {
		round := entry.state.Round
		if round.BetMinor != msg.BetMinor || round.MineCount != msg.MineCount || round.Variant != msg.Variant || round.GetSpireRisk() != msg.GetSpireRisk() {
			return nil, Problem(connect.CodeAlreadyExists, "round ID is bound to a different wager")
		}
		return connect.NewResponse(&pb.StartResponse{Round: round}), nil
	}
	if len(d.rounds) >= 4096 {
		return nil, Problem(connect.CodeResourceExhausted, "demo is busy")
	}
	state, err := d.Rules.Open(msg.RequestId, msg.BetMinor, msg.MineCount, msg.Variant, msg.SpireRisk)
	if err != nil {
		return nil, err
	}
	d.rounds[msg.RequestId] = demoRound{state: state, expires: now.Add(time.Hour)}
	return connect.NewResponse(&pb.StartResponse{Round: state.Round}), nil
}

func (d *Demo) Move(_ context.Context, request *connect.Request[pb.MoveRequest]) (*connect.Response[pb.MoveResponse], error) {
	d.mu.Lock()
	defer d.mu.Unlock()
	entry, ok := d.rounds[request.Msg.RoundId]
	if !ok || !entry.expires.After(time.Now()) {
		return nil, Problem(connect.CodeNotFound, "demo round expired")
	}
	state, err := d.Rules.Apply(entry.state, request.Msg)
	if err != nil {
		return nil, err
	}
	d.rounds[request.Msg.RoundId] = demoRound{state: state, expires: time.Now().Add(time.Hour)}
	return connect.NewResponse(&pb.MoveResponse{Round: state.Round}), nil
}

func (d *Demo) GetRound(_ context.Context, request *connect.Request[pb.GetRoundRequest]) (*connect.Response[pb.GetRoundResponse], error) {
	d.mu.Lock()
	defer d.mu.Unlock()
	entry, ok := d.rounds[request.Msg.RoundId]
	if !ok || !entry.expires.After(time.Now()) {
		return nil, Problem(connect.CodeNotFound, "demo round expired")
	}
	return connect.NewResponse(&pb.GetRoundResponse{Round: entry.state.Round}), nil
}
