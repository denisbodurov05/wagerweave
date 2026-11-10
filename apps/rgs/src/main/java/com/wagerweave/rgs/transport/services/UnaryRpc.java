package com.wagerweave.rgs.transport.services;

import com.google.protobuf.Message;
import com.wagerweave.rgs.transport.enums.RpcEncoding;
import io.grpc.Context;
import io.grpc.Status;
import io.grpc.StatusRuntimeException;
import jakarta.annotation.PreDestroy;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.net.URLEncoder;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ScheduledThreadPoolExecutor;
import java.util.concurrent.TimeUnit;
import java.util.function.Function;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Component;
import tools.jackson.databind.json.JsonMapper;

@Component
public class UnaryRpc {

    private static final Logger LOG = LoggerFactory.getLogger(UnaryRpc.class);

    private static final Status INTERNAL_ERROR = Status.INTERNAL.withDescription("RGS could not complete the request");

    private final ScheduledThreadPoolExecutor deadlines = new ScheduledThreadPoolExecutor(1,
            Thread.ofPlatform().daemon().name("rgs-rpc-deadline").factory());

    private final JsonMapper json;

    UnaryRpc(JsonMapper json) {
        this.json = json;
        deadlines.setRemoveOnCancelPolicy(true);
    }

    public <T extends Message> ResponseEntity<byte[]> handle(HttpServletRequest http, T prototype,
            Function<T, ? extends Message> operation) {
        var format = RpcEncoding.from(http.getContentType());
        if (format.isEmpty()) {
            return unsupported();
        }
        RpcEncoding encoding = format.get();
        UnaryRequest request = new UnaryRequest(http, encoding.framed(), encoding.json());
        Context.CancellableContext context = Context.current().withDeadlineAfter(12, TimeUnit.SECONDS, deadlines);
        try {
            Message result = context.call(() -> operation.apply(request.read(prototype)));
            byte[] body = request.encode(result);
            if (encoding.framed()) {
                byte[] message = UnaryRequest.frame(0, body);
                byte[] trailers = trailers(Status.OK);
                body = ByteBuffer.allocate(message.length + trailers.length).put(message).put(trailers).array();
            }
            return response(200, encoding.mediaType()).body(body);
        }
        catch (Exception error) {
            return failure(encoding, publicStatus(http, error));
        }
        finally {
            context.cancel(null);
        }
    }

    public ResponseEntity<byte[]> unimplemented(HttpServletRequest http) {
        return RpcEncoding.from(http.getContentType())
            .map(encoding -> failure(encoding, Status.UNIMPLEMENTED))
            .orElseGet(UnaryRpc::unsupported);
    }

    public void writeFailure(HttpServletRequest http, HttpServletResponse servlet, Status status) throws IOException {
        var result = RpcEncoding.from(http.getContentType())
            .map(encoding -> failure(encoding, status))
            .orElseGet(UnaryRpc::unsupported);
        servlet.setStatus(result.getStatusCode().value());
        result.getHeaders().forEach((name, values) -> values.forEach(value -> servlet.setHeader(name, value)));
        if (result.getBody() != null) {
            servlet.getOutputStream().write(result.getBody());
        }
    }

    public Status publicStatus(HttpServletRequest http, Exception error) {
        if (error instanceof StatusRuntimeException rpcError) {
            Status status = rpcError.getStatus();
            if (status.getCode() != Status.Code.INTERNAL && status.getCode() != Status.Code.UNKNOWN) {
                return status;
            }
        }
        // Requests may contain bearer or replacement credentials. Log the error type
        // without the payload.
        LOG.error("RPC {} failed with {}", http.getRequestURI(), error.getClass().getSimpleName());
        return INTERNAL_ERROR;
    }

    private ResponseEntity<byte[]> failure(RpcEncoding encoding, Status status) {
        if (encoding.framed()) {
            return response(200, encoding.mediaType()).body(trailers(status));
        }
        int http = switch (status.getCode()) {
            case INVALID_ARGUMENT, FAILED_PRECONDITION, OUT_OF_RANGE -> 400;
            case UNAUTHENTICATED -> 401;
            case PERMISSION_DENIED -> 403;
            case NOT_FOUND -> 404;
            case ALREADY_EXISTS, ABORTED -> 409;
            case RESOURCE_EXHAUSTED -> 429;
            case CANCELLED -> 499;
            case UNIMPLEMENTED -> 501;
            case UNAVAILABLE -> 503;
            case DEADLINE_EXCEEDED -> 504;
            default -> 500;
        };
        String code = status.getCode().name().toLowerCase(Locale.ROOT);
        String description = status.getDescription() == null ? code : status.getDescription();
        var headers = response(http, "application/json");
        if (http == 401) {
            headers.header("WWW-Authenticate", "Bearer");
        }
        return headers.body(json.writeValueAsBytes(Map.of("code", code, "message", description)));
    }

    private static ResponseEntity.BodyBuilder response(int code, String mediaType) {
        return ResponseEntity.status(code).header("Content-Type", mediaType).header("Cache-Control", "no-store");
    }

    private static ResponseEntity<byte[]> unsupported() {
        return ResponseEntity.status(415).header("Cache-Control", "no-store").build();
    }

    private static byte[] trailers(Status status) {
        String trailer = "grpc-status: " + status.getCode().value() + "\r\n";
        if (status.getDescription() != null) {
            String encoded = URLEncoder.encode(status.getDescription(), StandardCharsets.UTF_8).replace("+", "%20");
            trailer += "grpc-message: " + encoded + "\r\n";
        }
        return UnaryRequest.frame(0x80, trailer.getBytes(StandardCharsets.US_ASCII));
    }

    @PreDestroy
    void close() {
        deadlines.shutdownNow();
    }

}
