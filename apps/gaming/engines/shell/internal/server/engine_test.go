package server

import (
	"context"
	"net/http/httptest"
	"strings"
	"testing"

	"connectrpc.com/connect"
	"google.golang.org/protobuf/proto"
	pb "wagerweave/libs/contracts/generated/go/shell/v1"
	"wagerweave/libs/contracts/generated/go/shell/v1/shellv1connect"
)

type fixedDraw struct{}

func (fixedDraw) Intn(int) (int, error) { return 1, nil }

func TestShellEngineRetainsTheDrawAndFirstPick(t *testing.T) {
	const id = "550e8400-e29b-41d4-a716-446655440000"
	token := strings.Repeat("x", 43)
	host := httptest.NewServer(newHandler(token, engine{source: fixedDraw{}}))
	defer host.Close()
	client := shellv1connect.NewShellEngineServiceClient(host.Client(), host.URL)
	ctx := t.Context()
	quote := connect.NewRequest(&pb.QuoteRequest{BetMinor: 100})
	if _, err := client.Quote(ctx, quote); connect.CodeOf(err) != connect.CodeUnauthenticated {
		t.Fatalf("anonymous quote returned %v", err)
	}
	quote.Header().Set("Authorization", "Bearer "+token)
	profile, err := client.Quote(ctx, quote)
	if err != nil {
		t.Fatal(err)
	}
	open := connect.NewRequest(&pb.OpenRequest{
		RoundId: id, BetMinor: 100, BallCount: 2, MathFingerprint: profile.Msg.MathFingerprint,
	})
	open.Header().Set("Authorization", "Bearer "+token)
	draw, err := client.Open(ctx, open)
	if err != nil || len(draw.Msg.State.BallCups) != 2 || draw.Msg.State.Outcome != nil {
		t.Fatalf("unexpected draw %v, %v", draw, err)
	}
	pick := func(state *pb.State, cup *uint32) (*pb.State, error) {
		request := connect.NewRequest(&pb.PickRequest{State: state, Cup: cup})
		request.Header().Set("Authorization", "Bearer "+token)
		response, err := client.Pick(context.Background(), request)
		if err != nil {
			return nil, err
		}
		return response.Msg.State, nil
	}
	if _, err := pick(draw.Msg.State, nil); connect.CodeOf(err) != connect.CodeInvalidArgument {
		t.Fatalf("missing cup returned %v", err)
	}
	outcome, err := pick(draw.Msg.State, proto.Uint32(0))
	if err != nil || outcome.Outcome.PayoutMinor != 144 || outcome.Outcome.PickedCup != 0 {
		t.Fatalf("unexpected outcome %v, %v", outcome, err)
	}
	again, err := pick(outcome, proto.Uint32(0))
	if err != nil || !proto.Equal(outcome, again) {
		t.Fatalf("retry changed the outcome %v, %v", again, err)
	}
	if _, err := pick(outcome, proto.Uint32(1)); connect.CodeOf(err) != connect.CodeFailedPrecondition {
		t.Fatalf("different cup returned %v", err)
	}
}
