package plinko_test

import (
	"math/bits"
	"testing"

	plinko "wagerweave/libs/games/plinko/math"
)

type paths struct {
	masks []uint32
	rows  int
	draws int
}

func (p *paths) Intn(int) (int, error) {
	ball, row := p.draws/p.rows, p.draws%p.rows
	p.draws++
	return int((p.masks[ball] >> row) & 1), nil
}

func TestAllPathsAndExactRTP(t *testing.T) {
	for rows := plinko.MinRows; rows <= plinko.MaxRows; rows++ {
		var lastVariance int64
		for risk := plinko.Low; risk <= plinko.High; risk++ {
			table := plinko.Multipliers(rows, risk)
			if len(table) != rows+1 {
				t.Fatalf("%d lines, risk %d: incorrect table size", rows, risk)
			}
			for i, multiplier := range table {
				if multiplier != table[rows-i] || multiplier == 0 || (i > 0 && i <= rows/2 && multiplier > table[i-1]) {
					t.Fatalf("%d lines, risk %d: invalid multiplier at bucket %d", rows, risk, i)
				}
			}
			var payout, variance int64
			source := paths{masks: make([]uint32, 1), rows: rows}
			for mask := range 1 << rows {
				source.draws, source.masks[0] = 0, uint32(mask)
				drops, err := plinko.Play(100, rows, risk, 1, &source)
				if err != nil {
					t.Fatal(err)
				}
				drop := drops[0]
				if drop.Bucket != bits.OnesCount(uint(mask)) || drop.Payout != int64(table[drop.Bucket]) {
					t.Fatalf("%d lines, risk %d: incorrect result for path %d", rows, risk, mask)
				}
				for row, right := range drop.RightSteps {
					if right != (mask&(1<<row) != 0) {
						t.Fatalf("path %d changed direction at row %d", mask, row)
					}
				}
				payout += drop.Payout
				variance += (drop.Payout - 96) * (drop.Payout - 96)
			}
			if payout != 96*(1<<rows) {
				t.Fatalf("%d lines, risk %d: payout sum %d does not give 96%% RTP", rows, risk, payout)
			}
			if variance <= lastVariance {
				t.Fatalf("%d lines, risk %d: variance did not increase", rows, risk)
			}
			lastVariance = variance
		}
	}
}

func TestBatchUsesSeparatePathsAndPerBallStake(t *testing.T) {
	const rows = 16
	table := plinko.Multipliers(rows, plinko.High)
	for _, bet := range []int64{100, 200, 500, 1000} {
		for _, count := range []uint32{1, 2, 5, 10} {
			source := paths{rows: rows, masks: make([]uint32, count)}
			for i := range source.masks {
				source.masks[i] = (1 << i) - 1
			}
			drops, err := plinko.Play(bet, rows, plinko.High, count, &source)
			if err != nil {
				t.Fatal(err)
			}
			if len(drops) != int(count) || source.draws != rows*int(count) {
				t.Fatal("batch did not draw the requested number of independent paths")
			}
			for i, drop := range drops {
				if drop.Bucket != i || drop.Payout != bet/100*int64(table[i]) {
					t.Fatalf("ball %d has wrong bucket or payout: %+v", i, drop)
				}
			}
		}
	}
	if _, err := plinko.Play(100, rows, plinko.High, 3, &paths{}); err == nil {
		t.Fatal("unsupported ball count accepted")
	}
}

func TestLegacyFingerprint(t *testing.T) {
	const recorded = "984bebde11ae0f2969ef05e1cc95f6f8fee36e4800d17daaca8cb69238a43359"
	if got := plinko.LegacyFingerprint(); got != recorded {
		t.Fatalf("the legacy Plinko math release changed: %s", got)
	}
}

type roundingPath struct {
	rows, rights, index, draw int
}

func (p *roundingPath) Intn(n int) (int, error) {
	if n == 10 && p.index == p.rows {
		p.index++
		return p.draw, nil
	}
	if n != 2 || p.index >= p.rows {
		panic("unexpected RNG call")
	}
	p.index++
	if p.index <= p.rights {
		return 1, nil
	}
	return 0, nil
}

func TestFractionalStakePreservesExactRTP(t *testing.T) {
	for bet := int64(100); bet <= 1000; bet += 10 {
		for rows := plinko.MinRows; rows <= plinko.MaxRows; rows++ {
			for risk := plinko.Low; risk <= plinko.High; risk++ {
				var total, pathsAtBucket int64 = 0, 1
				for bucket, multiplier := range plinko.Multipliers(rows, risk) {
					var centsSum int64
					tenths := (bet / 10) * int64(multiplier)
					for draw := range 10 {
						source := roundingPath{rows: rows, rights: bucket, draw: draw}
						drops, err := plinko.Play(bet, rows, risk, 1, &source)
						if err != nil {
							t.Fatal(err)
						}
						drop := drops[0]
						if drop.Bucket != bucket || drop.Payout < tenths/10 || drop.Payout > (tenths+9)/10 {
							t.Fatalf("unexpected rounded result for %d lines, risk %d, bet %d, bucket %d", rows, risk, bet, bucket)
						}
						centsSum += drop.Payout
					}
					if centsSum != tenths {
						t.Fatalf("biased rounding for %d lines, risk %d, bet %d, bucket %d", rows, risk, bet, bucket)
					}
					total += centsSum * pathsAtBucket
					pathsAtBucket = pathsAtBucket * int64(rows-bucket) / int64(bucket+1)
				}
				if total*100 != 96*bet*10*(1<<rows) {
					t.Fatalf("incorrect RTP for %d lines, risk %d, bet %d", rows, risk, bet)
				}
			}
		}
	}
	for _, bet := range []int64{90, 101, 205, 1010} {
		if plinko.ValidBet(bet) {
			t.Fatalf("accepted off-step or out-of-range bet %d", bet)
		}
	}
}
