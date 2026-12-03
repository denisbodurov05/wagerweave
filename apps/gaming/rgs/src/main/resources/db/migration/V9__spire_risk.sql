ALTER TABLE rgs.rounds ADD COLUMN spire_risk smallint
    CHECK (spire_risk IS NULL OR (spire_risk BETWEEN 1 AND 3 AND mine_count IS NOT NULL AND mine_count = 1));
