package tumble

type Mode int

const (
	Normal Mode = iota
	DoubleChance
	FeatureBuy
	freeSpin
)

func (m Mode) String() string {
	switch m {
	case Normal:
		return "normal"
	case DoubleChance:
		return "double_chance"
	case FeatureBuy:
		return "feature_buy"
	default:
		return "free_spin"
	}
}

type Source interface{ Intn(int) (int, error) }

type Tick struct {
	Grid        [Cols][Rows]int
	FrameWin    float64 // Base-bet units, before terminal multipliers.
	Explosions  [Cols][Rows]bool
	Multipliers []float64
}

type Spin struct {
	Timeline     []Tick
	Win          float64
	Scatters     int
	ScatterWin   float64
	Multiplier   float64
	AwardedSpins int
}

type Round struct {
	Base           Spin
	Bonus          []Spin
	BetCharged     float64
	TotalWin       float64
	NaturalTrigger bool
}
