package wheel

import (
	"errors"
	"maps"
	"testing"
)

type fixedSector int

func (sector fixedSector) Intn(int) (int, error) { return int(sector), nil }

func TestPaytableHasExactNinetySixPercentReturnAtEveryStake(t *testing.T) {
	for _, release := range []Release{legacy, starWheelV2, CurrentRelease()} {
		t.Run(release.Version, func(t *testing.T) {
			if len(release.multipliers) != 25 {
				t.Fatalf("Got %d sectors, want 25", len(release.multipliers))
			}
			for _, bet := range StakesMinor() {
				var payoutSum int64
				for i, multiplier := range release.multipliers {
					outcome, err := release.Spin(bet, fixedSector(i))
					if err != nil {
						t.Fatal(err)
					}
					if outcome.SectorIndex != i || outcome.PayoutMinor*release.divisor != bet*int64(multiplier) {
						t.Fatalf("Spin at stake %d on sector %d returned %+v", bet, i, outcome)
					}
					payoutSum += outcome.PayoutMinor
				}
				if payoutSum != 24*bet {
					t.Fatalf("Stake %d paid %d across all sectors, want %d", bet, payoutSum, 24*bet)
				}
			}
		})
	}
}

func TestStarWheelPayoutDistribution(t *testing.T) {
	whole, sectors := CurrentRelease().Multipliers()
	counts := map[uint32]int{}
	for _, multiplier := range sectors {
		counts[multiplier]++
	}
	want := map[uint32]int{0: 6, 20: 5, 30: 1, 50: 5, 70: 1, 100: 3, 150: 1, 200: 1, 300: 1, 1000: 1}
	if len(whole) != 0 || !maps.Equal(counts, want) {
		t.Fatalf("Unexpected Star Wheel multipliers: %v", counts)
	}
}

func TestSavedFingerprintsStillSelectOriginalPaytables(t *testing.T) {
	const stored = "e54214b1b590a3cf8d3173b455119208c555d6fd405ec2bfaad713886f54fc24"
	release, found := FindRelease(stored)
	whole, hundredths := release.Multipliers()
	if !found || release.Version != "wheel-96-v1" || len(whole) != 25 || whole[5] != 10 || len(hundredths) != 0 {
		t.Fatalf("Saved fingerprint returned %+v", release)
	}
	const storedV2 = "94ba4bd7667bac94d84ae1567c8f052ab2791fb6d64186fc578cc9fc7b565ed4"
	release, found = FindRelease(storedV2)
	whole, hundredths = release.Multipliers()
	if !found || release.Version != "star-wheel-96-v2" || len(whole) != 0 || len(hundredths) != 25 ||
		hundredths[8] != 50 || hundredths[18] != 50 {
		t.Fatalf("Saved Star Wheel fingerprint returned %+v", release)
	}
	current, found := FindRelease("")
	if !found || current.Fingerprint != CurrentRelease().Fingerprint {
		t.Fatal("New wagers must use the current release")
	}
	if _, found := FindRelease("unknown"); found {
		t.Fatal("An unknown fingerprint matched a release")
	}
}

func TestFractionalSectorPaysWholeCents(t *testing.T) {
	release := CurrentRelease()
	for _, tc := range []struct {
		index       int
		payoutMinor int64
	}{{0, 10}, {2, 4}, {8, 14}, {13, 30}, {18, 6}} {
		outcome, err := release.Spin(20, fixedSector(tc.index))
		if err != nil || outcome.PayoutMinor != tc.payoutMinor {
			t.Fatalf("Sector %d returned %+v with error %v, want %d cents", tc.index, outcome, err, tc.payoutMinor)
		}
	}
}

func TestSpinRejectsUnsupportedStakesAndInvalidSectors(t *testing.T) {
	release := CurrentRelease()
	if _, err := release.Spin(21, fixedSector(0)); !errors.Is(err, ErrStake) {
		t.Fatalf("Unsupported stake returned %v, want %v", err, ErrStake)
	}
	for _, index := range []int{-1, 25} {
		if _, err := release.Spin(100, fixedSector(index)); err == nil {
			t.Fatalf("Spin accepted an out-of-range sector %d", index)
		}
	}
}
