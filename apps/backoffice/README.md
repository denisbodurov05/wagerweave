# Wagerweave Backoffice

The Next.js staff panel uses the Spring RGS backoffice API and the sandbox PostgreSQL database. It displays real operators, offers, rounds, wallet entries, and operator audit events. Saved Tumble frames, Plinko paths, and Mines and Moon Spire picks can be played back or inspected from a round.

## Run locally

1. Start the [RGS sandbox](../../docs/rgs-sandbox.md), including its database, migrations, and at least one operator. Play a sandbox round to populate the rounds view.
2. Generate a bcrypt hash for a dedicated staff password. The following prompts for the password and prints `ops:<hash>`.

   ```sh
   htpasswd -nBC 12 ops
   ```

3. In the environment of the **Spring RGS process**, set `RGS_BACKOFFICE_ENABLED=true`, `RGS_BACKOFFICE_USERNAME=ops`, and `RGS_BACKOFFICE_PASSWORD_HASH` to the hash after the colon. Quote the hash with single quotes if setting it in a shell. Restart the RGS in sandbox mode.
4. From the monorepo root, run the backoffice.

   ```sh
   npx nx serve backoffice
   ```

   Open [Backoffice](http://127.0.0.1:3001) and sign in with that username and password.

The Next app forwards `/api/backoffice/*` to `http://127.0.0.1:9090`. If the RGS uses another address, set `BACKOFFICE_RGS_URL` in the Next dev/build environment to its HTTP(S) origin. Next compiles this value into its routing configuration during build. Run the built client with `next start` from `apps/backoffice`.

## Access and data

Staff use a dedicated Spring Security session with an HTTP-only cookie, CSRF protection for sign-in and sign-out, and a 30-minute inactivity timeout. The API is opt-in, runs in sandbox mode, and grants the configured staff account read access across operators. Player and operator API credentials have their existing permissions. Host the panel on a private, TLS-protected origin for staff use and set `SERVER_SERVLET_SESSION_COOKIE_SECURE=true` on the RGS there.

The Spring `backoffice` module reads the RGS catalog, round history, wallet entries, and audit services. Round lists and audit lists use the existing cursor pagination. Offer and wallet changes use the existing operator workflows.

## Verify

```sh
npx nx lint backoffice
npx nx typecheck backoffice
npx nx build backoffice
```

The RGS backoffice integration test runs with `RGS_TEST_DATABASE_URL` and `RGS_TEST_ENGINE_BINARY` set to a test database and the Tumble engine binary.
