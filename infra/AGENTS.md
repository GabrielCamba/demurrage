# Infra — Agent Instructions

## Scope

`infra/` contains the local development environment, deployment and verification scripts, demo seeding, deployment artifacts, and CI support. It wires the workspaces together. It contains no protocol logic, no service business logic, and no application UI.

## Read order

1. Root `AGENTS.md`
2. `docs/constitution.md`
3. `infra/constitution.md`
4. The `constitution.md` of every workspace affected by the change
5. The relevant requirement spec
6. The code

If a spec or requirement ID is missing, stop and ask. Do not invent protocol behavior.

## Constitutions are binding

Read `constitution.md` in every folder you touch. Do not rely on memory or this file as a substitute.

- For an infra change: read `infra/constitution.md`.
- For a change affecting another workspace: read that workspace's constitution.
- For deployment or ABI changes: read the affected `contracts/`, `packages/`, and consumer constitutions.

A constitution wins over this file, specs, and code. If a task conflicts with a constitution, stop and report the conflict.

## Current status

No `docker-compose.yml`, scripts, deployment artifacts, CI workflows, or environment templates exist yet. The commands below are the target contract for the scaffold. Until the scaffold exists, do not report them as available or passing.

## Responsibilities

- Local devnet: Anvil chain, contract deployment, demo community seeding.
- Local stack: Postgres, indexer, API, dashboard, and relayer.
- Deployment: deterministic scripts, verification, and versioned artifacts.
- CI: path-filtered checks for contracts, packages, services, wallet, dashboard, and E2E.
- Secrets: environment variables or a secret manager only.
- Observability: logs, health checks, and a local chain explorer.

## Dependency direction

- `infra/` may invoke every workspace.
- Workspaces do not import infra source.
- Deployment artifacts flow from `infra/` into `packages/sdk-core`, `services/`, and `apps/dashboard`.
- ABIs flow from `contracts/` into `packages/sdk-core`; deployment addresses flow from `infra/` into consumers.
- Infra contains no duplicated protocol, governance, rust, or UI logic.

## Planned layout

```text
infra/
├── docker-compose.yml
├── .env.example
├── deployments/
│   └── <chainId>/
│       └── <version>/
│           ├── addresses.json
│           └── manifest.json
└── scripts/
    ├── devup.sh
    ├── deploy.sh
    ├── seed.sh
    ├── verify.sh
    └── reset.sh
```

GitHub Actions workflow files live in `.github/workflows/` at the repository root. `infra/` owns the scripts those workflows call.

## Commands

After the scaffold exists, use:

- `docker compose -f infra/docker-compose.yml up -d`
- `./infra/scripts/devup.sh`
- `./infra/scripts/deploy.sh local`
- `./infra/scripts/seed.sh local`
- `./infra/scripts/reset.sh`

Do not guess script names, flags, or service names before the scaffold exists.

## Environment and deployment rules

- One command must bring up the local chain, contracts, Postgres, indexer, API, and dashboard.
- Pin Foundry, Node, pnpm, JDK, Android SDK, Postgres, and container image versions.
- Deploy scripts are idempotent and use fixed salts and nonces.
- Deployments are deterministic and write a manifest with chain ID, addresses, transaction hashes, commit SHA, and implementation versions.
- Manual production deploys are denied. Production deploys run through CI or a documented gated script with explicit approval.
- Demo seeding is local-only and idempotent; production data is never seeded.
- Deployment artifacts are immutable and versioned; consumers read them instead of hardcoding addresses.
- ABI generation belongs to `contracts/` and `packages/`; infra publishes addresses and chain metadata.

## CI rules

- Every pull request runs affected contract, SDK, service, wallet, dashboard, and E2E checks.
- Path filters select jobs, but all required checks must report success.
- Lint, format, typecheck, build, tests, generated-artifact diff, and secret scanning are gates.
- GitHub Actions are pinned to commit SHAs; workflow tokens use least privilege.
- CI logs never print secrets, private keys, mnemonics, or signed payloads.
- Caches are rebuildable and never contain secrets.

## Data persistence

- Local Postgres uses a named volume and a documented reset command.
- Local data is disposable; production data never enters the repository or local stack.
- Deployment manifests and migration history are durable and versioned.
- Backups are documented and tested before any production migration.
- `out/`, `cache/`, `node_modules/`, `.env`, keystores, and build outputs are not committed.

## Testing policy

- Scripts are tested for compose up/down, deploy, seed, artifact generation, and reset.
- A smoke test covers chain, contracts, indexer, API, and dashboard together.
- CI configuration is linted and validated.
- Tests do not depend on external networks; container images and tool versions are pinned.
- A failing required check blocks merge.

## Security

- No production secrets, private keys, mnemonics, or API keys in the repository.
- Use environment variables or a secret manager; `.env.example` contains placeholders only.
- Deployment keys are available only to the gated production job.
- No mainnet deployment without explicit user approval, a completed audit, and a migration plan.
- Treat RPC endpoints, container images, and CI actions as untrusted until pinned and reviewed.

## Open decisions

Do not decide these unilaterally:

- Local chain runner: Anvil default versus another EVM devnet.
- Production hosting and orchestration target.
- Deployment artifact schema and versioning.
- Secret manager and production key custody.
- Database migration tool.
- Target EVM L2 and RPC provider.

## Phase rule

The user is iterating agent-instruction files workspace by workspace. Do not scaffold or implement this workspace until explicitly asked.
