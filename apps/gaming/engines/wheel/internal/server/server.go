package server

import (
	"context"
	"errors"
	"log/slog"
	"net"
	"net/http"
	"os"
	"time"

	"connectrpc.com/connect"
	"wagerweave/libs/contracts/generated/go/wheel/v1/wheelv1connect"
	"wagerweave/libs/engine-common/credentials"
	"wagerweave/libs/engine-common/postgres"
)

func Run(ctx context.Context, log *slog.Logger) error {
	mode := os.Getenv("ENGINE_MODE")
	if mode == "" {
		mode = "demo"
	}
	if mode != "demo" && mode != "sandbox" {
		return errors.New("ENGINE_MODE must be demo or sandbox")
	}
	address := os.Getenv("WHEEL_ENGINE_ADDR")
	if address == "" {
		address = "127.0.0.1:9098"
	}
	game := &engine{log: log}
	mux := http.NewServeMux()
	limits := connect.WithReadMaxBytes(4096)
	if mode == "sandbox" {
		token := os.Getenv("WHEEL_ENGINE_TOKEN")
		if !credentials.Valid(token) {
			return errors.New("WHEEL_ENGINE_TOKEN must be a URL-safe token of 32 to 128 characters")
		}
		db, err := postgres.Open(ctx, os.Getenv("WHEEL_DATABASE_URL"))
		if err != nil {
			return err
		}
		defer db.Close()
		check, cancel := context.WithTimeout(ctx, 5*time.Second)
		_, err = db.Exec(check, `SELECT 1 FROM wheel_engine.round_resolutions LIMIT 0`)
		cancel()
		if err != nil {
			return errors.New("Wheel schema unavailable; run the RGS db migrate command")
		}
		game.db, game.digest = db, credentials.Digest(token)
		path, handler := wheelv1connect.NewWheelSettlementServiceHandler(game, limits)
		mux.Handle(path, handler)
	}
	if mode == "demo" || os.Getenv("ENGINE_DEMO_ENABLED") == "true" {
		path, handler := wheelv1connect.NewWheelServiceHandler(game, limits)
		mux.Handle(path, handler)
	}
	mux.HandleFunc("GET /healthz", func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusOK)
	})
	protocols := new(http.Protocols)
	protocols.SetHTTP1(true)
	protocols.SetUnencryptedHTTP2(true)
	server := &http.Server{
		Handler: mux, Protocols: protocols, ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout: 10 * time.Second, WriteTimeout: 15 * time.Second, IdleTimeout: time.Minute,
		MaxHeaderBytes: 16 << 10,
	}
	listener, err := net.Listen("tcp", address)
	if err != nil {
		return err
	}
	done := make(chan error, 1)
	go func() { done <- server.Serve(listener) }()
	log.Info("Wheel engine ready", "address", listener.Addr().String(), "mode", mode)
	select {
	case err := <-done:
		if errors.Is(err, http.ErrServerClosed) {
			return nil
		}
		return err
	case <-ctx.Done():
		shutdown, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cancel()
		defer server.Close()
		return server.Shutdown(shutdown)
	}
}
