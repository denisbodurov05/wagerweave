# Casino Mines

- `frontend/MinesGame.tsx`: client entry point.
- `frontend/components`: grid, controls, configuration, rules, and cave scenery.
- `frontend/hooks`: game state and safe-pick Auto Bet scheduling.
- `frontend/model`: ordered tile selection and Auto Bet validation/tests.
- `frontend/styles`: Casino Mines layout and theme.
- `math`: authoritative 25-tile grid probabilities and payouts.
- `../../../apps/gaming/engines/mines`: standalone Go service; `MINES_ENGINE_ADDR` defaults to `127.0.0.1:9093`.

Shared presentation and transport live in `libs/client-common/reveal`. This game does not import Spire. Server-side credentials are configured independently with `MINES_ENGINE_TOKEN`.
