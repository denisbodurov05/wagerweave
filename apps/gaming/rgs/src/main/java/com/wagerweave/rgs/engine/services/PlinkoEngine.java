package com.wagerweave.rgs.engine.services;

import com.wagerweave.rgs.Tokens;
import com.wagerweave.rgs.engine.api.PlinkoGateway;
import io.grpc.ManagedChannel;
import io.grpc.Metadata;
import io.grpc.Status;
import io.grpc.netty.shaded.io.grpc.netty.NettyChannelBuilder;
import io.grpc.stub.MetadataUtils;
import jakarta.annotation.PreDestroy;
import java.net.URI;
import java.util.concurrent.TimeUnit;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import plinko.v1.Plinko.*;
import plinko.v1.PlinkoServiceGrpc;
import plinko.v1.PlinkoSettlementServiceGrpc;

@Component
class PlinkoEngine implements PlinkoGateway {

    private final ManagedChannel channel;

    private final PlinkoServiceGrpc.PlinkoServiceBlockingStub demo;

    private final PlinkoSettlementServiceGrpc.PlinkoSettlementServiceBlockingStub settlement;

    PlinkoEngine(@Value("${PLINKO_ENGINE_URL:}") String url, @Value("${PLINKO_ENGINE_TOKEN:}") String token,
            @Value("${rgs.mode}") String mode) {
        if (url.isBlank() && mode.equals("demo")) {
            url = "http://127.0.0.1:9092";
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
            throw new IllegalArgumentException("PLINKO_ENGINE_URL must be an HTTP or HTTPS origin");
        }
        boolean sandbox = mode.equals("sandbox");
        if (sandbox && !Tokens.valid(token)) {
            throw new IllegalArgumentException("PLINKO_ENGINE_TOKEN must be a URL-safe token of 32 to 128 characters");
        }
        int port = endpoint.getPort() >= 0 ? endpoint.getPort() : tls ? 443 : 80;
        var builder = NettyChannelBuilder.forAddress(endpoint.getHost(), port).disableRetry();
        channel = (tls ? builder.useTransportSecurity() : builder.usePlaintext()).build();
        demo = PlinkoServiceGrpc.newBlockingStub(channel);
        var stub = PlinkoSettlementServiceGrpc.newBlockingStub(channel);
        if (sandbox) {
            var metadata = new Metadata();
            metadata.put(Metadata.Key.of("authorization", Metadata.ASCII_STRING_MARSHALLER), "Bearer " + token);
            stub = stub.withInterceptors(MetadataUtils.newAttachHeadersInterceptor(metadata));
        }
        settlement = stub;
    }

    @Override
    public Board board() {
        requireEngine();
        return demo.withDeadlineAfter(2, TimeUnit.SECONDS).getBoard(GetBoardRequest.getDefaultInstance());
    }

    @Override
    public DropResponse drop(DropRequest request) {
        requireEngine();
        return demo.withDeadlineAfter(8, TimeUnit.SECONDS).drop(request);
    }

    @Override
    public Board quote(QuoteRequest request) {
        requireEngine();
        return settlement.withDeadlineAfter(2, TimeUnit.SECONDS).quote(request);
    }

    @Override
    public Resolution resolve(ResolveRequest request) {
        requireEngine();
        return settlement.withDeadlineAfter(8, TimeUnit.SECONDS).resolve(request);
    }

    private void requireEngine() {
        if (channel == null) {
            throw Status.UNAVAILABLE.withDescription("Plinko engine is not configured").asRuntimeException();
        }
    }

    @PreDestroy
    void close() {
        if (channel != null) {
            channel.shutdownNow();
        }
    }

}
