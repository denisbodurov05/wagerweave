package service

import (
	pb "wagerweave/libs/contracts/generated/go/tumble/v1"
	tumble "wagerweave/libs/games/tumble/math"
)

func response(round tumble.Round, bet float64) *pb.SpinResponse {
	baseWin := round.Base.Win * bet
	out := &pb.SpinResponse{
		BaseBet: bet, TotalWin: round.TotalWin, BetCharged: round.BetCharged,
		Breakdown:    &pb.WinBreakdown{BaseWin: baseWin, BonusWin: round.TotalWin - baseWin},
		BaseTimeline: ticks(round.Base.Timeline, bet), ScatterWin: round.Base.ScatterWin * bet,
		TerminalMultSum: round.Base.Multiplier, TerminalScatters: uint32(round.Base.Scatters),
		Bonus: &pb.BonusResult{Triggered: len(round.Bonus) > 0, NaturalTrigger: round.NaturalTrigger, ScattersHit: uint32(round.Base.Scatters), AwardedSpins: uint32(round.Base.AwardedSpins)},
	}
	for _, spin := range round.Bonus {
		out.Bonus.Rounds = append(out.Bonus.Rounds, &pb.FreeSpinRound{Timeline: ticks(spin.Timeline, bet), TotalWin: spin.Win * bet, ScatterWin: spin.ScatterWin * bet, TerminalMultSum: spin.Multiplier, AwardedSpins: uint32(spin.AwardedSpins)})
	}
	return out
}

func ticks(timeline []tumble.Tick, bet float64) []*pb.TumbleTick {
	out := make([]*pb.TumbleTick, len(timeline))
	for i, tick := range timeline {
		t := &pb.TumbleTick{FrameWin: tick.FrameWin * bet, BombValues: tick.Multipliers, Grid: &pb.Grid{}}
		for c := range tumble.Cols {
			col := &pb.Column{}
			for r := range tumble.Rows {
				col.Symbols = append(col.Symbols, int32(tick.Grid[c][r]))
				if tick.Explosions[c][r] {
					t.Explosions = append(t.Explosions, &pb.CellCoord{Col: int32(c), Row: int32(r)})
				}
			}
			t.Grid.Columns = append(t.Grid.Columns, col)
		}
		out[i] = t
	}
	return out
}
