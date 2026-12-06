package wheel

import (
	"crypto/sha256"
	"encoding/binary"
	"encoding/hex"
	"errors"
	"slices"
)

var stakesMinor = [...]int64{20, 50, 100, 200, 500, 1000}

var legacy = newRelease("wheel-96-v1", 1, []uint32{
	0, 1, 0, 3, 0, 10, 1, 0, 0, 3, 0, 1, 0, 0, 0, 0, 1, 0, 0, 3, 0, 1, 0, 0, 0,
})

var starWheelV2 = newRelease("star-wheel-96-v2", 100, []uint32{
	50, 0, 20, 100, 50,
	300, 20, 0, 50, 100,
	20, 50, 0, 150, 50,
	20, 0, 1000, 50, 0,
	100, 20, 200, 50, 0,
})

var starWheel = newRelease("star-wheel-96-v3", 100, []uint32{
	50, 0, 20, 100, 50,
	300, 20, 0, 70, 100,
	20, 50, 0, 150, 50,
	20, 0, 1000, 30, 0,
	100, 20, 200, 50, 0,
})

var ErrStake = errors.New("unsupported Wheel stake")

type Release struct {
	Version     string
	Fingerprint string
	multipliers []uint32
	divisor     int64
}

func newRelease(version string, divisor int64, multipliers []uint32) Release {
	profile := []byte(version)
	for _, multiplier := range multipliers {
		profile = binary.BigEndian.AppendUint32(profile, multiplier)
	}
	for _, stake := range stakesMinor {
		profile = binary.BigEndian.AppendUint64(profile, uint64(stake))
	}
	sum := sha256.Sum256(profile)
	return Release{version, hex.EncodeToString(sum[:]), multipliers, divisor}
}

func CurrentRelease() Release { return starWheel }

func FindRelease(fingerprint string) (Release, bool) {
	switch fingerprint {
	case "", starWheel.Fingerprint:
		return starWheel, true
	case starWheelV2.Fingerprint:
		return starWheelV2, true
	case legacy.Fingerprint:
		return legacy, true
	default:
		return Release{}, false
	}
}

func (r Release) Multipliers() (whole, hundredths []uint32) {
	if r.divisor == 1 {
		return slices.Clone(r.multipliers), nil
	}
	return nil, slices.Clone(r.multipliers)
}

func StakesMinor() []int64 { return slices.Clone(stakesMinor[:]) }

func ValidBet(bet int64) bool { return slices.Contains(stakesMinor[:], bet) }

type Source interface{ Intn(int) (int, error) }

type Outcome struct {
	SectorIndex int
	PayoutMinor int64
}

func (r Release) Spin(bet int64, source Source) (Outcome, error) {
	if !ValidBet(bet) {
		return Outcome{}, ErrStake
	}
	index, err := source.Intn(len(r.multipliers))
	if err != nil {
		return Outcome{}, err
	}
	if index < 0 || index >= len(r.multipliers) {
		return Outcome{}, errors.New("Wheel random sector is out of range")
	}
	numerator := bet * int64(r.multipliers[index])
	if numerator%r.divisor != 0 {
		return Outcome{}, errors.New("Wheel payout must be an exact minor-unit amount")
	}
	return Outcome{SectorIndex: index, PayoutMinor: numerator / r.divisor}, nil
}
