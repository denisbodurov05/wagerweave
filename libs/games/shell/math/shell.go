package shell

import (
	"crypto/sha256"
	_ "embed"
	"encoding/hex"
	"encoding/json"
	"errors"
	"slices"
)

//go:embed profile.json
var profileJSON []byte

type profile struct {
	Version                  string   `json:"version"`
	CupCount                 uint32   `json:"cupCount"`
	StakesMinor              []int64  `json:"stakesMinor"`
	HitMultipliersHundredths [2]int64 `json:"hitMultipliersHundredths"`
}

var release = loadProfile()

func loadProfile() profile {
	var data profile
	if err := json.Unmarshal(profileJSON, &data); err != nil {
		panic(err)
	}
	if data.CupCount != 3 || len(data.StakesMinor) == 0 || data.Version == "" {
		panic("invalid Shell math profile")
	}
	for _, stake := range data.StakesMinor {
		for mode, multiplier := range data.HitMultipliersHundredths {
			if stake <= 0 || (stake%100*multiplier)%100 != 0 || multiplier*int64(mode+1) != 96*int64(data.CupCount) {
				panic("Shell profile must have exact minor-unit payouts and 96% return in both modes")
			}
		}
	}
	return data
}

func MathVersion() string { return release.Version }

func MathFingerprint() string {
	digest := sha256.Sum256(profileJSON)
	return hex.EncodeToString(digest[:])
}

func ValidBet(bet int64) bool { return slices.Contains(release.StakesMinor, bet) }

func ValidBallCount(count uint32) bool { return count >= 1 && count <= 2 }

func ValidCup(cup uint32) bool { return cup < release.CupCount }

type Source interface{ Intn(int) (int, error) }

func Draw(count uint32, source Source) ([]uint32, error) {
	if !ValidBallCount(count) {
		return nil, errors.New("choose one or two balls")
	}
	index, err := source.Intn(int(release.CupCount))
	if err != nil {
		return nil, err
	}
	if index < 0 || index >= int(release.CupCount) {
		return nil, errors.New("Shell random cup is out of range")
	}
	selected := uint32(index)
	if count == 1 {
		return []uint32{selected}, nil
	}
	balls := make([]uint32, 0, count)
	for cup := range release.CupCount {
		if cup != selected {
			balls = append(balls, cup)
		}
	}
	return balls, nil
}

func ValidBalls(count uint32, balls []uint32) bool {
	if !ValidBallCount(count) || len(balls) != int(count) {
		return false
	}
	for i, cup := range balls {
		if !ValidCup(cup) || slices.Contains(balls[:i], cup) {
			return false
		}
	}
	return true
}

func HitPayout(bet int64, count uint32) (int64, error) {
	if !ValidBet(bet) || !ValidBallCount(count) {
		return 0, errors.New("invalid Shell wager")
	}
	return bet * release.HitMultipliersHundredths[count-1] / 100, nil
}

func Payout(bet int64, count uint32, balls []uint32, picked uint32) (int64, error) {
	payout, err := HitPayout(bet, count)
	if err != nil {
		return 0, err
	}
	if !ValidBalls(count, balls) || !ValidCup(picked) {
		return 0, errors.New("invalid Shell wager or cup selection")
	}
	if !slices.Contains(balls, picked) {
		return 0, nil
	}
	return payout, nil
}
