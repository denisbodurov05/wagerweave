package rng

import "testing"

func TestSources(t *testing.T) {
	for _, source := range []interface{ Intn(int) (int, error) }{Secure{}, NewSeeded(123)} {
		for _, n := range []int{1, 2, 17, 100_000} {
			for range 100 {
				value, err := source.Intn(n)
				if err != nil || value < 0 || value >= n {
					t.Fatalf("invalid random value: %d %v", value, err)
				}
			}
		}
	}
	a, b := NewSeeded(123), NewSeeded(123)
	for range 100 {
		x, _ := a.Intn(1000)
		y, _ := b.Intn(1000)
		if x != y {
			t.Fatal("seeded source not reproducible")
		}
	}
}
