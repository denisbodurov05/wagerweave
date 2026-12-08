package shell

import "testing"

type cupSource int

func (s cupSource) Intn(int) (int, error) { return int(s), nil }

func TestPublishedPayouts(t *testing.T) {
	for _, bet := range release.StakesMinor {
		for _, count := range []uint32{1, 2} {
			for picked := range release.CupCount {
				var total int64
				for draw := range release.CupCount {
					balls, err := Draw(count, cupSource(draw))
					if err != nil || !ValidBalls(count, balls) {
						t.Fatalf("draw %d with %d balls returned %v, %v", draw, count, balls, err)
					}
					payout, err := Payout(bet, count, balls, picked)
					if err != nil {
						t.Fatal(err)
					}
					total += payout
				}
				if total*100 != bet*int64(release.CupCount)*96 {
					t.Fatalf("payout total %d for stake %d, count %d, cup %d", total, bet, count, picked)
				}
			}
		}
	}
}

func TestInvalidDrawsAndPicks(t *testing.T) {
	if _, err := Draw(1, cupSource(3)); err == nil {
		t.Fatal("accepted out-of-range RNG result")
	}
	if _, err := Draw(3, cupSource(0)); err == nil {
		t.Fatal("accepted three-ball mode")
	}
	for _, test := range []struct {
		bet    int64
		balls  []uint32
		picked uint32
	}{{99, []uint32{0, 2}, 0}, {100, []uint32{0, 0}, 0}, {100, []uint32{0, 3}, 0}, {100, []uint32{0, 2}, 3}} {
		if _, err := Payout(test.bet, 2, test.balls, test.picked); err == nil {
			t.Fatalf("accepted invalid pick %+v", test)
		}
	}
}
