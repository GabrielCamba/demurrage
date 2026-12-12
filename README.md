# Demurrage

Community currencies that lose value by design — and return it to the community.

Demurrage is an **EVM protocol for local community currencies whose value decays over time** ("rust"). Each community mints its own token, holds its own treasury, keeps its own membership registry, governs itself, and funds its members' gas — all created together by a factory through a three-person QR ceremony.

> **"demurrage" is the protocol name; "rust" is the coin concept, not the Rust programming language.**

## Status

**Specification-first. No code yet.**

The entire v1 system is specified normatively (36 spec files across 35 capabilities, all accepted), but no workspace is scaffolded. There are no contracts, SDK packages, services, wallet, dashboard, or tooling yet. This repository is the single source of truth for *what* the system must do; implementation follows the specs.

## Pilot communities 

We are looking for local communities interested in piloting a community currency with demurrage. This is a specification-first project; there is no live network yet.

[Register interest](https://forms.gle/Nzk64314duFkroeL9)

## Comunidades piloto

Buscamos comunidades locales interesadas en pilotar una moneda comunitaria con demurrage. Este es un proyecto centrado primero en la especificación; todavía no existe una red activa.

[Registrar interés](https://forms.gle/gbtDs9eibsSofLiT6)

## What it is

- **A community coin with demurrage.** Every token loses value continuously (continuous compounding at an annual nominal rate, 10% by default). The accrual ("rust") goes to the community treasury, not to any individual.
- **One member, one vote.** Voting power comes from membership, never from token balance. Default approval is 50% of active members at the proposal snapshot.
- **A per-community treasury.** The treasury is rust-exempt, and the community spends it only through proposals.
- **Sponsored gas for members.** Community members are sponsored from a per-community funding pool; outsiders pay their own gas.
- **No cross-community exchange in v1.** A wallet may hold many communities; the protocol does not swap, bridge, or convert between them.
- **Immutable deployment.** No upgrade admin. A new version is a new deployment plus a migration spec and ADR.

## Read order

1. [`docs/constitution.md`](docs/constitution.md) — the binding principles for everything under `docs/`
2. The `constitution.md` in every folder you touch, plus the nearest parent folder that has one
3. [`docs/overview.md`](docs/overview.md) — the product story and the core decisions
4. [`docs/specs/README.md`](docs/specs/README.md) — spec conventions, the area registry, and the spec index
5. The relevant requirement spec under [`docs/specs/`](docs/specs/)
6. [`docs/architecture/`](docs/architecture/README.md) — descriptive map, not normative
7. [`docs/adr/`](docs/adr/README.md) — architecture decision records
8. [`AGENTS.md`](AGENTS.md) — repository-wide agent and contributor instructions

## Repository layout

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

## Key documents

- [Constitution](docs/constitution.md) — non-negotiable principles
- [Overview](docs/overview.md) — the idea and the core decisions
- [Specs](docs/specs/README.md) — normative behavior, one requirement ID per rule
- [Capability map](docs/specs/capability-map.md) — approved coverage, ownership, and writing order
- [Architecture](docs/architecture/README.md) — how the parts fit together
- [Glossary](docs/glossary.md) — canonical terminology
- [ADRs](docs/adr/README.md) — why significant decisions were made
- [Clarification log](docs/clarification-log.md) — the question-and-answer trail, a working record

## Contributing

This project is specification-first. A feature is not started until its normative spec is accepted. Read [`AGENTS.md`](AGENTS.md) and the [constitution](docs/constitution.md) before contributing. Constitutions win over specs, and specs win over code.

Changing a locked decision requires a spec, an ADR, and explicit user approval.

### Local checks

The documentation set is validated by a zero-dependency script:

```bash
node infra/scripts/docs-check.mjs
```

Enable the same check as a `pre-commit` hook (per clone, once):

```bash
git config core.hooksPath .githooks
```

The hook runs only when a commit stages Markdown, and `git commit --no-verify` bypasses it.

## License

This repository uses a split license by layer:

| Path | License |
|---|---|
| `contracts/`, `services/` | [AGPL-3.0-only](LICENSES/AGPL-3.0-only.txt) |
| `packages/`, `wallet/`, `apps/dashboard/`, `infra/`, `e2e/`, `docs/` | [MIT](LICENSES/MIT.txt) |

The protocol and its backend stay open: a modified copy running as a network service must publish its source. The SDKs, wallet, dashboard, and tooling stay permissive so anyone can integrate the protocol without copyleft friction.

Unless a file states otherwise, the license of the nearest table entry applies. See [`LICENSES/README.md`](LICENSES/README.md) for the exact per-path mapping.
