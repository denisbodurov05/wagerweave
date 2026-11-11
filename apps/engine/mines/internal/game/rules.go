package game

import (
	"slices"

	"connectrpc.com/connect"
	"google.golang.org/protobuf/proto"
	pb "wagerweave/libs/contracts/generated/go/mines/v1"
	"wagerweave/libs/engine-common/postgres"
	"wagerweave/libs/engine-common/reveal"
	"wagerweave/libs/engine-common/rng"
	mines "wagerweave/libs/games/mines/math"
)

type Rules struct{}

func (Rules) Variant() pb.Variant     { return pb.Variant_VARIANT_CASINO }
func (Rules) ValidBet(bet int64) bool { return mines.ValidBet(bet) }
func (Rules) Profile(_ string, _ *pb.SpireRisk) (string, string, error) {
	return mines.Version, mines.Fingerprint(), nil
}
func payout(round *pb.Snapshot, safe uint32) int64 {
	return mines.Payout(round.BetMinor, round.MineCount, safe)
}

func (Rules) Open(id string, bet int64, count uint32, variant pb.Variant, risk *pb.SpireRisk) (*pb.State, error) {
	if variant != pb.Variant_VARIANT_CASINO {
		return nil, reveal.Problem(connect.CodeInvalidArgument, "request belongs to a different game")
	}
	if !postgres.ValidID(id) || !mines.ValidBet(bet) || count < 1 || count >= mines.Tiles ||
		risk != nil {
		return nil, reveal.Problem(connect.CodeInvalidArgument, "provide a round ID, a supported bet, and a valid mine count")
	}
	mask, err := mines.Draw(count, rng.Secure{})
	if err != nil {
		return nil, reveal.Problem(connect.CodeInternal, "could not draw a board")
	}
	state := &pb.State{
		MineMask: mask,
		Round: &pb.Snapshot{
			RoundId: id, Version: 1, BetMinor: bet, MineCount: count, Variant: variant, SpireRisk: risk,
			Status: pb.Status_STATUS_ACTIVE,
		},
	}
	state.Round.NextPayoutMinor = payout(state.Round, 1)
	return state, nil
}

func (Rules) Apply(state *pb.State, move *pb.MoveRequest) (*pb.State, error) {
	round := state.GetRound()
	if round.GetVariant() != (Rules{}).Variant() {
		return nil, reveal.Problem(connect.CodeInvalidArgument, "round belongs to a different game")
	}
	if round == nil || move.GetRoundId() != round.GetRoundId() || move.GetVersion() == 0 {
		return nil, reveal.Problem(connect.CodeInvalidArgument, "invalid round or move version")
	}
	if round.GetStatus() != pb.Status_STATUS_ACTIVE || move.GetVersion() != round.GetVersion() {
		return state, nil
	}

	next := proto.CloneOf(state)
	result := next.Round
	tileCount := uint32(mines.Tiles)

	switch action := move.GetAction().(type) {
	case *pb.MoveRequest_Tile:
		if action.Tile >= tileCount || slices.Contains(result.Picks, action.Tile) {
			return nil, reveal.Problem(connect.CodeInvalidArgument, "choose an unopened tile")
		}

		result.Picks = append(result.Picks, action.Tile)
		safe := uint32(len(result.Picks))
		last := uint32(mines.Tiles) - result.MineCount

		switch {
		case next.MineMask&(1<<action.Tile) != 0:
			result.Status = pb.Status_STATUS_BUST
			result.PayoutMinor = 0
		case safe == last:
			result.Status = pb.Status_STATUS_CASHED_OUT
			result.PayoutMinor = payout(result, safe)
		default:
			result.PayoutMinor = payout(result, safe)
			result.NextPayoutMinor = payout(result, safe+1)
		}
	case *pb.MoveRequest_CashOut:
		if !action.CashOut || len(result.Picks) == 0 {
			return nil, reveal.Problem(connect.CodeFailedPrecondition, "reveal a safe tile before cashing out")
		}
		result.Status = pb.Status_STATUS_CASHED_OUT
	default:
		return nil, reveal.Problem(connect.CodeInvalidArgument, "choose a tile or cash out")
	}
	result.Version++
	if result.Status != pb.Status_STATUS_ACTIVE {
		result.NextPayoutMinor = 0
		for tile := uint32(0); tile < tileCount; tile++ {
			if next.MineMask&(1<<tile) != 0 {
				result.MineTiles = append(result.MineTiles, tile)
			}
		}
	}
	return next, nil
}
