# Production Readiness

The runtime supports `demo` with a browser-side balance and `sandbox` with an operator-scoped PostgreSQL ledger. Both modes use virtual credits. See the [RGS sandbox setup](rgs-sandbox.md) for the supported workflows.

## Implemented Safeguards

- Shared simulator/runtime rules and immutable, validated profiles.
- Preserved legacy profile plus deterministic migration parity tests.
- Server-owned cryptographic randomness; no client seed field.
- Generated, versioned Go and browser contracts with gRPC-Web transport.
- Strict allowed-bet/mode checks, request-size limits, concurrency bounds, deadlines, panic recovery, and graceful shutdown.
- Loopback binding and same-origin proxy by default; no permissive CORS.
- Explicit failure rather than partial payout on engine safety limits.
- Locked spin lifecycle, single demo settlement, request refunds, and visible failure states.
- Separate bearer access for operators and players, operator key rotation, one-time launch links, and player session revocation.
- Immutable offer revisions, idempotent rounds, durable playback, and operator-scoped audit history.
- Atomic sandbox debits and payouts, pending round recovery, and operator-initiated voids confirmed by the engine.
- Automated unit, race-detector, transport integration, browser interaction, resize, screenshot, and nonblank-canvas checks.

## Required Before Real Money

1. Operator launch and wallet integration against an agreed contract, operational credential provisioning, and backoffice staff authorization.
2. Wallet reconciliation and settlement recovery tested against real operator timeouts, retries, and failure responses.
3. Operational access to round history, audit records, and the approved support and retention workflows.
4. Independent math/RNG review, complete long-run evidence for each released mode/profile, applicable laboratory certification, and jurisdiction-specific requirements.
5. Responsible-gaming limits, exclusion controls, session policies, risk/fraud controls, and approved operator integrations.
6. Public-edge TLS, authenticated service networking, rate/abuse controls, secret management, monitoring, metrics, tracing, backups, and incident procedures.
7. Approved production artwork, licensed audio, complete localization/accessibility/device testing, and operator acceptance.

Changing a profile must create a reviewed release/version with new simulation evidence. A matching observed RTP alone does not prove correctness or production readiness. Presentation config must never become an indirect route for changing game probabilities.

## Verification

Run `npm run check` and `npm run test:e2e` on each release candidate. Generate bindings and public rules when their inputs change. Container definitions must also be built and smoke-tested in the target deployment environment. CI should pin base-image digests and scan dependencies/artifacts according to the deployment's policy.
