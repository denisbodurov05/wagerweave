package com.wagerweave.rgs.wallet.repositories;

import com.wagerweave.rgs.ProtoTime;
import com.wagerweave.rgs.wallet.enums.WalletEntryKind;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import rgs.v1.Rgs.WalletEntry;

@Repository
@ConditionalOnProperty(name = "rgs.mode", havingValue = "sandbox")
public class WalletRepository {

    private final JdbcClient db;

    public WalletRepository(JdbcClient db) {
        this.db = db;
    }

    public boolean open(UUID operator, UUID player, long initialBalance) {
        return db.sql("""
                INSERT INTO sandbox_wallet.accounts (operator_id, player_id, balance_minor)
                VALUES (?, ?, ?) ON CONFLICT DO NOTHING
                """).params(operator, player, initialBalance).update() == 1;
    }

    public long balance(UUID operator, UUID player) {
        return db.sql("SELECT balance_minor FROM sandbox_wallet.accounts WHERE operator_id = ? AND player_id = ?")
            .params(operator, player)
            .query(Long.class)
            .single();
    }

    public Optional<Long> adjustBalance(UUID operator, UUID player, long amount) {
        return db.sql("""
                UPDATE sandbox_wallet.accounts SET balance_minor = balance_minor + ?
                WHERE operator_id = ? AND player_id = ? AND balance_minor + ? >= 0
                RETURNING balance_minor
                """).params(amount, operator, player, amount).query(Long.class).optional();
    }

    public void append(UUID operator, UUID player, UUID round, String reference, WalletEntryKind kind, long amount,
            long balance) {
        db.sql("""
                INSERT INTO sandbox_wallet.entries
                    (operator_id, player_id, round_id, reference, kind, amount_minor, balance_after_minor)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """).params(operator, player, round, reference, kind.key(), amount, balance).update();
    }

    public List<WalletEntry> entries(UUID operator, UUID round) {
        return db.sql("""
                SELECT reference, kind, amount_minor, balance_after_minor, created_at
                FROM sandbox_wallet.entries WHERE operator_id = ? AND round_id = ? ORDER BY id
                """)
            .params(operator, round)
            .query((rs, n) -> WalletEntry.newBuilder()
                .setReference(rs.getString("reference"))
                .setKind(rs.getString("kind"))
                .setAmountMinor(rs.getLong("amount_minor"))
                .setBalanceAfterMinor(rs.getLong("balance_after_minor"))
                .setCreatedAt(ProtoTime.from(rs.getObject("created_at", OffsetDateTime.class)))
                .build())
            .list();
    }

}
