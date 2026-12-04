INSERT INTO rgs.games (key, title) VALUES ('blackjack', 'Blackjack'), ('hilo', 'HiLo');
INSERT INTO rgs.skin_releases (game_key, key, version) VALUES
    ('blackjack', 'blackjack', '1.0.0'), ('hilo', 'hilo', '1.0.0');

DELETE FROM rgs.planned_games WHERE key = 'blackjack' AND created_by = 'system';

ALTER TABLE rgs.rounds
    ADD COLUMN cards_state bytea,
    ADD COLUMN cards_finished boolean NOT NULL DEFAULT false
        CHECK (NOT cards_finished OR cards_state IS NOT NULL);

DROP INDEX rgs.rounds_recovery;
CREATE INDEX rounds_recovery ON rgs.rounds (next_attempt_at, id)
    WHERE status = 'pending'
      AND (mines_state IS NULL OR mines_finished)
      AND (cards_state IS NULL OR cards_finished);
