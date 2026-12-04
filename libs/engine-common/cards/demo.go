package cards

import (
	"context"
	"errors"
	"sync"
	"time"

	"connectrpc.com/connect"
	"google.golang.org/protobuf/proto"
	pb "wagerweave/libs/contracts/generated/go/cards/v1"
	"wagerweave/libs/engine-common/postgres"
	"wagerweave/libs/engine-common/rng"
)

type demoRound struct {
	state       *pb.State
	wagers      *pb.BlackjackWagers
	fingerprint string
	expires     time.Time
}

type demo struct {
	game   Game
	mu     sync.Mutex
	rounds map[string]demoRound
}

func (d *demo) Start(_ context.Context, req *connect.Request[pb.StartRequest]) (*connect.Response[pb.StartResponse], error) {
	id := req.Msg.RequestId
	if !postgres.ValidID(id) {
		return nil, connect.NewError(connect.CodeInvalidArgument, errors.New("valid request ID required"))
	}
	fingerprint, bets, err := d.game.QuoteRound(req.Msg.Game, req.Msg.BetMinor, req.Msg.BlackjackWagers)
	if err != nil {
		return nil, cardError(err)
	}
	wagers := &pb.BlackjackWagers{Bets: bets}
	d.mu.Lock()
	defer d.mu.Unlock()
	now := time.Now()
	for key, round := range d.rounds {
		if !round.expires.After(now) {
			delete(d.rounds, key)
		}
	}
	if prior, ok := d.rounds[id]; ok {
		round := prior.state.Round
		if round.Game != req.Msg.Game || round.BetMinor != req.Msg.BetMinor || !proto.Equal(prior.wagers, wagers) {
			return nil, connect.NewError(connect.CodeAlreadyExists, errors.New("request ID belongs to another wager"))
		}
		return connect.NewResponse(&pb.StartResponse{Round: round}), nil
	}
	if len(d.rounds) >= 4096 {
		return nil, connect.NewError(connect.CodeResourceExhausted, errors.New("demo tables are busy"))
	}
	state, err := d.game.deal(id, req.Msg.BetMinor, rng.Secure{}, bets)
	if err != nil {
		return nil, cardError(err)
	}
	d.rounds[id] = demoRound{state: state, wagers: wagers, fingerprint: fingerprint, expires: now.Add(time.Hour)}
	return connect.NewResponse(&pb.StartResponse{Round: state.Round}), nil
}

func (d *demo) Move(_ context.Context, req *connect.Request[pb.MoveRequest]) (*connect.Response[pb.MoveResponse], error) {
	d.mu.Lock()
	defer d.mu.Unlock()
	id := req.Msg.RoundId
	entry, ok := d.rounds[id]
	if !ok || !entry.expires.After(time.Now()) {
		return nil, connect.NewError(connect.CodeNotFound, errors.New("demo round expired"))
	}
	if entry.state.Round.Result == pb.Result_RESULT_ACTIVE && entry.state.Round.Version == req.Msg.Version {
		next, err := d.game.Apply(entry.state, req.Msg, entry.fingerprint, rng.Secure{})
		if err != nil {
			return nil, cardError(err)
		}
		entry.state = next
		entry.expires = time.Now().Add(time.Hour)
		d.rounds[id] = entry
	}
	return connect.NewResponse(&pb.MoveResponse{Round: entry.state.Round}), nil
}

func (d *demo) GetRound(_ context.Context, req *connect.Request[pb.GetRoundRequest]) (*connect.Response[pb.GetRoundResponse], error) {
	d.mu.Lock()
	defer d.mu.Unlock()
	entry, ok := d.rounds[req.Msg.RoundId]
	if !ok || !entry.expires.After(time.Now()) {
		return nil, connect.NewError(connect.CodeNotFound, errors.New("demo round expired"))
	}
	return connect.NewResponse(&pb.GetRoundResponse{Round: entry.state.Round}), nil
}
