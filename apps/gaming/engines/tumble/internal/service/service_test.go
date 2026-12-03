package service

import (
	"context"
	"io"
	"log/slog"
	"math"
	"net/http"
	"net/http/httptest"
	"testing"

	"connectrpc.com/connect"
	pb "wagerweave/libs/contracts/generated/go/tumble/v1"
	"wagerweave/libs/contracts/generated/go/tumble/v1/tumblev1connect"
	tumble "wagerweave/libs/games/tumble/math"
)

func testService(t *testing.T) *Service {
	t.Helper()
	cfg, err := tumble.DefaultConfig()
	if err != nil {
		t.Fatal(err)
	}
	svc, err := New(cfg, slog.New(slog.NewTextHandler(io.Discard, nil)))
	if err != nil {
		t.Fatal(err)
	}
	return svc
}

func TestRPCProtocols(t *testing.T) {
	svc := testService(t)
	path, handler := tumblev1connect.NewTumbleServiceHandler(svc)
	mux := http.NewServeMux()
	mux.Handle(path, handler)
	server := httptest.NewUnstartedServer(mux)
	server.EnableHTTP2 = true
	server.StartTLS()
	defer server.Close()
	for name, option := range map[string]connect.ClientOption{"grpc": connect.WithGRPC(), "grpcWeb": connect.WithGRPCWeb(), "connect": connect.WithProtoJSON()} {
		t.Run(name, func(t *testing.T) {
			client := tumblev1connect.NewTumbleServiceClient(server.Client(), server.URL, option)
			health, err := client.Health(context.Background(), connect.NewRequest(&pb.HealthRequest{}))
			if err != nil || !health.Msg.Ok || !health.Msg.Demo || len(health.Msg.Fingerprint) != 64 {
				t.Fatalf("health failed: %v", err)
			}
			res, err := client.Spin(context.Background(), connect.NewRequest(&pb.SpinRequest{Mode: pb.GameMode_GAME_MODE_FEATURE_BUY, Bet: 2}))
			if err != nil {
				t.Fatal(err)
			}
			if res.Msg.BetCharged != 200 || len(res.Msg.Bonus.Rounds) < 10 || res.Msg.BaseBet != 2 || res.Msg.SpinId == "" {
				t.Fatal("invalid feature response")
			}
			var base float64
			for _, tick := range res.Msg.BaseTimeline {
				base += tick.FrameWin
			}
			base += res.Msg.ScatterWin
			if math.Abs(base-res.Msg.Breakdown.BaseWin) > 1e-8 {
				t.Fatal("frame wins were not scaled to the wager")
			}
		})
	}
}

func TestInvalidRPCRequests(t *testing.T) {
	svc := testService(t)
	for _, request := range []*pb.SpinRequest{{Bet: -1}, {Bet: math.NaN()}, {Bet: 0}, {Bet: 3}, {Bet: 1, Mode: 99}} {
		if _, err := svc.Spin(context.Background(), connect.NewRequest(request)); connect.CodeOf(err) != connect.CodeInvalidArgument {
			t.Fatalf("invalid request accepted: %v", err)
		}
	}
	if pb.File_tumble_v1_tumble_proto.Messages().ByName("SpinRequest").Fields().ByName("seed") != nil {
		t.Fatal("client-controlled randomness exposed")
	}
}
