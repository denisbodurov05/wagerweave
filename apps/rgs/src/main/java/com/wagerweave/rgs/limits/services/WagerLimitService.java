package com.wagerweave.rgs.limits.services;

import com.wagerweave.rgs.audit.api.OperatorAudit;
import com.wagerweave.rgs.limits.api.WagerLimits;
import io.grpc.Status;
import java.nio.charset.StandardCharsets;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Service
@ConditionalOnProperty(name = "rgs.mode", havingValue = "sandbox")
class WagerLimitService implements WagerLimits {

    private static final String RULE_COLUMNS = """
            id, game_key AS game, player_reference, max_wager_minor, blocked, enabled, reason, updated_by, updated_at
            """;

    private static final String MATCH_SCOPE = """
            WHERE operator_id = :operator AND enabled
              AND (game_key IS NULL OR game_key = :game)
              AND (player_reference = '' OR player_reference = :player)
            """;

    private final JdbcClient db;

    private final OperatorAudit audit;

    WagerLimitService(JdbcClient db, OperatorAudit audit) {
        this.db = db;
        this.audit = audit;
    }

    @Override
    public List<Rule> list(UUID operator, String game, String playerReference) {
        return db.sql("SELECT " + RULE_COLUMNS + """
                 FROM rgs.wager_limits
                 WHERE operator_id = :operator AND (coalesce(:game, '') = '' OR game_key IS NULL OR game_key = :game)
                   AND (:player = '' OR player_reference = '' OR player_reference = :player)
                 ORDER BY enabled DESC, updated_at DESC, id DESC
                """)
            .param("operator", operator)
            .param("game", game)
            .param("player", playerReference)
            .query(Rule.class)
            .list();
    }

    @Override
    @Transactional
    public Rule save(UUID operator, Change change, String staff) {
        String game = change.game() == null || change.game().isEmpty() ? null : change.game();
        String player = change.playerReference() == null ? "" : change.playerReference();
        String reason = change.reason() == null ? "" : change.reason().strip();
        Long maximum = change.maxWagerMinor();
        if (change.blocked() == null || change.enabled() == null || player.getBytes(StandardCharsets.UTF_8).length > 128
                || !player.equals(player.strip()) || player.codePoints().anyMatch(Character::isISOControl)
                || (maximum == null && !change.blocked())
                || (maximum != null && (maximum <= 0 || maximum > 100_000_000L)) || reason.isEmpty()
                || reason.getBytes(StandardCharsets.UTF_8).length > 256 || reason.indexOf(0) >= 0) {
            throw Status.INVALID_ARGUMENT.withDescription("Provide a valid scope, stake cap or block, and reason.")
                .asRuntimeException();
        }
        lockOperator(operator, true);
        if (game != null && !db.sql("SELECT EXISTS (SELECT 1 FROM rgs.games WHERE key = ?)")
            .param(game)
            .query(Boolean.class)
            .single()) {
            throw Status.INVALID_ARGUMENT.withDescription("Choose a playable game.").asRuntimeException();
        }
        Rule rule = db.sql("""
                INSERT INTO rgs.wager_limits
                    (operator_id, game_key, player_reference, max_wager_minor, blocked, enabled, reason, updated_by)
                VALUES (:operator, :game, :player, :maximum, :blocked, :enabled, :reason, :staff)
                ON CONFLICT (operator_id, game_key, player_reference) DO UPDATE SET
                    max_wager_minor = EXCLUDED.max_wager_minor, blocked = EXCLUDED.blocked,
                    enabled = EXCLUDED.enabled, reason = EXCLUDED.reason, updated_by = EXCLUDED.updated_by,
                    updated_at = clock_timestamp()
                RETURNING
                """ + RULE_COLUMNS)
            .param("operator", operator)
            .param("game", game)
            .param("player", player)
            .param("maximum", maximum)
            .param("blocked", change.blocked())
            .param("enabled", change.enabled())
            .param("reason", reason)
            .param("staff", staff)
            .query(Rule.class)
            .single();
        audit.record(operator, "limit.saved", rule.id(),
                Map.of("game", game == null ? "" : game, "playerReference", player, "enabled", rule.enabled(),
                        "blocked", rule.blocked(), "maxWagerMinor", maximum == null ? "" : maximum.toString(), "reason",
                        reason, "staff", staff));
        return rule;
    }

    @Override
    @Transactional(propagation = Propagation.MANDATORY)
    public void requireLaunch(UUID operator, UUID offer, String game, String playerReference) {
        lockOperator(operator, false);
        var scope = scope(operator, game, playerReference);
        if (scope.blocked() && !hasPendingRound(operator, offer, playerReference)) {
            throw Status.PERMISSION_DENIED.withDescription("Play is blocked for this game.").asRuntimeException();
        }
    }

    private boolean hasPendingRound(UUID operator, UUID offer, String playerReference) {
        return db.sql("""
                SELECT EXISTS (
                    SELECT 1 FROM rgs.rounds r
                    JOIN rgs.players p ON p.operator_id = r.operator_id AND p.id = r.player_id
                    WHERE r.operator_id = ? AND r.offer_id = ? AND p.external_reference = ? AND r.status = 'pending'
                )
                """).params(operator, offer, playerReference).query(Boolean.class).single();
    }

    @Override
    @Transactional(propagation = Propagation.MANDATORY)
    public void requireWager(UUID operator, String game, UUID player, long wagerMinor) {
        lockOperator(operator, false);
        String reference = db.sql("SELECT external_reference FROM rgs.players WHERE operator_id = ? AND id = ?")
            .params(operator, player)
            .query(String.class)
            .single();
        var scope = scope(operator, game, reference);
        if (scope.blocked()) {
            throw Status.PERMISSION_DENIED.withDescription("Play is blocked for this game.").asRuntimeException();
        }
        if (scope.maximum() != null && wagerMinor > scope.maximum()) {
            throw Status.FAILED_PRECONDITION.withDescription("Wager exceeds the configured stake limit.")
                .asRuntimeException();
        }
    }

    private void lockOperator(UUID operator, boolean changing) {
        // A limit save and new admissions for this operator see each other atomically.
        db.sql("SELECT id FROM rgs.operators WHERE id = ?" + (changing ? " FOR NO KEY UPDATE" : " FOR SHARE"))
            .param(operator)
            .query(UUID.class)
            .optional()
            .orElseThrow(() -> Status.NOT_FOUND.withDescription("Operator not found.").asRuntimeException());
    }

    private Scope scope(UUID operator, String game, String reference) {
        return db
            .sql("SELECT coalesce(bool_or(blocked), false), min(max_wager_minor) FROM rgs.wager_limits " + MATCH_SCOPE)
            .param("operator", operator)
            .param("game", game)
            .param("player", reference)
            .query((row, index) -> new Scope(row.getBoolean(1), row.getObject(2, Long.class)))
            .single();
    }

    private record Scope(boolean blocked, Long maximum) {
    }

}
