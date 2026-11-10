package plinko

import (
	"crypto/sha256"
	"encoding/binary"
	"encoding/hex"
	"fmt"
)

type Risk uint32

const (
	Low Risk = iota + 1
	Medium
	High
)

const (
	MinRows         = 8
	MaxRows         = 16
	Rows            = 12
	Version         = "plinko-96-v3"
	WholeBetVersion = "plinko-96-v2"
	LegacyVersion   = "plinko-96-v1"
)

// Multipliers are hundredths of the per-ball stake, ordered from left to right.
func Multipliers(rows int, risk Risk) []uint32 {
	if rows < MinRows || rows > MaxRows || risk < Low || risk > High {
		return nil
	}
	half := halfTables[rows-MinRows][risk-Low]
	table := make([]uint32, rows+1)
	for i, multiplier := range half {
		table[i], table[rows-i] = multiplier, multiplier
	}
	return table
}

var fingerprint = releaseFingerprint(Version)
var wholeBetFingerprint = releaseFingerprint(WholeBetVersion)
var legacyFingerprint = hash(appendTable([]byte(LegacyVersion), Rows, Medium))

func Fingerprint() string       { return fingerprint }
func LegacyFingerprint() string { return legacyFingerprint }

func WholeBetFingerprint() string { return wholeBetFingerprint }

func releaseFingerprint(version string) string {
	profile := []byte(version)
	for rows := MinRows; rows <= MaxRows; rows++ {
		for risk := Low; risk <= High; risk++ {
			profile = binary.BigEndian.AppendUint32(profile, uint32(risk))
			profile = appendTable(profile, rows, risk)
		}
	}
	return hash(profile)
}

func appendTable(profile []byte, rows int, risk Risk) []byte {
	profile = binary.BigEndian.AppendUint32(profile, uint32(rows))
	for _, multiplier := range Multipliers(rows, risk) {
		profile = binary.BigEndian.AppendUint32(profile, multiplier)
	}
	return profile
}

func hash(profile []byte) string {
	digest := sha256.Sum256(profile)
	return hex.EncodeToString(digest[:])
}

type Source interface{ Intn(int) (int, error) }

type Drop struct {
	RightSteps []bool
	Bucket     int
	Payout     int64
}

func ValidBet(bet int64) bool {
	return bet >= 100 && bet <= 1000 && bet%10 == 0
}

func ValidWholeBet(bet int64) bool {
	return bet == 100 || bet == 200 || bet == 500 || bet == 1000
}

func ValidBallCount(count uint32) bool {
	return count == 1 || count == 2 || count == 5 || count == 10
}

// Play draws one fair, independent direction per peg for each ball.
func Play(bet int64, rows int, risk Risk, count uint32, source Source) ([]Drop, error) {
	multipliers := Multipliers(rows, risk)
	if !ValidBet(bet) || multipliers == nil || !ValidBallCount(count) || source == nil {
		return nil, fmt.Errorf("invalid Plinko options, stake or source")
	}
	drops := make([]Drop, count)
	for i := range drops {
		drop := &drops[i]
		drop.RightSteps = make([]bool, rows)
		for row := range drop.RightSteps {
			step, err := source.Intn(2)
			if err != nil {
				return nil, fmt.Errorf("draw peg direction: %w", err)
			}
			if step != 0 && step != 1 {
				return nil, fmt.Errorf("invalid peg direction")
			}
			drop.RightSteps[row] = step == 1
			drop.Bucket += step
		}
		tenths := (bet / 10) * int64(multipliers[drop.Bucket])
		drop.Payout = tenths / 10
		// Round independently to the wallet's cent precision without changing expected payout.
		if remainder := tenths % 10; remainder != 0 {
			draw, err := source.Intn(10)
			if err != nil {
				return nil, fmt.Errorf("draw payout rounding: %w", err)
			}
			if draw < 0 || draw >= 10 {
				return nil, fmt.Errorf("invalid payout rounding draw")
			}
			if int64(draw) < remainder {
				drop.Payout++
			}
		}
	}
	return drops, nil
}
