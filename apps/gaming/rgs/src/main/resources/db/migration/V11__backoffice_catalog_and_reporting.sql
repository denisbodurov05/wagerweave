CREATE TABLE rgs.planned_games (
    key text PRIMARY KEY CHECK (key ~ '^[a-z0-9][a-z0-9-]{0,62}$'),
    title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 100),
    family text NOT NULL CHECK (family IN ('Slots', 'Arcade', 'Table')),
    created_by text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO rgs.planned_games (key, title, family, created_by) VALUES
    ('reels', 'Classic Reels', 'Slots', 'system'),
    ('crash', 'Crash', 'Arcade', 'system'),
    ('wheel', 'Wheel', 'Arcade', 'system'),
    ('blackjack', 'Blackjack', 'Table', 'system');

CREATE INDEX rounds_settled_at ON rgs.rounds (completed_at) WHERE status = 'settled';
