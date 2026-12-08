package com.wagerweave.rgs.rounds.repositories;

import cards.v1.Cards;
import com.google.protobuf.InvalidProtocolBufferException;
import com.wagerweave.rgs.ProtoTime;
import com.wagerweave.rgs.engine.api.CardsGateway;
import com.wagerweave.rgs.sessions.api.PlayerIdentity;
import io.grpc.Status;
import mines.v1.Mines.State;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import plinko.v1.Plinko.DropOptions;
import plinko.v1.Plinko.DropResponse;
import rgs.v1.Rgs.Round;
import rgs.v1.Rgs.RoundStatus;
import rgs.v1.Rgs.RoundSummary;
import shell.v1.Shell;
import tumble.v1.Tumble.SpinResponse;
import wheel.v1.Wheel;

@Repository
@ConditionalOnProperty(name = "rgs.mode", havingValue = "sandbox")
public class RoundReadRepository {

    private static final String SUMMARY_COLUMNS = """
            r.id, o.key AS offer_key, r.offer_revision, v.game_key, v.skin_key, v.skin_version,
            r.mode, r.base_bet_minor, r.wager_minor, r.payout_minor, v.currency, r.status,
            r.created_at, r.completed_at, v.math_fingerprint, r.plinko_options, r.mine_count,
            r.spire_risk, r.blackjack_wagers, r.shell_ball_count
            """;

    private static final String FROM_ROUNDS = """
            FROM rgs.rounds r
            JOIN rgs.players p ON p.operator_id = r.operator_id AND p.id = r.player_id
            JOIN rgs.offers o ON o.id = r.offer_id
            JOIN rgs.offer_revisions v ON v.offer_id = r.offer_id AND v.revision = r.offer_revision
            """;

    private static final String SELECT_SUMMARY = "SELECT " + SUMMARY_COLUMNS + FROM_ROUNDS;

    private static final String SELECT_ROUND = """
            SELECT r.operator_id, r.player_id, p.external_reference, r.offer_id,
                   r.balance_after_minor, r.mines_state, r.cards_state, r.shell_state,
            """ + SUMMARY_COLUMNS + FROM_ROUNDS;

    private static final String HISTORY_SCOPE = """
            WHERE r.operator_id = :operator AND r.player_id = COALESCE(CAST(:player AS uuid), r.player_id)
              AND (:reference = '' OR p.external_reference = :reference)
              AND (:game = '' OR v.game_key = :game)
            """;

    public record StoredRound(UUID id, UUID operator, UUID player, UUID offer, String reference, RoundSummary summary,
            Long balance, State mines, Cards.State cards, Shell.State shell) {
    }

    private final JdbcClient db;

    public RoundReadRepository(JdbcClient db) {
        this.db = db;
    }

    public RoundSummary pending(PlayerIdentity identity) {
        return db.sql(SELECT_SUMMARY + " WHERE r.operator_id = ? AND r.player_id = ? AND r.status = 'pending'")
            .params(identity.operator(), identity.player())
            .query(RoundReadRepository::summary)
            .optional()
            .orElse(null);
    }

    public List<RoundSummary> list(UUID operator, UUID player, String reference, String game, UUID cursor, int limit) {
        OffsetDateTime created = null;
        if (cursor != null) {
            created = db.sql("SELECT r.created_at " + FROM_ROUNDS + HISTORY_SCOPE + " AND r.id = :cursor")
                .param("operator", operator)
                .param("player", player)
                .param("reference", reference)
                .param("game", game)
                .param("cursor", cursor)
                .query((rs, n) -> rs.getObject("created_at", OffsetDateTime.class))
                .optional()
                .orElseThrow(() -> Status.NOT_FOUND.withDescription("history cursor not found").asRuntimeException());
        }
        return db.sql(SELECT_SUMMARY + HISTORY_SCOPE + """
                AND (CAST(:created AS timestamptz) IS NULL OR (r.created_at, r.id) < (:created, :cursor))
                ORDER BY r.created_at DESC, r.id DESC LIMIT :limit
                """)
            .param("operator", operator)
            .param("player", player)
            .param("reference", reference)
            .param("game", game)
            .param("created", created)
            .param("cursor", cursor)
            .param("limit", limit)
            .query(RoundReadRepository::summary)
            .list();
    }

    public StoredRound find(UUID operator, UUID player, UUID round) {
        return db.sql(SELECT_ROUND + """
                WHERE r.operator_id = :operator AND r.id = :round
                  AND r.player_id = COALESCE(CAST(:player AS uuid), r.player_id)
                """)
            .param("operator", operator)
            .param("round", round)
            .param("player", player)
            .query(RoundReadRepository::row)
            .optional()
            .orElseThrow(() -> Status.NOT_FOUND.withDescription("round not found").asRuntimeException());
    }

