package main

import (
	"context"
	"log/slog"
	"os"
	"os/signal"
	"syscall"

	"wagerweave/apps/gaming/engines/tumble/internal/server"
)

func main() {
	logger := slog.New(slog.NewJSONHandler(os.Stdout, nil))
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	if err := server.Run(ctx, logger); err != nil {
		logger.Error("engine stopped", "error", err)
		os.Exit(1)
	}
}
