package spire_test

import (
	"math/big"
	"math/bits"
	"testing"

	spire "wagerweave/libs/games/spire/math"
)

var modes = []struct {
	risk                 spire.Risk
	mines, columns, safe uint32
}{
	{spire.Legacy, 1, 3, 2},
	{spire.Legacy, 2, 3, 1},
	{spire.Low, 1, 4, 3},
	{spire.Medium, 1, 3, 2},
	{spire.High, 1, 2, 1},
}

type boardSource struct{ digits int }

func (s *boardSource) Intn(limit int) (int, error) {
	value := s.digits % limit
	s.digits /= limit
	return value, nil
}

func TestEveryBoardHasIndependentFloors(t *testing.T) {
	for _, mode := range modes {
		board, err := spire.Layout(mode.mines, mode.risk)
		if err != nil || board.Columns != mode.columns || board.Safe != mode.safe {
			t.Fatalf("incorrect risk layout: %+v, %v", board, err)
		}
		possibilities := 1
		for row := 0; row < spire.Rows; row++ {
			possibilities *= int(mode.columns)
		}
		boards := make(map[uint32]bool)
		for seed := 0; seed < possibilities; seed++ {
			mask, err := spire.Draw(mode.mines, mode.risk, &boardSource{seed})
			if err != nil || uint64(mask)>>(spire.Rows*mode.columns) != 0 || boards[mask] {
				t.Fatalf("duplicate or invalid board: %d, %b, %v", seed, mask, err)
			}
			boards[mask] = true
			for row := uint32(0); row < spire.Rows; row++ {
				if bits.OnesCount32((mask>>(row*mode.columns))&((1<<mode.columns)-1)) != int(mode.mines) {
					t.Fatalf("incorrect mine count on floor %d", row)
				}
			}
		}
	}
}

func TestPayoutScheduleDiscountsFairOddsOnce(t *testing.T) {
	for _, mode := range modes {
		for bet := int64(100); bet <= 1000; bet += 10 {
			survival := big.NewRat(1, 1)
			previous := bet
			for floor := uint32(1); floor <= spire.Rows; floor++ {
				survival.Mul(survival, big.NewRat(int64(mode.safe), int64(mode.columns)))
				fair := new(big.Rat).Quo(big.NewRat(bet*96, 100), survival)
				expected := new(big.Int).Quo(fair.Num(), fair.Denom()).Int64()
				payout := spire.Payout(bet, mode.mines, floor, mode.risk)
				if payout != expected || payout <= previous {
					t.Fatalf("bet=%d risk=%d floor=%d payout=%d expected=%d", bet, mode.risk, floor, payout, expected)
				}
				previous = payout
			}
		}
	}
	if spire.Payout(100, 3, 1, spire.Legacy) != 0 || spire.Payout(105, 1, 1, spire.Low) != 0 || spire.Payout(100, 1, 9, spire.High) != 0 {
		t.Fatal("invalid wager accepted")
	}
	if _, err := spire.Layout(2, spire.Low); err == nil {
		t.Fatal("risk and mine count do not agree")
	}
}
