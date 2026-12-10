# System Architecture

- **Status:** accepted, descriptive
- **Last updated:** 2026-12-04

This directory describes the system architecture of Demurrage: its major parts, how they communicate, which data is authoritative, and where trust boundaries sit. It is a map, not a rulebook.

Binding sources:

- [Docs constitution](../constitution.md)
- `constitution.md` in each folder
- Normative specs under [`docs/specs/`](../specs/README.md)
- Workspace `AGENTS.md` files

If this document conflicts with any binding source, the binding source wins. An architecture change that alters a binding rule requires a spec update and an ADR.

No requirement IDs are assigned here. Each normative rule is owned by the constitution or spec that defines it; this directory describes how those rules fit together. Terms are defined in the [glossary](../glossary.md).

## Reading order

1. [Context](./context.md)
2. [Containers](./containers.md)
3. [On-chain architecture](./onchain.md)
4. [Off-chain architecture](./offchain.md)
5. [Client architecture](./clients.md)
6. [Key flows](./flows.md)
7. [Deployment and runtime](./deployment.md)
8. [Security and trust boundaries](./security.md)
9. [Reliability and observability](./operations.md)
10. [Architecture decisions](./decisions.md)

## Document map

| File | Covers |
|---|---|
| [context.md](./context.md) | Actors, external systems, context diagram, v1 non-goals, architectural drivers |
| [containers.md](./containers.md) | Containers, container diagram, communication rules |
| [onchain.md](./onchain.md) | Module map, dependency direction, per-community topology, authority, rust settlement, accounting |
| [offchain.md](./offchain.md) | Indexer, API, relayer, persistence and freshness |
| [clients.md](./clients.md) | Wallet, dashboard, SDK boundary |
| [flows.md](./flows.md) | Community creation, payment, governance, join/removal, sponsorship, read path |
| [deployment.md](./deployment.md) | Environments, artifact flow, local stack, production |
| [security.md](./security.md) | Trust boundaries, security invariants, availability assumptions |
| [operations.md](./operations.md) | Reliability and observability |
| [decisions.md](./decisions.md) | Locked decisions, open decisions, change process |

## Source-of-truth map

| Concern | Canonical location | This directory |
|---|---|---|
| Protocol behavior | [`docs/specs/`](../specs/README.md) | Links and summarizes |
| Terminology | [`docs/glossary.md`](../glossary.md) | Uses terms, does not define them |
| Decisions | [`docs/adr/`](../adr/README.md) | Records architecture-relevant status |
| Decision trail | [`docs/clarification-log.md`](../clarification-log.md) | Working record; not normative |
| Folder principles | `constitution.md` in each folder | Links |
| Repository and agent rules | Root and workspace `AGENTS.md` | Links |
| System structure | This directory | Canonical |

## Repository mapping

| Path | Architectural role |
|---|---|
| `docs/` | Overview, constitutions, architecture, glossary, ADRs, specs |
| `contracts/` | On-chain protocol: shared, token, membership, treasury, governance, factory, funding |
| `packages/` | Shared TypeScript SDK: core, tokenomics, QR, proposals |
| `services/` | Off-chain indexer, read-only API, gas relayer |
| `wallet/` | Kotlin Multiplatform wallet core, QR, flows, Android app |
| `apps/dashboard/` | Public Next.js dashboard |
| `infra/` | Local stack, deployments, seed, CI support |
| `e2e/` | Cross-stack Playwright tests |

Repository-level import rules live in the root `AGENTS.md` and each workspace `AGENTS.md`. This directory does not duplicate them.

## References

- [`docs/overview.md`](../overview.md)
- [`docs/constitution.md`](../constitution.md)
- [`docs/glossary.md`](../glossary.md)
- [`docs/specs/`](../specs/README.md)
- [`docs/adr/`](../adr/README.md)
- [Root `AGENTS.md`](../../AGENTS.md)
- `contracts/shared/constitution.md` and each contract module constitution
- `packages/*/constitution.md`
- `services/*/constitution.md`
- `wallet/*/constitution.md`
- `apps/dashboard/constitution.md`
- `infra/constitution.md`
- `e2e/constitution.md`
