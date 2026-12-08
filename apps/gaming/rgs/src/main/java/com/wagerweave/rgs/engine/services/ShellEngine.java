package com.wagerweave.rgs.engine.services;

import com.wagerweave.rgs.Tokens;
import com.wagerweave.rgs.engine.api.ShellGateway;
import io.grpc.ManagedChannel;
import io.grpc.Metadata;
import io.grpc.Status;
import io.grpc.netty.shaded.io.grpc.netty.NettyChannelBuilder;
import io.grpc.stub.MetadataUtils;
import jakarta.annotation.PreDestroy;
import java.net.URI;
import java.util.concurrent.TimeUnit;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;
import shell.v1.Shell.OpenRequest;
import shell.v1.Shell.PickRequest;
import shell.v1.Shell.QuoteRequest;
import shell.v1.Shell.QuoteResponse;
import shell.v1.Shell.State;
import shell.v1.ShellEngineServiceGrpc;

@Component
@ConditionalOnProperty(name = "rgs.mode", havingValue = "sandbox")
class ShellEngine implements ShellGateway {

    private final ManagedChannel channel;

    private final ShellEngineServiceGrpc.ShellEngineServiceBlockingStub service;

    ShellEngine(@Value("${SHELL_ENGINE_URL:}") String url, @Value("${SHELL_ENGINE_TOKEN:}") String token) {
        if (url.isBlank()) {
            channel = null;
            service = null;
            return;
        }
        URI endpoint = URI.create(url);
        boolean tls = "https".equals(endpoint.getScheme());
        if ((!tls && !"http".equals(endpoint.getScheme())) || endpoint.getHost() == null
                || endpoint.getRawUserInfo() != null || endpoint.getRawQuery() != null
                || endpoint.getRawFragment() != null
                || !(endpoint.getPath().isEmpty() || endpoint.getPath().equals("/"))) {
            throw new IllegalArgumentException("SHELL_ENGINE_URL must be an HTTP or HTTPS origin");
        }
        if (!Tokens.valid(token)) {
            throw new IllegalArgumentException("SHELL_ENGINE_TOKEN must be a URL-safe token of 32 to 128 characters");
        }
        int port = endpoint.getPort() >= 0 ? endpoint.getPort() : tls ? 443 : 80;
        var builder = NettyChannelBuilder.forAddress(endpoint.getHost(), port).disableRetry();
        channel = (tls ? builder.useTransportSecurity() : builder.usePlaintext()).build();
        var metadata = new Metadata();
        metadata.put(Metadata.Key.of("authorization", Metadata.ASCII_STRING_MARSHALLER), "Bearer " + token);
        service = ShellEngineServiceGrpc.newBlockingStub(channel)
            .withInterceptors(MetadataUtils.newAttachHeadersInterceptor(metadata));
    }

    @Override
    public QuoteResponse quote(QuoteRequest request) {
        return engine().withDeadlineAfter(2, TimeUnit.SECONDS).quote(request);
    }

    @Override
    public State open(OpenRequest request) {
        return engine().withDeadlineAfter(5, TimeUnit.SECONDS).open(request).getState();
    }

    @Override
    public State pick(PickRequest request) {
        return engine().withDeadlineAfter(5, TimeUnit.SECONDS).pick(request).getState();
    }

    private ShellEngineServiceGrpc.ShellEngineServiceBlockingStub engine() {
        if (service == null) {
            throw Status.UNAVAILABLE.withDescription("Shell engine is not configured").asRuntimeException();
        }
        return service;
    }

    @PreDestroy
    void close() {
        if (channel != null) {
            channel.shutdownNow();
        }
    }

}
