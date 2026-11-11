// Package mines owns the 25-tile Casino Mines rules and payouts.
package mines

import (
	"crypto/sha256"
	"encoding/hex"
	"errors"
)

const (
	Tiles   = 25
	Version = "mines-25-v1"
)

var fingerprint = sha256.Sum256([]byte(Version + ":25:96/100:floor-cent:all-safe-cashout"))

func Fingerprint() string { return hex.EncodeToString(fingerprint[:]) }

type Source interface {
	Intn(int) (int, error)
}

func ValidBet(bet int64) bool { return bet >= 100 && bet <= 1000 && bet%10 == 0 }

func Draw(mineCount uint32, source Source) (uint32, error) {
	if mineCount < 1 || mineCount >= Tiles {
		return 0, errors.New("choose between 1 and 24 mines")
	}
	var tiles [Tiles]uint32
	for index := range tiles {
		tiles[index] = uint32(index)
	}
	var mask uint32
	for index := 0; index < int(mineCount); index++ {
		offset, err := source.Intn(Tiles - index)
		if err != nil {
			return 0, err
		}
		selected := index + offset
		tiles[index], tiles[selected] = tiles[selected], tiles[index]
		mask |= 1 << tiles[index]
	}
	return mask, nil
}

// Payout is 96% of the fair payout, rounded down to a whole cent.
// The chance of k safe picks is C(25-mines,k) / C(25,k).
func Payout(bet int64, mineCount, safe uint32) int64 {
	if !ValidBet(bet) || mineCount < 1 || mineCount >= Tiles || safe == 0 || safe > Tiles-mineCount {
		return 0
	}
	return bet * 96 * choose(Tiles, safe) / (100 * choose(Tiles-mineCount, safe))
}

func choose(n, k uint32) int64 {
	result := int64(1)
	for i := uint32(1); i <= k; i++ {
		result = result * int64(n-k+i) / int64(i)
	}
	return result
}
