# Packages — Agent Instructions

## Scope

`packages/` is one TypeScript workspace containing the SDK packages. It provides generated contract bindings, domain types, tokenomics math, QR codecs, and proposal builders. It is consumed by `services/`, `wallet/`, and `apps/`. It contains no contracts source, no services, no database, and no UI.

## Read order

1. Root `AGENTS.md`
2. `docs/constitution.md`
3. The `constitution.md` in every package you will touch
4. The relevant requirement spec
5. The code

If a spec or requirement ID is missing, stop and ask. Do not invent protocol behavior.

## Constitutions are binding

Read `constitution.md` in every folder you touch. Do not rely on memory or this file as a substitute.

- For a package: read `packages/<package>/constitution.md`.
- For cross-package changes: read every affected package's constitution.
- For changes involving contract bindings: read `contracts/shared/constitution.md` and the relevant contract module's constitution.

A constitution wins over this file, specs, and code. If a task conflicts with a constitution, stop and report the conflict.

## Current status

No `pnpm-workspace.yaml`, `package.json`, `tsconfig`, `src/`, or `test/` exists yet. The commands below are the target contract for the TypeScript scaffold. Until the scaffold exists, do not report them as available or passing.

## Package map

| Package | Responsibility |
|---|---|
| `sdk-core` | Generated ABIs and bindings, deployment addresses from artifacts, domain types, typed errors. |
| `sdk-tokenomics` | Pure demurrage and supply math. BigInt only. No clock, network, or storage. |
| `sdk-qr` | Versioned QR payload codecs, canonical encoding, strict parsing. No secrets. |
| `sdk-proposals` | Typed proposal builders and validators, canonical ABI encoding, snapshot-aware validation. |

## Dependency direction

- `sdk-core` depends on viem/abitype and generated contract artifacts only.
- `sdk-tokenomics` depends on TypeScript and BigInt only; it does not import services, wallet, or UI code.
- `sdk-qr` depends on `sdk-core` types only.
- `sdk-proposals` depends on `sdk-core` and `sdk-tokenomics`.
- `services/`, `wallet/`, and `apps/` may import SDK packages.
- SDK packages never import from `contracts/`, `services/`, `wallet/`, or `apps/`.
- Deep imports into another package's `src/` are denied; use its public exports.

## Planned layout

```text
packages/
├── sdk-core/
│   ├── package.json
│   ├── src/
│   │   ├── generated/       # generated ABIs and bindings
│   │   └── index.ts
│   └── test/
├── sdk-tokenomics/
├── sdk-qr/
└── sdk-proposals/
```

The pnpm workspace root is the repository root. `pnpm-workspace.yaml` includes `packages/*`, `services/*`, and `apps/*`; do not create a nested pnpm workspace inside `packages/`.

Generated files live under `src/generated/` and carry an `AUTO-GENERATED — DO NOT EDIT` header.

## Commands

After the scaffold exists, use:

- `pnpm install`
- `pnpm -r build`
- `pnpm -r test`
- `pnpm -r lint`
- `pnpm -r typecheck`
- `pnpm --filter @rust/<package> test`

Do not guess package names or scripts before the workspace manifests exist.

## TypeScript rules

- Strict TypeScript is mandatory.
- `any` in a public API and `@ts-ignore` without an approved ADR are denied.
- Token amounts, member values, rust math, thresholds, durations, and timestamps use `bigint`. `number` and floating point are denied for value-bearing fields.
- Tokenomics, QR, and proposal packages are pure: no ambient time, network, storage, or UI access.
- Contract reverts are decoded into typed errors; string matching is denied.
- Public API exists only through package exports. Deep imports are denied.
- No new runtime dependency without an approved ADR.
- Generated ABIs and bindings are never edited by hand.

## Testing policy

- Every exported function has unit tests.
- ABI golden tests compare generated bindings against contract artifacts.
- Tokenomics uses shared Solidity/TypeScript vectors, fuzz cases, and property tests.
- QR uses golden vectors, round-trip, fuzz, and malformed-input tests.
- Proposals use golden calldata vectors and validator tests.
- Unit tests make no live network calls.
- 100% of public API and value-bearing branches must be covered.
- `pnpm -r test` must pass before commit.

## Generated artifacts and releases

- ABIs are generated from `contracts/` artifacts; deployment addresses come from `infra/` artifacts.
- CI fails if regenerated bindings differ from committed output.
- Hardcoded addresses are allowed only in local test fixtures.
- Semantic versioning is mandatory. Breaking ABI or type changes require a major version and updated consumers.
- Packages are published only from CI; manual publish is denied.

## Data persistence

SDK packages are stateless. They own no database, cache, file persistence, or key material. Callers own state; QR payloads contain public data only.

## Security

- No private keys, mnemonics, API keys, or production data.
- Treat all QR and external input as untrusted; validate before use.
- No `eval`, dynamic code execution, or unsanitized HTML.
- Never log addresses, aliases, proposal content, or payloads without an approved ADR.

## Open decisions

Do not decide these unilaterally:

- ABI generation tool and command.
- Node runtime target and module format.
- QR encoding dependency.
- Exact proposal payload schema and versioning.
- Whether tokenomics exposes Solidity-mirroring helpers beyond the approved formulas.

## Phase rule

The user is iterating agent-instruction files workspace by workspace. Do not scaffold or implement this workspace until explicitly asked.
