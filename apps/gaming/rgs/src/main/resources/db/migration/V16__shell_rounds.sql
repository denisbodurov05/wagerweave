INSERT INTO rgs.games (key, title) VALUES ('shell', 'Shell');
INSERT INTO rgs.skin_releases (game_key, key, version) VALUES ('shell', 'shell', '1.0.0');

ALTER TABLE rgs.rounds
    ADD COLUMN shell_ball_count smallint CHECK (shell_ball_count BETWEEN 1 AND 2),
    ADD COLUMN shell_state bytea CHECK (shell_state IS NULL OR shell_ball_count IS NOT NULL),
    ADD COLUMN shell_finished boolean NOT NULL DEFAULT false
        CHECK (NOT shell_finished OR shell_state IS NOT NULL);

DROP INDEX rgs.rounds_recovery;
CREATE INDEX rounds_recovery ON rgs.rounds (next_attempt_at, id)
    WHERE status = 'pending'
      AND (mines_state IS NULL OR mines_finished)
      AND (cards_state IS NULL OR cards_finished)
      AND (shell_state IS NULL OR shell_finished);
