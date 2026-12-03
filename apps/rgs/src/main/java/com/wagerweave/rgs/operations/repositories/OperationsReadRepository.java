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
