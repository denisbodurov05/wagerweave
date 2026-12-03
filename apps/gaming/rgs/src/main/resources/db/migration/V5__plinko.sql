INSERT INTO rgs.games (key, title) VALUES ('plinko', 'Plinko');
INSERT INTO rgs.skin_releases (game_key, key, version) VALUES ('plinko', 'plinko', '1.0.0');

ALTER TABLE rgs.math_releases ADD COLUMN plinko_board bytea
    CHECK ((game_key = 'plinko') = (plinko_board IS NOT NULL));

CREATE SCHEMA plinko_engine;
CREATE TABLE plinko_engine.round_resolutions (
    round_id uuid PRIMARY KEY,
    input_digest bytea NOT NULL CHECK (octet_length(input_digest) = 32),
    resolution bytea NOT NULL CHECK (octet_length(resolution) > 0),
    created_at timestamptz NOT NULL DEFAULT now()
);
