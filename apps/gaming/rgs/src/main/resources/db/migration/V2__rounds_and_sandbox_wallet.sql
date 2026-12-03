CREATE TABLE rgs.rounds (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    operator_id uuid NOT NULL,
    player_id uuid NOT NULL,
    session_id uuid NOT NULL,
    offer_id uuid NOT NULL,
    offer_revision integer NOT NULL,
    request_id uuid NOT NULL,
    mode smallint NOT NULL,
    base_bet_minor bigint NOT NULL,
    wager_minor bigint NOT NULL CHECK (wager_minor > 0),
    payout_minor bigint NOT NULL DEFAULT 0 CHECK (payout_minor >= 0),
    balance_after_minor bigint CHECK (balance_after_minor >= 0),
    status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'settled', 'rejected', 'voided')),
    attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
    next_attempt_at timestamptz NOT NULL DEFAULT now(),
    created_at timestamptz NOT NULL DEFAULT now(),
    completed_at timestamptz,
    CHECK ((status = 'pending') = (completed_at IS NULL)),
    CHECK (status = 'settled' OR payout_minor = 0),
    UNIQUE (operator_id, player_id, request_id),
    UNIQUE (operator_id, player_id, id),
    FOREIGN KEY (operator_id, session_id, player_id, offer_id, offer_revision)
        REFERENCES rgs.sessions(operator_id, id, player_id, offer_id, offer_revision),
    FOREIGN KEY (offer_id, offer_revision, mode, base_bet_minor)
        REFERENCES rgs.offer_wagers(offer_id, revision, mode, base_bet_minor)
);

CREATE UNIQUE INDEX rounds_one_pending_per_player ON rgs.rounds (operator_id, player_id)
    WHERE status = 'pending';
CREATE INDEX rounds_player_history ON rgs.rounds (operator_id, player_id, created_at DESC, id DESC);
CREATE INDEX rounds_operator_history ON rgs.rounds (operator_id, created_at DESC, id DESC);
CREATE INDEX rounds_recovery ON rgs.rounds (next_attempt_at, id) WHERE status = 'pending';

CREATE TABLE rgs.round_results (
    round_id uuid PRIMARY KEY REFERENCES rgs.rounds(id),
    format_version smallint NOT NULL CHECK (format_version = 1),
    playback bytea NOT NULL CHECK (octet_length(playback) > 0)
);

CREATE SCHEMA sandbox_wallet;
CREATE TABLE sandbox_wallet.accounts (
    operator_id uuid NOT NULL,
    player_id uuid NOT NULL,
    balance_minor bigint NOT NULL CHECK (balance_minor >= 0),
    PRIMARY KEY (operator_id, player_id),
    FOREIGN KEY (operator_id, player_id) REFERENCES rgs.players(operator_id, id)
);

CREATE TABLE sandbox_wallet.entries (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    operator_id uuid NOT NULL,
    player_id uuid NOT NULL,
    round_id uuid,
    reference text NOT NULL,
    kind text NOT NULL CHECK (kind IN ('opening', 'debit', 'credit', 'rollback')),
    amount_minor bigint NOT NULL CHECK (amount_minor <> 0),
    balance_after_minor bigint NOT NULL CHECK (balance_after_minor >= 0),
    created_at timestamptz NOT NULL DEFAULT now(),
    CHECK ((kind = 'opening') = (round_id IS NULL)),
    CHECK ((kind = 'debit') = (amount_minor < 0)),
    UNIQUE (operator_id, reference),
    UNIQUE (round_id, kind),
    FOREIGN KEY (operator_id, player_id) REFERENCES sandbox_wallet.accounts(operator_id, player_id),
    FOREIGN KEY (operator_id, player_id, round_id) REFERENCES rgs.rounds(operator_id, player_id, id)
);

CREATE UNIQUE INDEX wallet_one_opening ON sandbox_wallet.entries (operator_id, player_id)
    WHERE kind = 'opening';

CREATE SCHEMA tumble_engine;
CREATE TABLE tumble_engine.round_resolutions (
    round_id uuid PRIMARY KEY,
    input_digest bytea NOT NULL CHECK (octet_length(input_digest) = 32),
    resolution bytea NOT NULL CHECK (octet_length(resolution) > 0),
    created_at timestamptz NOT NULL DEFAULT now()
);
