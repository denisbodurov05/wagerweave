package com.wagerweave.rgs.rounds.repositories;

import com.wagerweave.rgs.sessions.api.PlayerIdentity;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
@ConditionalOnProperty(name = "rgs.mode", havingValue = "sandbox")
public class RoundWriteRepository {

    public record Previous(UUID id, UUID offer, int mode, long bet, byte[] plinkoOptions, Integer mineCount,
            Integer spireRisk, byte[] blackjackWagers, Integer shellBallCount) {
    }

    public record Settlement(String status, Long balance) {
    }

    private final JdbcClient db;

    public RoundWriteRepository(JdbcClient db) {
        this.db = db;
    }

    public Optional<Previous> previous(PlayerIdentity actor, UUID requestId) {
        return db
            .sql("""
                    SELECT id, offer_id, mode, base_bet_minor, plinko_options, mine_count, spire_risk, blackjack_wagers, shell_ball_count
                    FROM rgs.rounds
                    WHERE operator_id = ? AND player_id = ? AND request_id = ?
                    """)
            .params(actor.operator(), actor.player(), requestId)
            .query((rs, n) -> new Previous(rs.getObject(1, UUID.class), rs.getObject(2, UUID.class), rs.getInt(3),
                    rs.getLong(4), rs.getBytes(5), rs.getObject(6, Integer.class), rs.getObject(7, Integer.class),
                    rs.getBytes(8), rs.getObject(9, Integer.class)))
            .optional();
    }

    public boolean hasPending(PlayerIdentity actor) {
        return db.sql("""
                SELECT EXISTS (SELECT 1 FROM rgs.rounds WHERE operator_id = ? AND player_id = ? AND status = 'pending')
                """).params(actor.operator(), actor.player()).query(Boolean.class).single();
    }

    public UUID open(PlayerIdentity actor, UUID requestId, int mode, long baseBet, long wager, byte[] plinkoOptions,
            Integer mineCount, Integer spireRisk, byte[] blackjackWagers, Integer shellBallCount) {
        return db.sql("""
                INSERT INTO rgs.rounds
                    (operator_id, player_id, session_id, offer_id, offer_revision, request_id, mode, base_bet_minor,
                     wager_minor, plinko_options, mine_count, spire_risk, blackjack_wagers, shell_ball_count)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id
                """)
            .params(actor.operator(), actor.player(), actor.id(), actor.offer(), actor.revision(), requestId, mode,
                    baseBet, wager, plinkoOptions, mineCount, spireRisk, blackjackWagers, shellBallCount)
            .query(UUID.class)
            .single();
    }

    public void saveDebitBalance(UUID round, long balance) {
        db.sql("UPDATE rgs.rounds SET balance_after_minor = ? WHERE id = ?").params(balance, round).update();
    }

    public List<UUID> dueForRecovery() {
        return db
            .sql("""
                    SELECT id FROM rgs.rounds WHERE status = 'pending' AND next_attempt_at <= now() AND (mines_state IS NULL OR mines_finished)
                      AND (cards_state IS NULL OR cards_finished)
                      AND (shell_state IS NULL OR shell_finished)
                    ORDER BY next_attempt_at, id LIMIT 8
                    """)
            .query(UUID.class)
            .list();
    }

    public Optional<UUID> claimAttempt(UUID round) {
        return db
            .sql("""
                    UPDATE rgs.rounds SET attempts = attempts + 1,
                        next_attempt_at = now() + make_interval(secs => LEAST(120, 10 * (1 << LEAST(attempts, 4))))
                    WHERE id = ? AND status = 'pending' AND next_attempt_at <= now() AND (mines_state IS NULL OR mines_finished)
                      AND (cards_state IS NULL OR cards_finished)
                      AND (shell_state IS NULL OR shell_finished)
                    RETURNING operator_id
                    """)
            .param(round)
            .query(UUID.class)
            .optional();
    }

    public void openMines(UUID round, byte[] state) {
        db.sql("""
                UPDATE rgs.rounds SET mines_state = ?
                WHERE id = ? AND status = 'pending' AND mines_state IS NULL
                """).params(state, round).update();
    }

    public void saveMinesMove(UUID round, byte[] state, boolean finished) {
        db.sql("""
                UPDATE rgs.rounds SET mines_state = ?, mines_finished = ?, next_attempt_at = now()
                WHERE id = ? AND status = 'pending'
                """).params(state, finished, round).update();
    }

    public boolean openCards(UUID round, byte[] state, boolean finished) {
        return db.sql("""
                UPDATE rgs.rounds SET cards_state = ?, cards_finished = ?,
                    next_attempt_at = CASE WHEN ? THEN now() ELSE next_attempt_at END
                WHERE id = ? AND status = 'pending' AND cards_state IS NULL
                """).params(state, finished, finished, round).update() == 1;
    }

    public void saveCardsMove(UUID round, byte[] state, boolean finished) {
        db.sql("""
                UPDATE rgs.rounds SET cards_state = ?, cards_finished = ?, next_attempt_at = now()
                WHERE id = ? AND status = 'pending'
                """).params(state, finished, round).update();
    }

    public void openShell(UUID round, byte[] state) {
        db.sql("""
                UPDATE rgs.rounds SET shell_state = ?
                WHERE id = ? AND status = 'pending' AND shell_state IS NULL
                """).params(state, round).update();
    }

    public void saveShellPick(UUID round, byte[] state) {
        db.sql("""
                UPDATE rgs.rounds SET shell_state = ?, shell_finished = true, next_attempt_at = now()
                WHERE id = ? AND status = 'pending'
                """).params(state, round).update();
    }

    public Settlement lockForSettlement(UUID round) {
        return db.sql("SELECT status, balance_after_minor FROM rgs.rounds WHERE id = ? FOR UPDATE")
            .param(round)
            .query((rs, n) -> new Settlement(rs.getString(1), rs.getObject(2, Long.class)))
            .single();
    }

    public void savePlayback(UUID round, byte[] playback) {
        db.sql("INSERT INTO rgs.round_results (round_id, format_version, playback) VALUES (?, 1, ?)")
            .params(round, playback)
            .update();
    }

    public void complete(UUID round, String status, long payout, long balance) {
        db.sql("""
                UPDATE rgs.rounds SET status = ?, payout_minor = ?, balance_after_minor = ?, completed_at = now()
                WHERE id = ?
                """).params(status, payout, balance, round).update();
    }

}
