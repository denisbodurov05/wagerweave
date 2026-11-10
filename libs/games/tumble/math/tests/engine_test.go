package tumble_test

import (
	"bytes"
	"context"
	"crypto/sha256"
	"errors"
	"fmt"
	"math"
	"math/rand"
	"testing"

	tumble "wagerweave/libs/games/tumble/math"
)

type seeded struct{ *rand.Rand }

func (s seeded) Intn(n int) (int, error) { return s.Rand.Intn(n), nil }
func source(seed int64) tumble.Source    { return seeded{rand.New(rand.NewSource(seed))} }
func engine(t *testing.T) (*tumble.Engine, tumble.Config) {
	t.Helper()
	cfg, err := tumble.DefaultConfig()
	if err != nil {
		t.Fatal(err)
	}
	e, err := tumble.New(cfg)
	if err != nil {
		t.Fatal(err)
	}
	return e, cfg
}

// Captured from the original math project: seed 123, 1000 paid rounds per mode.
// Hashes include every grid, explosion mask, multiplier, and rounded payout.
func TestLegacyParity(t *testing.T) {
	golden := []string{"4cccb0dc5edbd738560436972160953129e5ecb6a9ff7faf12964490c1800f7e", "0c38473d17a4820cd8cea80b3977b9e4d8402aa4c90d0e663fa95ae4d2690a23", "98f5636dc8b88019da1201841561c026ef785ab6345ac6afa5a224bc0cea3f59"}
	for mode := tumble.Normal; mode <= tumble.FeatureBuy; mode++ {
		t.Run(mode.String(), func(t *testing.T) {
			e, _ := engine(t)
			rng := source(123)
			var data bytes.Buffer
			for range 1000 {
				r, err := e.PlayRound(context.Background(), mode, 1, rng)
				if err != nil {
					t.Fatal(err)
				}
				fmt.Fprintf(&data, "%.8f/%.8f/%.8f|", r.BetCharged, r.Base.Win, r.TotalWin)
				for _, spin := range append([]tumble.Spin{r.Base}, r.Bonus...) {
					for _, tick := range spin.Timeline {
						fmt.Fprintf(&data, "%v/%.8f/%v/%v|", tick.Grid, tick.FrameWin, tick.Explosions, tick.Multipliers)
					}
				}
			}
			got := fmt.Sprintf("%x", sha256.Sum256(data.Bytes()))
			if got != golden[mode] {
				t.Fatalf("math changed: got %s, expected %s", got, golden[mode])
			}
		})
	}
}

func TestRoundAccountingAndGravity(t *testing.T) {
	e, cfg := engine(t)
	for mode := tumble.Normal; mode <= tumble.FeatureBuy; mode++ {
		rng := source(456)
		for range 100 {
			round, err := e.PlayRound(context.Background(), mode, 2, rng)
			if err != nil {
				t.Fatal(err)
			}
			var total float64
			for spinIndex, spin := range append([]tumble.Spin{round.Base}, round.Bonus...) {
				var subtotal float64
				for i, tick := range spin.Timeline {
					var counts [24]int
					for _, col := range tick.Grid {
						for _, id := range col {
							if id < 1 || id > 23 {
								t.Fatal("invalid symbol")
							}
							counts[id]++
						}
					}
					var expected float64
					for id := 1; id <= 9; id++ {
						if counts[id] >= 8 {
							tier := 2
							if counts[id] >= 12 {
								tier = 0
							} else if counts[id] >= 10 {
								tier = 1
							}
							expected += cfg.Paytable[id-1][tier]
						}
					}
					if math.Abs(expected-tick.FrameWin) > 1e-9 {
						t.Fatal("incorrect frame payout")
					}
					subtotal += expected
					for c, col := range tick.Grid {
						var survivors []int
						for row := tumble.Rows - 1; row >= 0; row-- {
							id := col[row]
							explodes := id <= 9 && counts[id] >= 8
							if tick.Explosions[c][row] != explodes {
								t.Fatal("incorrect explosion mask")
							}
							if !explodes {
								survivors = append(survivors, id)
							}
						}
						if i+1 < len(spin.Timeline) {
							for offset, id := range survivors {
								if spin.Timeline[i+1].Grid[c][tumble.Rows-1-offset] != id {
									t.Fatal("gravity changed survivor order")
								}
							}
						}
					}
				}
				subtotal += spin.ScatterWin
				if spinIndex > 0 && spin.Multiplier > 0 {
					subtotal *= spin.Multiplier
				}
				if math.Abs(subtotal-spin.Win) > 1e-8 {
					t.Fatal("incorrect terminal payout")
				}
				total += spin.Win * 2
			}
			if math.Abs(total-round.TotalWin) > 1e-8 {
				t.Fatal("incorrect round total")
			}
			if mode == tumble.FeatureBuy && (round.Base.Scatters < 4 || len(round.Bonus) < 10) {
				t.Fatal("feature guarantee failed")
			}
		}
	}
}

