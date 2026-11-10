package rng

import (
	"crypto/rand"
	"math/big"
	mathrand "math/rand"
)

type Secure struct{}

func (Secure) Intn(n int) (int, error) {
	v, err := rand.Int(rand.Reader, big.NewInt(int64(n)))
	if err != nil {
		return 0, err
	}
	return int(v.Int64()), nil
}

// Seeded is for simulations and tests only; never use it in the server.
type Seeded struct{ random *mathrand.Rand }

func NewSeeded(seed int64) *Seeded        { return &Seeded{mathrand.New(mathrand.NewSource(seed))} }
func (s *Seeded) Intn(n int) (int, error) { return s.random.Intn(n), nil }
