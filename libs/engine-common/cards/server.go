package cards

import (
	"context"
	"errors"
	"log/slog"
	"net"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"connectrpc.com/connect"
	"wagerweave/libs/contracts/generated/go/cards/v1/cardsv1connect"
	"wagerweave/libs/engine-common/credentials"
)

type Config struct {
	Name, AddressEnv, DefaultAddress, TokenEnv string
	Rules                                      Rules
}

func Serve(config Config) {
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	if err := run(ctx, config); err != nil {
		slog.Error(config.Name+" engine stopped", "error", err)
		os.Exit(1)
	}
}

func run(ctx context.Context, config Config) error {
	mode := os.Getenv("ENGINE_MODE")
	if mode == "" {
		mode = "demo"
	}
	if mode != "demo" && mode != "sandbox" {
		return errors.New("ENGINE_MODE must be demo or sandbox")
	}
	address := os.Getenv(config.AddressEnv)
	if address == "" {
		address = config.DefaultAddress
	}
	game := NewGame(config.Rules)
	mux := http.NewServeMux()
	limit := connect.WithReadMaxBytes(4096)
	if mode == "sandbox" {
		token := os.Getenv(config.TokenEnv)
		if !credentials.Valid(token) {
			return errors.New("valid " + config.TokenEnv + " required")
		}
		path, handler := cardsv1connect.NewCardsEngineServiceHandler(engine{digest: credentials.Digest(token), game: game}, limit)
		mux.Handle(path, handler)
	}
	if mode == "demo" || os.Getenv("ENGINE_DEMO_ENABLED") == "true" {
		path, handler := cardsv1connect.NewCardsServiceHandler(&demo{game: game, rounds: make(map[string]demoRound)}, limit)
		mux.Handle(path, handler)
	}
	mux.HandleFunc("GET /healthz", func(w http.ResponseWriter, _ *http.Request) { w.WriteHeader(http.StatusOK) })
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
	slog.Info(config.Name+" engine ready", "address", listener.Addr().String(), "mode", mode)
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
