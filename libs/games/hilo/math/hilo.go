package hilo

import (
	pb "wagerweave/libs/contracts/generated/go/cards/v1"
	"wagerweave/libs/engine-common/cards"
)

const hiloMaxStreak = 5

func Rules() cards.Rules {
	return cards.Rules{
		Game:        pb.Game_GAME_HILO,
		Version:     "hilo-five-pick-v1",
		Description: "independent deck per draw; ace low; ties lose; 99% target return per guess before rounding; five picks",
		Deal: func(state *pb.State, random cards.Random, _ []*pb.BlackjackBet) error {
			return openHiLo(state.Round, random)
		},
		Move: func(state *pb.State, action pb.Action, random cards.Random) error {
			return hiloMove(state.Round, action, random)
		},
	}
}

func openHiLo(round *pb.Snapshot, random cards.Random) error {
	first, err := random.Intn(52)
	if err != nil {
		return err
	}
	round.Cards = []*pb.Card{cards.Card(byte(first))}
	round.Hilo = &pb.HiLo{}
	setHiLoPrices(round, round.BetMinor)
	return nil
}

func hiloMove(round *pb.Snapshot, action pb.Action, random cards.Random) error {
	ladder := round.Hilo
	if ladder == nil || len(round.Cards) == 0 || ladder.Streak >= hiloMaxStreak {
		return cards.ErrState
	}
	if action == pb.Action_ACTION_CASH_OUT && ladder.Streak > 0 {
		finishHiLo(round, pb.Result_RESULT_CASHED_OUT, ladder.CashOutMinor)
		return nil
	}
	var payout int64
	switch action {
	case pb.Action_ACTION_HIGHER:
		payout = ladder.HigherPayoutMinor
	case pb.Action_ACTION_LOWER:
		payout = ladder.LowerPayoutMinor
	default:
		return cards.ErrMove
	}
	if payout == 0 {
		return cards.ErrMove
	}
	draw, err := random.Intn(52)
	if err != nil {
		return err
	}
	previous := round.Cards[len(round.Cards)-1].Rank
	next := cards.Card(byte(draw))
	round.Cards = append(round.Cards, next)
	ladder.Guesses = append(ladder.Guesses, action)
	switch {
	case next.Rank == previous:
		finishHiLo(round, pb.Result_RESULT_TIE, 0)
	case (next.Rank > previous) != (action == pb.Action_ACTION_HIGHER):
		finishHiLo(round, pb.Result_RESULT_LOSS, 0)
	default:
		ladder.Streak++
		if ladder.Streak == hiloMaxStreak {
			finishHiLo(round, pb.Result_RESULT_CASHED_OUT, payout)
		} else {
			ladder.CashOutMinor = payout
			setHiLoPrices(round, payout)
		}
	}
	return nil
}

func setHiLoPrices(round *pb.Snapshot, stake int64) {
	rank := round.Cards[len(round.Cards)-1].Rank
	round.Hilo.HigherPayoutMinor = hiloPrice(stake, 13-rank)
	round.Hilo.LowerPayoutMinor = hiloPrice(stake, rank-1)
}

func hiloPrice(stake int64, winningRanks uint32) int64 {
	if winningRanks == 0 {
		return 0
	}
	// 99% divided by the probability of a win, rounded down to cents.
	return stake * 1287 / (int64(winningRanks) * 100)
}

func finishHiLo(round *pb.Snapshot, result pb.Result, payout int64) {
	round.Result = result
	round.PayoutMinor = payout
	round.Hilo.CashOutMinor = 0
	round.Hilo.HigherPayoutMinor = 0
	round.Hilo.LowerPayoutMinor = 0
}
