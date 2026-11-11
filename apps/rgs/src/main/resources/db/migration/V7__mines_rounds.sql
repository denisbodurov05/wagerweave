INSERT INTO rgs.games (key, title) VALUES ('mines', 'Casino Mines');
INSERT INTO rgs.skin_releases (game_key, key, version) VALUES ('mines', 'mines', '1.0.0');

ALTER TABLE rgs.rounds
    ADD COLUMN mine_count smallint CHECK (mine_count BETWEEN 1 AND 24),
    ADD COLUMN mines_state bytea CHECK (mines_state IS NULL OR mine_count IS NOT NULL),
    ADD COLUMN mines_finished boolean NOT NULL DEFAULT false
        CHECK (NOT mines_finished OR mines_state IS NOT NULL);

DROP INDEX rgs.rounds_recovery;
CREATE INDEX rounds_recovery ON rgs.rounds (next_attempt_at, id)
    WHERE status = 'pending' AND (mines_state IS NULL OR mines_finished);
