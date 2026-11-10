ALTER TABLE rgs.rounds ADD COLUMN plinko_options bytea
    CHECK (octet_length(plinko_options) BETWEEN 1 AND 32);