    public Round read(StoredRound stored) {
        Round.Builder response = Round.newBuilder().setSummary(stored.summary());
        if (stored.balance() != null) {
            response.setBalanceAfterMinor(stored.balance());
        }
        if (stored.mines() != null) {
            response.setMines(stored.mines().getRound());
        }
        if (stored.cards() != null) {
            response.setCards(stored.cards().getRound());
        }
        if (stored.summary().getStatus() == RoundStatus.ROUND_STATUS_PENDING && stored.shell() != null
                && !stored.shell().hasOutcome()) {
            response.setShellCanPick(true);
        }
        if (stored.summary().getStatus() == RoundStatus.ROUND_STATUS_SETTLED
                && !stored.summary().getGame().equals("mines") && !stored.summary().getGame().equals("spire")
                && !CardsGateway.supports(stored.summary().getGame())) {
            byte[] playback = db.sql("SELECT format_version, playback FROM rgs.round_results WHERE round_id = ?")
                .param(stored.id())
                .query((rs, n) -> {
                    if (rs.getInt("format_version") != 1) {
                        throw new SQLException("Unsupported playback format");
                    }
                    return rs.getBytes("playback");
                })
                .single();
            try {
                if (stored.summary().getGame().equals("plinko")) {
                    response.setPlinkoPlayback(DropResponse.parseFrom(playback));
                }
                else if (stored.summary().getGame().equals("wheel")) {
                    response.setWheelPlayback(Wheel.Outcome.parseFrom(playback));
                }
                else if (stored.summary().getGame().equals("shell")) {
                    response.setShellPlayback(Shell.Outcome.parseFrom(playback));
                }
                else {
                    response.setPlayback(SpinResponse.parseFrom(playback));
                }
            }
            catch (InvalidProtocolBufferException error) {
                throw new IllegalStateException("Invalid stored playback", error);
            }
        }
        return response.build();
    }

    private static RoundSummary summary(ResultSet rs, int row) throws SQLException {
        RoundStatus status = switch (rs.getString("status")) {
            case "pending" -> RoundStatus.ROUND_STATUS_PENDING;
            case "settled" -> RoundStatus.ROUND_STATUS_SETTLED;
            case "rejected" -> RoundStatus.ROUND_STATUS_REJECTED;
            case "voided" -> RoundStatus.ROUND_STATUS_VOIDED;
            default -> throw new SQLException("Unknown round status");
        };
        RoundSummary.Builder summary = RoundSummary.newBuilder()
            .setId(rs.getObject("id", UUID.class).toString())
            .setGame(rs.getString("game_key"))
            .setOfferKey(rs.getString("offer_key"))
            .setOfferRevision(rs.getInt("offer_revision"))
            .setSkin(rs.getString("skin_key"))
            .setSkinVersion(rs.getString("skin_version"))
            .setModeValue(rs.getInt("mode"))
            .setBaseBetMinor(rs.getLong("base_bet_minor"))
            .setWagerMinor(rs.getLong("wager_minor"))
            .setPayoutMinor(rs.getLong("payout_minor"))
            .setCurrency(rs.getString("currency"))
            .setStatus(status)
            .setMathFingerprint(rs.getString("math_fingerprint"))
            .setCreatedAt(ProtoTime.from(rs.getObject("created_at", OffsetDateTime.class)));
        byte[] options = rs.getBytes("plinko_options");
        if (options != null) {
            try {
                summary.setPlinkoOptions(DropOptions.parseFrom(options));
            }
            catch (InvalidProtocolBufferException error) {
                throw new SQLException("Invalid stored Plinko options", error);
            }
        }
        Integer mineCount = rs.getObject("mine_count", Integer.class);
        if (mineCount != null) {
            summary.setMineCount(mineCount);
        }
        Integer risk = rs.getObject("spire_risk", Integer.class);
        if (risk != null) {
            summary.setSpireRiskValue(risk);
        }
        byte[] blackjackWagers = rs.getBytes("blackjack_wagers");
        if (blackjackWagers != null) {
            try {
                summary.setBlackjackWagers(Cards.BlackjackWagers.parseFrom(blackjackWagers));
            }
            catch (InvalidProtocolBufferException error) {
                throw new SQLException("Invalid stored Blackjack wagers", error);
            }
        }
        Integer shellBallCount = rs.getObject("shell_ball_count", Integer.class);
        if (shellBallCount != null) {
            summary.setShellBallCount(shellBallCount);
        }
        OffsetDateTime completed = rs.getObject("completed_at", OffsetDateTime.class);
        if (completed != null) {
            summary.setCompletedAt(ProtoTime.from(completed));
        }
        return summary.build();
    }

    private static StoredRound row(ResultSet rs, int row) throws SQLException {
        RoundSummary summary = summary(rs, row);
        State mines = null;
        byte[] state = rs.getBytes("mines_state");
        if (state != null) {
            try {
                mines = State.parseFrom(state);
            }
            catch (InvalidProtocolBufferException error) {
                throw new SQLException("Invalid stored Mines state", error);
            }
        }
        Cards.State cards = null;
        byte[] cardState = rs.getBytes("cards_state");
        if (cardState != null) {
            try {
                cards = Cards.State.parseFrom(cardState);
            }
            catch (InvalidProtocolBufferException error) {
                throw new SQLException("Invalid stored card state", error);
            }
        }
        Shell.State shell = null;
        byte[] shellState = rs.getBytes("shell_state");
        if (shellState != null) {
            try {
                shell = Shell.State.parseFrom(shellState);
            }
            catch (InvalidProtocolBufferException error) {
                throw new SQLException("Invalid stored Shell state", error);
            }
        }
        return new StoredRound(rs.getObject("id", UUID.class), rs.getObject("operator_id", UUID.class),
                rs.getObject("player_id", UUID.class), rs.getObject("offer_id", UUID.class),
                rs.getString("external_reference"), summary, rs.getObject("balance_after_minor", Long.class), mines,
                cards, shell);
    }

}
