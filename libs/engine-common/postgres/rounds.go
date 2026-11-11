package postgres

import (
	"bytes"
	"context"
	"errors"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

var ErrRoundConflict = errors.New("round ID is bound to a different wager")

// Resolve stores the first committed outcome (including a void) and returns it on retries.
func Resolve(ctx context.Context, db *pgxpool.Pool, schema, id string, digest []byte, evaluate func() ([]byte, error)) ([]byte, error) {
	table := pgx.Identifier{schema, "round_resolutions"}.Sanitize()
	var payload []byte
	err := pgx.BeginFunc(ctx, db, func(tx pgx.Tx) error {
		if _, err := tx.Exec(ctx, `SELECT pg_advisory_xact_lock(hashtextextended($1::uuid::text, 8129))`, id); err != nil {
			return err
		}
		var storedDigest []byte
		err := tx.QueryRow(ctx, "SELECT input_digest, resolution FROM "+table+" WHERE round_id = $1", id).Scan(&storedDigest, &payload)
		switch {
		case err == nil:
			if !bytes.Equal(digest, storedDigest) {
				return ErrRoundConflict
			}
			return nil
		case !errors.Is(err, pgx.ErrNoRows):
			return err
		}
		payload, err = evaluate()
		if err != nil {
			return err
		}
		_, err = tx.Exec(ctx, "INSERT INTO "+table+" (round_id, input_digest, resolution) VALUES ($1, $2, $3)", id, digest, payload)
		return err
	})
	return payload, err
}
