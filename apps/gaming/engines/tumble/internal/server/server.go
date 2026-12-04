package server

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"net"
	"net/http"
	"os"
	"time"

	"connectrpc.com/connect"
	"wagerweave/apps/gaming/engines/tumble/internal/service"
	"wagerweave/libs/contracts/generated/go/tumble/v1/tumblev1connect"
	"wagerweave/libs/engine-common/postgres"
	tumble "wagerweave/libs/games/tumble/math"
)

func Run(ctx context.Context, logger *slog.Logger) error {
	mode := os.Getenv("ENGINE_MODE")
	if mode == "" {
		mode = "demo"
	}
	if mode != "demo" && mode != "sandbox" {
		return fmt.Errorf("unsupported ENGINE_MODE %q; expected demo or sandbox", mode)
	}
	demoEnabled := mode == "demo" || os.Getenv("ENGINE_DEMO_ENABLED") == "true"
	address := os.Getenv("ENGINE_ADDR")
	if address == "" {
		address = "127.0.0.1:9091"
	}
	cfg, err := tumble.DefaultConfig()
	if file := os.Getenv("MATH_PROFILE"); file != "" {
		data, readErr := os.ReadFile(file)
		if readErr != nil {
			return readErr
		}
		cfg, err = tumble.ParseConfig(data)
	}
	if err != nil {
		return err
	}
	handler, err := service.New(cfg, logger)
	if err != nil {
		return err
	}
	mux := http.NewServeMux()
	options := []connect.HandlerOption{connect.WithReadMaxBytes(4096), connect.WithRecover(func(_ context.Context, _ connect.Spec, _ http.Header, recovered any) error {
		logger.Error("RPC panic", "panic", recovered)
		return connect.NewError(connect.CodeInternal, errors.New("internal engine error"))
	})}
	if mode == "sandbox" {
		db, err := postgres.Open(ctx, os.Getenv("TUMBLE_DATABASE_URL"))
		if err != nil {
			return err
		}
		defer db.Close()
		check, cancel := context.WithTimeout(ctx, 5*time.Second)
		_, err = db.Exec(check, `SELECT 1 FROM tumble_engine.round_resolutions LIMIT 0`)
		cancel()
		if err != nil {
			return errors.New("sandbox engine schema unavailable; run the RGS db migrate command before starting Tumble")
		}
		settlement, err := service.NewSettlement(handler, cfg, db, os.Getenv("TUMBLE_ENGINE_TOKEN"))
		if err != nil {
			return err
		}
		path, rpc := tumblev1connect.NewTumbleSettlementServiceHandler(settlement, options...)
		mux.Handle(path, rpc)
	}
	if demoEnabled {
		path, rpc := tumblev1connect.NewTumbleServiceHandler(handler, options...)
		mux.Handle(path, rpc)
	}
	mux.HandleFunc("GET /healthz", func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		_, _ = fmt.Fprintf(w, `{"ok":true,"demo":%t,"mode":%q}`, demoEnabled, mode)
	})
	protocols := new(http.Protocols)
	protocols.SetHTTP1(true)
	protocols.SetUnencryptedHTTP2(true)
	server := &http.Server{Addr: address, Handler: mux, Protocols: protocols, ReadHeaderTimeout: 5 * time.Second, ReadTimeout: 10 * time.Second, WriteTimeout: 15 * time.Second, IdleTimeout: 60 * time.Second, MaxHeaderBytes: 16 << 10}
	listener, err := net.Listen("tcp", address)
	if err != nil {
		return err
	}
	done := make(chan error, 1)
	go func() { done <- server.Serve(listener) }()
	logger.Info("Tumble engine ready", "mode", mode, "address", address, "math_version", cfg.Meta.Version, "math_fingerprint", cfg.Fingerprint())
	select {
	case err := <-done:
		if !errors.Is(err, http.ErrServerClosed) {
			return err
		}
		return nil
	case <-ctx.Done():
		shutdown, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cancel()
		if err := server.Shutdown(shutdown); err != nil {
			_ = server.Close()
			return err
		}
		return nil
	}
}
