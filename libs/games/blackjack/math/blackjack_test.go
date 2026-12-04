package blackjack

import (
	"errors"
	"testing"

	pb "wagerweave/libs/contracts/generated/go/cards/v1"
	"wagerweave/libs/engine-common/cards"
	"wagerweave/libs/engine-common/rng"
)

type drawIndex int

func (i drawIndex) Intn(int) (int, error) { return int(i), nil }

var engine = cards.NewGame(Rules())

func TestBlackjackFreshShoeAndPublicUpcard(t *testing.T) {
	_, fingerprint, _ := engine.Quote(pb.Game_GAME_BLACKJACK, 100)
	state, err := engine.Open("hand", pb.Game_GAME_BLACKJACK, 100, fingerprint, rng.NewSeeded(27), nil)
	if err != nil {
		t.Fatal(err)
	}
	if state.Round.Result != pb.Result_RESULT_ACTIVE || len(state.Round.Blackjack.DealerCards) != 1 || state.DealerHoleCard == nil {
		t.Fatalf("expected the public upcard and a private hole card: %v", state.Round.Blackjack)
	}
	counts := [52]int{}
	for _, value := range state.Shoe {
		counts[value]++
	}
	for _, value := range []*pb.Card{state.Round.Cards[0], state.Round.Cards[1], state.Round.Blackjack.DealerCards[0], state.DealerHoleCard} {
		counts[(int(value.Suit)-1)*13+int(value.Rank)-1]++
	}
	for index, count := range counts {
		if count != blackjackDecks {
			t.Fatalf("card %d appears %d times", index, count)
		}
	}
}

func TestBlackjackNaturalPushAndSoftSeventeen(t *testing.T) {
	tests := []struct {
		name   string
		shoe   []byte
		action pb.Action
		result pb.Result
		payout int64
		dealer int
	}{
		{"natural pays 3 to 2", []byte{0, 5, 12, 9}, 0, pb.Result_RESULT_BLACKJACK, 250, 2},
		{"both natural push", []byte{0, 13, 12, 25}, 0, pb.Result_RESULT_PUSH, 100, 2},
		{"dealer natural wins", []byte{8, 13, 6, 25}, 0, pb.Result_RESULT_LOSS, 0, 2},
		{"dealer stands on soft 17", []byte{9, 0, 6, 5, 3}, pb.Action_ACTION_STAND, pb.Result_RESULT_PUSH, 100, 2},
		{"dealer hits 16 and busts", []byte{9, 9, 4, 5, 7}, pb.Action_ACTION_STAND, pb.Result_RESULT_WIN, 200, 3},
		{"player busts and dealer reveals", []byte{9, 3, 8, 2, 4}, pb.Action_ACTION_HIT, pb.Result_RESULT_BUST, 0, 2},
	}
	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			state := &pb.State{Round: &pb.Snapshot{BetMinor: 100, Result: pb.Result_RESULT_ACTIVE}}
			if err := dealBlackjack(state, test.shoe, []*pb.BlackjackBet{{Seat: blackjackCenterSeat, BetMinor: 100}}); err != nil {
				t.Fatal(err)
			}
			if test.action != 0 {
				if err := blackjackMove(state, test.action); err != nil {
					t.Fatal(err)
				}
			}
			if state.Round.Result != test.result || state.Round.PayoutMinor != test.payout {
				t.Fatalf("result %s, payout %d", state.Round.Result, state.Round.PayoutMinor)
			}
			if len(state.Round.Blackjack.DealerCards) != test.dealer || state.DealerHoleCard != nil || len(state.Shoe) != 0 {
				t.Fatal("resolved hand retained private state or an unexpected dealer hand")
			}
		})
	}
}

