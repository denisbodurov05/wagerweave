CREATE SCHEMA rgs;

CREATE TABLE rgs.operators (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    key text NOT NULL UNIQUE,
    credential_digest bytea NOT NULL UNIQUE CHECK (octet_length(credential_digest) = 32)
);

CREATE TABLE rgs.games (
    key text PRIMARY KEY,
    title text NOT NULL
);

CREATE TABLE rgs.skin_releases (
    game_key text NOT NULL REFERENCES rgs.games(key),
    key text NOT NULL,
    version text NOT NULL,
    released_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (game_key, key, version)
);

CREATE TABLE rgs.math_releases (
    game_key text NOT NULL REFERENCES rgs.games(key),
    fingerprint text NOT NULL CHECK (fingerprint ~ '^[a-f0-9]{64}$'),
    version text NOT NULL,
    PRIMARY KEY (game_key, fingerprint)
);

INSERT INTO rgs.games VALUES ('tumble', 'Tumble');
INSERT INTO rgs.skin_releases (game_key, key, version) VALUES
    ('tumble', 'tropical-treats', '2.6.0'),
    ('tumble', 'frosted-feast', '1.0.0'),
    ('tumble', 'harvest-haven', '1.0.0'),
    ('tumble', 'blossom-bounty', '1.0.0');

CREATE TABLE rgs.offers (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    operator_id uuid NOT NULL REFERENCES rgs.operators(id),
    key text NOT NULL,
    game_key text NOT NULL REFERENCES rgs.games(key),
    active_revision integer,
    enabled boolean NOT NULL DEFAULT false,
    CHECK (NOT enabled OR active_revision IS NOT NULL),
    UNIQUE (operator_id, key),
    UNIQUE (operator_id, id),
    UNIQUE (id, game_key)
);

CREATE TABLE rgs.offer_revisions (
    offer_id uuid NOT NULL,
    revision integer NOT NULL CHECK (revision > 0),
    game_key text NOT NULL,
    title text NOT NULL,
    skin_key text NOT NULL,
    skin_version text NOT NULL,
    math_fingerprint text NOT NULL,
    currency text NOT NULL CHECK (currency = 'USD'),
    published_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (offer_id, revision),
    FOREIGN KEY (offer_id, game_key) REFERENCES rgs.offers(id, game_key),
    FOREIGN KEY (game_key, skin_key, skin_version) REFERENCES rgs.skin_releases(game_key, key, version),
    FOREIGN KEY (game_key, math_fingerprint) REFERENCES rgs.math_releases(game_key, fingerprint)
);

ALTER TABLE rgs.offers ADD CONSTRAINT offer_active_revision
    FOREIGN KEY (id, active_revision) REFERENCES rgs.offer_revisions(offer_id, revision);

CREATE TABLE rgs.offer_wagers (
    offer_id uuid NOT NULL,
    revision integer NOT NULL,
    mode smallint NOT NULL CHECK (mode BETWEEN 0 AND 2),
    base_bet_minor bigint NOT NULL CHECK (base_bet_minor > 0),
    wager_minor bigint NOT NULL CHECK (wager_minor > 0),
    PRIMARY KEY (offer_id, revision, mode, base_bet_minor),
    FOREIGN KEY (offer_id, revision) REFERENCES rgs.offer_revisions(offer_id, revision)
);

CREATE TABLE rgs.players (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    operator_id uuid NOT NULL REFERENCES rgs.operators(id),
    external_reference text NOT NULL,
    UNIQUE (operator_id, external_reference),
    UNIQUE (operator_id, id)
);

CREATE TABLE rgs.sessions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    operator_id uuid NOT NULL,
    player_id uuid NOT NULL,
    offer_id uuid NOT NULL,
    offer_revision integer NOT NULL,
    launch_digest bytea UNIQUE CHECK (octet_length(launch_digest) = 32),
    session_digest bytea UNIQUE CHECK (octet_length(session_digest) = 32),
    launch_expires_at timestamptz NOT NULL,
    expires_at timestamptz,
    CHECK ((session_digest IS NULL) = (expires_at IS NULL)),
    CHECK (launch_digest IS NULL OR session_digest IS NULL),
    FOREIGN KEY (operator_id, player_id) REFERENCES rgs.players(operator_id, id),
    FOREIGN KEY (operator_id, offer_id) REFERENCES rgs.offers(operator_id, id),
    FOREIGN KEY (offer_id, offer_revision) REFERENCES rgs.offer_revisions(offer_id, revision),
    UNIQUE (operator_id, id, player_id, offer_id, offer_revision)
);

CREATE TABLE rgs.operator_events (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    operator_id uuid NOT NULL REFERENCES rgs.operators(id),
    action text NOT NULL,
    subject_id uuid NOT NULL,
    details jsonb NOT NULL DEFAULT '{}'::jsonb,
    created_at timestamptz NOT NULL DEFAULT now()
);
