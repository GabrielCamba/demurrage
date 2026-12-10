# E2E — Agent Instructions

## Scope

`e2e/` contains cross-stack integration tests. They exercise real contracts, indexer, API, and dashboard flows against a local Anvil chain. Mocked protocol behavior is denied. Android UI tests stay in `wallet/android-app/`; cross-stack scenarios reference the same requirement IDs.

## Read order

1. Root `AGENTS.md`
2. `docs/constitution.md`
3. `e2e/constitution.md`
4. The `constitution.md` of every workspace involved in the scenario
5. The relevant requirement spec
6. The code

If a spec or requirement ID is missing, stop and ask. Do not invent protocol behavior.

## Constitutions are binding

Read `constitution.md` in every folder you touch. Do not rely on memory or this file as a substitute.

- For a scenario: read `e2e/constitution.md` and the constitution of every workspace it exercises.
- For a shared fixture: read the constitutions of all workspaces that fixture touches.
- For contract interactions: read `contracts/shared/constitution.md` and the relevant module's constitution.

A constitution wins over this file, specs, and code. If a task conflicts with a constitution, stop and report the conflict.

## Current status

No `package.json`, Playwright config, `tests/`, or fixtures exist yet. The commands below are the target contract for the scaffold. Until the scaffold exists, do not report them as available or passing.

## Scenario map

| Scenario | Exercises |
|---|---|
| Three-party ceremony | Factory, token, membership, treasury, governance, funding registration |
| Payment | Token transfer, rust settlement, treasury inflow, indexer/API |
| Proposal, vote, execute | Governance, membership snapshot, treasury spend, indexer/API |
| Member join | Membership proposal, token mint, supply update |
| Removal or slashing | Membership status, token handling, governance execution |
| Outsider flow | Wallet invite, token holding, no DAO rights |
| Gas sponsorship | Membership check, funding budget, relayer submission |
| Dashboard read paths | Landing, community dashboard, proposal preview |

Android-only UI paths run as instrumentation tests in `wallet/android-app/` and link to the same requirement IDs.

## Dependency direction

- `e2e/` may depend on every workspace through public interfaces.
- No workspace imports `e2e/` source.
- Use SDK packages and generated ABIs; do not copy contract interfaces or hand-write calldata.
- Use service HTTP APIs and CLI entrypoints; do not import service `src/`.
- The pnpm workspace root is the repository root. `pnpm-workspace.yaml` includes `packages/*`, `services/*`, and `apps/*`; do not create a nested workspace.

## Planned layout

```text
e2e/
├── package.json
├── playwright.config.ts
├── tests/
│   ├── ceremony.spec.ts
│   ├── payment.spec.ts
│   ├── governance.spec.ts
│   ├── membership.spec.ts
│   ├── outsider.spec.ts
│   └── sponsorship.spec.ts
├── fixtures/
└── support/
```

## Commands

After the scaffold exists, use:

- `pnpm install`
- `pnpm --filter @rust/e2e test`
- `pnpm --filter @rust/e2e test:smoke`
- `pnpm --filter @rust/e2e test:full`

The local stack is started through `infra/`. Do not guess script names before the scaffold exists.

## Test rules

- Every run starts from a fresh chain and a seeded community.
- Each test uses its own accounts and community; shared mutable state is denied.
- Every scenario maps to a requirement ID and an acceptance criterion.
- Use deterministic waits and explicit readiness checks; arbitrary sleeps are denied.
- Tests run against local Anvil only. Testnet or mainnet runs require an explicit gated pipeline.
- Parallel tests are isolated and must not race on chain state or database rows.
- Flaky tests are quarantined and fixed, not ignored.
- A smoke suite runs on every pull request; the full suite runs nightly or before release.

## Data persistence

- E2E data is throwaway and local-only.
- No production data, production keys, or real funds.
- On failure, capture screenshots, traces, logs, and relevant chain state.
- Failure artifacts are retained for a documented period; test data is discarded.

## Security

- Use throwaway local keys only.
- Never commit keys, mnemonics, RPC secrets, or production data.
- No mainnet execution.
- Treat chain, API, and dashboard output as untrusted in assertions.
- Do not weaken production checks to make a test pass.

## Open decisions

Do not decide these unilaterally:

- Playwright-only harness versus an API-level wallet simulator.
- Android emulator coverage in CI.
- Smoke-suite scope and runtime budget.
- Failure-artifact retention period.
- Testnet gating process.
- How the local indexer and API are started for each suite.

## Phase rule

The user is iterating agent-instruction files workspace by workspace. Do not scaffold or implement this workspace until explicitly asked.
