# Demurrage — Agent Instructions

## What this repository is

Demurrage is an EVM protocol for community currencies whose value decays over time — a charge the protocol calls "rust". Each community gets its own token, treasury, membership registry, governance, and funding budget, created together by a factory through a three-person QR ceremony. Clients are an Android wallet and a public dashboard. Off-chain services are an indexer/API and a gas relayer.

"demurrage" is the protocol name; "rust" is the coin concept, not the Rust programming language.

## Current status

Only the folder structure and constitution/spec documents exist. No contracts, services, SDK packages, wallet code, dashboard, or tooling have been scaffolded. Do not assume manifests, build commands, or generated artifacts exist. Add them workspace by workspace.

## Read order

1. `docs/constitution.md`
2. Every `constitution.md` in the folders being changed, including the nearest parent folder that has one
3. The workspace `AGENTS.md` (once it exists)
4. `docs/overview.md` and the relevant requirement spec
5. The code

If a required spec or requirement ID is missing, stop and ask. Do not invent protocol behavior.

## Repository map

| Path | Responsibility |
|---|---|
| `docs/` | Product overview, constitutions, glossary, ADRs, normative specs |
| `contracts/` | One Foundry workspace: `shared`, `token`, `membership`, `treasury`, `governance`, `factory`, `funding` |
| `packages/` | TypeScript SDK packages: `sdk-core`, `sdk-tokenomics`, `sdk-qr`, `sdk-proposals` |
| `services/` | `indexer`, `api`, `relayer` |
| `wallet/` | Kotlin Multiplatform: `core`, `qr`, `flows`, `android-app` |
| `apps/dashboard/` | Next.js public dashboard |
| `infra/` | Local devnet, deploy, seed, CI |
| `e2e/` | Cross-stack tests |

## Locked decisions

- **EVM-compatible.** Solidity + Foundry for contracts. TypeScript/pnpm for SDK, services, and dashboard. Kotlin Multiplatform/Jetpack Compose for Android. Postgres for indexer and API. Pilot on an EVM L2; final chain choice remains open.
- **Rust moves to a per-community treasury.** The treasury address is rust-exempt. The DAO spends treasury through proposals.
- **Gas split.** Non-DAO users pay their own gas. DAO members are sponsored by a per-community funding pool.
- **Membership governance.** One member equals one vote; token balance never adds votes. Default approval is 50% of all active members at the proposal snapshot.
- **One rust sink in v1.** Treasury only; no redistribution or alternative sinks.
- **No cross-community exchange in v1.** The wallet may hold multiple communities; the protocol does not swap between them.
- **Immutable deployment.** No upgrade admin. A new version requires a migration spec, an ADR, and explicit user approval.

Changing a locked decision requires a docs spec, an ADR, and explicit user approval.

## Dependency direction

```text
contracts/shared -> contracts/{token,membership,treasury,governance,factory,funding}
contracts/shared -> generated ABIs -> packages/sdk-* -> services/*, wallet/*, apps/dashboard
services/indexer -> services/api
services/relayer -> contracts/funding + packages/sdk-*
wallet/core -> wallet/qr -> wallet/flows -> wallet/android-app
e2e -> everything
```

Rules:

- No imports from `contracts/` outside `contracts/`; consumers use generated ABIs or SDK packages.
- No hand-written contract bindings; generate them from `contracts/shared`.
- Never edit generated files by hand.
- No service or database imports in wallet or dashboard.
- Dashboard never writes protocol state server-side; every write is wallet-signed.
- `e2e` is the only workspace allowed to depend on all workspaces.

## Constitutions are binding

Each folder has a `constitution.md` with non-negotiable principles. Read the `constitution.md` in **every folder you touch**, plus the nearest parent folder that has one. A constitution wins over this file, specs, and code. Do not restate its rules here; link to it. If a task conflicts with a constitution, stop and report the conflict.

## Workflow

- **Spec first.** Every normative rule gets an ID (`AREA-NNN`) and a test. Update docs before code.
- **One change, one boundary.** Keep work scoped to one workspace unless the change is atomic across ABI, SDK, and consumers.
- **Cross-workspace changes** must include all affected tests and a short note in the commit or PR.
- **Definition of done:** tests, lint, build, generated artifacts in sync, docs updated, no secrets.
- **No new dependency** without an approved ADR.
- **No manual production deploy.** Use `infra/`.
- **Ask before changing** tokenomics, governance, money flows, contracts, keys, or CI secrets.

## Commands

Workspaces are not scaffolded yet, so there are no stable build or test commands. When a workspace is scaffolded, its `AGENTS.md` must list the exact commands. Do not guess commands.

## Security and data

- Never commit secrets, private keys, mnemonics, API keys, or production data.
- Wallet keys stay in platform secure storage; never log them or send them to a server.
- Treat all QR input as untrusted.
- Chain state is authoritative; indexer data and generated artifacts are caches.
- Do not add telemetry containing wallet addresses, aliases, or proposal content without an ADR.

## Open decisions

No protocol-level open decisions remain for v1. Implementation choices that do not change protocol behavior are tracked in [`docs/architecture/decisions.md`](docs/architecture/decisions.md).

Ask for a spec decision before changing protocol behavior.

## Style and collaboration

- Use **allow/deny** language, never white/black terminology, in code, docs, and UI.
- Wait for approval when the user asks to iterate file by file.
- Do not modify unrelated files.
- Treat existing uncommitted work as intentional.
- Report assumptions and unresolved questions explicitly.
