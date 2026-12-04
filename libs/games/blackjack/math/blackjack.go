package blackjack

import (
	"cmp"
	"slices"

	pb "wagerweave/libs/contracts/generated/go/cards/v1"
	"wagerweave/libs/engine-common/cards"
)

const (
	blackjackDecks      = 6
	blackjackSeats      = 5
	blackjackCenterSeat = 3
)

func Rules() cards.Rules {
	return cards.Rules{
		Game:        pb.Game_GAME_BLACKJACK,
		Version:     "blackjack-six-deck-v1",
		Description: "fresh six-deck shoe; hit or stand; stand on soft 17; blackjack pays 3:2; equal totals push",
		Bets:        blackjackBets,
		Deal:        openBlackjack,
		Move: func(state *pb.State, action pb.Action, _ cards.Random) error {
			return blackjackMove(state, action)
		},
	}
}

func blackjackBets(stake int64, wagers *pb.BlackjackWagers) ([]*pb.BlackjackBet, error) {
	bets := wagers.GetBets()
	if wagers == nil {
		bets = []*pb.BlackjackBet{{Seat: blackjackCenterSeat, BetMinor: stake}}
	}
	if len(bets) < 1 || len(bets) > blackjackSeats {
		return nil, cards.ErrWager
	}
	var occupied [blackjackSeats + 1]bool
	var sum int64
	for _, bet := range bets {
		seat := bet.GetSeat()
		if seat < 1 || seat > blackjackSeats || occupied[seat] || !cards.ValidStake(bet.GetBetMinor()) {
			return nil, cards.ErrWager
		}
		occupied[seat] = true
		sum += bet.GetBetMinor()
	}
	if sum != stake {
		return nil, cards.ErrWager
	}
	bets = slices.Clone(bets)
	slices.SortFunc(bets, func(a, b *pb.BlackjackBet) int { return cmp.Compare(a.Seat, b.Seat) })
	return bets, nil
}

func openBlackjack(state *pb.State, random cards.Random, bets []*pb.BlackjackBet) error {
	shoe := make([]byte, blackjackDecks*52)
	for i := range shoe {
		shoe[i] = byte(i % 52)
	}
	for i := len(shoe) - 1; i > 0; i-- {
		j, err := random.Intn(i + 1)
		if err != nil {
			return err
		}
		shoe[i], shoe[j] = shoe[j], shoe[i]
	}
	return dealBlackjack(state, shoe, bets)
}

func dealBlackjack(state *pb.State, shoe []byte, bets []*pb.BlackjackBet) error {
	round := state.Round
	count := len(bets)
	upcard := cards.Card(shoe[count])
	table := &pb.Blackjack{DealerCards: []*pb.Card{upcard}}
	round.Blackjack = table
	state.DealerHoleCard = cards.Card(shoe[2*count+1])
	state.Shoe = shoe[2*count+2:]
	for index, bet := range bets {
		hand := []*pb.Card{cards.Card(shoe[index]), cards.Card(shoe[count+1+index])}
		total, soft := handTotal(hand)
		table.Hands = append(table.Hands, &pb.BlackjackHand{
			Seat: bet.Seat, BetMinor: bet.BetMinor, Cards: hand, Total: total, Soft: soft, Result: pb.Result_RESULT_ACTIVE,
		})
	}
	updateBlackjackTotals(round)
	dealer, _ := handTotal([]*pb.Card{upcard, state.DealerHoleCard})
	if dealer == 21 || !activateNextSeat(table, 0) {
		return finishBlackjack(state)
	}
	return nil
}

func blackjackMove(state *pb.State, action pb.Action) error {
	round := state.Round
	table := round.Blackjack
	if table == nil || len(table.DealerCards) != 1 || state.DealerHoleCard == nil || len(round.Cards) < 2 {
		return cards.ErrState
	}
	if len(table.Hands) == 0 {
		// A persisted single-hand round predates the seating fields.
		table.ActiveSeat = blackjackCenterSeat
		table.Hands = []*pb.BlackjackHand{{
			Seat: blackjackCenterSeat, BetMinor: round.BetMinor, Cards: round.Cards, Total: table.PlayerTotal,
			Soft: table.PlayerSoft, Result: pb.Result_RESULT_ACTIVE,
		}}
	}
	index := slices.IndexFunc(table.Hands, func(hand *pb.BlackjackHand) bool { return hand.Seat == table.ActiveSeat })
	if index < 0 {
		return cards.ErrState
	}
	hand := table.Hands[index]
	switch action {
	case pb.Action_ACTION_HIT:
		next, err := drawBlackjack(state)
		if err != nil {
			return err
		}
		hand.Cards = append(hand.Cards, next)
		hand.Total, hand.Soft = handTotal(hand.Cards)
		updateBlackjackTotals(round)
		if hand.Total < 21 {
			return nil
		}
		if hand.Total > 21 {
			hand.Result = pb.Result_RESULT_BUST
		}
	case pb.Action_ACTION_STAND:
	default:
		return cards.ErrMove
	}
	if !activateNextSeat(table, index+1) {
		return finishBlackjack(state)
	}
	return nil
}

