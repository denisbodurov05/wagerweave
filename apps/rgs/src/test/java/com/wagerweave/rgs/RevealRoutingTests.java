package com.wagerweave.rgs;

import io.grpc.Server;
import io.grpc.Status;
import io.grpc.StatusRuntimeException;
import io.grpc.netty.shaded.io.grpc.netty.NettyServerBuilder;
import io.grpc.stub.StreamObserver;
import java.net.InetSocketAddress;
import java.util.concurrent.atomic.AtomicInteger;
import mines.v1.Mines.*;
import mines.v1.MinesServiceGrpc;
import org.junit.jupiter.api.Test;
import tumble.v1.Tumble.*;
import tumble.v1.TumbleServiceGrpc;

import static org.junit.jupiter.api.Assertions.*;

class RevealRoutingTests {

    @Test
    void independentDemoRoutesKeepMovesAndRecoveryInTheirOwnEngine() throws Exception {
        var mines = new GameService(Variant.VARIANT_CASINO);
        var spire = new GameService(Variant.VARIANT_SPIRE);
        Server first = server(mines);
        Server second = server(spire);
        try (var rgs = new RgsTestSupport("demo", "", endpoint(first), "", "--MINES_ENGINE_URL=" + endpoint(first),
                "--SPIRE_ENGINE_URL=" + endpoint(second))) {
            for (Variant variant : new Variant[] { Variant.VARIANT_CASINO, Variant.VARIANT_SPIRE }) {
                String prefix = variant == Variant.VARIANT_SPIRE ? "/spire" : "";
                var start = StartRequest.newBuilder()
                    .setRequestId("same-id")
                    .setBetMinor(100)
                    .setMineCount(1)
                    .setVariant(variant)
                    .build();
                assertEquals(variant,
                        rgs.call(MinesServiceGrpc.getStartMethod(), null, start, prefix).getRound().getVariant());
                var move = MoveRequest.newBuilder().setRoundId("same-id").setVersion(1).setTile(0).build();
                assertEquals(variant,
                        rgs.call(MinesServiceGrpc.getMoveMethod(), null, move, prefix).getRound().getVariant());
                var get = GetRoundRequest.newBuilder().setRoundId("same-id").build();
                assertEquals(variant,
                        rgs.call(MinesServiceGrpc.getGetRoundMethod(), null, get, prefix).getRound().getVariant());
                var wrong = start.toBuilder()
                    .setVariant(variant == Variant.VARIANT_SPIRE ? Variant.VARIANT_CASINO : Variant.VARIANT_SPIRE)
                    .build();
                assertEquals(Status.Code.INVALID_ARGUMENT,
                        assertThrows(StatusRuntimeException.class,
                                () -> rgs.call(MinesServiceGrpc.getStartMethod(), null, wrong, prefix))
                            .getStatus()
                            .getCode());
            }
            assertEquals(3, mines.calls.get());
            assertEquals(3, spire.calls.get());
            second.shutdownNow();
            assertEquals(Variant.VARIANT_CASINO, rgs
                .call(MinesServiceGrpc.getGetRoundMethod(), null,
                        GetRoundRequest.newBuilder().setRoundId("same-id").build())
                .getRound()
                .getVariant());
        }
        finally {
            first.shutdownNow();
            second.shutdownNow();
        }
    }

    private static Server server(GameService game) throws Exception {
        return NettyServerBuilder.forAddress(new InetSocketAddress("127.0.0.1", 0))
            .addService(game)
            .addService(new TumbleServiceGrpc.TumbleServiceImplBase() {
                @Override
                public void health(HealthRequest request, StreamObserver<HealthResponse> response) {
                    response.onNext(HealthResponse.newBuilder().setOk(true).setDemo(true).build());
                    response.onCompleted();
                }
            })
            .build()
            .start();
    }

    private static String endpoint(Server server) {
        return "http://127.0.0.1:" + server.getPort();
    }

    private static final class GameService extends MinesServiceGrpc.MinesServiceImplBase {

        private final Variant variant;

        private final AtomicInteger calls = new AtomicInteger();

        GameService(Variant variant) {
            this.variant = variant;
        }

        private Snapshot snapshot() {
            calls.incrementAndGet();
            return Snapshot.newBuilder().setVariant(variant).build();
        }

        @Override
        public void start(StartRequest request, StreamObserver<StartResponse> response) {
            response.onNext(StartResponse.newBuilder().setRound(snapshot()).build());
            response.onCompleted();
        }

        @Override
        public void move(MoveRequest request, StreamObserver<MoveResponse> response) {
            response.onNext(MoveResponse.newBuilder().setRound(snapshot()).build());
            response.onCompleted();
        }

        @Override
        public void getRound(GetRoundRequest request, StreamObserver<GetRoundResponse> response) {
            response.onNext(GetRoundResponse.newBuilder().setRound(snapshot()).build());
            response.onCompleted();
        }

    }

}
