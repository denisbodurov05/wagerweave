package com.wagerweave.rgs.operations.repositories;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
@ConditionalOnProperty(name = "rgs.operations.enabled", havingValue = "true")
public class StaffRecordRepository {

    public record Game(String key, String title, List<String> skins) {
    }

    public record Player(UUID id, String reference, String balanceMinor, OffsetDateTime lastRoundAt) {
    }

    public record Transaction(String reference, String playerReference, UUID roundId, String kind, String amountMinor,
            String balanceAfterMinor, String state, OffsetDateTime createdAt) {
    }

    public record Page<T>(List<T> rows, String cursor) {
    }

    private static final int PAGE_SIZE = 25;

    private final JdbcClient db;

    StaffRecordRepository(JdbcClient db) {
        this.db = db;
    }

    public List<Game> games() {
        return db.sql("""
                SELECT g.key, g.title, ARRAY(SELECT DISTINCT s.key FROM rgs.skin_releases s
                    WHERE s.game_key = g.key ORDER BY s.key)
                FROM rgs.games g ORDER BY g.key
                """)
            .query((row, index) -> new Game(row.getString(1), row.getString(2),
                    List.of((String[]) row.getArray(3).getArray())))
            .list();
    }

    public Page<Player> players(UUID operator, String search, String after) {
        List<Player> rows = db.sql("""
                SELECT p.id, p.external_reference AS reference, a.balance_minor::text AS balance_minor,
                       (SELECT r.created_at FROM rgs.rounds r WHERE r.operator_id = p.operator_id AND r.player_id = p.id
                        ORDER BY r.created_at DESC LIMIT 1) AS last_round_at
                FROM rgs.players p
                LEFT JOIN sandbox_wallet.accounts a ON a.operator_id = p.operator_id AND a.player_id = p.id
                WHERE p.operator_id = :operator AND p.external_reference > :after
                  AND strpos(lower(p.external_reference), lower(:search)) > 0
                ORDER BY p.external_reference LIMIT :limit
                """)
            .param("operator", operator)
            .param("search", search)
            .param("after", after)
            .param("limit", PAGE_SIZE + 1)
            .query(Player.class)
            .list();
        return rows.size() <= PAGE_SIZE ? new Page<>(rows, "")
                : new Page<>(rows.subList(0, PAGE_SIZE), rows.get(PAGE_SIZE - 1).reference());
    }

    public Page<Transaction> transactions(UUID operator, String playerReference, UUID roundId, String before) {
        List<Transaction> rows = db.sql("""
                WITH journal AS NOT MATERIALIZED (
                    SELECT e.reference, p.external_reference AS player_reference, e.round_id, e.kind,
                           e.amount_minor::text AS amount_minor, e.balance_after_minor::text AS balance_after_minor,
                           'applied' AS state, e.created_at
                    FROM sandbox_wallet.entries e
                    JOIN rgs.players p ON p.operator_id = e.operator_id AND p.id = e.player_id
                    WHERE e.operator_id = :operator
                    UNION ALL
                    SELECT e.round_id || ':' || e.kind, p.external_reference, e.round_id, e.kind,
                           e.amount_minor::text, e.balance_after_minor::text,
                           CASE e.applied WHEN true THEN 'applied' WHEN false THEN 'declined' ELSE 'pending' END,
                           e.created_at
                    FROM rgs.seamless_wallet_operations e
                    JOIN rgs.rounds r ON r.id = e.round_id
                    JOIN rgs.players p ON p.operator_id = r.operator_id AND p.id = r.player_id
                    WHERE r.operator_id = :operator
                ), filtered AS NOT MATERIALIZED (
                    SELECT * FROM journal
                    WHERE (:player = '' OR player_reference = :player)
                      AND (CAST(:roundId AS uuid) IS NULL OR round_id = :roundId)
                )
                SELECT * FROM filtered
                WHERE (:before = '' OR (created_at, reference) <
                       (SELECT created_at, reference FROM filtered WHERE reference = :before))
                ORDER BY created_at DESC, reference DESC LIMIT :limit
                """)
            .param("operator", operator)
            .param("player", playerReference)
            .param("roundId", roundId)
            .param("before", before)
            .param("limit", PAGE_SIZE + 1)
            .query(Transaction.class)
            .list();
        return rows.size() <= PAGE_SIZE ? new Page<>(rows, "")
                : new Page<>(rows.subList(0, PAGE_SIZE), rows.get(PAGE_SIZE - 1).reference());
    }

}
