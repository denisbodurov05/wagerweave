package com.wagerweave.rgs.wallet.services;

import com.wagerweave.rgs.wallet.api.Wallet;
import com.wagerweave.rgs.wallet.enums.WalletEntryKind;
import com.wagerweave.rgs.wallet.seamless.SeamlessWallet;
import java.util.List;
import java.util.UUID;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import rgs.v1.Rgs.WalletEntry;

@Service
@ConditionalOnProperty(name = "rgs.mode", havingValue = "sandbox")
class WalletService implements Wallet {

    private final JdbcClient db;

    private final SandboxWalletService sandbox;

    private final SeamlessWallet seamless;

    WalletService(JdbcClient db, SandboxWalletService sandbox, SeamlessWallet seamless) {
        this.db = db;
        this.sandbox = sandbox;
        this.seamless = seamless;
    }

    @Override
    public boolean isSeamless(UUID operator) {
        return db.sql("SELECT seamless_wallet FROM rgs.operators WHERE id = ?")
            .param(operator)
            .query(Boolean.class)
            .single();
    }

    @Override
    public void open(UUID operator, UUID player) {
        if (isSeamless(operator)) {
            seamless.requireConfigured();
        }
        else {
            sandbox.open(operator, player);
        }
    }

    @Override
    public long balance(UUID operator, UUID player) {
        return isSeamless(operator) ? seamless.balance(operator, player) : sandbox.balance(operator, player);
    }

    @Override
    public Debit debit(UUID operator, UUID player, UUID round, long amount) {
        return isSeamless(operator) ? seamless.apply(operator, player, round, WalletEntryKind.DEBIT, -amount)
                : sandbox.debit(operator, player, round, amount);
    }

    @Override
    public long credit(UUID operator, UUID player, UUID round, long amount) {
        return isSeamless(operator) ? seamless.apply(operator, player, round, WalletEntryKind.CREDIT, amount).balance()
                : sandbox.credit(operator, player, round, amount);
    }

    @Override
    public long rollback(UUID operator, UUID player, UUID round, long amount) {
        return isSeamless(operator)
                ? seamless.apply(operator, player, round, WalletEntryKind.ROLLBACK, amount).balance()
                : sandbox.rollback(operator, player, round, amount);
    }

    @Override
    public List<WalletEntry> entries(UUID operator, UUID round) {
        return isSeamless(operator) ? seamless.entries(operator, round) : sandbox.entries(operator, round);
    }

}
