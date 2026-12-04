package com.wagerweave.rgs.operations.repositories;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import org.springframework.web.server.ResponseStatusException;

@Repository
@ConditionalOnProperty(name = "rgs.operations.enabled", havingValue = "true")
public class OperationsReadRepository {

    public record Overview(long operators, long enabledOffers, long roundsLastDay, long pendingRounds) {
    }

    public record Day(String date, long rounds, String wageredMinor, String paidMinor) {
    }

    public record Operator(UUID id, String key, boolean seamlessWallet, long enabledOffers) {
    }

    private static final String OPERATORS = """
            SELECT o.id, o.key, o.seamless_wallet,
                   (SELECT count(*) FROM rgs.offers f WHERE f.operator_id = o.id AND f.enabled) AS enabled_offers
            FROM rgs.operators o
            """;

    private final JdbcClient db;

    public OperationsReadRepository(JdbcClient db) {
        this.db = db;
    }

    public boolean ready() {
        return db.sql("SELECT 1").query(Integer.class).single() == 1;
    }

    public Overview overview() {
        return db
            .sql("""
                    SELECT (SELECT count(*) FROM rgs.operators) AS operators,
                           (SELECT count(*) FROM rgs.offers WHERE enabled) AS enabled_offers,
                           (SELECT count(*) FROM rgs.rounds WHERE created_at >= now() - interval '24 hours') AS rounds_last_day,
                           (SELECT count(*) FROM rgs.rounds WHERE status = 'pending') AS pending_rounds
                    """)
            .query((row, index) -> new Overview(row.getLong("operators"), row.getLong("enabled_offers"),
                    row.getLong("rounds_last_day"), row.getLong("pending_rounds")))
            .single();
    }

    public List<Day> performance(int days, String game, UUID operator) {
        return db.sql("""
                WITH calendar AS (
                    SELECT (now() AT TIME ZONE 'UTC')::date AS today
                ), totals AS (
                    SELECT (r.completed_at AT TIME ZONE 'UTC')::date AS day, count(*) AS rounds,
                           sum(r.wager_minor) AS wagered, sum(r.payout_minor) AS paid
                    FROM rgs.rounds r
                    JOIN rgs.offers f ON f.id = r.offer_id
                    CROSS JOIN calendar
                    WHERE r.status = 'settled'
                      AND r.completed_at >= ((today - (:days - 1))::timestamp AT TIME ZONE 'UTC')
                      AND r.completed_at < ((today + 1)::timestamp AT TIME ZONE 'UTC')
                      AND (:game = '' OR f.game_key = :game)
                      AND (CAST(:operator AS uuid) IS NULL OR r.operator_id = CAST(:operator AS uuid))
                    GROUP BY 1
                )
                SELECT to_char(today - day_offset, 'YYYY-MM-DD') AS date,
                       coalesce(totals.rounds, 0) AS rounds,
                       coalesce(totals.wagered, 0)::text AS wagered,
                       coalesce(totals.paid, 0)::text AS paid
                FROM calendar
                CROSS JOIN generate_series(0, :days - 1) AS series(day_offset)
                LEFT JOIN totals ON totals.day = today - day_offset
                ORDER BY date
                """)
            .param("days", days)
            .param("game", game)
            .param("operator", operator)
            .query((row, index) -> new Day(row.getString("date"), row.getLong("rounds"), row.getString("wagered"),
                    row.getString("paid")))
            .list();
    }

    public List<Operator> operators() {
        return db.sql(OPERATORS + " ORDER BY o.key").query(OperationsReadRepository::operator).list();
    }

    public Optional<Operator> operator(UUID id) {
        return db.sql(OPERATORS + " WHERE o.id = ?").param(id).query(OperationsReadRepository::operator).optional();
    }

    public Operator requireOperator(UUID id) {
        return operator(id).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Operator not found."));
    }

    public Optional<Operator> operatorForRound(UUID id) {
        return db.sql(OPERATORS + " JOIN rgs.rounds r ON r.operator_id = o.id WHERE r.id = ?")
            .param(id)
            .query(OperationsReadRepository::operator)
            .optional();
    }

    private static Operator operator(ResultSet row, int index) throws SQLException {
        return new Operator(row.getObject("id", UUID.class), row.getString("key"), row.getBoolean("seamless_wallet"),
                row.getLong("enabled_offers"));
    }

}
