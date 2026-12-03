package com.wagerweave.rgs.wallet.enums;

public enum WalletEntryKind {

    OPENING("opening"), DEBIT("debit"), CREDIT("credit"), ROLLBACK("rollback"), PROMOTION("promotion");

    private final String key;

    WalletEntryKind(String key) {
        this.key = key;
    }

    public String key() {
        return key;
    }

}
