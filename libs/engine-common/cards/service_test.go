package cards

import (
	"context"
	"testing"

	"connectrpc.com/connect"
	"google.golang.org/protobuf/proto"
	pb "wagerweave/libs/contracts/generated/go/cards/v1"
	"wagerweave/libs/engine-common/credentials"
)

func TestEngineQuoteRequiresTheCredentialForTheConfiguredCardGame(t *testing.T) {
	const token = "card-unit-test-engine-token-00123"
	for _, games := range []struct{ configured, other pb.Game }{
		{pb.Game_GAME_BLACKJACK, pb.Game_GAME_HILO},
		{pb.Game_GAME_HILO, pb.Game_GAME_BLACKJACK},
	} {
		t.Run(games.configured.String(), func(t *testing.T) {
			service := engine{digest: credentials.Digest(token), game: NewGame(Rules{
				Game: games.configured, Version: "test-card-rules", Description: games.configured.String(),
			})}
			request := connect.NewRequest(&pb.QuoteRequest{Game: games.configured, BetMinor: 100})
			if _, err := service.Quote(context.Background(), request); connect.CodeOf(err) != connect.CodeUnauthenticated {
				t.Fatalf("Anonymous quote error = %v, want unauthenticated", err)
			}
			request.Header().Set("Authorization", "Bearer "+token)
			response, err := service.Quote(context.Background(), request)
			if err != nil {
				t.Fatal(err)
			}
			if response.Msg.Version != "test-card-rules" || response.Msg.Fingerprint == "" {
				t.Fatalf("Unexpected quote: %v", response.Msg)
			}

			request.Msg.Game = games.other
			if _, err := service.Quote(context.Background(), request); connect.CodeOf(err) != connect.CodeInvalidArgument {
				t.Fatalf("Quote for the other game returned %v, want invalid argument", err)
			}
		})
	}
}

func TestDemoRetriesReuseTheCurrentRoundAndApplyEachMoveOnce(t *testing.T) {
	const id = "00000000-0000-4000-8000-000000000001"
	deals, moves := 0, 0
	service := &demo{
		game: NewGame(Rules{
			Game: pb.Game_GAME_HILO, Version: "test-hilo",
			Deal: func(state *pb.State, _ Random, _ []*pb.BlackjackBet) error {
				deals++
				state.Round.Cards = []*pb.Card{Card(3)}
				return nil
			},
			Move: func(state *pb.State, action pb.Action, _ Random) error {
				if action != pb.Action_ACTION_HIGHER {
					return ErrMove
				}
				moves++
				state.Round.Cards = append(state.Round.Cards, Card(7))
				return nil
			},
		}),
		rounds: make(map[string]demoRound),
	}
	ctx := context.Background()
	start := connect.NewRequest(&pb.StartRequest{RequestId: id, Game: pb.Game_GAME_HILO, BetMinor: 100})

	opened, err := service.Start(ctx, start)
	if err != nil {
		t.Fatal(err)
	}
	move := connect.NewRequest(&pb.MoveRequest{RoundId: id, Version: opened.Msg.Round.Version, Action: pb.Action_ACTION_HIGHER})
	advanced, err := service.Move(ctx, move)
	if err != nil {
		t.Fatal(err)
	}
	retriedMove, err := service.Move(ctx, move)
	if err != nil {
		t.Fatal(err)
	}
	retriedStart, err := service.Start(ctx, start)
	if err != nil {
		t.Fatal(err)
	}

	if deals != 1 || moves != 1 {
		t.Fatalf("Expected one deal and one move after retries, got %d deals and %d moves", deals, moves)
	}
	if advanced.Msg.Round.Version != 2 || opened.Msg.Round.Version != 1 {
		t.Fatalf("Expected the move to version a copy of the round, got %d and %d", opened.Msg.Round.Version, advanced.Msg.Round.Version)
	}
	if !proto.Equal(advanced.Msg.Round, retriedMove.Msg.Round) || !proto.Equal(advanced.Msg.Round, retriedStart.Msg.Round) {
		t.Fatal("Retry did not return the saved version of the round")
	}

	start.Msg.BetMinor = 200
	if _, err := service.Start(ctx, start); connect.CodeOf(err) != connect.CodeAlreadyExists {
		t.Fatalf("Start retry with a different stake returned %v, want already exists", err)
	}
}
