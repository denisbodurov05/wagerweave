package com.wagerweave.rgs.transport.services;

import com.google.protobuf.ByteString;
import com.google.protobuf.InvalidProtocolBufferException;
import com.google.protobuf.Message;
import com.google.protobuf.util.JsonFormat;
import io.grpc.Status;
import jakarta.servlet.http.HttpServletRequest;
import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;

record UnaryRequest(HttpServletRequest http, boolean framed, boolean json) {

    private static final int BODY_LIMIT = 4096;

    private static final int FRAME_HEADER = 5;

    @SuppressWarnings("unchecked") // The builder comes from the supplied generated
                                   // message type.
    <T extends Message> T read(T prototype) throws IOException {
        int header = framed ? FRAME_HEADER : 0;
        byte[] body = http.getInputStream().readNBytes(BODY_LIMIT + header + 1);
        if (body.length > BODY_LIMIT + header) {
            throw Status.RESOURCE_EXHAUSTED.withDescription("request body exceeds 4096 bytes").asRuntimeException();
        }
        if (framed && (body.length < FRAME_HEADER || body[0] != 0
                || ByteBuffer.wrap(body, 1, 4).getInt() != body.length - FRAME_HEADER)) {
            throw Status.INVALID_ARGUMENT.withDescription("invalid unary gRPC-Web request frame").asRuntimeException();
        }
        Message.Builder builder = prototype.newBuilderForType();
        try {
            if (json) {
                ByteString encoded = ByteString.copyFrom(body, header, body.length - header);
                if (!encoded.isValidUtf8()) {
                    throw Status.INVALID_ARGUMENT.withDescription("invalid UTF-8 in request").asRuntimeException();
                }
                JsonFormat.parser().merge(encoded.toStringUtf8(), builder);
            }
            else {
                builder.mergeFrom(body, header, body.length - header);
            }
            return (T) builder.build();
        }
        catch (InvalidProtocolBufferException error) {
            throw Status.INVALID_ARGUMENT.withDescription("invalid request message").asRuntimeException();
        }
    }

    static byte[] frame(int flags, byte[] payload) {
        return ByteBuffer.allocate(FRAME_HEADER + payload.length)
            .put((byte) flags)
            .putInt(payload.length)
            .put(payload)
            .array();
    }

    byte[] encode(Message message) throws IOException {
        return json
                ? JsonFormat.printer().omittingInsignificantWhitespace().print(message).getBytes(StandardCharsets.UTF_8)
                : message.toByteArray();
    }
}
