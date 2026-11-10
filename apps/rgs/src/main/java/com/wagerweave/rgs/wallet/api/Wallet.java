package com.wagerweave.rgs.wallet.api;

import java.util.List;
import java.util.UUID;
import rgs.v1.Rgs.WalletEntry;

public interface Wallet {

    record Debit(boolean applied, long balance) {
    }

    boolean isSeamless(UUID operator);

    void open(UUID operator, UUID player);

    long balance(UUID operator, UUID player);

    // Sandbox writes join the caller's transaction. Seamless writes run outside it
    // and journal the operation before sending it to the operator.
    Debit debit(UUID operator, UUID player, UUID round, long amount);

    long credit(UUID operator, UUID player, UUID round, long amount);

    long rollback(UUID operator, UUID player, UUID round, long amount);

    List<WalletEntry> entries(UUID operator, UUID round);

}
