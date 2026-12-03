ALTER TABLE rgs.operators ADD COLUMN seamless_wallet boolean NOT NULL DEFAULT false;

-- The development wallet serves one operator and uses their player references as account IDs.
CREATE UNIQUE INDEX operators_one_seamless_wallet ON rgs.operators (seamless_wallet) WHERE seamless_wallet;

CREATE TABLE rgs.seamless_wallet_operations (
    round_id uuid NOT NULL REFERENCES rgs.rounds(id),
    kind text NOT NULL CHECK (kind IN ('debit', 'credit', 'rollback')),
    amount_minor bigint NOT NULL,
    applied boolean,
    balance_after_minor bigint CHECK (balance_after_minor >= 0),
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (round_id, kind),
    CHECK ((applied IS NULL) = (balance_after_minor IS NULL)),
    CHECK (applied IS DISTINCT FROM false OR kind = 'debit'),
    CHECK ((kind = 'debit' AND amount_minor < 0)
        OR (kind = 'credit' AND amount_minor >= 0)
        OR (kind = 'rollback' AND amount_minor > 0))
);

CREATE UNIQUE INDEX seamless_wallet_one_settlement ON rgs.seamless_wallet_operations (round_id)
    WHERE kind IN ('credit', 'rollback');
