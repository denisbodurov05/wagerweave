package hilo

import (
	"errors"
	"testing"

	pb "wagerweave/libs/contracts/generated/go/cards/v1"
	"wagerweave/libs/engine-common/cards"
)

type drawIndex int

func (i drawIndex) Intn(int) (int, error) { return int(i), nil }

var engine = cards.NewGame(Rules())

func TestHiLoQuotesAndCashout(t *testing.T) {
	_, fingerprint, _ := engine.Quote(pb.Game_GAME_HILO, 100)
	state, err := engine.Open("guess", pb.Game_GAME_HILO, 100, fingerprint, drawIndex(6), nil)
	if err != nil {
		t.Fatal(err)
	}
	if state.Round.Hilo.HigherPayoutMinor != 214 || state.Round.Hilo.LowerPayoutMinor != 214 || state.Round.Hilo.CashOutMinor != 0 {
		t.Fatalf("unexpected seven prices: %v", state.Round.Hilo)
	}
	move := &pb.MoveRequest{RoundId: "guess", Version: 1, Action: pb.Action_ACTION_CASH_OUT}
	if _, err := engine.Apply(state, move, fingerprint, drawIndex(0)); !errors.Is(err, cards.ErrMove) {
		t.Fatalf("cashout before a correct guess returned %v", err)
	}
	move.Action = pb.Action_ACTION_HIGHER
	next, err := engine.Apply(state, move, fingerprint, drawIndex(12))
	if err != nil {
		t.Fatal(err)
	}
	if state.Round.Version != 1 || next.Round.Hilo.CashOutMinor != 214 || next.Round.Hilo.HigherPayoutMinor != 0 || next.Round.Hilo.Streak != 1 {
		t.Fatalf("unexpected state after a King: %v", next.Round.Hilo)
	}
	move.Action = pb.Action_ACTION_CASH_OUT
	move.Version = 2
	settled, err := engine.Apply(next, move, fingerprint, drawIndex(0))
	if err != nil || settled.GetRound().GetResult() != pb.Result_RESULT_CASHED_OUT || settled.GetRound().GetPayoutMinor() != 214 {
		t.Fatalf("cashout returned %v, %v", settled, err)
	}
	move.Action = pb.Action_ACTION_HIGHER
	move.Version = 1
	tied, err := engine.Apply(state, move, fingerprint, drawIndex(19))
	if err != nil || tied.GetRound().GetResult() != pb.Result_RESULT_TIE || tied.GetRound().GetPayoutMinor() != 0 {
		t.Fatalf("tie returned %v, %v", tied, err)
	}
}

func TestHiLoAutomaticallyPaysTheFifthCorrectPick(t *testing.T) {
	_, fingerprint, _ := engine.Quote(pb.Game_GAME_HILO, 100)
	state, err := engine.Open("streak", pb.Game_GAME_HILO, 100, fingerprint, drawIndex(0), nil)
	if err != nil {
		t.Fatal(err)
	}
	var expected int64
	for i := 0; i < hiloMaxStreak; i++ {
		action, next := pb.Action_ACTION_HIGHER, drawIndex(12)
		expected = state.Round.Hilo.HigherPayoutMinor
		if i%2 == 1 {
			action, next = pb.Action_ACTION_LOWER, drawIndex(0)
			expected = state.Round.Hilo.LowerPayoutMinor
		}
		state, err = engine.Apply(state, &pb.MoveRequest{RoundId: "streak", Version: state.Round.Version, Action: action}, fingerprint, next)
		if err != nil {
			t.Fatal(err)
		}
	}
	if state.Round.Result != pb.Result_RESULT_CASHED_OUT || state.Round.Hilo.Streak != hiloMaxStreak || state.Round.PayoutMinor != expected {
		t.Fatalf("fifth correct pick did not pay the quoted amount: %v", state.Round)
	}
}
