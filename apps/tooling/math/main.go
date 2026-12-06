package main

import (
	"context"
	"encoding/json"
	"flag"
	"fmt"
	"io"
	"math"
	"os"
	"os/signal"
	"syscall"

	"wagerweave/libs/engine-common/rng"
	tumble "wagerweave/libs/games/tumble/math"
)

type Report struct {
	Mode        string      `json:"mode"`
	Rounds      int         `json:"rounds"`
	Seed        int64       `json:"seed"`
	Wagered     float64     `json:"wagered"`
	Returned    float64     `json:"returned"`
	RTP         float64     `json:"rtpPercent"`
	StdDev      *float64    `json:"standardDeviationPerChargedWager,omitempty"`
	CI95        *[2]float64 `json:"rtp95ConfidenceInterval,omitempty"`
	HitRate     float64     `json:"hitRatePercent"`
	FeatureRate float64     `json:"featureRatePercent"`
	MaxReturn   float64     `json:"maxObservedReturnPerChargedWager"`
	Version     string      `json:"mathVersion"`
	Fingerprint string      `json:"mathFingerprint"`
}

func evaluate(ctx context.Context, engine *tumble.Engine, cfg tumble.Config, mode tumble.Mode, n int, seed int64) (Report, error) {
	report := Report{Mode: mode.String(), Seed: seed, Version: cfg.Meta.Version, Fingerprint: cfg.Fingerprint()}
	source := rng.NewSeeded(seed)
	var mean, m2 float64
	hits, features := 0, 0
	for i := 1; i <= n; i++ {
		round, err := engine.PlayRound(ctx, mode, 1, source)
		if err != nil {
			return Report{}, err
		}
		x := round.TotalWin / round.BetCharged
		delta := x - mean
		mean += delta / float64(i)
		m2 += delta * (x - mean)
		report.Wagered += round.BetCharged
		report.Returned += round.TotalWin
		if round.TotalWin > 0 {
			hits++
		}
		if len(round.Bonus) > 0 {
			features++
		}
		report.MaxReturn = math.Max(report.MaxReturn, x)
	}
	report.Rounds = n
	report.RTP = 100 * report.Returned / report.Wagered
	if n > 1 {
		stdDev := math.Sqrt(m2 / float64(n-1))
		margin := 1.96 * stdDev / math.Sqrt(float64(n)) * 100
		report.StdDev = &stdDev
		report.CI95 = &[2]float64{report.RTP - margin, report.RTP + margin}
	}
	report.HitRate = 100 * float64(hits) / float64(n)
	report.FeatureRate = 100 * float64(features) / float64(n)
	return report, nil
}

func run(ctx context.Context, args []string, out io.Writer) error {
	flags := flag.NewFlagSet("math", flag.ContinueOnError)
	iterations := flags.Int("iters", 100_000, "paid rounds per mode")
	seed := flags.Int64("seed", 123, "deterministic simulation seed")
	mode := flags.String("mode", "all", "normal, double_chance, feature_buy, or all")
	profile := flags.String("profile", "", "optional path to a validated frozen math profile")
	if err := flags.Parse(args); err != nil {
		return err
	}
	if flags.NArg() != 0 || *iterations <= 0 {
		return fmt.Errorf("positive -iters and no positional arguments required")
	}
	cfg, err := tumble.DefaultConfig()
	if *profile != "" {
		data, readErr := os.ReadFile(*profile)
		if readErr != nil {
			return readErr
		}
		cfg, err = tumble.ParseConfig(data)
	}
	if err != nil {
		return err
	}
	engine, err := tumble.New(cfg)
	if err != nil {
		return err
	}
	modes := []tumble.Mode{tumble.Normal, tumble.DoubleChance, tumble.FeatureBuy}
	if *mode != "all" {
		found := false
		for _, m := range modes {
			if m.String() == *mode {
				modes = []tumble.Mode{m}
				found = true
				break
			}
		}
		if !found {
			return fmt.Errorf("unknown mode %q", *mode)
		}
	}
	for _, m := range modes {
		report, err := evaluate(ctx, engine, cfg, m, *iterations, *seed)
		if err != nil {
			return err
		}
		if err := json.NewEncoder(out).Encode(report); err != nil {
			return err
		}
	}
	return nil
}

func main() {
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	if err := run(ctx, os.Args[1:], os.Stdout); err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
}
