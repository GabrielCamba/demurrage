# Infra Constitution

These principles are non-negotiable for everything under `infra/`.

1. **Reproducible environments.** One command brings up the local chain, contracts, indexer, API, and dashboard with pinned tool versions.
2. **Minimal stack.** Docker Compose + Foundry + pnpm + GitHub Actions; no additional tooling without an approved ADR.
3. **Deterministic deploys.** Deploy scripts are idempotent, use fixed salts and nonces, and write artifacts with chain ID and addresses; manual production deploys are denied.
4. **Explicit configuration.** Every environment has a committed config schema; secrets come from environment variables or a secret manager; secrets in the repo are denied.
5. **One source of addresses.** Deployment artifacts are generated once and consumed by SDK, indexer, and dashboard; hardcoded addresses outside local fixtures are denied.
6. **CI gates.** Every PR runs contract, SDK, indexer, API, wallet, and dashboard tests plus lint and build; a failing gate blocks merge.
7. **Disposable seed data.** Demo community seeding is idempotent and local-only; production data is never seeded.
8. **Visible failures.** The local stack exposes logs, health checks, and a chain explorer; silent failure is denied.
9. **Every path is tested.** Tests verify compose up/down, deploy scripts, artifact generation, and CI pipeline behavior; no flaky live-network dependencies.
10. **Pinned and versioned.** Tool versions are pinned; upgrades require an ADR; migrations and backups are documented before any production change.
