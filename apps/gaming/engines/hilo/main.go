package main

import (
	"wagerweave/libs/engine-common/cards"
	hilo "wagerweave/libs/games/hilo/math"
)

func main() {
	cards.Serve(cards.Config{
		Name:           "HiLo",
		AddressEnv:     "HILO_ENGINE_ADDR",
		DefaultAddress: "127.0.0.1:9097",
		TokenEnv:       "HILO_ENGINE_TOKEN",
		Rules:          hilo.Rules(),
	})
}