func TestBlackjackSeatsShareOneShoeAndSettleIndividually(t *testing.T) {
	bets := &pb.BlackjackWagers{Bets: []*pb.BlackjackBet{
		{Seat: 5, BetMinor: 200}, {Seat: 1, BetMinor: 20}, {Seat: 3, BetMinor: 50},
	}}
	fingerprint, ordered, err := engine.QuoteRound(pb.Game_GAME_BLACKJACK, 270, bets)
	if err != nil {
		t.Fatal(err)
	}
	state := &pb.State{Round: &pb.Snapshot{
		RoundId: "table", Game: pb.Game_GAME_BLACKJACK, Version: 1, BetMinor: 270, Result: pb.Result_RESULT_ACTIVE,
	}}
	if err := dealBlackjack(state, []byte{0, 9, 8, 9, 12, 4, 8, 7, 4, 3}, ordered); err != nil {
		t.Fatal(err)
	}
	table := state.Round.Blackjack
	if table.ActiveSeat != 3 || len(table.DealerCards) != 1 || table.DealerTotal != 10 ||
		table.Hands[0].Total != 21 || table.Hands[1].Total != 15 || table.Hands[2].Total != 18 {
		t.Fatalf("unexpected opening deal: %v", table)
	}
	moves := []struct {
		action pb.Action
		seat   uint32
	}{
		{pb.Action_ACTION_HIT, 3},
		{pb.Action_ACTION_STAND, 5},
		{pb.Action_ACTION_HIT, 0},
	}
	for _, step := range moves {
		state, err = engine.Apply(state, &pb.MoveRequest{RoundId: "table", Version: state.Round.Version, Action: step.action},
			fingerprint, drawIndex(0))
		if err != nil || state.GetRound().GetBlackjack().GetActiveSeat() != step.seat {
			t.Fatalf("seat %d expected after %s: %v, %v", step.seat, step.action, state, err)
		}
		if step.seat != 0 && (state.DealerHoleCard == nil || len(state.Round.Blackjack.DealerCards) != 1) {
			t.Fatal("dealer revealed before the last hand finished")
		}
	}
	round := state.Round
	table = round.Blackjack
	if round.PayoutMinor != 150 || round.Result != pb.Result_RESULT_LOSS || table.DealerTotal != 18 ||
		table.Hands[0].Result != pb.Result_RESULT_BLACKJACK || table.Hands[0].PayoutMinor != 50 ||
		table.Hands[1].Result != pb.Result_RESULT_WIN || table.Hands[1].PayoutMinor != 100 ||
		table.Hands[2].Result != pb.Result_RESULT_BUST || table.Hands[2].PayoutMinor != 0 ||
		state.DealerHoleCard != nil || len(state.Shoe) != 0 {
		t.Fatalf("unexpected shared settlement: %v", round)
	}
}

func TestBlackjackRejectsMismatchedAndRepeatedSeatWagers(t *testing.T) {
	for _, bets := range [][]*pb.BlackjackBet{
		{},
		{{Seat: 1, BetMinor: 50}},
		{{Seat: 2, BetMinor: 50}, {Seat: 2, BetMinor: 50}},
		{{Seat: 0, BetMinor: 100}},
		{{Seat: 6, BetMinor: 100}},
		{{Seat: 1, BetMinor: 40}, {Seat: 2, BetMinor: 60}},
	} {
		_, _, err := engine.QuoteRound(pb.Game_GAME_BLACKJACK, 100, &pb.BlackjackWagers{Bets: bets})
		if !errors.Is(err, cards.ErrWager) {
			t.Fatalf("accepted invalid seats or amounts: %v", bets)
		}
	}
}

func TestBlackjackResumesASavedSingleHand(t *testing.T) {
	_, fingerprint, _ := engine.Quote(pb.Game_GAME_BLACKJACK, 100)
	state := &pb.State{
		Round: &pb.Snapshot{
			RoundId: "saved", Version: 1, Game: pb.Game_GAME_BLACKJACK, BetMinor: 100,
			Result: pb.Result_RESULT_ACTIVE, Cards: []*pb.Card{cards.Card(9), cards.Card(6)},
			Blackjack: &pb.Blackjack{DealerCards: []*pb.Card{cards.Card(0)}, DealerTotal: 11, PlayerTotal: 17},
		},
		DealerHoleCard: cards.Card(5),
		Shoe:           []byte{3},
	}
	next, err := engine.Apply(state, &pb.MoveRequest{RoundId: "saved", Version: 1, Action: pb.Action_ACTION_STAND},
		fingerprint, drawIndex(0))
	if err != nil || next.GetRound().GetResult() != pb.Result_RESULT_PUSH ||
		next.GetRound().GetPayoutMinor() != 100 || next.GetRound().GetBlackjack().GetHands()[0].Seat != blackjackCenterSeat {
		t.Fatalf("saved single hand did not settle: %v, %v", next, err)
	}
}
