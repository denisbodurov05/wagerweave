package main

import (
	"wagerweave/apps/gaming/engines/mines/internal/game"
	"wagerweave/libs/engine-common/reveal"
)

func main() {
	reveal.Serve(reveal.Config{Name: "Mines", AddressEnv: "MINES_ENGINE_ADDR", DefaultAddress: "127.0.0.1:9093", TokenEnv: "MINES_ENGINE_TOKEN", Rules: game.Rules{}})
}
