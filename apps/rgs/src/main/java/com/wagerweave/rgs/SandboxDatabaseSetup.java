package com.wagerweave.rgs;

import java.util.List;
import java.util.stream.LongStream;
import javax.sql.DataSource;
import org.flywaydb.core.Flyway;
import org.springframework.jdbc.core.simple.JdbcClient;

final class SandboxDatabaseSetup {

    private SandboxDatabaseSetup() {
    }

    static void run(String[] args) {
        if (args.length != 2 || !List.of("migrate", "bootstrap-sandbox", "bootstrap-seamless").contains(args[1])) {
            throw new IllegalArgumentException(
                    "Usage: java -jar rgs.jar db migrate | db bootstrap-sandbox | db bootstrap-seamless");
        }
        try (var pool = Database.openPool(System.getenv().getOrDefault("RGS_DATABASE_URL", ""))) {
            if (args[1].equals("migrate")) {
                migrate(pool);
            }
            else if (args[1].equals("bootstrap-sandbox")) {
                bootstrapOperator(JdbcClient.create(pool), "sandbox", System.getenv("RGS_SANDBOX_OPERATOR_KEY"));
            }
            else {
                bootstrapSeamlessOperator(JdbcClient.create(pool), System.getenv("RGS_SEAMLESS_OPERATOR_KEY"));
            }
        }
    }

    static void migrate(DataSource dataSource) {
        var flyway = Flyway.configure().dataSource(dataSource).defaultSchema("public").validateMigrationNaming(true);
        var jdbc = JdbcClient.create(dataSource);
        if (!exists(jdbc, "public.flyway_schema_history") && exists(jdbc, "public.goose_db_version")) {
            flyway.baselineOnMigrate(true).baselineVersion(Long.toString(gooseVersion(jdbc)));
        }
        flyway.load().migrate();
    }

    private static long gooseVersion(JdbcClient jdbc) {
        var versions = jdbc.sql("""
                SELECT version_id FROM (
                    SELECT DISTINCT ON (version_id) version_id, is_applied
                    FROM public.goose_db_version ORDER BY version_id, id DESC
                ) AS latest WHERE is_applied ORDER BY version_id
                """).query(Long.class).list();
        long version = versions.isEmpty() ? -1 : versions.getLast();
        if (version < 0 || version > 3 || !versions.equals(LongStream.rangeClosed(0, version).boxed().toList())
                || exists(jdbc, "rgs.operator_events") != (version >= 1)
                || exists(jdbc, "rgs.round_results") != (version >= 2)
                || exists(jdbc, "sandbox_wallet.accounts") != (version >= 2)
                || exists(jdbc, "tumble_engine.round_resolutions") != (version >= 2)
                || exists(jdbc, "rgs.sessions_operator_player") != (version >= 3)
                || exists(jdbc, "rgs.operator_events_history") != (version >= 3)) {
            throw new IllegalStateException("Goose history does not match a known RGS schema version");
        }
        return version;
    }

    private static boolean exists(JdbcClient jdbc, String relation) {
        return jdbc.sql("SELECT to_regclass(:relation) IS NOT NULL")
            .param("relation", relation)
            .query(Boolean.class)
            .single();
    }

    static void bootstrapOperator(JdbcClient jdbc, String key, String token) {
        bootstrapOperator(jdbc, key, token, false);
    }

    static void bootstrapSeamlessOperator(JdbcClient jdbc, String token) {
        bootstrapOperator(jdbc, "mock-seamless", token, true);
    }

    private static void bootstrapOperator(JdbcClient jdbc, String key, String token, boolean seamless) {
        if (!Tokens.valid(token)) {
            throw new IllegalArgumentException("Sandbox operator key must be a URL-safe token of 32 to 128 characters");
        }
        int written = jdbc.sql("""
                INSERT INTO rgs.operators (key, credential_digest, seamless_wallet) VALUES (:key, :digest, :seamless)
                ON CONFLICT (key) DO UPDATE SET credential_digest = EXCLUDED.credential_digest
                WHERE rgs.operators.credential_digest = EXCLUDED.credential_digest
                  AND rgs.operators.seamless_wallet = EXCLUDED.seamless_wallet
                """).param("key", key).param("digest", Tokens.digest(token)).param("seamless", seamless).update();
        if (written == 0) {
            throw new IllegalStateException("Sandbox operator already exists with a different key");
        }
    }

}
