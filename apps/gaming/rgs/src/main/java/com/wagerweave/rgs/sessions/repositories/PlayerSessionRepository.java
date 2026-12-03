package com.wagerweave.rgs.sessions.repositories;

import com.wagerweave.rgs.catalog.api.OfferCatalog.Revision;
import com.wagerweave.rgs.sessions.api.PlayerIdentity;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.OffsetDateTime;
import java.util.Optional;
import java.util.UUID;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
@ConditionalOnProperty(name = "rgs.mode", havingValue = "sandbox")
public class PlayerSessionRepository {

    private static final String IDENTITY_COLUMNS = "id, operator_id, player_id, offer_id, offer_revision, expires_at";

    private final JdbcClient db;

    public PlayerSessionRepository(JdbcClient db) {
        this.db = db;
    }

    public UUID findOrCreatePlayer(UUID operator, String reference) {
        return db.sql("""
                INSERT INTO rgs.players (operator_id, external_reference) VALUES (?, ?)
                ON CONFLICT (operator_id, external_reference)
                DO UPDATE SET external_reference = EXCLUDED.external_reference RETURNING id
                """).params(operator, reference).query(UUID.class).single();
    }

    public OffsetDateTime createLaunch(UUID operator, UUID player, Revision offer, byte[] launchDigest) {
        return db
            .sql("""
                    INSERT INTO rgs.sessions (operator_id, player_id, offer_id, offer_revision, launch_digest, launch_expires_at)
                    VALUES (?, ?, ?, ?, ?, now() + interval '5 minutes') RETURNING launch_expires_at
                    """)
            .params(operator, player, offer.id(), offer.number(), launchDigest)
            .query((rs, n) -> rs.getObject(1, OffsetDateTime.class))
            .single();
    }

    public Optional<PlayerIdentity> redeem(byte[] launch, byte[] session) {
        return db
            .sql("""
                    UPDATE rgs.sessions SET launch_digest = NULL, session_digest = ?, expires_at = now() + interval '8 hours'
                    WHERE launch_digest = ? AND launch_expires_at > now()
                    AND EXISTS (SELECT 1 FROM rgs.offers WHERE id = rgs.sessions.offer_id AND enabled)
                    RETURNING
                    """
                    + IDENTITY_COLUMNS)
            .params(session, launch)
            .query(PlayerSessionRepository::identity)
            .optional();
    }

    public Optional<PlayerIdentity> findActive(byte[] digest) {
        return db
            .sql("SELECT " + IDENTITY_COLUMNS + " FROM rgs.sessions WHERE session_digest = ? AND expires_at > now()")
            .param(digest)
            .query(PlayerSessionRepository::identity)
            .optional();
    }

    public void lockPlayer(UUID operator, UUID player) {
        db.sql("SELECT id FROM rgs.players WHERE operator_id = ? AND id = ? FOR UPDATE")
            .params(operator, player)
            .query(UUID.class)
            .single();
    }

    public Optional<UUID> lockPlayerByReference(UUID operator, String reference) {
        return db.sql("SELECT id FROM rgs.players WHERE operator_id = ? AND external_reference = ? FOR UPDATE")
            .params(operator, reference)
            .query(UUID.class)
            .optional();
    }

    public boolean isActive(PlayerIdentity identity) {
        return db.sql("""
                SELECT EXISTS (SELECT 1 FROM rgs.sessions
                WHERE id = ? AND operator_id = ? AND player_id = ? AND expires_at > now())
                """).params(identity.id(), identity.operator(), identity.player()).query(Boolean.class).single();
    }

    public void end(PlayerIdentity identity) {
        db.sql("""
                UPDATE rgs.sessions SET session_digest = NULL, expires_at = NULL
                WHERE id = ? AND operator_id = ? AND player_id = ? AND session_digest IS NOT NULL
                """).params(identity.id(), identity.operator(), identity.player()).update();
    }

    public int revokePlayerSessions(UUID operator, UUID player) {
        return db.sql("""
                UPDATE rgs.sessions SET launch_digest = NULL, session_digest = NULL, expires_at = NULL
                WHERE operator_id = ? AND player_id = ?
                  AND (launch_digest IS NOT NULL OR session_digest IS NOT NULL)
                """).params(operator, player).update();
    }

    private static PlayerIdentity identity(ResultSet rs, int row) throws SQLException {
        return new PlayerIdentity(rs.getObject("id", UUID.class), rs.getObject("operator_id", UUID.class),
                rs.getObject("player_id", UUID.class), rs.getObject("offer_id", UUID.class),
                rs.getInt("offer_revision"), rs.getObject("expires_at", OffsetDateTime.class));
    }

}
