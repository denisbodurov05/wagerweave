package com.wagerweave.rgs.engine.services;

import com.wagerweave.rgs.Tokens;
import com.wagerweave.rgs.engine.api.WheelGateway;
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
import wheel.v1.Wheel.GetPaytableRequest;
import wheel.v1.Wheel.GetPaytableResponse;
import wheel.v1.Wheel.Paytable;
import wheel.v1.Wheel.QuoteRequest;
import wheel.v1.Wheel.ResolveRequest;
import wheel.v1.Wheel.ResolveResponse;
import wheel.v1.Wheel.SpinRequest;
import wheel.v1.Wheel.SpinResponse;
import wheel.v1.WheelServiceGrpc;
import wheel.v1.WheelSettlementServiceGrpc;

@Component
class WheelEngine implements WheelGateway {

    private final ManagedChannel channel;

    private final WheelServiceGrpc.WheelServiceBlockingStub demo;

    private final WheelSettlementServiceGrpc.WheelSettlementServiceBlockingStub settlement;

    WheelEngine(@Value("${WHEEL_ENGINE_URL:}") String url, @Value("${WHEEL_ENGINE_TOKEN:}") String token,
            @Value("${rgs.mode}") String mode) {
        if (url.isBlank() && mode.equals("demo")) {
            url = "http://127.0.0.1:9098";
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
            throw new IllegalArgumentException("WHEEL_ENGINE_URL must be an HTTP or HTTPS origin");
        }
        boolean sandbox = mode.equals("sandbox");
        if (sandbox && !Tokens.valid(token)) {
            throw new IllegalArgumentException("WHEEL_ENGINE_TOKEN must be a URL-safe token of 32 to 128 characters");
        }
        int port = endpoint.getPort() >= 0 ? endpoint.getPort() : tls ? 443 : 80;
        var builder = NettyChannelBuilder.forAddress(endpoint.getHost(), port).disableRetry();
        channel = (tls ? builder.useTransportSecurity() : builder.usePlaintext()).build();
        demo = WheelServiceGrpc.newBlockingStub(channel);
        var stub = WheelSettlementServiceGrpc.newBlockingStub(channel);
        if (sandbox) {
            var metadata = new Metadata();
            metadata.put(Metadata.Key.of("authorization", Metadata.ASCII_STRING_MARSHALLER), "Bearer " + token);
            stub = stub.withInterceptors(MetadataUtils.newAttachHeadersInterceptor(metadata));
        }
        settlement = stub;
    }

    @Override
    public GetPaytableResponse paytable() {
        requireEngine();
        return demo.withDeadlineAfter(2, TimeUnit.SECONDS).getPaytable(GetPaytableRequest.getDefaultInstance());
    }

    @Override
    public SpinResponse spin(SpinRequest request) {
        requireEngine();
        return demo.withDeadlineAfter(8, TimeUnit.SECONDS).spin(request);
    }

    @Override
    public Paytable quote(QuoteRequest request) {
        requireEngine();
        return settlement.withDeadlineAfter(2, TimeUnit.SECONDS).quote(request).getPaytable();
    }

    @Override
    public ResolveResponse resolve(ResolveRequest request) {
        requireEngine();
        return settlement.withDeadlineAfter(8, TimeUnit.SECONDS).resolve(request);
    }

    private void requireEngine() {
        if (channel == null) {
            throw Status.UNAVAILABLE.withDescription("Wheel engine is not configured").asRuntimeException();
        }
    }

    @PreDestroy
    void close() {
        if (channel != null) {
            channel.shutdownNow();
        }
    }

}
