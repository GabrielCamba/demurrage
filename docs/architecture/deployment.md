# Deployment and runtime

[Previous: Key flows](./flows.md) · [Architecture index](./README.md) · [Next: Security and trust boundaries](./security.md)

This page covers environments, artifact flow, the local stack, and the production deployment model.

## 10.1 Environments

| Environment | Chain | Data | Purpose |
|---|---|---|---|
| Local | EVM devnet, Anvil default | Disposable Postgres | Development and E2E |
| Testnet | EVM testnet (open) | Test data | Pre-release validation (planned) |
| Production | EVM L2 (open decision) | Production Postgres | Live communities (planned) |

The local chain runner is an open infra decision; Anvil is the current default.

## 10.2 Artifact flow

```mermaid
flowchart LR
    Contracts[contracts/] -->|ABIs| SDK[sdk-core]
    Infra[infra/deployments] -->|addresses and manifests| SDK
    Infra -->|addresses and manifests| Services[services/]
    Infra -->|addresses and manifests| Dashboard[apps/dashboard]
    SDK --> Services
    SDK --> Wallet[wallet/]
    SDK --> Dashboard
    Infra -->|compose and scripts| Local[Local stack]
```

- Contracts produce ABIs; `infra/` produces deployment addresses and manifests.
- Consumers read artifacts; hardcoded addresses outside local fixtures are denied.
- Artifacts are immutable and versioned by chain ID and release.
- An ABI change requires regenerated bindings and updated consumers in the same change.

## 10.3 Local stack

```mermaid
flowchart TB
    Dev[Developer] --> Compose[docker compose]
    Compose --> Anvil[Anvil]
    Compose --> PG[(Postgres)]
    Compose --> Indexer[Indexer]
    Compose --> API[API]
    Compose --> Dashboard[Dashboard]
    Compose --> Relayer[Relayer]
    Deploy[deploy.sh] --> Anvil
    Seed[seed.sh] --> Anvil
    Indexer --> Anvil
    Indexer --> PG
    API --> PG
    Dashboard --> API
    Relayer --> Anvil
```

- One command brings up the chain, contracts, Postgres, indexer, API, and dashboard.
- Demo seeding is local-only and idempotent.
- Logs, health checks, and a chain explorer are visible.
- Local data is disposable; production data never enters the local stack.

## 10.4 Production

- Deployments run through CI or a documented gated script with explicit approval; manual production deploys are denied.
- Contracts are immutable; there is no upgrade admin.
- V1 contracts include no migration function or migration admin; a new version is a separate deployment and requires a future migration spec and ADR.
- The deployment manifest records chain ID, addresses, transaction hashes, commit SHA, implementation versions, and the genesis gas minimum, initial amount, and maximum fixed at deployment.
- Backups are documented and tested before any production migration.
- CI gates lint, format, typecheck, build, tests, generated-artifact diff, and secret scanning.
- GitHub Actions workflows live in `.github/workflows/` and call scripts owned by `infra/`.
- No mainnet deployment without explicit user approval, a completed audit, and a migration plan.

## References

- [Key flows](./flows.md)
- [Security and trust boundaries](./security.md)
- [`infra/constitution.md`](../../infra/constitution.md)
- [`contracts/AGENTS.md`](../../contracts/AGENTS.md)
- [Root `AGENTS.md`](../../AGENTS.md)
