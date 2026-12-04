# Wagerweave website

The public Next.js site lives in `apps/landing`. It is separate from the game client and the internal operator sandbox.

## Run

From the monorepo root:

```sh
npx nx serve landing
```

Open http://127.0.0.1:3000. Browsing the site does not require the game stack. To play demos, start the relevant engines, RGS in demo mode, and game client as described in the root README.

## Routes

- `/`: featured-game carousel, filterable catalogue, and studio contact.
- `/games`: the game catalogue. The Slots filter shows Blossom Bounty, Tropical Treats, Harvest Haven, and Frosted Feast as individual cards.
- `/games/blossom-bounty`, `/games/tropical-treats`, `/games/harvest-haven`, `/games/frosted-feast`: individual Tumble slot demos.
- `/games/tumble`, `/games/plinko`, `/games/mines`, `/games/spire`: game information and click-to-load demos, with fullscreen controls. Tumble starts with Blossom Bounty and includes seasonal theme selection.
- `/games/blackjack` and `/games/hilo` open the card tables in the Table games filter.
- `/operators`: integration overview and partner enquiries.

## Configuration

- `NEXT_PUBLIC_DEMO_GAME_URL`: public URL of the game client, default `http://127.0.0.1:5174/`. The player appends the game and theme query parameters. Set this to the deployed HTTPS demo client before building a public site.
- `NEXT_PUBLIC_CONTACT_EMAIL`: business contact address, default `contact@wagerweave.com`.

These public values are embedded at build time. Export them in the shell before running Next.js or put them in `apps/landing/.env.local`; the monorepo root `.env` is not automatically loaded by Next.js. No operator credentials belong in this app. Demos use virtual credits.

## Check and build

```sh
npx nx lint landing
npx nx typecheck landing
npx nx build landing
PLAYWRIGHT_BASE_URL=http://127.0.0.1:3000 npx nx run landing:e2e
```

The static export is written to `apps/landing/out`. Host the export with support for Next.js clean route paths (for example `/games` resolves to `games.html`). No Next.js server is required in production. Fonts and optimised game artwork are served locally.

The generated [game banners](public/images/banners) are shared by the carousel, catalogue, and demo covers. The Round logo is stored in [public/brand](public/brand). See the [artwork prompts and references](design/banner-prompts.json).

The website mounts games in iframes after a visitor chooses Play demo. Direct visits to game detail pages show the preview and Play demo button.
