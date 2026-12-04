package cards

import (
	"crypto/sha256"
	"encoding/hex"
	"errors"

	"google.golang.org/protobuf/proto"
	pb "wagerweave/libs/contracts/generated/go/cards/v1"
)

var (
	ErrWager       = errors.New("unsupported card game or stake")
	ErrFingerprint = errors.New("card rules are unavailable")
	ErrMove        = errors.New("action is unavailable for this hand")
	ErrState       = errors.New("invalid card round state")
)

type Random interface {
	Intn(int) (int, error)
}

type Rules struct {
	Game        pb.Game
	Version     string
	Description string
	Bets        func(int64, *pb.BlackjackWagers) ([]*pb.BlackjackBet, error)
	Deal        func(*pb.State, Random, []*pb.BlackjackBet) error
	Move        func(*pb.State, pb.Action, Random) error
}

type Game struct {
	rules       Rules
	fingerprint string
}

func NewGame(rules Rules) Game {
	sum := sha256.Sum256([]byte(rules.Version + ": " + rules.Description))
	return Game{rules: rules, fingerprint: hex.EncodeToString(sum[:])}
}

func ValidStake(stake int64) bool {
	switch stake {
	case 20, 50, 100, 200, 500, 1000:
		return true
	default:
		return false
	}
}

func (g Game) Quote(game pb.Game, stake int64) (string, string, error) {
	if game != g.rules.Game || !ValidStake(stake) {
		return "", "", ErrWager
	}
	return g.rules.Version, g.fingerprint, nil
}

func (g Game) QuoteRound(game pb.Game, stake int64, wagers *pb.BlackjackWagers) (string, []*pb.BlackjackBet, error) {
	if game != g.rules.Game {
		return "", nil, ErrWager
	}
	if g.rules.Bets != nil {
		bets, err := g.rules.Bets(stake, wagers)
		if err != nil {
			return "", nil, err
		}
		return g.fingerprint, bets, nil
	}
	if wagers != nil || !ValidStake(stake) {
		return "", nil, ErrWager
	}
	return g.fingerprint, nil, nil
}

func (g Game) Open(id string, game pb.Game, stake int64, fingerprint string, random Random, wagers *pb.BlackjackWagers) (*pb.State, error) {
	expected, bets, err := g.QuoteRound(game, stake, wagers)
	if err != nil {
		return nil, err
	}
	if fingerprint != expected {
		return nil, ErrFingerprint
	}
	return g.deal(id, stake, random, bets)
}

func (g Game) deal(id string, stake int64, random Random, bets []*pb.BlackjackBet) (*pb.State, error) {
	state := &pb.State{Round: &pb.Snapshot{
		RoundId: id, Version: 1, Game: g.rules.Game, BetMinor: stake, Result: pb.Result_RESULT_ACTIVE,
	}}
	if err := g.rules.Deal(state, random, bets); err != nil {
		return nil, err
	}
	return state, nil
}

func (g Game) Apply(current *pb.State, move *pb.MoveRequest, fingerprint string, random Random) (*pb.State, error) {
	round := current.GetRound()
	if round == nil || move == nil || round.RoundId != move.RoundId || round.Version != move.Version || round.Result != pb.Result_RESULT_ACTIVE {
		return nil, ErrMove
	}
	stake := round.BetMinor
	if hands := round.GetBlackjack().GetHands(); len(hands) > 0 {
		stake = hands[0].GetBetMinor()
	}
	_, expected, err := g.Quote(round.Game, stake)
	if err != nil {
		return nil, err
	}
	if fingerprint != expected {
		return nil, ErrFingerprint
	}
	state := proto.CloneOf(current)
	if err := g.rules.Move(state, move.Action, random); err != nil {
		return nil, err
	}
	state.Round.Version++
	return state, nil
}

func Card(index byte) *pb.Card {
	return &pb.Card{Rank: uint32(index%13 + 1), Suit: pb.Suit(index/13 + 1)}
}
