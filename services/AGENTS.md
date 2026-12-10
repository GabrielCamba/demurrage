# Services — Agent Instructions

## Scope

`services/` contains the off-chain TypeScript/Node services: `indexer`, `api`, and `relayer`. They consume SDK packages and Postgres. They contain no contract source, no wallet code, no dashboard UI, and no user key material.

## Read order

1. Root `AGENTS.md`
2. `docs/constitution.md`
3. The `constitution.md` in every service you will touch
4. The relevant `packages/sdk-*/constitution.md`
5. `contracts/shared/constitution.md` and the relevant contract module's constitution when reading events, ABIs, or funding rules
6. The relevant requirement spec
7. The code

If a spec or requirement ID is missing, stop and ask. Do not invent protocol behavior.

## Constitutions are binding

Read `constitution.md` in every folder you touch. Do not rely on memory or this file as a substitute.

- For a service: read `services/<service>/constitution.md`.
- For cross-service changes: read every affected service's constitution.
- When consuming SDK or contract semantics: read the relevant `packages/` and `contracts/` constitutions.

A constitution wins over this file, specs, and code. If a task conflicts with a constitution, stop and report the conflict.

## Current status

No `src/`, `test/`, `migrations/`, `package.json`, or `Dockerfile` exists yet. The commands below are the target contract for the TypeScript scaffold. Until the scaffold exists, do not report them as available or passing.

## Service map

| Service | Responsibility |
|---|---|
| `indexer` | Reads chain events and writes a reorg-safe, exactly-once Postgres read model. Owns database migrations. Holds no keys. |
| `api` | Read-only REST or GraphQL API over the indexer database. No writes, keys, or duplicated protocol logic. |
| `relayer` | Validates signed user intent, checks membership and funding budget, and submits allowed transactions. Holds only its operational gas key. |

## Dependency direction

- `services/*` consume `packages/sdk-*` through public exports only.
- No imports from `contracts/` source; use generated ABIs or SDK packages.
- No imports from `wallet/` or `apps/`.
- `indexer` writes Postgres; `api` reads Postgres only.
- `relayer` reads chain state and funding rules; it does not import `indexer` or `api` source.
- Services never import each other's `src/`.
- The pnpm workspace root is the repository root. `pnpm-workspace.yaml` includes `packages/*`, `services/*`, and `apps/*`; do not create a nested workspace inside `services/`.

## Planned layout

```text
services/
├── indexer/
│   ├── package.json
│   ├── src/
│   ├── test/
│   ├── migrations/
│   └── Dockerfile
├── api/
│   ├── package.json
│   ├── src/
│   ├── test/
│   └── Dockerfile
└── relayer/
    ├── package.json
    ├── src/
    ├── test/
    └── Dockerfile
```

## Commands

After the scaffold exists, use:

- `pnpm install`
- `pnpm -r build`
- `pnpm -r test`
- `pnpm -r lint`
- `pnpm -r typecheck`
- `pnpm --filter @rust/<service> test`

Database and container commands come from `infra/` and the service's own scripts. Do not guess script names before the manifests exist.

## Runtime rules

- Strict TypeScript is mandatory. `any` in a public boundary and `@ts-ignore` without an ADR are denied.
- Postgres is the only durable store. Migrations are versioned and forward-only; destructive changes require an ADR and backup.
- `indexer` owns database writes and migrations. `api` is read-only.
- `api` uses cursor pagination, maximum page sizes, schema validation, and parameterized SQL.
- `relayer` validates signature, chain ID, nonce, deadline, target, selector, value, membership, and budget before submission.
- `relayer` submits only allowed contract and function selectors; all others are denied.
- No service reimplements governance, rust, or supply math. Use SDK or indexed values.
- Structured logs are mandatory. Secrets, private keys, mnemonics, and signed payloads are never logged.
- Chain access is read-only except for the relayer's submission path.

## Data persistence

- Chain state is authoritative; indexer rows are a reconstructable cache.
- Events are keyed by `(chainId, txHash, logIndex)`; ingestion is idempotent.
- Reorgs roll back affected rows; data above finality is marked provisional.
- Dropping and replaying the database from genesis must produce identical state.
- API caches must be rebuildable and must expose indexed block height and freshness.
- Relayer persists only idempotency records for submission hashes; no user funds or keys.

## Testing policy

- Unit tests make no live network calls.
- `indexer`: event decoder tests, Anvil lifecycle tests, reorg tests, idempotency tests, deterministic rebuild.
- `api`: handler and validator tests, seeded-Postgres integration tests, OpenAPI/GraphQL schema contract tests.
- `relayer`: signature and validation tests, Anvil sponsorship tests, replay, expiry, allowed-target denial, budget exhaustion.
- Every validation branch and money-adjacent path has a test.
- `pnpm -r test` must pass before commit.

## Security

- No production secrets, private keys, mnemonics, or API keys in the repository.
- Relayer keys live in a secret manager; no other service holds signing keys.
- Validate all external input; treat RPC, QR, and API input as untrusted.
- Rate limits, health checks, and structured logs are required before production.
- No cross-community budget access; one community cannot spend another's funding.
- No mainnet deployment without explicit user approval and a completed audit.

## Open decisions

Do not decide these unilaterally:

- Node runtime target and module format.
- Indexer framework: Ponder versus a custom viem indexer.
- API protocol: REST versus GraphQL.
- Postgres migration tool.
- API authentication and rate-limit provider.

The relayer mechanism is selected by accepted [`docs/adr/0003-relay-intent-consumer.md`](../docs/adr/0003-relay-intent-consumer.md) and C-20: an EIP-712 meta-transaction with a per-community trusted-forwarder intent consumer; ERC-4337 is not selected for v1.

## Phase rule

The user is iterating agent-instruction files workspace by workspace. Do not scaffold or implement this workspace until explicitly asked.
