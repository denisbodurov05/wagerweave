package com.wagerweave.rgs;

import com.zaxxer.hikari.HikariConfig;
import com.zaxxer.hikari.HikariDataSource;
import java.net.URI;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.env.Environment;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.jdbc.support.JdbcTransactionManager;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.transaction.annotation.EnableTransactionManagement;
import org.springframework.transaction.support.TransactionTemplate;

@Configuration(proxyBeanMethods = false)
@ConditionalOnProperty(name = "rgs.mode", havingValue = "sandbox")
@EnableScheduling
@EnableTransactionManagement
class Database {

    @Bean
    HikariDataSource sandboxPool(Environment env) {
        HikariDataSource pool = openPool(env.getProperty("RGS_DATABASE_URL", ""));
        try {
            new JdbcTemplate(pool).execute("""
                    SELECT rgs.rounds.plinko_options, rgs.rounds.shell_ball_count, rgs.math_releases.wheel_paytable
                    FROM rgs.rounds, rgs.math_releases, sandbox_wallet.accounts, rgs.seamless_wallet_operations,
                        plinko_engine.round_resolutions, wheel_engine.round_resolutions, rgs.wager_limits,
                        rgs.promotion_grants LIMIT 0
                    """);
            return pool;
        }
        catch (RuntimeException error) {
            pool.close();
            throw new IllegalStateException("Sandbox schema unavailable. Run the RGS db migrate command first.", error);
        }
    }

    static HikariDataSource openPool(String url) {
        HikariConfig config = new HikariConfig();
        config.setJdbcUrl(jdbcUrl(url, config));
        config.setMaximumPoolSize(8);
        config.setMinimumIdle(0);
        config.setConnectionTimeout(3000);
        config.setInitializationFailTimeout(5000);
        config.addDataSourceProperty("connectTimeout", "5");
        config.addDataSourceProperty("socketTimeout", "8");

        return new HikariDataSource(config);
    }

    @Bean
    JdbcClient jdbc(HikariDataSource pool) {
        JdbcTemplate template = new JdbcTemplate(pool);
        template.setQueryTimeout(3);
        return JdbcClient.create(template);
    }

    @Bean
    JdbcTransactionManager transactionManager(HikariDataSource pool) {
        return new JdbcTransactionManager(pool);
    }

    @Bean
    TransactionTemplate transaction(JdbcTransactionManager manager) {
        TransactionTemplate template = new TransactionTemplate(manager);
        template.setTimeout(5);
        return template;
    }

    private static String jdbcUrl(String value, HikariConfig config) {
        if (value.startsWith("jdbc:postgresql:")) {
            return value;
        }
        URI uri;
        try {
            uri = URI.create(value);
        }
        catch (IllegalArgumentException error) {
            throw new IllegalArgumentException("Invalid RGS_DATABASE_URL");
        }
        if (!("postgres".equals(uri.getScheme()) || "postgresql".equals(uri.getScheme())) || uri.getHost() == null
                || uri.getPath().isEmpty() || uri.getRawFragment() != null) {
            throw new IllegalArgumentException("RGS_DATABASE_URL must be a PostgreSQL URL");
        }
        String authority = uri.getRawAuthority();
        if (uri.getRawUserInfo() != null) {
            String[] credentials = uri.getRawUserInfo().split(":", 2);
            config.setUsername(decode(credentials[0]));
            if (credentials.length == 2) {
                config.setPassword(decode(credentials[1]));
            }
            authority = authority.substring(uri.getRawUserInfo().length() + 1);
        }
        return "jdbc:postgresql://" + authority + uri.getRawPath()
                + (uri.getRawQuery() == null ? "" : "?" + uri.getRawQuery());
    }

    private static String decode(String value) {
        return URLDecoder.decode(value.replace("+", "%2B"), StandardCharsets.UTF_8);
    }

}
