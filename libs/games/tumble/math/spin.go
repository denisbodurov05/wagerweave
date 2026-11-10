package tumble

import (
	"context"
	"fmt"
)

func (e *Engine) spin(ctx context.Context, mode Mode, rng Source) (Spin, error) {
	var out Spin
	var grid [Cols][Rows]int
	for c := range Cols {
		for r := range Rows {
			id, err := e.draw(mode, rng)
			if err != nil {
				return out, err
			}
			grid[c][r] = id
		}
	}
	if mode == FeatureBuy {
		count := 0
		for _, col := range grid {
			for _, id := range col {
				if id == 10 {
					count++
				}
			}
		}
		for attempts := 0; count < e.cfg.FreeSpins.Entry; attempts++ {
			if err := ctx.Err(); err != nil {
				return Spin{}, err
			}
			if attempts >= 10_000 {
				return Spin{}, fmt.Errorf("scatter placement safety limit exceeded")
			}
			c, err := rng.Intn(Cols)
			if err != nil {
				return Spin{}, err
			}
			r, err := rng.Intn(Rows)
			if err != nil {
				return Spin{}, err
			}
			if c < 0 || c >= Cols || r < 0 || r >= Rows {
				return Spin{}, fmt.Errorf("random coordinate out of range")
			}
			if grid[c][r] != 10 {
				grid[c][r] = 10
				count++
			}
		}
	}
	for {
		if err := ctx.Err(); err != nil {
			return Spin{}, err
		}
		if len(out.Timeline) >= 10_000 {
			return Spin{}, fmt.Errorf("tumble safety limit exceeded; round must not be settled")
		}
		tick := Tick{Grid: grid}
		var counts [MaxSymbolID + 1]int
		for _, col := range grid {
			for _, id := range col {
				counts[id]++
			}
		}
		var winning [MaxSymbolID + 1]bool
		for id := 1; id <= 9; id++ {
			p := e.payout(id, counts[id])
			tick.FrameWin += p
			winning[id] = p > 0
		}
		out.Win += tick.FrameWin
		for c := range Cols {
			for r := range Rows {
				id := grid[c][r]
				tick.Explosions[c][r] = winning[id]
				if e.values[id] > 0 {
					tick.Multipliers = append(tick.Multipliers, e.values[id])
				}
			}
		}
		out.Timeline = append(out.Timeline, tick)
		if tick.FrameWin == 0 {
			break
		}
		for c := range Cols {
			var keep [Rows]int
			n := 0
			for r := Rows - 1; r >= 0; r-- {
				if !winning[grid[c][r]] {
					keep[n] = grid[c][r]
					n++
				}
			}
			for r, k := Rows-1, 0; r >= 0; r, k = r-1, k+1 {
				if k < n {
					grid[c][r] = keep[k]
				} else {
					id, err := e.draw(mode, rng)
					if err != nil {
						return Spin{}, err
					}
					grid[c][r] = id
				}
			}
		}
	}
	for _, col := range grid {
		for _, id := range col {
			if id == 10 {
				out.Scatters++
			}
			out.Multiplier += e.values[id]
		}
	}
	out.ScatterWin = scatterPayout(out.Scatters)
	out.Win += out.ScatterWin
	if mode == freeSpin && out.Multiplier > 0 {
		out.Win *= out.Multiplier
	}
	if mode == freeSpin {
		if out.Scatters >= e.cfg.FreeSpins.Retrigger {
			out.AwardedSpins = e.cfg.FreeSpins.RetriggerAdds
		}
	} else if out.Scatters >= e.cfg.FreeSpins.Entry {
		out.AwardedSpins = e.cfg.FreeSpins.StartCount
	}
	return out, nil
}
