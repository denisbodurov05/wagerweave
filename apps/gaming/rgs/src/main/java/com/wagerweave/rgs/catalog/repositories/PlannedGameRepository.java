package com.wagerweave.rgs.catalog.repositories;

import com.wagerweave.rgs.catalog.api.PlannedGames.Entry;
import com.wagerweave.rgs.catalog.api.PlannedGames.Game;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
@ConditionalOnProperty(name = "rgs.mode", havingValue = "sandbox")
public class PlannedGameRepository {

    private final JdbcClient db;

    public PlannedGameRepository(JdbcClient db) {
        this.db = db;
    }

    public List<Game> list() {
        return db.sql("""
                SELECT p.* FROM rgs.planned_games p
                WHERE NOT EXISTS (SELECT 1 FROM rgs.games g WHERE g.key = p.key)
                ORDER BY p.title, p.key
                """).query(PlannedGameRepository::game).list();
    }

    public Optional<Game> add(Entry entry, String staff) {
        return db.sql("""
                INSERT INTO rgs.planned_games AS planned (key, title, family, created_by)
                SELECT :key, :title, :family, :staff
                WHERE NOT EXISTS (SELECT 1 FROM rgs.games WHERE key = :key)
                ON CONFLICT (key) DO UPDATE SET title = EXCLUDED.title
                WHERE planned.title = EXCLUDED.title AND planned.family = EXCLUDED.family
                RETURNING key, title, family, created_by, created_at
                """)
            .param("key", entry.key())
            .param("title", entry.title())
            .param("family", entry.family())
            .param("staff", staff)
            .query(PlannedGameRepository::game)
            .optional();
    }

    private static Game game(ResultSet row, int index) throws SQLException {
        return new Game(row.getString("key"), row.getString("title"), row.getString("family"),
                row.getString("created_by"), row.getObject("created_at", OffsetDateTime.class));
    }

}
