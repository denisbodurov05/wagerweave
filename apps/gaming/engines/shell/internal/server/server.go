package server

import (
	"context"
	"crypto/subtle"
	"errors"
	"log/slog"
	"net"
	"net/http"
	"os"
	"time"

	"connectrpc.com/connect"
	"wagerweave/libs/contracts/generated/go/shell/v1/shellv1connect"
	"wagerweave/libs/engine-common/credentials"
	"wagerweave/libs/engine-common/rng"
)

func newHandler(token string, game engine) http.Handler {
	digest := credentials.Digest(token)
	auth := connect.UnaryInterceptorFunc(func(next connect.UnaryFunc) connect.UnaryFunc {
		return func(ctx context.Context, request connect.AnyRequest) (connect.AnyResponse, error) {
			token, valid := credentials.Bearer(request.Header().Get("Authorization"))
			if !valid || subtle.ConstantTimeCompare(digest, credentials.Digest(token)) != 1 {
				return nil, connect.NewError(connect.CodeUnauthenticated, errors.New("engine credential required"))
			}
			return next(ctx, request)
		}
	})
	mux := http.NewServeMux()
	path, handler := shellv1connect.NewShellEngineServiceHandler(game,
		connect.WithInterceptors(auth), connect.WithReadMaxBytes(4096))
	mux.Handle(path, handler)
	mux.HandleFunc("GET /healthz", func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusOK)
	})
	return mux
}

func Run(ctx context.Context, log *slog.Logger) error {
	token := os.Getenv("SHELL_ENGINE_TOKEN")
	if !credentials.Valid(token) {
		return errors.New("SHELL_ENGINE_TOKEN must be a URL-safe token of 32 to 128 characters")
	}
	address := os.Getenv("SHELL_ENGINE_ADDR")
	if address == "" {
		address = "127.0.0.1:9099"
	}
	protocols := new(http.Protocols)
	protocols.SetHTTP1(true)
	protocols.SetUnencryptedHTTP2(true)
	server := &http.Server{
		Handler: newHandler(token, engine{source: rng.Secure{}}), Protocols: protocols,
		ReadHeaderTimeout: 5 * time.Second, ReadTimeout: 10 * time.Second,
		WriteTimeout: 15 * time.Second, IdleTimeout: time.Minute, MaxHeaderBytes: 16 << 10,
	}
	listener, err := net.Listen("tcp", address)
	if err != nil {
		return err
	}
	done := make(chan error, 1)
	go func() { done <- server.Serve(listener) }()
	log.Info("Shell engine ready", "address", listener.Addr().String())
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
