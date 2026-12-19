<h1 align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/wagerweave-emblem-with-label.svg" />
    <img src="apps/landing/public/brand/wagerweave-emblem-with-label-light.svg" alt="Wagerweave" width="380" />
  </picture>
</h1>

<p align="center">
  <a href="https://wagerweave.com/">Visit wagerweave.com</a>
</p>

Nx monorepo for Tumble, Plinko, Casino Mines, Moon Spire, Blackjack, and HiLo. It contains a React/PixiJS game client, a Spring Boot Remote Game Server (RGS), and an independent Go engine for each game. The runtime supports a standalone demo and a PostgreSQL sandbox with virtual credits.

## Architecture

```mermaid
flowchart LR
    Landing["Landing site"] -->|Demo links| Client["Game client"]
    Client -->|gRPC-Web via /rpc| RGS["Remote Game Server"]
    RGS -->|Native gRPC| Engines["Game engines"]
    Backoffice["Backoffice web"] -->|HTTP via /api/backoffice| StaffAPI["Backoffice API"]
    StaffAPI -->|Internal REST| RGS
    RGS -->|Sandbox data| Database[("PostgreSQL")]
```

The RGS manages player sessions, operator offers, wallet transactions, and round settlement. Game engines resolve gameplay and return outcomes to the RGS. Backoffice uses the RGS operations API to manage offers, promotions, and limits and to inspect rounds and transactions. See [Architecture](docs/architecture.md) for the application boundaries and round flow.

## Application structure

```text
apps/
├── backoffice/
│   ├── api/                 Spring Boot Modulith for staff operations
│   └── web/                 Next.js staff console
├── gaming/
│   ├── client/              React/PixiJS game client
│   ├── engines/             One Go service per game
│   │   ├── blackjack/
│   │   ├── hilo/
│   │   ├── mines/
│   │   ├── plinko/
│   │   ├── spire/
│   │   └── tumble/
│   └── rgs/                 Spring Boot RGS and PostgreSQL migrations
├── landing/                 Next.js studio site and demo catalogue
├── math-site/                Public game mathematics reference
└── tooling/
    ├── math/                Go simulator and RTP reporting
    └── operator-sandbox/    React QA lobby for operator launches
```

Shared [Protobuf contracts](libs/contracts), [game math and frontends](libs/games), and [engine](libs/engine-common) and [client](libs/client-common) libraries live under `libs/`. The [mock operator](stubs/operator) simulates launches and wallet transactions. [Infrastructure](infra) contains the Docker and K3s deployment files.

Tumble's rules screen uses the exported paytable, version, and RTP target. The engine owns the private weight profile. See [Skin Configuration](docs/skins.md) and [Production Readiness](docs/production-readiness.md).

## Run Locally

Install Node.js 24, npm, Go 1.26, JDK 21, and Maven 3.9. Set `JAVA_HOME` to your JDK if Maven needs it.

```sh
npm ci
npm run dev
```

- Game: http://127.0.0.1:5174
- Plinko: http://127.0.0.1:5174/?game=plinko
- Casino Mines: http://127.0.0.1:5174/?game=mines
- Moon Spire: http://127.0.0.1:5174/?game=spire
- Blackjack and HiLo: [Blackjack](http://127.0.0.1:5174/?game=blackjack), [HiLo](http://127.0.0.1:5174/?game=hilo)
- Skins: `/?skin=tropical-treats` (default), `/?skin=frosted-feast`, `/?skin=harvest-haven`, or `/?skin=blossom-bounty`
- RGS: http://127.0.0.1:9090/healthz and http://127.0.0.1:9090/readyz
- Tumble engine: http://127.0.0.1:9091/healthz
- Plinko engine: http://127.0.0.1:9092/healthz
- Mines engine: http://127.0.0.1:9093/healthz
- Spire engine: http://127.0.0.1:9094/healthz
- Blackjack engine: http://127.0.0.1:9096/healthz
- HiLo engine: http://127.0.0.1:9097/healthz

The client proxies `/rpc` to the Spring Boot RGS, which routes to each independent Go engine over native gRPC. Services bind loopback by default. Use `RGS_ADDR` and `ENGINE_ADDR` to override the listeners, `TUMBLE_ENGINE_URL` for the RGS upstream, and `RGS_PROXY_TARGET` for the Vite proxy. Vite also honors `ENGINE_PROXY_TARGET` as a fallback for existing configurations. See `.env.example` for defaults.

For authenticated game launches, persisted balances, and Feature Buy replays, follow the [RGS sandbox setup](docs/rgs-sandbox.md).

## Websites and Operator Sandbox

- Run `npx nx serve landing` for the public Wagerweave website at http://127.0.0.1:3000. To play games, start the normal demo stack first. The website opens the game client at port 5174 by default. Set `NEXT_PUBLIC_DEMO_GAME_URL` before serving or building the website to point to another demo client. See [the landing app README](apps/landing/README.md) for its routes and configuration.
- Run `npx nx serve math-site` for the public game mathematics reference on [port 3010](http://127.0.0.1:3010). The site explains the per-game probability models and how payouts and return are calculated. See the [math site README](apps/math-site/README.md).
- Run `npx nx serve backoffice-api` for the staff API on port 9095 and `npx nx serve backoffice` for the console at [127.0.0.1:3001](http://127.0.0.1:3001). See the [backoffice setup](apps/backoffice/web/README.md) for the RGS sandbox and staff credentials.
- Run `npx nx serve operator-sandbox` for the local QA lobby at http://127.0.0.1:5175. Start the [mock operator](stubs/operator/README.md) and publish an offer first. The lobby proxies launches to port 8181 by default. Set `OPERATOR_SANDBOX_MOCK_URL` to use a different mock operator. Staff login and balance editing are pending, so run this lobby on loopback.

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

## Continuous integration

The [CI workflow](.github/workflows/ci.yml) runs on pull requests into `main` and pushes to `main`. Nx compares the pull request merge commit with its base branch, or a push with the last successful run on `main`. The first run on `main` checks the whole workspace.

CI checks formatting for changed files and runs lint, type checks, tests, and builds for affected projects. Changes to the RGS, game engines, Backoffice API, or mock operator also run the RGS integration suite with a disposable PostgreSQL database.

Compare your committed branch with `origin/main` locally using the same affected selection.

```sh
npx nx show projects --affected --base=origin/main --head=HEAD
npx nx affected -t lint typecheck test --base=origin/main --head=HEAD
npx nx affected -t build --base=origin/main --head=HEAD
```

## Container Demo

```sh
docker compose -f infra/local/compose.yaml up --build
```

This exposes the game client on [port 8080](http://127.0.0.1:8080). The RGS and game engines listen on the container network. Enable the `landing` profile to serve the [website on port 3000](http://127.0.0.1:3000), with its demos pointing to the Docker game client.

```sh
docker compose -f infra/local/compose.yaml --profile landing up --build -d
```

Use the [RGS sandbox](docs/rgs-sandbox.md) to play with persistent round and wallet history in the [Backoffice](apps/backoffice/web/README.md).

## K3s deployment

The K3s chart runs the sandbox with PostgreSQL and configurable ingress hostnames. [Build images](.github/workflows/build-images.yml) publishes containers to GHCR. [Release to K3s](.github/workflows/release.yml) deploys the full stack or an individual module by image digest. See the [K3s guide](infra/k3s/README.md) for environment settings and release steps.

## AI use

I use AI to help implement, debug, test, and document Wagerweave. I made the core technical decisions, including the technology stack, the architecture of the game engines and RGS, and the monorepo structure.
