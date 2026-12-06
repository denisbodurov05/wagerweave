// Command export writes the public data used by the game mathematics site.
package main

import (
	"encoding/json"
	"log"
	"os"

	blackjack "wagerweave/libs/games/blackjack/math"
	hilo "wagerweave/libs/games/hilo/math"
	mines "wagerweave/libs/games/mines/math"
	plinko "wagerweave/libs/games/plinko/math"
	spire "wagerweave/libs/games/spire/math"
	tumble "wagerweave/libs/games/tumble/math"
	wheel "wagerweave/libs/games/wheel/math"
)

const exampleStakeMinor = 100

func main() {
	data, err := profiles()
	if err != nil {
		log.Fatal(err)
	}
	output := json.NewEncoder(os.Stdout)
	output.SetIndent("", "  ")
	if err := output.Encode(data); err != nil {
		log.Fatal(err)
	}
}

func profiles() (map[string]any, error) {
	config, err := tumble.DefaultConfig()
	if err != nil {
		return nil, err
	}

	multiplierValues := make([]float64, 0, len(config.Symbols.Multipliers))
	for _, multiplier := range config.Symbols.Multipliers {
		multiplierValues = append(multiplierValues, multiplier.Value)
	}

	plinkoBoards := make([][3][]uint32, 0, plinko.MaxRows-plinko.MinRows+1)
	for rows := plinko.MinRows; rows <= plinko.MaxRows; rows++ {
		plinkoBoards = append(plinkoBoards, [3][]uint32{
			plinko.Multipliers(rows, plinko.Low),
			plinko.Multipliers(rows, plinko.Medium),
			plinko.Multipliers(rows, plinko.High),
		})
	}

	minesPayouts := make([][]int64, 0, mines.Tiles-1)
	for count := uint32(1); count < mines.Tiles; count++ {
		ladder := make([]int64, 0, mines.Tiles-count)
		for safe := uint32(1); safe <= mines.Tiles-count; safe++ {
			ladder = append(ladder, mines.Payout(exampleStakeMinor, count, safe))
		}
		minesPayouts = append(minesPayouts, ladder)
	}

	spireLayouts := make([]map[string]any, 0, 3)
	for _, risk := range []spire.Risk{spire.Low, spire.Medium, spire.High} {
		board, err := spire.Layout(1, risk)
		if err != nil {
			return nil, err
		}
		ladder := make([]int64, 0, spire.Rows)
		for floor := uint32(1); floor <= spire.Rows; floor++ {
			ladder = append(ladder, spire.Payout(exampleStakeMinor, 1, floor, risk))
		}
		spireLayouts = append(spireLayouts, map[string]any{
			"columns":      board.Columns,
			"safe":         board.Safe,
			"payoutsMinor": ladder,
		})
	}
	wheelRelease := wheel.CurrentRelease()
	wholeMultipliers, wheelMultipliers := wheelRelease.Multipliers()
	for _, multiplier := range wholeMultipliers {
		wheelMultipliers = append(wheelMultipliers, multiplier*100)
	}

	return map[string]any{
		"exampleStakeMinor": exampleStakeMinor,
		"blackjack":         blackjack.Rules().Version,
		"hilo":              hilo.Rules().Version,
		"mines": map[string]any{
			"version":      mines.Version,
			"tiles":        mines.Tiles,
			"payoutsMinor": minesPayouts,
		},
		"plinko": map[string]any{
			"version":               plinko.Version,
			"defaultRows":           plinko.Rows,
			"minRows":               plinko.MinRows,
			"multipliersHundredths": plinkoBoards,
		},
		"spire": map[string]any{
			"version": spire.Version,
			"floors":  spire.Rows,
			"layouts": spireLayouts,
		},
		// Export the same public rule fields as the game client, plus grid size and wager costs.
		"tumble": map[string]any{
			"version":           config.Meta.Version,
			"rtpTarget":         config.RTPTarget,
			"columns":           config.Grid.Cols,
			"rows":              config.Grid.Rows,
			"minimumCount":      config.Grid.MinCluster,
			"paytable":          config.Paytable,
			"entryScatters":     config.FreeSpins.Entry,
			"entrySpins":        config.FreeSpins.StartCount,
			"retriggerScatters": config.FreeSpins.Retrigger,
			"retriggerSpins":    config.FreeSpins.RetriggerAdds,
			"multiplierValues":  multiplierValues,
			"doubleChanceCost":  config.DoubleChanceCost,
			"featureCost":       config.FeatureCost,
		},
		"wheel": map[string]any{
			"version":               wheelRelease.Version,
			"multipliersHundredths": wheelMultipliers,
			"stakesMinor":           wheel.StakesMinor(),
		},
	}, nil
}
