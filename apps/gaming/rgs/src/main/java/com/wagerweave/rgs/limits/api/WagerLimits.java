package com.wagerweave.rgs.limits.api;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

public interface WagerLimits {

    record Rule(UUID id, String game, String playerReference, Long maxWagerMinor, boolean blocked, boolean enabled,
            String reason, String updatedBy, OffsetDateTime updatedAt) {
    }

    record Change(String game, String playerReference, Long maxWagerMinor, Boolean blocked, Boolean enabled,
            String reason) {
    }

    List<Rule> list(UUID operator, String game, String playerReference);

    Rule save(UUID operator, Change change, String staff);

    void requireLaunch(UUID operator, UUID offer, String game, String playerReference);

    void requireWager(UUID operator, String game, UUID player, long wagerMinor);

}
