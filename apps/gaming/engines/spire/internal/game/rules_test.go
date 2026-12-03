package game

import (
	"testing"

	pb "wagerweave/libs/contracts/generated/go/mines/v1"
)

func TestSpireClimbsInOrderAndPaysOutAtTheTop(t *testing.T) {
	var mask uint32
	for row := uint32(0); row < 8; row++ {
		mask |= 1 << (row * 3)
	}
	state := &pb.State{MineMask: mask, Round: &pb.Snapshot{
		RoundId: "spire", Version: 1, BetMinor: 100, MineCount: 1,
		Variant: pb.Variant_VARIANT_SPIRE, Status: pb.Status_STATUS_ACTIVE,
	}}
	move := func(tile uint32) (*pb.State, error) {
		return (Rules{}).Apply(state, &pb.MoveRequest{RoundId: "spire", Version: state.Round.Version,
			Action: &pb.MoveRequest_Tile{Tile: tile}})
	}
	if _, err := move(4); err == nil {
		t.Fatal("skipped the first floor")
	}
	for row := uint32(0); row < 8; row++ {
		previous := state
		next, err := move(row*3 + 1)
		if err != nil || len(previous.Round.Picks) != int(row) {
			t.Fatalf("move mutated its input or failed: %v", err)
		}
		state = next
		if row < 7 && (state.Round.Status != pb.Status_STATUS_ACTIVE || len(state.Round.MineTiles) != 0) {
			t.Fatal("active floor leaked mines or ended early")
		}
	}
	if state.Round.Status != pb.Status_STATUS_CASHED_OUT || state.Round.PayoutMinor != 2460 || len(state.Round.MineTiles) != 8 {
		t.Fatalf("incorrect top-floor payout: %v", state.Round)
	}
	final, err := move(0)
	if err != nil || final != state {
		t.Fatal("terminal move changed a completed climb")
	}
}

func TestSpireRisksKeepTheirLayoutAndRevealTheLastTile(t *testing.T) {
	for _, mode := range []struct {
		risk    pb.SpireRisk
		columns uint32
		payout  int64
	}{
		{pb.SpireRisk_SPIRE_RISK_LOW, 4, 958},
		{pb.SpireRisk_SPIRE_RISK_MEDIUM, 3, 2460},
		{pb.SpireRisk_SPIRE_RISK_HIGH, 2, 24576},
	} {
		var mask uint32
		for row := uint32(0); row < 8; row++ {
			mask |= 1 << (row*mode.columns + mode.columns - 1)
		}
		state := &pb.State{MineMask: mask, Round: &pb.Snapshot{
			RoundId: "risk", Version: 1, BetMinor: 100, MineCount: 1,
			Variant: pb.Variant_VARIANT_SPIRE, SpireRisk: &mode.risk, Status: pb.Status_STATUS_ACTIVE,
		}}
		for row := uint32(0); row < 8; row++ {
			move := &pb.MoveRequest{RoundId: "risk", Version: state.Round.Version, Action: &pb.MoveRequest_Tile{Tile: row * mode.columns}}
			next, err := (Rules{}).Apply(state, move)
			if err != nil {
				t.Fatal(err)
			}
			retry, err := (Rules{}).Apply(next, move)
			if err != nil || retry != next {
				t.Fatal("a retry changed the climb")
			}
			state = next
		}
		if state.Round.PayoutMinor != mode.payout || state.Round.Status != pb.Status_STATUS_CASHED_OUT ||
			len(state.Round.MineTiles) != 8 || state.Round.MineTiles[7] != 8*mode.columns-1 {
			t.Fatalf("incorrect risk payout or final mine list: %v", state.Round)
		}
	}
}
