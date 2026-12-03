package com.wagerweave.rgs.auth.repositories;

import java.util.Optional;
import java.util.UUID;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
@ConditionalOnProperty(name = "rgs.mode", havingValue = "sandbox")
public class OperatorCredentialRepository {

    private final JdbcClient db;

    public OperatorCredentialRepository(JdbcClient db) {
        this.db = db;
    }

    public Optional<UUID> findOperator(byte[] digest) {
        return db.sql("SELECT id FROM rgs.operators WHERE credential_digest = ?")
            .param(digest)
            .query(UUID.class)
            .optional();
    }

    public boolean rotate(UUID id, byte[] current, byte[] replacement) {
        return db.sql("""
                UPDATE rgs.operators SET credential_digest = ?
                WHERE id = ? AND credential_digest = ?
                """).params(replacement, id, current).update() == 1;
    }

    public Optional<UUID> provisionSandbox(String key, byte[] digest) {
        return db.sql("""
                INSERT INTO rgs.operators (key, credential_digest) VALUES (?, ?)
                ON CONFLICT (key) DO NOTHING RETURNING id
                """).params(key, digest).query(UUID.class).optional();
    }

    public Optional<UUID> sandboxOperator(String key, byte[] digest) {
        return db.sql("""
                SELECT id FROM rgs.operators WHERE key = ? AND credential_digest = ? AND NOT seamless_wallet
                """).params(key, digest).query(UUID.class).optional();
    }

}
