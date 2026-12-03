package game

import (
	"connectrpc.com/connect"
	"context"
	"testing"
	pb "wagerweave/libs/contracts/generated/go/mines/v1"
	"wagerweave/libs/engine-common/credentials"
	"wagerweave/libs/engine-common/reveal"
)

func TestServiceRejectsOtherGameAndRequiresItsCredential(t *testing.T) {
	ctx := context.Background()
	rules := Rules{}
	foreign := pb.Variant_VARIANT_CASINO
	token := "0123456789abcdef0123456789abcdef"
	service := reveal.Sandbox{Digest: credentials.Digest(token), Rules: rules}
	request := connect.NewRequest(&pb.QuoteRequest{BetMinor: 100, Variant: rules.Variant()})
	if _, err := service.Quote(ctx, request); connect.CodeOf(err) != connect.CodeUnauthenticated {
		t.Fatalf("quote accepted missing token: %v", err)
	}
	request.Header().Set("Authorization", "Bearer "+token)
	quote, err := service.Quote(ctx, request)
	if err != nil || quote.Msg.Fingerprint == "" {
		t.Fatalf("own quote failed: %v", err)
	}
	request.Msg.Variant = foreign
	if _, err := service.Quote(ctx, request); connect.CodeOf(err) != connect.CodeInvalidArgument {
		t.Fatalf("quote accepted other game: %v", err)
	}
	open := connect.NewRequest(&pb.OpenRequest{RoundId: "550e8400-e29b-41d4-a716-446655440000", BetMinor: 100, MineCount: 1, Variant: foreign, Fingerprint: quote.Msg.Fingerprint})
	open.Header().Set("Authorization", "Bearer "+token)
	if _, err := service.Open(ctx, open); connect.CodeOf(err) != connect.CodeInvalidArgument {
		t.Fatalf("open accepted other game: %v", err)
	}
	apply := connect.NewRequest(&pb.ApplyRequest{State: &pb.State{Round: &pb.Snapshot{Variant: foreign}}, Fingerprint: quote.Msg.Fingerprint})
	apply.Header().Set("Authorization", "Bearer "+token)
	if _, err := service.Apply(ctx, apply); connect.CodeOf(err) != connect.CodeInvalidArgument {
		t.Fatalf("apply accepted other game: %v", err)
	}
	demo := &reveal.Demo{Rules: rules}
	start := connect.NewRequest(&pb.StartRequest{RequestId: open.Msg.RoundId, BetMinor: 100, MineCount: 1, Variant: foreign})
	if _, err := demo.Start(ctx, start); connect.CodeOf(err) != connect.CodeInvalidArgument {
		t.Fatalf("demo accepted other game: %v", err)
	}
	start.Msg.Variant = rules.Variant()
	first, err := demo.Start(ctx, start)
	if err != nil {
		t.Fatal(err)
	}
	again, err := demo.Start(ctx, start)
	if err != nil || first.Msg.Round.RoundId != again.Msg.Round.RoundId {
		t.Fatal("idempotent demo start failed")
	}
	start.Msg.BetMinor = 200
	if _, err := demo.Start(ctx, start); connect.CodeOf(err) != connect.CodeAlreadyExists {
		t.Fatal("same request id accepted different stake")
	}
	if len(first.Msg.Round.MineTiles) != 0 {
		t.Fatal("active round leaked mines")
	}
}
