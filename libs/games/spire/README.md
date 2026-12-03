# Moon Spire

- `frontend/SpireGame.tsx`: client entry point.
- `frontend/components`: tower, controls, modal configuration, rules, and moon scenery.
- `frontend/hooks`: game state and floor-based Auto Bet scheduling.
- `frontend/model`: risk layouts and custom floor path validation/tests.
- `frontend/assets` and `frontend/styles`: Spire logo, layout, and theme.
- `math`: authoritative eight-floor tower probabilities and payouts.
- `../../../apps/gaming/engines/spire`: standalone Go service; `SPIRE_ENGINE_ADDR` defaults to `127.0.0.1:9094`.

Shared presentation and transport live in `libs/client-common/reveal`. This game does not import Casino Mines. Server-side credentials are configured independently with `SPIRE_ENGINE_TOKEN`. Existing versioned math fingerprints remain supported for saved rounds.
