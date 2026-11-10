package tumble

import (
	"crypto/sha256"
	_ "embed"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"math"
)

//go:embed profiles/tumble_96.json
var defaultProfile []byte

const (
	Cols        = 6
	Rows        = 5
	MaxSymbolID = 23
)

type Config struct {
	Meta struct {
		Version        string `json:"version"`
		Created        string `json:"created_at"`
		LegacyChecksum string `json:"config_checksum"`
	} `json:"_meta"`
	Profile   string  `json:"profile"`
	RTPTarget float64 `json:"rtp_target"`
	Grid      struct {
		Cols       int `json:"cols"`
		Rows       int `json:"rows"`
		MinCluster int `json:"min_cluster_size"`
	} `json:"grid"`
	Paytable [][3]float64 `json:"paytable"`
	Symbols  struct {
		Standard    []Weight     `json:"standard"`
		Scatter     Weight       `json:"scatter"`
		Multipliers []Multiplier `json:"multipliers"`
	} `json:"symbols"`
	FreeSpins struct {
		StartCount    int     `json:"start_count"`
		RetriggerAdds int     `json:"retrigger_adds"`
		Entry         int     `json:"scatters_for_entry"`
		Retrigger     int     `json:"scatters_for_retrigger"`
		MeterStart    float64 `json:"meter_start"`
	} `json:"free_spins"`
	DoubleChanceCost float64 `json:"double_chance_cost"`
	FeatureCost      float64 `json:"feature_buy_cost"`
}

type Weight struct {
	ID   int `json:"id"`
	Base int `json:"base_weight"`
	Ante int `json:"ante_weight"`
	Free int `json:"free_spin_weight"`
}

type Multiplier struct {
	ID    int     `json:"id"`
	Value float64 `json:"value"`
	Free  int     `json:"free_spin_weight"`
}

func DefaultConfig() (Config, error) { return ParseConfig(defaultProfile) }

func ParseConfig(data []byte) (Config, error) {
	var cfg Config
	if err := json.Unmarshal(data, &cfg); err != nil {
		return cfg, fmt.Errorf("parse math profile: %w", err)
	}
	return cfg, cfg.Validate()
}

func (c Config) Validate() error {
	if c.Meta.Version == "" || c.RTPTarget <= 0 || c.RTPTarget > 100 || !finite(c.RTPTarget) {
		return fmt.Errorf("invalid profile metadata")
	}
	// This rules version is fixed-format; accepting arbitrary sizes changes its math.
	if c.Grid.Cols != Cols || c.Grid.Rows != Rows || c.Grid.MinCluster != 8 {
		return fmt.Errorf("tumble v1 requires a 6x5 grid and an 8-symbol minimum")
	}
	if len(c.Paytable) != 9 || len(c.Symbols.Standard) != 9 || c.Symbols.Scatter.ID != 10 {
		return fmt.Errorf("expected standard IDs 1..9 and scatter ID 10")
	}
	var totals [3]int
	for i, s := range append(append([]Weight(nil), c.Symbols.Standard...), c.Symbols.Scatter) {
		if s.ID != i+1 {
			return fmt.Errorf("symbol IDs must be ordered and unique")
		}
		for m, w := range []int{s.Base, s.Ante, s.Free} {
			if w < 0 || w > 10_000_000 {
				return fmt.Errorf("invalid weight for symbol %d", s.ID)
			}
			totals[m] += w
		}
	}
	for i, m := range c.Symbols.Multipliers {
		if m.ID != 11+i || m.ID > MaxSymbolID || m.Value < 1 || m.Value > 100_000 || !finite(m.Value) || m.Free < 0 || m.Free > 10_000_000 {
			return fmt.Errorf("invalid multiplier %d", m.ID)
		}
		totals[2] += m.Free
	}
	for _, t := range totals {
		if t <= 0 {
			return fmt.Errorf("each mode needs positive total weight")
		}
	}
	for _, row := range c.Paytable {
		for _, p := range row {
			if p <= 0 || !finite(p) {
				return fmt.Errorf("payouts must be finite and positive")
			}
		}
		if row[0] < row[1] || row[1] < row[2] {
			return fmt.Errorf("payout tiers must be descending")
		}
	}
	f := c.FreeSpins
	if f.StartCount != 10 || f.RetriggerAdds != 5 || f.Entry != 4 || f.Retrigger != 3 || f.MeterStart != 1 {
		return fmt.Errorf("unsupported tumble v1 feature rules")
	}
	if c.DoubleChanceCost != 1.25 || c.FeatureCost != 100 {
		return fmt.Errorf("unsupported tumble v1 wager multipliers")
	}
	return nil
}

// Fingerprint covers the entire normalized profile, not just symbol weights.
func (c Config) Fingerprint() string {
	data, _ := json.Marshal(c)
	h := sha256.Sum256(data)
	return hex.EncodeToString(h[:])
}

func finite(n float64) bool { return !math.IsNaN(n) && !math.IsInf(n, 0) }