func activateNextSeat(table *pb.Blackjack, start int) bool {
	for _, hand := range table.Hands[start:] {
		if hand.Total < 21 {
			table.ActiveSeat = hand.Seat
			return true
		}
	}
	table.ActiveSeat = 0
	return false
}

func drawBlackjack(state *pb.State) (*pb.Card, error) {
	if len(state.Shoe) == 0 || state.Shoe[0] >= 52 {
		return nil, cards.ErrState
	}
	next := cards.Card(state.Shoe[0])
	state.Shoe = state.Shoe[1:]
	return next, nil
}

func finishBlackjack(state *pb.State) error {
	round := state.Round
	table := round.Blackjack
	table.ActiveSeat = 0
	table.DealerCards = append(table.DealerCards, state.DealerHoleCard)
	natural := func(hand *pb.BlackjackHand) bool { return len(hand.Cards) == 2 && hand.Total == 21 }
	competing := slices.ContainsFunc(table.Hands, func(hand *pb.BlackjackHand) bool {
		return hand.Total <= 21 && !natural(hand)
	})
	updateBlackjackTotals(round)
	dealerNatural := table.DealerTotal == 21
	for competing && table.DealerTotal < 17 {
		next, err := drawBlackjack(state)
		if err != nil {
			return err
		}
		table.DealerCards = append(table.DealerCards, next)
		table.DealerTotal, _ = handTotal(table.DealerCards)
	}
	for _, hand := range table.Hands {
		switch {
		case hand.Total > 21:
			hand.Result = pb.Result_RESULT_BUST
		case natural(hand) && dealerNatural:
			hand.Result, hand.PayoutMinor = pb.Result_RESULT_PUSH, hand.BetMinor
		case natural(hand):
			hand.Result, hand.PayoutMinor = pb.Result_RESULT_BLACKJACK, hand.BetMinor*5/2
		case dealerNatural:
			hand.Result = pb.Result_RESULT_LOSS
		case table.DealerTotal > 21 || hand.Total > table.DealerTotal:
			hand.Result, hand.PayoutMinor = pb.Result_RESULT_WIN, hand.BetMinor*2
		case hand.Total == table.DealerTotal:
			hand.Result, hand.PayoutMinor = pb.Result_RESULT_PUSH, hand.BetMinor
		default:
			hand.Result = pb.Result_RESULT_LOSS
		}
		round.PayoutMinor += hand.PayoutMinor
	}
	switch {
	case len(table.Hands) == 1:
		round.Result = table.Hands[0].Result
	case round.PayoutMinor > round.BetMinor:
		round.Result = pb.Result_RESULT_WIN
	case round.PayoutMinor == round.BetMinor:
		round.Result = pb.Result_RESULT_PUSH
	default:
		round.Result = pb.Result_RESULT_LOSS
	}
	state.DealerHoleCard = nil
	state.Shoe = nil
	return nil
}

func updateBlackjackTotals(round *pb.Snapshot) {
	first := round.Blackjack.Hands[0]
	round.Cards = first.Cards
	round.Blackjack.PlayerTotal, round.Blackjack.PlayerSoft = first.Total, first.Soft
	round.Blackjack.DealerTotal, _ = handTotal(round.Blackjack.DealerCards)
}

func handTotal(hand []*pb.Card) (uint32, bool) {
	var total uint32
	var ace bool
	for _, value := range hand {
		total += min(value.GetRank(), 10)
		ace = ace || value.GetRank() == 1
	}
	if ace && total+10 <= 21 {
		return total + 10, true
	}
	return total, false
}
