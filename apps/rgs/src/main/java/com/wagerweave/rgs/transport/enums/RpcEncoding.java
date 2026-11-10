package com.wagerweave.rgs.transport.enums;

import java.util.Locale;
import java.util.Optional;

public enum RpcEncoding {

    CONNECT_JSON("application/json", false, true), CONNECT_PROTO("application/proto", false, false),
    GRPC_WEB("application/grpc-web", true, false), GRPC_WEB_PROTO("application/grpc-web+proto", true, false),
    GRPC_WEB_JSON("application/grpc-web+json", true, true);

    private final String mediaType;

    private final boolean framed;

    private final boolean json;

    RpcEncoding(String mediaType, boolean framed, boolean json) {
        this.mediaType = mediaType;
        this.framed = framed;
        this.json = json;
    }

    public static Optional<RpcEncoding> from(String contentType) {
        if (contentType == null) {
            return Optional.empty();
        }
        String mediaType = contentType.split(";", 2)[0].strip().toLowerCase(Locale.ROOT);
        return switch (mediaType) {
            case "application/json" -> Optional.of(CONNECT_JSON);
            case "application/proto" -> Optional.of(CONNECT_PROTO);
            case "application/grpc-web" -> Optional.of(GRPC_WEB);
            case "application/grpc-web+proto" -> Optional.of(GRPC_WEB_PROTO);
            case "application/grpc-web+json" -> Optional.of(GRPC_WEB_JSON);
            default -> Optional.empty();
        };
    }

    public String mediaType() {
        return mediaType;
    }

    public boolean framed() {
        return framed;
    }

    public boolean json() {
        return json;
    }

}
