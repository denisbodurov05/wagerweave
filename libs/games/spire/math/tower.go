// Package spire owns the rules and payouts for the eight-floor tower.
package spire

import (
	"crypto/sha256"
	"encoding/hex"
	"errors"
)

const (
	Rows          = 8
	Columns       = 3 // Column count for rounds opened before risk modes were introduced.
	Tiles         = Rows * Columns
	Version       = "spire-risk-v2"
	LegacyVersion = "spire-3x8-v1"
)

var fingerprint = sha256.Sum256([]byte(Version + ":8-rows:low=4/3:medium=3/2:high=2/1:legacy=3/1-or-2:96/100:floor-cent:top-cashout"))
var legacyFingerprint = sha256.Sum256([]byte(LegacyVersion + ":independent-rows:1-or-2-mines:96/100:floor-cent:top-cashout"))

func Fingerprint() string       { return hex.EncodeToString(fingerprint[:]) }
func LegacyFingerprint() string { return hex.EncodeToString(legacyFingerprint[:]) }

type Source interface{ Intn(int) (int, error) }

func ValidBet(bet int64) bool { return bet >= 100 && bet <= 1000 && bet%10 == 0 }

type Risk uint32

const (
	Legacy Risk = iota
	Low
	Medium
	High
)

type Board struct {
	Columns uint32
	Safe    uint32
}

func Layout(mineCount uint32, risk Risk) (Board, error) {
	if risk == Legacy && (mineCount == 1 || mineCount == 2) {
		return Board{Columns, Columns - mineCount}, nil
	}
	if mineCount == 1 {
		switch risk {
		case Low:
			return Board{4, 3}, nil
		case Medium:
			return Board{3, 2}, nil
		case High:
			return Board{2, 1}, nil
		}
	}
	return Board{}, errors.New("choose a supported Spire risk")
}

func Draw(mineCount uint32, risk Risk, source Source) (uint32, error) {
	board, err := Layout(mineCount, risk)
	if err != nil {
		return 0, err
	}
	var mask uint32
	for row := uint32(0); row < Rows; row++ {
		column, err := source.Intn(int(board.Columns))
		if err != nil {
			return 0, err
		}
		rowMask := uint32(1) << uint32(column)
		if mineCount == 2 {
			rowMask ^= (1 << board.Columns) - 1
		}
		mask |= rowMask << (row * board.Columns)
	}
	return mask, nil
}

// Payout discounts the fair return once by 4%, then rounds down to cents.
// Surviving k independent floors has probability (safe/columns)^k.
func Payout(bet int64, mineCount, cleared uint32, risk Risk) int64 {
	board, err := Layout(mineCount, risk)
	if err != nil || !ValidBet(bet) || cleared < 1 || cleared > Rows {
		return 0
	}
	numerator, denominator := bet*96, int64(100)
	for floor := uint32(0); floor < cleared; floor++ {
		numerator *= int64(board.Columns)
		denominator *= int64(board.Safe)
	}
	return numerator / denominator
}
