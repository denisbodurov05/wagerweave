package com.wagerweave.rgs.catalog.api;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.regex.Pattern;
import rgs.v1.Rgs.Offer;
import rgs.v1.Rgs.PublishOfferRequest;

public interface OfferCatalog {

    record Revision(UUID id, int number) {
    }

    List<Offer> list(UUID operator);

    Offer revision(UUID operator, UUID id, int revision);

    default Offer publish(UUID operator, PublishOfferRequest request) {
        return publish(operator, request, "");
    }

    Offer publish(UUID operator, PublishOfferRequest request, String staff);

    default Offer setEnabled(UUID operator, String key, boolean enabled) {
        return setEnabled(operator, key, enabled, "");
    }

    Offer setEnabled(UUID operator, String key, boolean enabled, String staff);

    Optional<Revision> activeOffer(UUID operator, String key);

    // Called within wager admission to prevent an offer change before the debit commits.
    Optional<Long> lockWagerPrice(UUID operator, UUID offer, int revision, int mode, long baseBet);

    static boolean validKey(String key) {
        return Pattern.matches("[a-z0-9][a-z0-9-]{0,62}", key);
    }

}
