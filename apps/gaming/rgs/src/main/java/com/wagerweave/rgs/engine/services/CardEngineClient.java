package com.wagerweave.rgs.engine.services;

import cards.v1.Cards.*;
import cards.v1.CardsEngineServiceGrpc;
import cards.v1.CardsServiceGrpc;
import com.wagerweave.rgs.Tokens;
import io.grpc.ManagedChannel;
import io.grpc.Metadata;
import io.grpc.Status;
import io.grpc.netty.shaded.io.grpc.netty.NettyChannelBuilder;
import io.grpc.stub.MetadataUtils;
import jakarta.annotation.PreDestroy;
import java.net.URI;
import java.util.concurrent.TimeUnit;

class CardEngineClient {

    private final String name;

    private final ManagedChannel channel;

    private final CardsServiceGrpc.CardsServiceBlockingStub demo;

    private final CardsEngineServiceGrpc.CardsEngineServiceBlockingStub settlement;

    CardEngineClient(String name, String url, String token, String mode, int defaultPort) {
        this.name = name;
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
        if (mode.equals("sandbox") && !Tokens.valid(token)) {
            throw new IllegalArgumentException(name + "_ENGINE_TOKEN must be a URL-safe token of 32 to 128 characters");
        }
        int port = endpoint.getPort() >= 0 ? endpoint.getPort() : tls ? 443 : 80;
        var builder = NettyChannelBuilder.forAddress(endpoint.getHost(), port).disableRetry();
        channel = (tls ? builder.useTransportSecurity() : builder.usePlaintext()).build();
        demo = CardsServiceGrpc.newBlockingStub(channel);
        var headers = new Metadata();
        headers.put(Metadata.Key.of("authorization", Metadata.ASCII_STRING_MARSHALLER), "Bearer " + token);
        settlement = CardsEngineServiceGrpc.newBlockingStub(channel)
            .withInterceptors(MetadataUtils.newAttachHeadersInterceptor(headers));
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
        return round(request, 3);
    }

    GetRoundResponse round(GetRoundRequest request, int deadlineSeconds) {
        requireEngine();
        return demo.withDeadlineAfter(deadlineSeconds, TimeUnit.SECONDS).getRound(request);
    }

    public QuoteResponse quote(QuoteRequest request) {
        requireEngine();
        return settlement.withDeadlineAfter(2, TimeUnit.SECONDS).quote(request);
    }

    public State open(OpenRequest request) {
        requireEngine();
        return settlement.withDeadlineAfter(3, TimeUnit.SECONDS).open(request).getState();
    }

    public State apply(ApplyRequest request) {
        requireEngine();
        return settlement.withDeadlineAfter(3, TimeUnit.SECONDS).apply(request).getState();
    }

    boolean configured() {
        return channel != null;
    }

    private void requireEngine() {
        if (!configured()) {
            throw Status.UNAVAILABLE.withDescription(name + " engine is not configured").asRuntimeException();
        }
    }

    @PreDestroy
    void close() {
        if (channel != null) {
            channel.shutdownNow();
        }
    }

}
