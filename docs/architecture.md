# Architecture

## Applications and Libraries

Applications are composition and deployment boundaries. Game mechanics belong in game libraries. The simulator and service import the same immutable Go engine; there is no second production payout implementation. One root Go module keeps imports straightforward. npm workspaces link the browser packages. Nx coordinates both toolchains using native `nx:run-commands` targets, without a third-party Go plugin.

Frontend libraries cannot import server libraries or applications. ESLint enforces these tagged Nx boundaries. Go's package boundaries and unexported fields protect implementation details. Game-specific animation is not placed in the shared frontend runtime just because another game might eventually need it.

## Math Compatibility

The existing `tumble_96.json` profile is retained unchanged. The extracted engine preserves these rules:

- A 6-column, 5-row pay-anywhere grid; 8 matching standard symbols minimum.
- Payout tiers for 8-9, 10-11, and 12+ symbols.
- Winning standard symbols disappear; other symbols survive gravity in order.
- Terminal scatter payouts of 3x / 5x / 100x for 4 / 5 / 6+ scatters.
- 10 initial free spins; 3+ scatters retrigger 5 during a free spin.
- Terminal free-spin multiplier symbols sum and multiply that spin's accumulated normal and scatter winnings.
- Double chance charges 1.25x; feature buy charges 100x and guarantees at least 4 scatters on the initial base board.

Safety guards fail a round explicitly on cancellation, entropy errors, 10,000 tumbles in a spin, 10,000 bonus spins, or invalid source values. They do not truncate and settle partial results. Profiles are validated before indexing fixed-size arrays. Each live profile gets a complete normalized SHA-256 fingerprint in responses; the original profile's legacy checksum is preserved as historical metadata, not used as a security guarantee.

Golden tests capture seed 123 over 1,000 rounds in each paid mode from the original math repository. The digest includes all grids, explosion masks, multipliers, and payouts rounded to eight decimal places. Other tests independently verify payout accounting, survivor order, feature guarantees, invalid inputs, reproducibility, immutability, and concurrent use.

## Round Flow

1. The UI validates demo funds and enters `requesting`; wager controls lock.
2. A generated gRPC-Web client submits mode and base bet to `apps/gaming/rgs`. The RGS forwards the request once over native gRPC, with a bounded deadline.
3. `apps/gaming/engines/tumble` validates the bet and mode, bounds concurrent evaluation, and applies the game deadline.
4. The common engine evaluates using `crypto/rand`. Simulation code instead injects a seeded source.
5. The service scales frame payouts by the wager and returns complete base/bonus timelines, terminal adjustments, profile identity, and a separately generated round ID.
6. The UI enters `playing`, adds wins after each tumble, then applies terminal scatter/multiplier amounts. Feature entry and completion wait for acknowledgement.
7. Demo credits settle once after playback. Playback failure still preserves the authoritative returned payout; request failure refunds the local demo deduction. This is not a production wallet transaction protocol.

The engine decides outcomes and owns the math configuration. The RGS uses the existing Tumble contract for this demo route. Its `/healthz` reports process liveness, and `/readyz` checks the Tumble RPC. Unencrypted HTTP/2 is available for the private local hop, and the RGS supports an HTTPS upstream for TLS. Public deployment requires TLS.

## Extension Boundaries

The Spring Boot RGS is one deployable application. Spring Modulith discovers its modules under `apps/gaming/rgs/src/main/java/com/wagerweave/rgs`. Each module declares its allowed dependencies in `package-info.java`. The transport calls business modules through named `api` packages. The Maven build verifies module boundaries and rejects dependency cycles. The generated Protobuf request and response classes are the RPC DTOs.

| Module       | Owns                                                                                      |
| ------------ | ----------------------------------------------------------------------------------------- |
| `auth`       | Operator bearer credentials, sandbox provisioning, and rotation                           |
| `sessions`   | Player identities, single-use launches, session expiry, logout, and revocation            |
| `catalog`    | Skin and math releases, immutable offer revisions, and wager prices                       |
| `rounds`     | Wager admission, idempotent settlement, recovery, history, and replay                     |
| `wallet`     | Virtual balances, promotional credits, and append-only wallet entries                     |
| `audit`      | Operator events and operator-scoped audit history                                         |
| `limits`     | Operator, game, and player policy for launches and wager admission                        |
| `operations` | Authenticated internal operations API and queries for staff workflows                     |
| `engine`     | Private gRPC connections to Tumble and Plinko                                             |
| `transport`  | Operator and player controllers, Spring Security, Connect and gRPC-Web, and health checks |

The modules share PostgreSQL transactions for operations that update several records together. For wager admission, `rounds` asks `sessions` to lock the player and verify the session, asks `catalog` to lock the wager price, applies the operator's `limits` to the complete stake, and debits through `wallet`. Repositories stay inside their owning modules. Round history uses a read query across the persisted round, offer, and player tables. The [sandbox setup](rgs-sandbox.md) covers the operator workflow.

The Backoffice API is a separate Spring Boot Modulith in `apps/backoffice/api`. Its feature modules own the console endpoints and their DTOs under `/api/backoffice`. Spring Modulith verifies their dependencies at build time.

| Module       | Serves                                                   |
| ------------ | -------------------------------------------------------- |
| `auth`       | Staff sign-in, sessions, CSRF, and permissions           |
| `catalog`    | Game directory, offer publishing, and offer availability |
| `operators`  | Operator provisioning, players, and wallet transactions  |
| `rounds`     | Round history and replay                                 |
| `reporting`  | Overview counts and operator audit history               |
| `limits`     | Operator, game, and player wager rules                   |
| `promotions` | Sandbox wallet credits and grant history                 |
| `rgs`        | Authenticated client for the RGS internal operations API |
| `transport`  | Liveness and readiness endpoints                         |

Feature modules call RGS through the named `rgs :: api` interface. The client calls the sandbox's `/internal/operations` endpoints with a dedicated bearer token and supplies the signed-in staff name for write audit events. RGS owns the operational data, applies wager limits, and posts wallet credits within its transactions. [Backoffice setup](../apps/backoffice/web/README.md)

`apps/gaming/engines/` groups independently deployed game engines. Tumble and Plinko each resolve a complete wager per call and store the decision before returning. A published offer pins the game and math release. Plinko records the peg directions and final bucket, which lets the client animate the settled result or replay it. A future Crash engine can own a live room and publish its events to the RGS. The RGS is the boundary for operator sessions, wallet settlement, and replay access.
