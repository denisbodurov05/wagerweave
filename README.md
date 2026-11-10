# Wagerweave

Nx monorepo for the Tumble slot, its shared Go math implementation, simulation tools, and a Spring Boot RGS. The React/PixiJS client uses gRPC-Web. The runtime supports a standalone demo and a PostgreSQL sandbox with virtual credits.

## Run Locally

Install Node.js 24, npm, Go 1.26, JDK 21, and Maven 3.9. Set `JAVA_HOME` to your JDK if Maven needs it.

```sh
npm ci
npm run dev
```

- Game: http://127.0.0.1:5174
- Skins: `/?skin=tropical-treats` (default), `/?skin=frosted-feast`, `/?skin=harvest-haven`, or `/?skin=blossom-bounty`
- RGS: http://127.0.0.1:9090/healthz and http://127.0.0.1:9090/readyz
- Tumble engine: http://127.0.0.1:9091/healthz

The client proxies `/rpc` to the Spring Boot RGS, which calls the Go Tumble engine over native gRPC. Both servers bind loopback by default. Use `RGS_ADDR` and `ENGINE_ADDR` to override the listeners, `TUMBLE_ENGINE_URL` for the RGS upstream, and `RGS_PROXY_TARGET` for the Vite proxy. Vite also honors `ENGINE_PROXY_TARGET` as a fallback for existing configurations. See `.env.example` for defaults.

For authenticated game launches, persisted balances, and Feature Buy replays, follow the [RGS sandbox setup](docs/rgs-sandbox.md).

## Workspace Commands

```sh
npm run check                       # Format, lint, TypeScript, tests, builds
npm run test:e2e                    # Browser tests; starts dev servers if needed
npx playwright install chromium     # One-time browser installation
npx nx simulate math --iters=100000 --seed=123 --mode=all
npx nx build engine-tumble
npx nx build rgs
npx nx run rgs:format               # Apply the Java formatter
npx nx build client
npm run generate                    # Public rules + Go/TypeScript RPC bindings
npx nx graph
```

`math:simulate` accepts `normal`, `double_chance`, `feature_buy`, or `all`. Reports are JSON lines with actual wager-based RTP, volatility, approximate 95% confidence intervals, hit rate, and observed maximum returns. Short simulation runs do not certify RTP or establish a theoretical maximum. The CLI accepts only validated profiles; it does not advertise nonexistent RTP variants.

The Maven build generates Java bindings from the shared Protobuf contracts. Go and TypeScript bindings are included in the source tree and can be regenerated with `npm run generate`.

For restricted execution environments that cannot create Nx worker sockets, set `NX_DAEMON=false NX_ISOLATE_PLUGINS=false`. Cache directories can be redirected with `GOCACHE` and `XDG_CACHE_HOME`. This does not require weakening application security.

## Structure

| Location                     | Owns                                                             |
| ---------------------------- | ---------------------------------------------------------------- |
| `apps/client`                | Browser entry point and Vite configuration                       |
| `apps/rgs`                   | Spring Boot RGS, PostgreSQL migrations, and integration tests    |
| `apps/engine/tumble`         | Tumble RPC handlers, wager checks, outcome evaluation            |
| `apps/math`                  | Simulation CLI and reporting                                     |
| `libs/games/tumble/math`     | The single authoritative rules implementation and frozen profile |
| `libs/games/tumble/frontend` | Tumble state, playback, rendering, dialogs, seasonal skins       |
| `libs/frontend-runtime`      | Skin schema/resolution, asset loading, audio, translations       |
| `libs/engine-runtime`        | Randomness, opaque credentials, and PostgreSQL connections       |
| `libs/contracts`             | Versioned Protobuf schema and generated bindings                 |
| `stubs/operator`             | Local mock operator for player launches and wallet scenarios     |
| `infra`                      | Local container setup and deployment build definitions           |

Backoffice, crash, and plinko remain placeholders. Original sibling repositories were not changed or imported as nested Git repositories. No frontend code imports the private weight profile: the build exports only the public paytable, version, and RTP target to the rules screen.

See [Architecture](docs/architecture.md), [Skin Configuration](docs/skins.md), and [Production Readiness](docs/production-readiness.md).

## Container Demo

```sh
docker compose -f infra/local/compose.yaml up --build
```

This exposes the client on http://127.0.0.1:8080. The RGS and Go engine listen on the container network. Images run as non-root.
