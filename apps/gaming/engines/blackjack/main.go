package main

import (
	"wagerweave/libs/engine-common/cards"
	blackjack "wagerweave/libs/games/blackjack/math"
)

func main() {
	cards.Serve(cards.Config{
		Name:           "Blackjack",
		AddressEnv:     "BLACKJACK_ENGINE_ADDR",
		DefaultAddress: "127.0.0.1:9096",
		TokenEnv:       "BLACKJACK_ENGINE_TOKEN",
		Rules:          blackjack.Rules(),
	})
}
