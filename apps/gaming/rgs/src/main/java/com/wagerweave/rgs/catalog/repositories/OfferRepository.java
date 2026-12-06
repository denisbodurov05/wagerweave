package com.wagerweave.rgs.catalog.repositories;

import com.google.protobuf.InvalidProtocolBufferException;
import com.google.protobuf.util.JsonFormat;
import com.wagerweave.rgs.catalog.api.OfferCatalog.Revision;
import io.grpc.Status;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import plinko.v1.Plinko.Board;
import rgs.v1.Rgs.Offer;
import rgs.v1.Rgs.WagerOption;
import wheel.v1.Wheel.Paytable;

@Repository
@ConditionalOnProperty(name = "rgs.mode", havingValue = "sandbox")
public class OfferRepository {

    private static final String SELECT_OFFER = """
            SELECT o.key, v.title, o.game_key, v.skin_key, v.skin_version, v.currency, v.revision,
                   o.enabled AND active.math_fingerprint = v.math_fingerprint AS available,
                   m.version AS math_version, v.math_fingerprint, m.plinko_board, m.wheel_paytable,
                   (SELECT jsonb_agg(jsonb_build_object('mode', w.mode, 'base_bet_minor', w.base_bet_minor,
                             'wager_minor', w.wager_minor) ORDER BY w.base_bet_minor, w.mode)
                    FROM rgs.offer_wagers w WHERE w.offer_id = v.offer_id AND w.revision = v.revision) AS wagers
            FROM rgs.offers o
            JOIN rgs.offer_revisions v ON v.offer_id = o.id
            JOIN rgs.offer_revisions active ON active.offer_id = o.id AND active.revision = o.active_revision
            JOIN rgs.math_releases m ON m.game_key = v.game_key AND m.fingerprint = v.math_fingerprint
            """;

    private final JdbcClient db;

    public OfferRepository(JdbcClient db) {
        this.db = db;
    }

    public List<Offer> list(UUID operator) {
        return db.sql(SELECT_OFFER + " WHERE o.operator_id = ? AND v.revision = o.active_revision ORDER BY o.key")
            .param(operator)
            .query(OfferRepository::offer)
            .list();
    }

    public Offer revision(UUID operator, UUID id, int revision) {
        return db.sql(SELECT_OFFER + " WHERE o.operator_id = ? AND o.id = ? AND v.revision = ?")
            .params(operator, id, revision)
            .query(OfferRepository::offer)
            .single();
    }

    public Optional<Revision> activeOffer(UUID operator, String key) {
        return db.sql("""
                SELECT id, active_revision FROM rgs.offers WHERE operator_id = ? AND key = ? AND enabled
                """).params(operator, key).query(OfferRepository::revisionRow).optional();
    }

    public Optional<String> latestSkinVersion(String game, String skin) {
        return db.sql("""
                SELECT version FROM rgs.skin_releases WHERE game_key = ? AND key = ?
                ORDER BY released_at DESC, version DESC LIMIT 1
                """).params(game, skin).query(String.class).optional();
    }

    public Revision publish(UUID operator, String key, String title, String game, String skin, String skinVersion,
            String mathVersion, String fingerprint, Board board, Paytable paytable, List<WagerOption> wagers) {
        db.sql("""
                INSERT INTO rgs.math_releases (game_key, fingerprint, version, plinko_board, wheel_paytable)
                VALUES (?, ?, ?, ?, ?)
                ON CONFLICT DO NOTHING
                """)
            .params(game, fingerprint, mathVersion, board == null ? null : board.toByteArray(),
                    paytable == null ? null : paytable.toByteArray())
            .update();
        Revision next = db.sql("""
                INSERT INTO rgs.offers (operator_id, key, game_key) VALUES (?, ?, ?)
                ON CONFLICT (operator_id, key) DO UPDATE SET key = EXCLUDED.key
                WHERE rgs.offers.game_key = EXCLUDED.game_key
                RETURNING id, COALESCE(active_revision, 0) + 1
                """)
            .params(operator, key, game)
            .query(OfferRepository::revisionRow)
            .optional()
            .orElseThrow(() -> Status.ALREADY_EXISTS.withDescription("offer key belongs to another game")
                .asRuntimeException());
        db.sql("""
                INSERT INTO rgs.offer_revisions (offer_id, revision, game_key, title, skin_key, skin_version, math_fingerprint, currency)
                VALUES (?, ?, ?, ?, ?, ?, ?, 'USD')
                """)
            .params(next.id(), next.number(), game, title, skin, skinVersion, fingerprint)
            .update();
        for (WagerOption wager : wagers) {
            db.sql("""
                    INSERT INTO rgs.offer_wagers (offer_id, revision, mode, base_bet_minor, wager_minor)
                    VALUES (?, ?, ?, ?, ?)
                    """)
                .params(next.id(), next.number(), wager.getModeValue(), wager.getBaseBetMinor(), wager.getWagerMinor())
                .update();
        }
        db.sql("UPDATE rgs.offers SET active_revision = ?, enabled = enabled OR (? = 1) WHERE id = ?")
            .params(next.number(), next.number(), next.id())
            .update();
        return next;
    }

    public Optional<Revision> setEnabled(UUID operator, String key, boolean enabled) {
        return db.sql("""
                UPDATE rgs.offers SET enabled = ? WHERE operator_id = ? AND key = ? RETURNING id, active_revision
                """).params(enabled, operator, key).query(OfferRepository::revisionRow).optional();
    }

    public Optional<Long> lockWagerPrice(UUID operator, UUID offer, int revision, int mode, long baseBet) {
        return db.sql("""
                SELECT w.wager_minor FROM rgs.offer_wagers w
                JOIN rgs.offers o ON o.id = w.offer_id
                JOIN rgs.offer_revisions pinned ON pinned.offer_id = o.id AND pinned.revision = w.revision
                JOIN rgs.offer_revisions active ON active.offer_id = o.id AND active.revision = o.active_revision
                WHERE o.operator_id = ? AND o.id = ? AND w.revision = ? AND o.enabled
                  AND active.math_fingerprint = pinned.math_fingerprint AND w.mode = ? AND w.base_bet_minor = ?
                FOR SHARE OF o
                """).params(operator, offer, revision, mode, baseBet).query(Long.class).optional();
    }

    private static Revision revisionRow(ResultSet rs, int row) throws SQLException {
        return new Revision(rs.getObject(1, UUID.class), rs.getInt(2));
    }

    private static Offer offer(ResultSet rs, int row) throws SQLException {
        Offer.Builder offer = Offer.newBuilder()
            .setKey(rs.getString("key"))
            .setTitle(rs.getString("title"))
            .setGame(rs.getString("game_key"))
            .setSkin(rs.getString("skin_key"))
            .setSkinVersion(rs.getString("skin_version"))
            .setCurrency(rs.getString("currency"))
            .setRevision(rs.getInt("revision"))
            .setEnabled(rs.getBoolean("available"))
            .setMathVersion(rs.getString("math_version"))
            .setMathFingerprint(rs.getString("math_fingerprint"));
        try {
            JsonFormat.parser().merge("{\"wagers\":" + rs.getString("wagers") + "}", offer);
            byte[] board = rs.getBytes("plinko_board");
            if (board != null) {
                offer.setPlinkoBoard(Board.parseFrom(board));
            }
            byte[] paytable = rs.getBytes("wheel_paytable");
            if (paytable != null) {
                offer.setWheelPaytable(Paytable.parseFrom(paytable));
            }
        }
        catch (InvalidProtocolBufferException error) {
            throw new SQLException("Invalid stored offer configuration", error);
        }
        return offer.build();
    }

}
