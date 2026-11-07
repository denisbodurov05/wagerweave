# Wagerweave

Nx monorepo for the existing Tumble slot, its shared math implementation, and simulation tools. React/PixiJS render the game; generated Protobuf clients use gRPC-Web to call Go. This is a **demo runtime, not a real-money casino backend**.

## Run Locally

Requirements: Node.js 24, npm, and Go 1.26. Use the committed npm and Go lockfiles.

```sh
npm ci
npm run dev
```

- Game: http://127.0.0.1:5174
- Skins: `/?skin=tropical-treats` (default), `/?skin=frosted-feast`, or `/?skin=harvest-haven`
- Engine: http://127.0.0.1:9091/healthz
- gRPC / gRPC-Web / Connect: `127.0.0.1:9091`, service `tumble.v1.TumbleService`

The frontend proxies `/rpc` to the engine. There is no wildcard CORS policy and the engine binds loopback by default. Override the host and port with `ENGINE_ADDR`; use `ENGINE_PROXY_TARGET` for the Vite proxy. If a port is occupied, override the Nx command or stop the conflicting server. `.env.example` documents the settings; Go reads environment variables, not dotenv files.

## Workspace Commands

```sh
npm run check                       # Format, lint, TypeScript, tests, builds
npm run test:e2e                    # Browser tests; starts dev servers if needed
npx playwright install chromium     # One-time browser installation
npx nx simulate math --iters=100000 --seed=123 --mode=all
npx nx build engine
npx nx build client
npm run generate                    # Public rules + Go/TypeScript RPC bindings
npx nx graph
```

`math:simulate` accepts `normal`, `double_chance`, `feature_buy`, or `all`. Reports are JSON lines with actual wager-based RTP, volatility, approximate 95% confidence intervals, hit rate, and observed maximum returns. Short simulation runs do not certify RTP or establish a theoretical maximum. The CLI accepts only validated profiles; it does not advertise nonexistent RTP variants.

Generated RPC files are committed, so ordinary builds do not require code generation or network access after dependency installation. `npm run generate` downloads pinned Go generators into `.tools`; TypeScript generation uses the locked npm generator. All eight implemented projects have explicit Nx targets and dependency relationships. Build/test/lint tasks are cached; servers and simulations are not.

For restricted execution environments that cannot create Nx worker sockets, set `NX_DAEMON=false NX_ISOLATE_PLUGINS=false`. Cache directories can be redirected with `GOCACHE` and `XDG_CACHE_HOME`. This does not require weakening application security.

## Structure

| Location                     | Owns                                                             |
| ---------------------------- | ---------------------------------------------------------------- |
| `apps/client`                | Browser entry point and Vite configuration                       |
| `apps/engine`                | RPC handlers, request policy, server lifecycle                   |
| `apps/math`                  | Simulation CLI and reporting                                     |
| `libs/games/tumble/math`     | The single authoritative rules implementation and frozen profile |
| `libs/games/tumble/frontend` | Tumble state, playback, rendering, dialogs, seasonal skins       |
| `libs/frontend-runtime`      | Skin schema/resolution, asset loading, audio, translations       |
| `libs/engine-runtime`        | Secure runtime randomness and deterministic simulation sources   |
| `libs/contracts`             | Versioned Protobuf schema and generated bindings                 |
| `infra`                      | Local container setup and deployment build definitions           |

Backoffice, crash, and plinko remain placeholders. Original sibling repositories were not changed or imported as nested Git repositories. No frontend code imports the private weight profile: the build exports only the public paytable, version, and RTP target to the rules screen.

See [Architecture](docs/architecture.md), [Skin Configuration](docs/skins.md), and [Production Readiness](docs/production-readiness.md).

## Container Demo

```sh
docker compose -f infra/local/compose.yaml up --build
```

This exposes the client on http://127.0.0.1:8080 and keeps the engine on the container network. Images run as non-root. TLS termination, deployment-specific limits, and image-digest pinning belong to the eventual deployment environment.
