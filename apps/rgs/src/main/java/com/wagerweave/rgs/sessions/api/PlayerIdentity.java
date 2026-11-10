package com.wagerweave.rgs.sessions.api;

import java.time.OffsetDateTime;
import java.util.UUID;

public record PlayerIdentity(UUID id, UUID operator, UUID player, UUID offer, int revision, OffsetDateTime expiresAt) {
}
