package main

import (
	"wagerweave/apps/gaming/engines/spire/internal/game"
	"wagerweave/libs/engine-common/reveal"
)

func main() {
	reveal.Serve(reveal.Config{Name: "Spire", AddressEnv: "SPIRE_ENGINE_ADDR", DefaultAddress: "127.0.0.1:9094", TokenEnv: "SPIRE_ENGINE_TOKEN", Rules: game.Rules{}})
}
