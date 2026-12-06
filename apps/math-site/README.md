# Game mathematics

Run `npx nx serve math-site` from the monorepo root and open [localhost:3010](http://127.0.0.1:3010). Each game has a shareable URL, such as [Plinko](http://127.0.0.1:3010/?game=plinko) or [Casino Mines](http://127.0.0.1:3010/?game=mines). The static site works independently of the RGS and game engines.

Run `npx nx build math-site` to export the site to `dist/apps/math-site`. The landing container serves it on port 8081. The K3s release maps `MATH_HOST=math.wagerweave.com` to that port. For DNS and certificate setup, see the [K3s guide](../../infra/k3s/README.md).

## Update the math profiles

Regenerate the public profile data whenever the versions, paytables, or payout rules in the Go engines change. Keep the corresponding formulas and explanations in `src` aligned with each profile.

```sh
go run ./apps/math-site/export > apps/math-site/src/generated/profiles.json
npx nx run-many -t lint typecheck test build -p math-site
```

The exporter reads the six game math libraries on `main`. Its Tumble export contains the public paytable, wager costs and feature rules. Wheel uses a snapshot of the `wheel-96-v1` sectors from the Wheel feature branch and appears as a preview. Once Wheel is integrated, source the sector values from the same Go exporter as the other profiles.