func TestProfileValidationAndImmutability(t *testing.T) {
	e, cfg := engine(t)
	for name, mutate := range map[string]func(*tumble.Config){
		"dimensions":     func(c *tumble.Config) { c.Grid.Cols = 7 },
		"negativeWeight": func(c *tumble.Config) { c.Symbols.Standard[0].Base = -1 },
		"duplicateID":    func(c *tumble.Config) { c.Symbols.Standard[1].ID = 1 },
		"nanPayout":      func(c *tumble.Config) { c.Paytable[0][0] = math.NaN() },
		"zeroWeights": func(c *tumble.Config) {
			for i := range c.Symbols.Standard {
				c.Symbols.Standard[i].Base = 0
			}
			c.Symbols.Scatter.Base = 0
		},
	} {
		t.Run(name, func(t *testing.T) {
			c, err := tumble.DefaultConfig()
			if err != nil {
				t.Fatal(err)
			}
			mutate(&c)
			if _, err := tumble.New(c); err == nil {
				t.Fatal("invalid profile accepted")
			}
		})
	}
	firstPayout := func() float64 {
		t.Helper()
		round, err := e.PlayRound(context.Background(), tumble.Normal, 1, &openingMatch{source: source(1)})
		if err != nil {
			t.Fatal(err)
		}
		return round.Base.Timeline[0].FrameWin
	}
	before := firstPayout()
	cfg.Paytable[0][0] = 999
	if firstPayout() != before {
		t.Fatal("engine configuration mutated through caller")
	}
	fingerprint := cfg.Fingerprint()
	cfg.FeatureCost = 200
	if cfg.Fingerprint() == fingerprint {
		t.Fatal("fingerprint missed cost change")
	}
}

// The first 12 draws select symbol 1 so the opening grid uses the mutated payout tier.
type openingMatch struct {
	source tumble.Source
	draws  int
}

func (s *openingMatch) Intn(n int) (int, error) {
	s.draws++
	if s.draws <= 12 {
		return 0, nil
	}
	return s.source.Intn(n)
}

type failingSource struct{}

func (failingSource) Intn(int) (int, error) { return 0, errors.New("entropy unavailable") }

func TestInvalidInputsAndCancellation(t *testing.T) {
	e, _ := engine(t)
	for _, bet := range []float64{0, -1, math.NaN(), math.Inf(1)} {
		if _, err := e.PlayRound(context.Background(), tumble.Normal, bet, source(1)); err == nil {
			t.Fatal("invalid bet accepted")
		}
	}
	if _, err := e.PlayRound(context.Background(), tumble.Mode(7), 1, source(1)); err == nil {
		t.Fatal("invalid mode accepted")
	}
	if _, err := e.PlayRound(context.Background(), tumble.Normal, 1, failingSource{}); err == nil {
		t.Fatal("entropy error ignored")
	}
	ctx, cancel := context.WithCancel(context.Background())
	cancel()
	if _, err := e.PlayRound(ctx, tumble.FeatureBuy, 1, source(1)); !errors.Is(err, context.Canceled) {
		t.Fatalf("cancellation ignored: %v", err)
	}
}

func TestConcurrentEngine(t *testing.T) {
	e, _ := engine(t)
	for i := range 8 {
		t.Run(fmt.Sprint(i), func(t *testing.T) {
			t.Parallel()
			for range 20 {
				if _, err := e.PlayRound(context.Background(), tumble.FeatureBuy, 1, source(int64(i))); err != nil {
					t.Fatal(err)
				}
			}
		})
	}
}
