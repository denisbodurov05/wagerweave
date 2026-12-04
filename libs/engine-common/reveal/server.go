package reveal

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"connectrpc.com/connect"
	pb "wagerweave/libs/contracts/generated/go/mines/v1/minesv1connect"
	"wagerweave/libs/engine-common/credentials"
)

func Serve(config Config) {
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	if err := run(ctx, config); err != nil {
		slog.Error(config.Name+" engine stopped", "error", err)
		os.Exit(1)
	}
}

type Config struct {
	Name, AddressEnv, DefaultAddress, TokenEnv string
	Rules                                      Rules
}

func run(ctx context.Context, config Config) error {
	addr := os.Getenv(config.AddressEnv)
	if addr == "" {
		addr = config.DefaultAddress
	}
	mux := http.NewServeMux()
	limits := connect.WithReadMaxBytes(4096)
	mode := os.Getenv("ENGINE_MODE")
	if mode == "" {
		mode = "demo"
	}
	if mode != "demo" && mode != "sandbox" {
		return errors.New("ENGINE_MODE must be demo or sandbox")
	}
	if mode == "sandbox" {
		token := os.Getenv(config.TokenEnv)
		if !credentials.Valid(token) {
			return errors.New("valid " + config.TokenEnv + " required")
		}
		path, handler := pb.NewMinesEngineServiceHandler(Sandbox{Digest: credentials.Digest(token), Rules: config.Rules}, limits)
		mux.Handle(path, handler)
	}
	if mode == "demo" || os.Getenv("ENGINE_DEMO_ENABLED") == "true" {
		path, handler := pb.NewMinesServiceHandler(&Demo{Rules: config.Rules}, limits)
		mux.Handle(path, handler)
	}
	mux.HandleFunc("GET /healthz", func(w http.ResponseWriter, _ *http.Request) { w.WriteHeader(http.StatusOK) })
	protocols := new(http.Protocols)
	protocols.SetHTTP1(true)
	protocols.SetUnencryptedHTTP2(true)
	server := &http.Server{
		Addr: addr, Handler: mux, Protocols: protocols, ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout: 10 * time.Second, WriteTimeout: 15 * time.Second, IdleTimeout: time.Minute,
		MaxHeaderBytes: 16 << 10,
	}
	done := make(chan error, 1)
	go func() { done <- server.ListenAndServe() }()
	slog.Info(config.Name+" engine starting", "address", addr)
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
