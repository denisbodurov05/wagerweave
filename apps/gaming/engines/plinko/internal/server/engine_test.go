package server

import (
	"context"
	"slices"
	"testing"

	"connectrpc.com/connect"
	pb "wagerweave/libs/contracts/generated/go/plinko/v1"
	"wagerweave/libs/engine-common/credentials"
	plinko "wagerweave/libs/games/plinko/math"
)

const testEngineToken = "plinko-unit-test-engine-token-001"

func TestQuotePinsTheRequestedMathRelease(t *testing.T) {
	tests := []struct {
		name        string
		fingerprint string
		version     string
		bet         int64
		paytables   int
		code        connect.Code
	}{
		{"current accepts tenth-dollar increments", plinko.Fingerprint(), plinko.Version, 210, 27, 0},
		{"previous release keeps batched paytables", plinko.WholeBetFingerprint(), plinko.WholeBetVersion, 200, 27, 0},
		{"legacy release keeps the single paytable", plinko.LegacyFingerprint(), plinko.LegacyVersion, 200, 0, 0},
		{"older release rejects a new stake", plinko.WholeBetFingerprint(), "", 210, 0, connect.CodeInvalidArgument},
		{"unknown release is unavailable", "unknown-fingerprint", "", 200, 0, connect.CodeFailedPrecondition},
	}
	service := &engine{digest: credentials.Digest(testEngineToken)}
	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			request := connect.NewRequest(&pb.QuoteRequest{BetMinor: test.bet, MathFingerprint: test.fingerprint})
			request.Header().Set("Authorization", "Bearer "+testEngineToken)

			quote, err := service.Quote(context.Background(), request)
			if test.code != 0 {
				if err == nil || connect.CodeOf(err) != test.code {
					t.Fatalf("Quote error = %v, want %s", err, test.code)
				}
				return
			}
			if err != nil {
				t.Fatal(err)
			}
			if quote.Msg.MathVersion != test.version || quote.Msg.MathFingerprint != test.fingerprint {
				t.Fatalf("Quote returned a different math release: %v", quote.Msg)
			}
			if len(quote.Msg.Paytables) != test.paytables {
				t.Fatalf("Quote returned %d paytables, want %d", len(quote.Msg.Paytables), test.paytables)
			}
			if test.fingerprint == plinko.LegacyFingerprint() && quote.Msg.Risk != pb.Risk_RISK_UNSPECIFIED {
				t.Fatalf("Legacy board risk = %v, want unspecified", quote.Msg.Risk)
			}
		})
	}
}

func TestQuoteRequiresTheConfiguredEngineCredential(t *testing.T) {
	service := &engine{digest: credentials.Digest(testEngineToken)}
	request := connect.NewRequest(&pb.QuoteRequest{BetMinor: 100})
	for _, credential := range []string{"", "Bearer another-unit-test-engine-token-002"} {
		request.Header().Set("Authorization", credential)
		if _, err := service.Quote(context.Background(), request); connect.CodeOf(err) != connect.CodeUnauthenticated {
			t.Fatalf("Quote error = %v, want unauthenticated", err)
		}
	}
}

func TestDemoDropReturnsTheSelectedPaytableAndPerBallPayouts(t *testing.T) {
	service := &engine{}
	options := &pb.DropOptions{Rows: 8, Risk: pb.Risk_RISK_HIGH, Balls: 5}
	request := connect.NewRequest(&pb.DropRequest{BetMinor: 210, Options: options})

	response, err := service.Drop(context.Background(), request)
	if err != nil {
		t.Fatal(err)
	}
	result := response.Msg
	if result.RoundId == "" || result.BetMinor != 210 || len(result.Balls) != 5 {
		t.Fatalf("Unexpected batch reply: %v", result)
	}
	board := result.Board
	if board == nil || board.Rows != 8 || board.Risk != pb.Risk_RISK_HIGH || board.MathFingerprint != plinko.Fingerprint() ||
		!slices.Equal(board.MultipliersHundredths, plinko.Multipliers(8, plinko.High)) {
		t.Fatalf("Batch did not use the requested paytable: %v", board)
	}

	var payout int64
	for _, ball := range result.Balls {
		if len(ball.RightSteps) != 8 {
			t.Fatalf("Ball path has %d steps, want 8", len(ball.RightSteps))
		}
		payout += ball.PayoutMinor
	}
	if result.PayoutMinor != payout {
		t.Fatalf("Batch payout = %d, want the sum %d", result.PayoutMinor, payout)
	}
	if result.Bucket != result.Balls[0].Bucket || !slices.Equal(result.RightSteps, result.Balls[0].RightSteps) {
		t.Fatal("The top-level path did not preserve the first ball")
	}
}

func TestDemoDropRejectsUnsupportedBatchOptions(t *testing.T) {
	service := &engine{}
	for _, options := range []*pb.DropOptions{
		{Rows: 7, Risk: pb.Risk_RISK_LOW, Balls: 2},
		{Rows: 8, Risk: pb.Risk_RISK_UNSPECIFIED, Balls: 2},
		{Rows: 8, Risk: pb.Risk_RISK_LOW, Balls: 3},
	} {
		request := connect.NewRequest(&pb.DropRequest{BetMinor: 100, Options: options})
		if _, err := service.Drop(context.Background(), request); connect.CodeOf(err) != connect.CodeInvalidArgument {
			t.Fatalf("Drop with %v returned %v, want invalid argument", options, err)
		}
	}
}

func TestResolveRejectsAnInvalidRoundIDBeforeUsingStorage(t *testing.T) {
	service := &engine{digest: credentials.Digest(testEngineToken)}
	request := connect.NewRequest(&pb.ResolveRequest{
		RoundId: "invalid-round", BetMinor: 100, MathFingerprint: plinko.Fingerprint(),
	})
	request.Header().Set("Authorization", "Bearer "+testEngineToken)

	if _, err := service.Resolve(context.Background(), request); connect.CodeOf(err) != connect.CodeInvalidArgument {
		t.Fatalf("Resolve error = %v, want invalid argument", err)
	}
}
