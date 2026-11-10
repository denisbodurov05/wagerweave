package com.wagerweave.rgs.engine.services;

import com.wagerweave.rgs.Tokens;
import com.wagerweave.rgs.engine.api.TumbleGateway;
import io.grpc.ManagedChannel;
import io.grpc.Metadata;
import io.grpc.Status;
import io.grpc.StatusRuntimeException;
import io.grpc.netty.shaded.io.grpc.netty.NettyChannelBuilder;
import io.grpc.stub.MetadataUtils;
import jakarta.annotation.PreDestroy;
import java.net.URI;
import java.util.concurrent.TimeUnit;
import java.util.function.Supplier;
import org.springframework.core.env.Environment;
import org.springframework.stereotype.Component;
import tumble.v1.Tumble.*;
import tumble.v1.TumbleServiceGrpc;
import tumble.v1.TumbleSettlementServiceGrpc;

@Component
class TumbleEngine implements TumbleGateway {

    private final ManagedChannel channel;

    private final TumbleServiceGrpc.TumbleServiceBlockingStub demo;

    private final TumbleSettlementServiceGrpc.TumbleSettlementServiceBlockingStub settlement;

    private final boolean sandbox;

    public TumbleEngine(Environment env) {
        String mode = env.getRequiredProperty("rgs.mode");
        if (!mode.equals("demo") && !mode.equals("sandbox")) {
            throw new IllegalArgumentException("RGS_MODE must be demo or sandbox");
        }
        sandbox = mode.equals("sandbox");
        String token = env.getProperty("TUMBLE_ENGINE_TOKEN");
        if (sandbox && !Tokens.valid(token)) {
            throw new IllegalArgumentException("TUMBLE_ENGINE_TOKEN must be a URL-safe token of 32 to 128 characters");
        }
        URI endpoint = URI.create(env.getProperty("TUMBLE_ENGINE_URL", "http://127.0.0.1:9091"));
        boolean tls = "https".equals(endpoint.getScheme());
        if ((!tls && !"http".equals(endpoint.getScheme())) || endpoint.getHost() == null
                || endpoint.getRawUserInfo() != null || endpoint.getRawQuery() != null
                || endpoint.getRawFragment() != null
                || !(endpoint.getPath().isEmpty() || endpoint.getPath().equals("/"))) {
            throw new IllegalArgumentException("TUMBLE_ENGINE_URL must be an HTTP or HTTPS origin");
        }
        int port = endpoint.getPort() >= 0 ? endpoint.getPort() : tls ? 443 : 80;
        NettyChannelBuilder builder = NettyChannelBuilder.forAddress(endpoint.getHost(), port).disableRetry();
        channel = (tls ? builder.useTransportSecurity() : builder.usePlaintext()).build();
        demo = TumbleServiceGrpc.newBlockingStub(channel);
        var stub = TumbleSettlementServiceGrpc.newBlockingStub(channel);
        if (sandbox) {
            Metadata auth = new Metadata();
            auth.put(Metadata.Key.of("authorization", Metadata.ASCII_STRING_MARSHALLER), "Bearer " + token);
            stub = stub.withInterceptors(MetadataUtils.newAttachHeadersInterceptor(auth));
        }
        settlement = stub;
    }

    public boolean sandbox() {
        return sandbox;
    }

    public SpinResponse spin(SpinRequest request) {
        return call(() -> demo.withDeadlineAfter(8, TimeUnit.SECONDS).spin(request));
    }

    public HealthResponse health(HealthRequest request) {
        return call(() -> demo.withDeadlineAfter(2, TimeUnit.SECONDS).health(request));
    }

    public QuoteWagerResponse quote(QuoteWagerRequest request) {
        return call(() -> settlement.withDeadlineAfter(2, TimeUnit.SECONDS).quoteWager(request));
    }

    public RoundResolution resolve(RoundInput input) {
        return call(() -> settlement.withDeadlineAfter(8, TimeUnit.SECONDS)
            .resolveRound(ResolveRoundRequest.newBuilder().setRound(input).build())
            .getResolution());
    }

    public RoundResolution voidRound(RoundInput input) {
        return call(() -> settlement.withDeadlineAfter(8, TimeUnit.SECONDS)
            .voidRound(VoidRoundRequest.newBuilder().setRound(input).build())
            .getResolution());
    }

    private static <T> T call(Supplier<T> rpc) {
        try {
            return rpc.get();
        }
        catch (StatusRuntimeException error) {
            throw switch (error.getStatus().getCode()) {
                case UNAVAILABLE, UNKNOWN ->
                    Status.UNAVAILABLE.withDescription("Tumble engine is unavailable").asRuntimeException();
                default -> error;
            };
        }
    }

    @PreDestroy
    void close() {
        channel.shutdownNow();
    }

}
