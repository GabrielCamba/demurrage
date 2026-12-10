# E2E Constitution

These principles are non-negotiable for everything under `e2e/`.

1. **Full-stack only.** E2E tests exercise real contracts, indexer, API, and wallet/dashboard flows; mocked protocol behavior is denied.
2. **Minimal stack.** Playwright + Anvil + Docker Compose + Vitest; no additional dependency without an approved ADR.
3. **Clean state per run.** Every run starts from a fresh chain and a seeded community; tests are independent and shared mutable state is denied.
4. **Spec-linked scenarios.** Every scenario maps to a requirement ID and an acceptance criterion; untraceable scenarios are denied.
5. **Real user paths.** Coverage includes 3-party ceremony, payment, proposal/vote/execute, member join, removal/slashing, outsider flow, and gas sponsorship.
6. **Local networks only.** Tests run against local Anvil; testnet or mainnet runs require an explicit, gated pipeline.
7. **Isolated and stable.** Each test uses its own accounts and community; parallel runs are isolated; flaky tests are quarantined and fixed, not ignored.
8. **Failure artifacts.** On failure, screenshots, traces, logs, and chain state are captured and retained.
9. **Fast gates.** A smoke suite runs on every PR; the full suite runs nightly or before release; both are required to pass.
10. **No production data.** E2E uses throwaway local keys and data; production secrets and production data are denied; scenarios are versioned with the spec.
