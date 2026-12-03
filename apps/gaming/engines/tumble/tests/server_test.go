package server_test

import (
	"context"
	"io"
	"log/slog"
	"testing"

	"wagerweave/apps/gaming/engines/tumble/internal/server"
)

func TestRejectsRealMoneyMode(t *testing.T) {
	t.Setenv("ENGINE_MODE", "live")
	if err := server.Run(context.Background(), slog.New(slog.NewTextHandler(io.Discard, nil))); err == nil {
		t.Fatal("live mode must not start")
	}
}

func TestGracefulShutdown(t *testing.T) {
	t.Setenv("ENGINE_MODE", "demo")
	t.Setenv("ENGINE_ADDR", "127.0.0.1:0")
	t.Setenv("MATH_PROFILE", "")
	ctx, cancel := context.WithCancel(context.Background())
	cancel()
	if err := server.Run(ctx, slog.New(slog.NewTextHandler(io.Discard, nil))); err != nil {
		t.Fatal(err)
	}
}
