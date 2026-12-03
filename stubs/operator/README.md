# Mock operator

A local Java service that issues launch links through the RGS and simulates an operator wallet with virtual USD. The wallet starts each player at 1,000,000 cents and keeps balances and transactions in memory until the stub restarts.

## Use the operator wallet for Tumble

Start with the [native RGS sandbox setup](../../docs/rgs-sandbox.md#start-the-sandbox). From the repository root, in the shell that runs the RGS and stub, set these variables and register the dedicated `mock-seamless` operator. Reuse the operator key when running against the same database.

```sh
export RGS_SEAMLESS_OPERATOR_KEY="$(openssl rand -hex 32)"
export RGS_SEAMLESS_WALLET_TOKEN="$(openssl rand -hex 32)"
export RGS_SEAMLESS_WALLET_URL=http://127.0.0.1:8181
export MOCK_OPERATOR_RGS_URL=http://127.0.0.1:5174

java -jar apps/gaming/rgs/target/rgs.jar db migrate
java -jar apps/gaming/rgs/target/rgs.jar db bootstrap-seamless
```

Start or restart the native sandbox with those settings. [Publish an offer](../../docs/rgs-sandbox.md#publish-an-offer-and-open-a-game) using `RGS_SEAMLESS_OPERATOR_KEY` and the native client URL. Start the stub with the command below and launch that offer from the mock operator page. Bets from that launch use the stub's balance and transaction endpoints. Operators registered through `bootstrap-sandbox` use the local database wallet.

Set `MOCK_WALLET_LOSE_RESPONSE=true` in the stub process to return a 503 once for each newly applied transaction. Use **Check pending round** in the game to see the result after RGS recovery. Keep the stub running while testing recovery across an RGS restart, since restarting the stub clears its wallet.

## Start and launch

Start the [RGS sandbox](../../docs/rgs-sandbox.md) and publish a game offer. Run the stub from the repository root in a shell with the same `RGS_SEAMLESS_OPERATOR_KEY` or `RGS_SANDBOX_OPERATOR_KEY`. The stub uses the seamless operator key when present. Set `MOCK_OPERATOR_RGS_URL` to the sandbox client origin if it differs from `http://127.0.0.1:8081`.

```sh
mvn -B -ntp -f stubs/operator/pom.xml spring-boot:run
```

Open the [mock operator page](http://127.0.0.1:8181), enter your published offer key and a player reference, then select **Launch game**. The authenticated game opens in the iframe. Reuse the same player reference to resume their sandbox balance and history.

You can also issue a fresh launch from the terminal and open it on macOS.

```sh
url=$(curl -fsS http://127.0.0.1:8181/launches \
  -H 'Content-Type: application/json' \
  --data '{"offerKey":"tropical","playerReference":"local-player"}' | jq -er '.launchUrl') &&
  open "$url"
```

## Wallet requests

When `RGS_SEAMLESS_WALLET_TOKEN` is set, send it as a bearer token on wallet requests.

- `GET /wallet/balance?playerReference=...` returns the player's current balance. The original `/wallet/players/{playerReference}/balance` path is also available for simple references.
- `POST /wallet/transactions` takes a `transactionId`, `roundId`, `playerReference`, `currency`, `operation`, and `amountMinor`. Supported operations are `DEBIT`, `CREDIT`, and `REFUND`.
- `GET /wallet/transactions/{transactionId}` returns the recorded transaction, status, and balance after the operation.

Retry an identical transaction with the same ID to get the original result. A round accepts a single debit and a single credit or refund. A refund uses the same round and amount as its debit. To simulate losing the response after a transaction succeeds, add `X-Mock-Lose-Response: true` to the first request. The stub returns HTTP 503 after recording it. Look it up or retry the same transaction ID to confirm the balance changed once.

```sh
curl -i http://127.0.0.1:8181/wallet/transactions \
  -H "Authorization: Bearer $RGS_SEAMLESS_WALLET_TOKEN" \
  -H 'Content-Type: application/json' -H 'X-Mock-Lose-Response: true' \
  --data '{"transactionId":"wager-1","roundId":"round-1","playerReference":"local-player","currency":"USD","operation":"DEBIT","amountMinor":250}'

curl -fsS http://127.0.0.1:8181/wallet/transactions/wager-1 \
  -H "Authorization: Bearer $RGS_SEAMLESS_WALLET_TOKEN"
```
