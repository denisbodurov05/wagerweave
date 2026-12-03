# Wagerweave Backoffice

The Next.js staff panel uses the standalone Spring Boot Backoffice API in `apps/backoffice/api`. The API authenticates staff and calls the internal operations API in the RGS sandbox. Games are grouped under Slots, Arcade, and Planned games. Playable titles link to their filtered offers, rounds, promotions, and limits. Saved Tumble frames, Plinko paths, and Mines and Moon Spire picks can be played back or inspected from a round.

## Run locally

1. Apply the [RGS sandbox migrations](../../../docs/rgs-sandbox.md) through V10. Start RGS in sandbox mode with `RGS_OPERATIONS_ENABLED=true` and set `BACKOFFICE_RGS_TOKEN` to a dedicated token generated with `openssl rand -hex 32`.
2. Generate a bcrypt hash for a dedicated staff password. The following prompts for the password and prints `ops:<hash>`.

   ```sh
   htpasswd -nBC 12 ops
   ```

3. In the **Backoffice API process**, set the same `BACKOFFICE_RGS_TOKEN`, `BACKOFFICE_USERNAME=ops`, and `BACKOFFICE_PASSWORD_HASH` to the hash. Use single quotes around the hash in shell assignments and Compose `.env` files. Set `BACKOFFICE_PERMISSIONS` to grant write permissions. Start the API with `npx nx serve backoffice-api`. It listens on `127.0.0.1:9095` and calls `http://127.0.0.1:9090` by default. Override those values with `BACKOFFICE_ADDR` and `BACKOFFICE_RGS_URL` respectively.
4. In a separate terminal, run the console.

   ```sh
   npx nx serve backoffice
   ```

   Open [Backoffice](http://127.0.0.1:3001) and sign in with that username and password. Create a sandbox operator from the panel if operator management is enabled, or bootstrap one with the RGS CLI. Play a round to populate the rounds view.

The Next app forwards `/api/backoffice/*` to the Backoffice API. Set `BACKOFFICE_API_URL` in the Next dev/build environment if the API uses a different HTTP(S) origin. Next compiles this value into its routing configuration during build. Run the built console with `next start` from `apps/backoffice/web`.

To run the API with the sandbox in Docker, supply the RGS and API settings above to Compose and enable the `backoffice` profile.

```sh
docker compose -f infra/local/compose.yaml -f infra/local/sandbox.yaml --profile backoffice up --build backoffice-api
```

In the Compose sandbox the API connects to `rgs:9090` internally, and the Next console still connects to the API on `127.0.0.1:9095` by default.

## Access and data

Staff use a dedicated Spring Security session with an HTTP-only cookie, CSRF protection, and a 30-minute inactivity timeout. The configured account can read across operators. Set a comma-separated list of permissions for writes.

| Permission          | Actions                                                           |
| ------------------- | ----------------------------------------------------------------- |
| `games.manage`      | Publish an immutable offer revision and change offer availability |
| `operators.manage`  | Provision a sandbox operator and revoke player sessions           |
| `promotions.manage` | Grant credits to an existing RGS sandbox wallet                   |
| `limits.manage`     | Set and disable game, player, and operator wager rules            |

Credit grants add virtual USD to the player's shared RGS sandbox balance and are recorded in the wallet journal and audit log. The game field attributes the grant in promotion history. Seamless operators manage promotional balances in their own wallets.

The strictest enabled stake cap applies to the complete wager, including Feature Buy prices and multi-ball Plinko drops. A block stops new wagers and fresh launches for its scope. A player with a pending round can launch the same offer to resume it. Staff audit entries record the username alongside the action.

Run the staff console on a private, TLS-protected origin and set `SERVER_SERVLET_SESSION_COOKIE_SECURE=true` on the Backoffice API. Keep the RGS operations endpoint on the private service network. The API exposes `/healthz` for liveness and `/readyz` to check the authenticated RGS connection.

## Verify

```sh
npx nx lint backoffice
npx nx typecheck backoffice
npx nx build backoffice
npx nx build backoffice-api
```

The RGS backoffice integration tests start the API JAR as a separate process. Build `backoffice-api` first and set `RGS_TEST_DATABASE_URL` and `RGS_TEST_ENGINE_BINARY` to a disposable database and the Tumble engine binary.
