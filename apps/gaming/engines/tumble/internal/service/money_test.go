package service

import (
	"testing"

	tumble "wagerweave/libs/games/tumble/math"
)

func TestSettlementRoundsCombinedSpinPayoutOnce(t *testing.T) {
	a, b := 0.1, 0.2
	round := tumble.Round{
		Base:  tumble.Spin{Timeline: []tumble.Tick{{FrameWin: a + b}}},
		Bonus: []tumble.Spin{{Timeline: []tumble.Tick{{FrameWin: 0.25}}, Multiplier: 3}},
	}
	got, err := settlementPayout(round, 50)
	if err != nil || got != 53 {
		t.Fatalf("got %d cents and %v, want 53 cents", got, err)
	}
}
