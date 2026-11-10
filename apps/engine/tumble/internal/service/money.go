package service

import (
	"errors"
	"math"
	"math/big"

	tumble "wagerweave/libs/games/tumble/math"
)

func fixedUnits(value float64, scale int64) (int64, error) {
	scaled := value * float64(scale)
	units := math.Round(scaled)
	if math.IsNaN(scaled) || math.IsInf(scaled, 0) || scaled < 0 || units > 1_000_000_000 || math.Abs(scaled-units) > 0.000001 {
		return 0, errors.New("math amount is outside supported sandbox precision")
	}
	return int64(units), nil
}

func validateSettlementProfile(cfg tumble.Config) error {
	for _, row := range cfg.Paytable {
		for _, amount := range row {
			if _, err := fixedUnits(amount, 100); err != nil {
				return err
			}
		}
	}
	for _, multiplier := range cfg.Symbols.Multipliers {
		if _, err := fixedUnits(multiplier.Value, 1); err != nil {
			return err
		}
	}
	for _, rate := range []float64{cfg.DoubleChanceCost, cfg.FeatureCost} {
		if _, err := fixedUnits(rate, 100); err != nil {
			return err
		}
	}
	return nil
}

// Reconstruct integer hundredths of a base-bet unit from the validated profile's
// tick payouts, then round half up once at the paid-round currency boundary.
func settlementPayout(round tumble.Round, baseMinor int64) (int64, error) {
	total := new(big.Int)
	for i, spin := range append([]tumble.Spin{round.Base}, round.Bonus...) {
		units, err := fixedUnits(spin.ScatterWin, 100)
		if err != nil {
			return 0, err
		}
		for _, tick := range spin.Timeline {
			frame, err := fixedUnits(tick.FrameWin, 100)
			if err != nil {
				return 0, err
			}
			units += frame
		}
		payout := big.NewInt(units)
		if i > 0 {
			multiplier, err := fixedUnits(spin.Multiplier, 1)
			if err != nil {
				return 0, err
			}
			payout.Mul(payout, big.NewInt(max(1, multiplier)))
		}
		total.Add(total, payout)
	}
	total.Mul(total, big.NewInt(baseMinor))
	total.Add(total, big.NewInt(50))
	total.Quo(total, big.NewInt(100))
	if !total.IsInt64() || total.Int64() > 9_007_199_254_740_991 {
		return 0, errors.New("sandbox payout exceeds supported range")
	}
	return total.Int64(), nil
}
