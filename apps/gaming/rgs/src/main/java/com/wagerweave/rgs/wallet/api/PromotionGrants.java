package com.wagerweave.rgs.wallet.api;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

public interface PromotionGrants {

    record Credit(UUID id, String playerReference, String game, String label, long amountMinor) {
    }

    record Grant(UUID id, String playerReference, String game, String label, long amountMinor, String balanceAfterMinor,
            String createdBy, OffsetDateTime createdAt) {
    }

    record Page(List<Grant> grants, UUID nextBefore) {
    }

    Page list(UUID operator, String game, String playerReference, UUID before);

    Grant credit(UUID operator, Credit credit, String staff);

}
