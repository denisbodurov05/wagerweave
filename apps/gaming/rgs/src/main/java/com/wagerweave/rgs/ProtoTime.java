package com.wagerweave.rgs;

import com.google.protobuf.Timestamp;
import java.time.OffsetDateTime;

public final class ProtoTime {

    private ProtoTime() {
    }

    public static Timestamp from(OffsetDateTime value) {
        return Timestamp.newBuilder().setSeconds(value.toEpochSecond()).setNanos(value.getNano()).build();
    }

}
