# Game mathematics

Run `npx nx serve math-site` from the monorepo root and open [localhost:3010](http://127.0.0.1:3010). Each game has a shareable URL, such as [Plinko](http://127.0.0.1:3010/?game=plinko) or [Casino Mines](http://127.0.0.1:3010/?game=mines). The static site works independently of the RGS and game engines.

Run `npx nx build math-site` to export the site to `dist/apps/math-site`. The landing container serves it on port 8081. The K3s release maps `MATH_HOST=math.wagerweave.com` to that port. For DNS and certificate setup, see the [K3s guide](../../infra/k3s/README.md).

## Update the math profiles

Regenerate the public profile data whenever the versions, paytables, or payout rules in the Go engines change. Keep the corresponding formulas and explanations in `src` aligned with each profile.

```sh
go run ./apps/math-site/export > apps/math-site/src/generated/profiles.json
npx nx run-many -t lint typecheck test build -p math-site
```

The exporter reads the Go game math packages. Its Tumble export contains the public paytable, wager costs and feature rules. The Star Wheel export contains the current engine release, multiplier for each sector and accepted stakes in minor units.

The Shell chapter uses the three-cup draw and payout multipliers from the [Shell demo implementation](https://github.com/denisbodurov05/wagerweave/pull/25). Update the chapter when the demo rules change.
