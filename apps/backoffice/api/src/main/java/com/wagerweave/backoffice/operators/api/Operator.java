package com.wagerweave.backoffice.operators.api;

import java.util.UUID;

public record Operator(UUID id, String key, boolean seamlessWallet, long enabledOffers) {
}
