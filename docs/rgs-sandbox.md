# RGS Sandbox

The RGS authenticates operators and players, accepts wagers, and settles them against a virtual USD wallet. The Tumble engine owns the math and determines each outcome over a private gRPC connection. A game offer is the operator's launch configuration for a skin. You can publish Tropical Treats and Frosted Feast as separate offers while both use the same Tumble engine. Every launch pins an offer revision with its skin release, math fingerprint, modes, and prices.

## Start the sandbox

Run these commands from the workspace root with Docker Compose. Keep the three generated values in your local secret storage if you plan to reuse the database volume. Use a different client port if another local stack already uses 8080.

```sh
export RGS_SANDBOX_DB_PASSWORD="$(openssl rand -hex 32)"
export TUMBLE_ENGINE_TOKEN="$(openssl rand -hex 32)"
export RGS_SANDBOX_OPERATOR_KEY="$(openssl rand -hex 32)"

compose_sandbox() {
  docker compose --parallel 1 -f infra/local/compose.yaml -f infra/local/sandbox.yaml "$@"
}

compose_sandbox up -d --build
compose_sandbox run --rm --no-deps -e RGS_SANDBOX_OPERATOR_KEY migrate db bootstrap-sandbox
```

The `migrate` service uses the RGS image to apply Flyway migrations before Compose starts the Spring Boot RGS and Go engine. The migrator recognizes existing Goose versions and preserves data on existing sandbox volumes. Check readiness at [sandbox readiness](http://127.0.0.1:8080/rpc/readyz). Use `compose_sandbox down` to stop the services and keep the volume.

To serve the landing page and guest demos from the same local stack, set `RGS_DEMO_ENABLED=true`, enable the `landing` profile, and enable the game profiles and credentials described below. Engine-backed guest games and operator sessions share the same engine services. The Shell guest demo handles its virtual balance and outcomes locally. Landing links identify guest play with `demo=1`. The RGS serves those games through its public demo RPCs, and operator launches redeem a token for the authenticated player RPCs. Guest credits stay in the browser, outside the sandbox wallet and Backoffice reporting. Landing uses `CLIENT_PORT` by default. Set `DEMO_CLIENT_PORT` to publish the same client on a second local port for existing demo links.

For native development, export `RGS_DATABASE_URL` and `TUMBLE_DATABASE_URL` with the same PostgreSQL URL and export the engine and operator tokens. Build the RGS with `mvn -B -ntp -f apps/gaming/rgs/pom.xml package`, then run `java -jar apps/gaming/rgs/target/rgs.jar db migrate` and `java -jar apps/gaming/rgs/target/rgs.jar db bootstrap-sandbox`. Set `ENGINE_MODE=sandbox` and `RGS_MODE=sandbox`, then run `npm run dev` with JDK 21 and Maven available. The native client's default port is 5174.

## Publish an offer and open a game

This example uses Connect JSON. Amounts in the API are USD cents encoded as strings. Run it in the same shell as bootstrap. Use `BROWSER_URL=http://127.0.0.1:5174` for native development, or change the port if you set `CLIENT_PORT`.

```sh
BROWSER_URL=http://127.0.0.1:8080
operator_rpc() {
  curl -fsS "$BROWSER_URL/rpc/rgs.v1.OperatorService/$1" \
    -H "Authorization: Bearer $RGS_SANDBOX_OPERATOR_KEY" \
    -H 'Content-Type: application/json' -H 'Connect-Protocol-Version: 1' \
    --data "$2"
}

operator_rpc PublishOffer '{"key":"tropical","title":"Tropical Treats","skin":"tropical-treats","baseBetsMinor":["20","50","100","200","500","1000"],"modes":["GAME_MODE_NORMAL","GAME_MODE_DOUBLE_CHANCE","GAME_MODE_FEATURE_BUY"]}'

launch=$(operator_rpc Launch '{"offerKey":"tropical","playerReference":"local-player"}')
token=$(printf '%s' "$launch" | jq -er '.launchToken')
open "$BROWSER_URL/#launch=$token"
```

The last two lines use `jq` and the macOS `open` command. The launch token is single-use and expires after five minutes. The browser removes it from the URL and retains the eight-hour player session in that tab. Launch the same player reference again to return to the same wallet and round history. A new sandbox player starts with $10,000 in virtual credits.

The [mock operator](../stubs/operator/README.md) can also issue launch links. With `RGS_SANDBOX_OPERATOR_KEY` set and the sandbox operator bootstrapped, start it with `compose_sandbox --profile operator up -d --build mock-operator`. Enter a published offer key and a player reference, then select **Launch game**. [Launcher on port 8181](http://127.0.0.1:8181)

The mock operator can settle wagers through its own wallet when configured for the dedicated seamless operator. [Seamless wallet setup](../stubs/operator/README.md#use-the-operator-wallet-for-tumble)

For Plinko in a native sandbox, set `PLINKO_DATABASE_URL` to the same database URL, set `PLINKO_ENGINE_URL=http://127.0.0.1:9092`, and export a separate `PLINKO_ENGINE_TOKEN` for the RGS and Plinko engine before starting the stack. Apply the database migrations through V6 before startup. In Compose, enable `--profile plinko` and use `PLINKO_ENGINE_URL=http://plinko-engine:9092`.

Publish an offer with the same operator credentials you use to launch:

```sh
plinko_bets=$(seq 100 10 1000 | paste -sd, -)
operator_rpc PublishOffer "{\"key\":\"plinko\",\"game\":\"plinko\",\"title\":\"Plinko\",\"skin\":\"plinko\",\"baseBetsMinor\":[$plinko_bets],\"modes\":[\"GAME_MODE_NORMAL\"]}"
```

Launch the `plinko` offer from the QA lobby. Each new offer pins the paytables for Low, Medium, and High risk across 8–16 lines. Every table has an exact theoretical RTP of 96% at each supported $0.10 increment. When a payout falls between cents, the engine rounds up with probability equal to its fractional cent to preserve the expected return. The selected stake is per ball. Each round debits the total stake for 1, 2, 5, or 10 balls and credits their combined payout. Republish an existing Plinko offer and open a new launch to enable the new options.

Buy a feature and play it through. Open **Settings → Open round history** to see each round's start time in your local time zone. Select **Replay** to play the recorded sequence with the original skin. Replay leaves the wallet unchanged. If a wager request is interrupted, use **Check pending round** to look up its status or resubmit its original request ID.

For Casino Mines, apply migration V7 and set `MINES_ENGINE_URL=http://127.0.0.1:9093` and a shared `MINES_ENGINE_TOKEN` on the sandbox RGS and engine. For Compose, enable `--profile mines` and use `MINES_ENGINE_URL=http://mines-engine:9093`. Publish a Mines offer with normal mode and supported USD stakes.

```sh
mines_bets=$(seq 100 10 1000 | paste -sd, -)
operator_rpc PublishOffer "{\"key\":\"mines\",\"game\":\"mines\",\"title\":\"Casino Mines\",\"skin\":\"mines\",\"baseBetsMinor\":[$mines_bets],\"modes\":[\"GAME_MODE_NORMAL\"]}"
```

Launch the `mines` offer from the QA lobby. The RGS keeps an open board until it settles. Use **Check round** to resume after a refresh or interrupted request.

Moon Spire runs in its own Go service at `apps/gaming/engines/spire`. Set `SPIRE_ENGINE_URL=http://127.0.0.1:9094` and a distinct `SPIRE_ENGINE_TOKEN` on the RGS and Spire service. For Compose, enable `--profile spire` and use `SPIRE_ENGINE_URL=http://spire-engine:9094`. Mines and Spire share the versioned reveal RPC schema, but have independent processes, credentials, rules, and math dependencies. Apply migrations through V9 and publish its own game offer. Republish existing Spire offers to use the risk profile. Climbing rounds keep their original layout and payout rules.

```sh
operator_rpc PublishOffer '{"key":"spire","game":"spire","title":"Moon Spire","skin":"spire","baseBetsMinor":["100","200","500","1000"],"modes":["GAME_MODE_NORMAL"]}'
```

Launch the `spire` offer from the QA lobby. Low risk has four paths and three safe choices per floor, Medium has three paths and two safe choices, and High has two paths and one safe choice. Choose one path on each floor in order. The eighth safe pick cashes out automatically. Payouts discount the fair odds once by 4% and then round down to cents. Active climbs retain their hidden board in PostgreSQL and resume through **Check round**.

Blackjack and HiLo each run in a Go service. Enable `--profile blackjack` for `BLACKJACK_ENGINE_URL=http://blackjack-engine:9096` and `--profile hilo` for `HILO_ENGINE_URL=http://hilo-engine:9097`. Generate distinct `BLACKJACK_ENGINE_TOKEN` and `HILO_ENGINE_TOKEN` values and configure each token on the RGS and its engine. For native development, use `http://127.0.0.1:9096` for Blackjack and `http://127.0.0.1:9097` for HiLo. Migration V12 registers both games and stores sandbox card rounds so they can resume through **Check hand** after a reload or interrupted request.

```sh
operator_rpc PublishOffer '{"key":"blackjack","game":"blackjack","title":"Blackjack","skin":"blackjack","baseBetsMinor":["20","50","100","200","500","1000"],"modes":["GAME_MODE_NORMAL"]}'
operator_rpc PublishOffer '{"key":"hilo","game":"hilo","title":"HiLo","skin":"hilo","baseBetsMinor":["20","50","100","200","500","1000"],"modes":["GAME_MODE_NORMAL"]}'
```

Blackjack uses a fresh six-deck shuffle for each round. The dealer stands on soft 17, and a natural pays 3 to 2. HiLo uses an independent draw each time. Ties lose, and five correct picks collect the payout automatically. While a Blackjack round is active, only the dealer’s upcard is visible in the client or Backoffice.

Shell operator sessions use the Shell engine at `http://127.0.0.1:9099`. Set `SHELL_ENGINE_URL` on the RGS, set a distinct `SHELL_ENGINE_TOKEN` on the RGS and engine, apply migration V16, and start `npx nx serve engine-shell`. For Compose, enable `--profile shell` and use `SHELL_ENGINE_URL=http://shell-engine:9099`.

```sh
operator_rpc PublishOffer '{"key":"shell","game":"shell","title":"Shell","skin":"shell","baseBetsMinor":["50","100","200","500","1000","2500"],"modes":["GAME_MODE_NORMAL"]}'
```

The engine draws the final ball positions before the player picks a cup. The RGS keeps them private until the wallet settles the round. Both ball counts use the same published offer stakes. Use **Check pending round** after an interrupted request or reload.

## Data and recovery

| PostgreSQL schema | Stores                                                                                                                                                            |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `rgs`             | Operator credentials, players, launch and session records, skin and math releases, offer revisions and wager quotes, rounds, replay payloads, and operator events |
| `sandbox_wallet`  | Virtual balances and the opening, debit, credit, and rollback journal                                                                                             |
| `tumble_engine`   | The engine's durable resolve or void decision for each round ID                                                                                                   |

With the database wallet, the RGS records the wager and debit in one transaction and stores the outcome and payout in another. With the seamless wallet, the RGS journals each operation before sending it and uses the same transaction ID on recovery. Tumble commits its decision before replying, and the RGS calls it only after confirming the debit. A worker recovers pending rounds after transport failures or RGS restarts. Operator voids require a reason and confirmation from the engine that it has sealed the round as void. This prevents refunding a wager whose outcome has already been decided.

The contract includes `ListOffers`, `SetOfferEnabled`, `ListOperatorRounds`, `GetOperatorRound`, and `VoidRound` for operator tooling. Disable an offer to block new wagers and launches while preserving access to historical rounds. The sandbox uses a shared database instance with separate schemas and a single local role. See [production readiness](production-readiness.md) for real-money integration work.

Operator and player routes require their own bearer credentials. The player can call `EndSession` to close the current session. An operator can call `RevokePlayerSessions` with a `playerReference` to revoke that player's sessions and outstanding launch links under its own account. The player can receive a fresh launch, and accepted rounds continue through recovery.

Use `RotateCredential` with the current operator bearer and a fresh `replacementCredential`, for example one generated by `openssl rand -hex 32`. The replacement takes effect when the request commits. Keep the new value before sending the request so you can use it if the response is interrupted. `ListOperatorEvents` gives operators paginated access to their own audit entries, including offer changes, void requests, revocations, and key rotations. The audit records actions without storing the raw credentials.

Before replacing the active engine profile, disable its offers and settle or void their pending rounds. Publish and re-enable offers for the new profile, then issue fresh launches. The engine retains already committed results across profile changes.

To run the Java access and recovery integration tests, export `RGS_TEST_DATABASE_URL` with a disposable PostgreSQL database and supply a compiled engine binary. The tests apply the migrations, verify session revocation and credential rotation, and simulate a lost response after the engine commits a Feature Buy outcome.

```sh
go build -o /tmp/wagerweave-test-tumble ./apps/gaming/engines/tumble
RGS_TEST_ENGINE_BINARY=/tmp/wagerweave-test-tumble npx nx test rgs
```

Build `backoffice-api` with `npx nx build backoffice-api` first to include the staff session and operations tests. The RGS integration suite starts the API as a separate process. Set `RGS_TEST_BACKOFFICE_API_JAR` to override the JAR location.

Build the mock operator with `mvn -B -ntp -f stubs/operator/pom.xml package` and set `RGS_TEST_MOCK_OPERATOR_JAR` to the absolute path of `stubs/operator/target/mock-operator.jar` to also test lost debit, credit, and refund responses against the real stub.

Build `./apps/gaming/engines/plinko` and set `RGS_TEST_PLINKO_ENGINE_BINARY` to its binary path to test Plinko offer publication, settlement, and replay alongside Tumble.

With the sandbox running, the browser regression test covers a dropped spin response, recovery after a reload, and a Feature Buy replay. Use a disposable sandbox, since the test creates its own player and offer.

```sh
PLAYWRIGHT_BASE_URL="$BROWSER_URL" PLAYWRIGHT_SANDBOX_OPERATOR_KEY="$RGS_SANDBOX_OPERATOR_KEY" \
  npx playwright test tests/e2e/sandbox.spec.ts --workers=1
```

To test a Plinko launch through the Operator Sandbox, point `PLAYWRIGHT_BASE_URL` at the sandbox game client and use the same operator key as the mock operator. The test publishes a temporary offer and verifies batch recovery and round history.

```sh
PLAYWRIGHT_BASE_URL="$BROWSER_URL" PLAYWRIGHT_SANDBOX_OPERATOR_KEY="$RGS_SANDBOX_OPERATOR_KEY" \
  PLAYWRIGHT_OPERATOR_SANDBOX_URL=http://127.0.0.1:5175 \
  npx playwright test tests/e2e/plinko-sandbox.spec.ts --workers=1
```

## Rehearse the operator pilot

Set `OPERATOR_PILOT_DATABASE_URL` to a dedicated disposable PostgreSQL 17 database. The pilot target builds the services, applies migrations, and starts the sandbox on loopback. Chromium must be installed before running it.

```sh
npx playwright install chromium
npx nx run client:pilot-e2e --parallel=2
```

The browser check launches the published Plinko offer from the Operator Sandbox, drops the response to a tracked wager, and recovers it after reload. It plays the recorded round in Backoffice and uses **View wallet transactions** to check its debit and credit. The PostgreSQL RGS integration suite also verifies recovery from an incorrect credit acknowledgement after the mock wallet has applied the credit.

For the [K3s development rehearsal](../infra/k3s/README.md), note the previous verified image tag before releasing the candidate. Use a synthetic player in an operator account backed by the sandbox database wallet.

1. Publish a Plinko offer, issue an operator launch, and complete one Plinko wager with virtual credits.
2. Verify the player balance and look up the same round in Backoffice. Play its replay and confirm the linked Transactions view shows one applied debit and one applied credit for the expected amounts.
3. Record the release commit, round ID, and transaction references. If the rehearsal fails, release the previous verified tag through the same development workflow.
