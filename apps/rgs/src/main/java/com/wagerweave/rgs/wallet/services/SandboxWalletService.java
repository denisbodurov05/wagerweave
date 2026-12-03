package com.wagerweave.rgs.wallet.services;

import com.wagerweave.rgs.wallet.api.Wallet.Debit;
import com.wagerweave.rgs.wallet.enums.WalletEntryKind;
import com.wagerweave.rgs.wallet.repositories.WalletRepository;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import rgs.v1.Rgs.WalletEntry;

@Service
@ConditionalOnProperty(name = "rgs.mode", havingValue = "sandbox")
class SandboxWalletService {

    private static final long OPENING_BALANCE = 1_000_000;

    private final WalletRepository ledger;

    SandboxWalletService(WalletRepository ledger) {
        this.ledger = ledger;
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public void open(UUID operator, UUID player) {
        if (ledger.open(operator, player, OPENING_BALANCE)) {
            ledger.append(operator, player, null, "opening:" + player, WalletEntryKind.OPENING, OPENING_BALANCE,
                    OPENING_BALANCE);
        }
    }

    public long balance(UUID operator, UUID player) {
        return ledger.balance(operator, player);
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public Debit debit(UUID operator, UUID player, UUID round, long amount) {
        var updated = apply(operator, player, round, WalletEntryKind.DEBIT, amount);
        return new Debit(updated.isPresent(), updated.orElseGet(() -> balance(operator, player)));
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public long credit(UUID operator, UUID player, UUID round, long amount) {
        return apply(operator, player, round, WalletEntryKind.CREDIT, amount).orElseThrow();
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public long rollback(UUID operator, UUID player, UUID round, long amount) {
        return apply(operator, player, round, WalletEntryKind.ROLLBACK, amount).orElseThrow();
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public void promotionalCredit(UUID operator, UUID player, UUID grant, long amount) {
        long balance = ledger.adjustBalance(operator, player, amount).orElseThrow();
        ledger.append(operator, player, null, "promotion:" + grant, WalletEntryKind.PROMOTION, amount, balance);
    }

    public List<WalletEntry> entries(UUID operator, UUID round) {
        return ledger.entries(operator, round);
    }

    private Optional<Long> apply(UUID operator, UUID player, UUID round, WalletEntryKind kind, long amount) {
        if (amount <= 0) {
            throw new IllegalArgumentException("wallet amount must be positive");
        }
        long adjustment = kind == WalletEntryKind.DEBIT ? -amount : amount;
        Optional<Long> balance = ledger.adjustBalance(operator, player, adjustment);
        balance.ifPresent(
                updated -> ledger.append(operator, player, round, round + ":" + kind.key(), kind, adjustment, updated));
        return balance;
    }

}
