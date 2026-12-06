INSERT INTO rgs.games (key, title) VALUES ('wheel', 'Wheel');
INSERT INTO rgs.skin_releases (game_key, key, version) VALUES ('wheel', 'wheel', '1.0.0');

ALTER TABLE rgs.math_releases ADD COLUMN wheel_paytable bytea
    CHECK ((game_key = 'wheel') = (wheel_paytable IS NOT NULL));

CREATE SCHEMA wheel_engine;
CREATE TABLE wheel_engine.round_resolutions (
    round_id uuid PRIMARY KEY,
    input_digest bytea NOT NULL CHECK (octet_length(input_digest) = 32),
    resolution bytea NOT NULL CHECK (octet_length(resolution) > 0),
    created_at timestamptz NOT NULL DEFAULT now()
);
