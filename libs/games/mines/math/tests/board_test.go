package mines_test

import (
	"math/big"
	"math/bits"
	"testing"

	mines "wagerweave/libs/games/mines/math"
)

type zeroSource struct{}

func (zeroSource) Intn(int) (int, error) { return 0, nil }

func TestPayoutsUseSurvivalOddsAndFloorToCents(t *testing.T) {
	for count := uint32(1); count < mines.Tiles; count++ {
		survival := big.NewRat(1, 1)
		previous := int64(0)
		for safe := uint32(1); safe <= mines.Tiles-count; safe++ {
			survival.Mul(survival, big.NewRat(int64(mines.Tiles-count-safe+1), int64(mines.Tiles-safe+1)))
			expected := new(big.Rat).Quo(big.NewRat(210*96, 100), survival)
			floor := new(big.Int).Quo(expected.Num(), expected.Denom()).Int64()
			payout := mines.Payout(210, count, safe)
			if payout != floor || payout < previous {
				t.Fatalf("mines=%d safe=%d: payout %d, expected %d", count, safe, payout, floor)
			}
			previous = payout
		}
	}
}

func TestDrawSetsExactlyTheRequestedMineCount(t *testing.T) {
	for count := uint32(1); count < mines.Tiles; count++ {
		mask, err := mines.Draw(count, zeroSource{})
		if err != nil || bits.OnesCount32(mask) != int(count) || mask>>mines.Tiles != 0 {
			t.Fatalf("mines=%d: unexpected mask %b (%v)", count, mask, err)
		}
	}
}
