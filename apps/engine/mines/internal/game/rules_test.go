package game

import (
	"testing"

	pb "wagerweave/libs/contracts/generated/go/mines/v1"
)

func TestApplyKeepsHiddenTilesPrivateAndRejectsStaleMoves(t *testing.T) {
	start := &pb.State{
		MineMask: 1,
		Round: &pb.Snapshot{
			RoundId: "round", Version: 1, BetMinor: 200, MineCount: 1,
			Status: pb.Status_STATUS_ACTIVE,
		},
	}
	reveal := &pb.MoveRequest{RoundId: "round", Version: 1, Action: &pb.MoveRequest_Tile{Tile: 1}}
	active, err := (Rules{}).Apply(start, reveal)
	if err != nil || len(active.Round.Picks) != 1 || len(active.Round.MineTiles) != 0 {
		t.Fatalf("unexpected reveal: %v %v", active, err)
	}
	retry, err := (Rules{}).Apply(active, reveal)
	if err != nil || retry != active {
		t.Fatalf("retry changed the board: %v %v", retry, err)
	}
	cashOut := &pb.MoveRequest{RoundId: "round", Version: 2, Action: &pb.MoveRequest_CashOut{CashOut: true}}
	final, err := (Rules{}).Apply(active, cashOut)
	if err != nil || final.Round.Status != pb.Status_STATUS_CASHED_OUT || final.Round.PayoutMinor != 200 ||
		len(final.Round.MineTiles) != 1 || final.Round.MineTiles[0] != 0 {
		t.Fatalf("unexpected cash-out: %v %v", final, err)
	}
	hit := &pb.MoveRequest{RoundId: "round", Version: 2, Action: &pb.MoveRequest_Tile{Tile: 0}}
	bust, err := (Rules{}).Apply(active, hit)
	if err != nil || bust.Round.Status != pb.Status_STATUS_BUST || bust.Round.PayoutMinor != 0 {
		t.Fatalf("unexpected bust: %v %v", bust, err)
	}
}
