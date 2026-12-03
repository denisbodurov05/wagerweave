CREATE TABLE rgs.wager_limits (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    operator_id uuid NOT NULL REFERENCES rgs.operators(id),
    game_key text REFERENCES rgs.games(key),
    player_reference text NOT NULL DEFAULT '' CHECK (octet_length(player_reference) <= 128),
    max_wager_minor bigint CHECK (max_wager_minor > 0),
    blocked boolean NOT NULL,
    enabled boolean NOT NULL DEFAULT true,
    reason text NOT NULL CHECK (octet_length(reason) BETWEEN 1 AND 256),
    updated_by text NOT NULL,
    updated_at timestamptz NOT NULL DEFAULT now(),
    CHECK (blocked OR max_wager_minor IS NOT NULL),
    UNIQUE NULLS NOT DISTINCT (operator_id, game_key, player_reference)
);

CREATE TABLE rgs.promotion_grants (
    id uuid PRIMARY KEY,
    operator_id uuid NOT NULL,
    player_id uuid NOT NULL,
    game_key text REFERENCES rgs.games(key),
    label text NOT NULL CHECK (octet_length(label) BETWEEN 1 AND 100),
    amount_minor bigint NOT NULL CHECK (amount_minor BETWEEN 1 AND 10000000),
    created_by text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    FOREIGN KEY (operator_id, player_id) REFERENCES rgs.players(operator_id, id)
);

CREATE INDEX promotion_grants_history ON rgs.promotion_grants (operator_id, created_at DESC, id DESC);

ALTER TABLE sandbox_wallet.entries
    DROP CONSTRAINT entries_kind_check,
    DROP CONSTRAINT entries_check,
    ADD CONSTRAINT entries_kind_check CHECK (kind IN ('opening', 'debit', 'credit', 'rollback', 'promotion')),
    ADD CONSTRAINT entries_round_reference_check
        CHECK ((kind IN ('opening', 'promotion')) = (round_id IS NULL));
