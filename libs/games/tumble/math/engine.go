package tumble

import (
	"context"
	"fmt"
)

// Engine is immutable and safe to share. Each round receives its own random source.
type Engine struct {
	cfg     Config
	weights [3][MaxSymbolID + 1]int
	totals  [3]int
	values  [MaxSymbolID + 1]float64
}

func New(cfg Config) (*Engine, error) {
	if err := cfg.Validate(); err != nil {
		return nil, err
	}
	// Detach slices from the caller so subsequent config edits cannot change a running engine.
	cfg.Paytable = append([][3]float64(nil), cfg.Paytable...)
	cfg.Symbols.Standard = append([]Weight(nil), cfg.Symbols.Standard...)
	cfg.Symbols.Multipliers = append([]Multiplier(nil), cfg.Symbols.Multipliers...)
	e := &Engine{cfg: cfg}
	for _, s := range append(append([]Weight(nil), cfg.Symbols.Standard...), cfg.Symbols.Scatter) {
		for i, w := range []int{s.Base, s.Ante, s.Free} {
			e.weights[i][s.ID] = w
			e.totals[i] += w
		}
	}
	for _, m := range cfg.Symbols.Multipliers {
		e.weights[2][m.ID] = m.Free
		e.totals[2] += m.Free
		e.values[m.ID] = m.Value
	}
	return e, nil
}

func (e *Engine) Cost(mode Mode, bet float64) (float64, error) {
	if mode < Normal || mode > FeatureBuy {
		return 0, fmt.Errorf("invalid paid mode %d", mode)
	}
	if !finite(bet) || bet <= 0 || bet > 1_000_000 {
		return 0, fmt.Errorf("bet must be finite, positive and at most 1000000")
	}
	switch mode {
	case DoubleChance:
		return bet * e.cfg.DoubleChanceCost, nil
	case FeatureBuy:
		return bet * e.cfg.FeatureCost, nil
	default:
		return bet, nil
	}
}

func (e *Engine) PlayRound(ctx context.Context, mode Mode, bet float64, rng Source) (Round, error) {
	var out Round
	cost, err := e.Cost(mode, bet)
	if err != nil {
		return out, err
	}
	if rng == nil {
		return out, fmt.Errorf("random source is required")
	}
	out.BetCharged = cost
	out.Base, err = e.spin(ctx, mode, rng)
	if err != nil {
		return Round{}, err
	}
	out.TotalWin = out.Base.Win * bet
	out.NaturalTrigger = mode != FeatureBuy && out.Base.Scatters >= e.cfg.FreeSpins.Entry
	remaining := out.Base.AwardedSpins
	for remaining > 0 {
		if len(out.Bonus) >= 10_000 {
			return Round{}, fmt.Errorf("bonus safety limit exceeded; round must not be settled")
		}
		remaining--
		spin, err := e.spin(ctx, freeSpin, rng)
		if err != nil {
			return Round{}, err
		}
		out.Bonus = append(out.Bonus, spin)
		out.TotalWin += spin.Win * bet
		remaining += spin.AwardedSpins
	}
	return out, nil
}

func (e *Engine) draw(mode Mode, rng Source) (int, error) {
	pool := 0
	if mode == DoubleChance {
		pool = 1
	}
	if mode == freeSpin {
		pool = 2
	}
	r, err := rng.Intn(e.totals[pool])
	if err != nil {
		return 0, fmt.Errorf("random source: %w", err)
	}
	if r < 0 || r >= e.totals[pool] {
		return 0, fmt.Errorf("random source returned an out-of-range value")
	}
	for id, weight := range e.weights[pool] {
		if r < weight {
			return id, nil
		}
		r -= weight
	}
	return 0, fmt.Errorf("invalid weight distribution")
}

func (e *Engine) payout(id, count int) float64 {
	if id < 1 || id > 9 || count < e.cfg.Grid.MinCluster {
		return 0
	}
	tier := 2
	if count >= 12 {
		tier = 0
	} else if count >= 10 {
		tier = 1
	}
	return e.cfg.Paytable[id-1][tier]
}

func scatterPayout(count int) float64 {
	if count >= 6 {
		return 100
	}
	if count == 5 {
		return 5
	}
	if count == 4 {
		return 3
	}
	return 0
}
