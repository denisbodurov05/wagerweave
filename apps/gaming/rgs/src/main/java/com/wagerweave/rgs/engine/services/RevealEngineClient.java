package com.wagerweave.rgs.engine.services;

import jakarta.annotation.PreDestroy;

import com.wagerweave.rgs.Tokens;
import io.grpc.ManagedChannel;
import io.grpc.Metadata;
import io.grpc.Status;
import io.grpc.netty.shaded.io.grpc.netty.NettyChannelBuilder;
import io.grpc.stub.MetadataUtils;
import java.net.URI;
import java.util.concurrent.TimeUnit;
import mines.v1.Mines.*;
import mines.v1.MinesServiceGrpc;
import mines.v1.MinesEngineServiceGrpc;

class RevealEngineClient {

    private final ManagedChannel channel;

    private final MinesServiceGrpc.MinesServiceBlockingStub demo;

    private final MinesEngineServiceGrpc.MinesEngineServiceBlockingStub settlement;

    RevealEngineClient(String name, String url, String token, String mode, int defaultPort) {
        if (url.isBlank() && mode.equals("demo")) {
            url = "http://127.0.0.1:" + defaultPort;
        }
        if (url.isBlank()) {
            channel = null;
            demo = null;
            settlement = null;
            return;
        }
        URI endpoint = URI.create(url);
        boolean tls = "https".equals(endpoint.getScheme());
        if ((!tls && !"http".equals(endpoint.getScheme())) || endpoint.getHost() == null
                || endpoint.getRawUserInfo() != null || endpoint.getRawQuery() != null
                || endpoint.getRawFragment() != null
                || !(endpoint.getPath().isEmpty() || endpoint.getPath().equals("/"))) {
            throw new IllegalArgumentException(name + "_ENGINE_URL must be an HTTP or HTTPS origin");
        }
        boolean sandbox = mode.equals("sandbox");
        if (sandbox && !Tokens.valid(token)) {
            throw new IllegalArgumentException(name + "_ENGINE_TOKEN must be a URL-safe token of 32 to 128 characters");
        }
        int port = endpoint.getPort() >= 0 ? endpoint.getPort() : tls ? 443 : 80;
        var builder = NettyChannelBuilder.forAddress(endpoint.getHost(), port).disableRetry();
        channel = (tls ? builder.useTransportSecurity() : builder.usePlaintext()).build();
        demo = MinesServiceGrpc.newBlockingStub(channel);
        var stub = MinesEngineServiceGrpc.newBlockingStub(channel);
        if (sandbox) {
            var metadata = new Metadata();
            metadata.put(Metadata.Key.of("authorization", Metadata.ASCII_STRING_MARSHALLER), "Bearer " + token);
            stub = stub.withInterceptors(MetadataUtils.newAttachHeadersInterceptor(metadata));
        }
        settlement = stub;
    }

    public StartResponse start(StartRequest request) {
        requireEngine();
        return demo.withDeadlineAfter(3, TimeUnit.SECONDS).start(request);
    }

    public MoveResponse move(MoveRequest request) {
        requireEngine();
        return demo.withDeadlineAfter(3, TimeUnit.SECONDS).move(request);
    }

    public GetRoundResponse round(GetRoundRequest request) {
        requireEngine();
        return demo.withDeadlineAfter(3, TimeUnit.SECONDS).getRound(request);
    }

    public QuoteResponse quote(QuoteRequest request) {
        requireEngine();
        return settlement.withDeadlineAfter(2, TimeUnit.SECONDS).quote(request);
    }

    public State open(OpenRequest request) {
        requireEngine();
        return settlement.withDeadlineAfter(2, TimeUnit.SECONDS).open(request).getState();
    }

    public State apply(ApplyRequest request) {
        requireEngine();
        return settlement.withDeadlineAfter(2, TimeUnit.SECONDS).apply(request).getState();
    }

    private void requireEngine() {
        if (channel == null) {
            throw Status.UNAVAILABLE.withDescription("Game engine is not configured").asRuntimeException();
        }
    }

    @PreDestroy
    void close() {
        if (channel != null) {
            channel.shutdownNow();
        }
    }

}
