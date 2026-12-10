# Local stack

**Status:** accepted
**Area:** `INFRA`
**Requirement IDs:** INFRA-001–INFRA-032
**Last updated:** 2026-12-09

## Context

C-32 owns the disposable local development environment under `infra/`. `docs/architecture/deployment.md` §10.3 and `docs/architecture/flows.md` show the local stack as an EVM devnet, Postgres, the indexer, the API, the dashboard, and the relayer. `docs/glossary.md` defines the local stack and the deployment artifact. `infra/constitution.md` fixes the binding principles: reproducible environments, a minimal Compose/Foundry/pnpm/Actions stack, deterministic deploys, explicit configuration, one source of addresses, disposable local seed data, visible failures, tested paths, and pinned versions.

This spec defines what the local stack must do: which components it composes, how contracts are deployed and artifacts produced, how a demo community is seeded and reset, and what a developer observes when it is running. It does not define protocol behavior, deployment artifact schema or versioning, CI gate configuration, production hosting, or cross-stack E2E scenarios. Those belong to C-33, C-34, and C-35.

The consumers constrain the stack. C-17 requires the indexer to read chain ID, factory address, genesis gas treasury address, replay origin, and ABI version from the C-33 deployment artifact (INDEXER-002), and C-19 exposes health and readiness that the stack must exercise (API-057, API-058). C-11 and C-12 require a real factory creation and genesis allocation, not an injected database state. C-13 and C-21 require consumers to read deployment addresses from artifacts (SDKCORE-005, Q-177). C-30 requires the dashboard to read only the API (DASHBOARD-002).

Q-124–Q-127, Q-131, Q-176, and Q-177 already place deployment addresses and the manifest in C-33 and forbid hardcoded deployment addresses. This spec applies those decisions; it does not restate them.

This spec is accepted and normative as of 2026-12-09. Areas it cannot decide remain open under [Open decisions](#open-decisions) and are not promoted to requirements.

## Scope and non-goals

In scope:

- The local stack composition and the required bring-up and teardown behavior.
- The local EVM devnet, its fixed local accounts, and its local-only use.
- Deterministic contract deployment through the contracts deployment order, including the C-12 genesis gas deployment inputs.
- Local configuration through a committed schema and environment variables.
- The local deployment artifact as the single source of local addresses for the stack and consumers.
- Local-only, idempotent demo seeding through the real C-11 creation path.
- Deterministic reset, health checks, logs, a chain explorer, and the local smoke test.
- The boundary between C-32 and C-33, C-34, and C-35.

Out of scope:

- Production hosting, orchestration, deploys, and key custody.
- The deployment artifact schema and versioning, which C-33 owns.
- CI gate configuration and path filters, which C-34 owns.
- Cross-stack E2E scenarios and fixtures, which C-35 owns.
- Protocol behavior, governance, rust, funding, membership, or UI semantics, owned by C-01–C-12 and C-30.
- The concrete local chain runner, production L2, RPC provider, migration tool, and secret manager, which remain open decisions.

## Actors and permissions

| Actor | Rights | Denied |
|---|---|---|
| Developer | Bring up, deploy, seed, verify, reset, and read logs and health; read the local chain and explorer | Target a non-local chain; hand-edit protocol state; commit local data or secrets |
| Local stack tooling (`infra/`) | Start and stop components; run the deterministic deploy and seed; write the local artifact; run the local smoke test | Custody production keys; invent protocol state; seed outside the local chain |
| Local dev account holder | Use the fixed local dev accounts for deploy, protocol owner, relayer operator, and demo members on the local chain only | Reuse a local dev key on testnet, production, or any non-local network |
| Indexer, API, dashboard, relayer (local) | Read the local artifact and local configuration; expose health and logs | Hardcode deployment addresses; read production data; hold user keys |
| Production operator | Not an actor of this spec | Manual production deploy; any action defined here with a non-local target |

## State and data

### Local configuration

The stack has one committed configuration schema that names every environment variable, its type, and whether it is required. The schema also fixes the health-check interval and maximum wait for each required component and the indexer finality depth and retained reorg window. `.env.example` contains placeholders only. Values that are not secrets are documented; secrets come from the environment or a secret manager and never from a committed file. The local dev account keys are local fixtures and are never production credentials.

### Local deployment artifact

`infra/deployments/<chainId>/<version>/` holds the local `addresses.json` and `manifest.json`. C-33 owns the schema and versioning of both files. C-32 owns when they are generated and what identity they must carry. The local artifact is generated once per deploy and is the only source of local addresses for the indexer, API, dashboard, relayer, SDK consumption, and E2E. The artifact carries chain ID, deployment block, factory address, genesis gas treasury address, replay origin, ABI version, the deployment inputs, the commit SHA, and the implementation versions, and it self-describes its C-33 schema version and release identity. The replay origin is the earliest block that can contain a local protocol event: the earlier of the factory deployment block and the genesis gas treasury deployment block. No protocol event exists below it. This is the C-33 artifact input required by INDEXER-002.

### Documented commands

The stack provides one documented command per action and prints them at bring-up: `./infra/scripts/devup.sh`, `./infra/scripts/deploy.sh local`, `./infra/scripts/seed.sh local`, `./infra/scripts/reset.sh`, `docker compose -f infra/docker-compose.yml logs <service>`, the API health and readiness URLs, and the explorer URL. Service names in the logs command come from the composition. A command the stack documents must exist; a documented command that does not exist is a failure.

### Local dev accounts

The local chain exposes a fixed, documented set of dev accounts with deterministic keys for the local chain only. The roles are deployer, protocol owner, relayer operator, and three distinct demo ceremony members with exactly one demo community. The keys live in the local fixture, are clearly marked as insecure, and are denied for any non-local target.

### Demo community

Seeding creates exactly one demo community through the C-11 factory creation with three distinct signers, a fixed ceremony nonce and deadline, and a funding pool funded by the C-12 genesis allocation and, when applicable, an initial deposit. Seeding never writes protocol rows into Postgres directly. The indexer derives the read model from the emitted events, and the API, dashboard, and E2E consume the seeded read model. The stack records a local seed marker only after the demo community is fully created; the marker is operational local state, not a deployment artifact field.

### Ownership boundary

| Concern | Owner |
|---|---|
| Local composition, bring-up, teardown, deploy, seed, reset, local smoke test | C-32 |
| Deployment artifact schema, field names, version identity | C-33 |
| CI path filters, required checks, gate configuration | C-34 |
| Cross-stack scenarios and fixtures | C-35 |
| Production hosting, production keys, secret manager | Open decision (see below) |

## Requirements

### Local chain and local-only use

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| INFRA-001 | The local stack must run exactly one local EVM devnet as its chain, with a fixed, documented local chain ID, and must not connect any required component to a non-local chain. | A full bring-up connects the indexer, API, dashboard, relayer, and deploy tooling to one local chain with the documented chain ID; a scan of the resolved local configuration finds no non-local chain or RPC endpoint. | Planned integration test `test_infra_001_local_chain_only` (INFRA-001). |
| INFRA-002 | The local chain must expose a fixed, documented set of dev accounts with deterministic keys for the closed set of roles: deployer, protocol owner, relayer operator, and three distinct demo members. | Bring-up exposes the documented accounts and roles; two clean runs produce the same addresses for the same fixture; the fixture is marked insecure and is denied for a non-local target. | Planned integration test `test_infra_002_dev_accounts` (INFRA-002). |
| INFRA-003 | Every local dev key used by the stack must be a local fixture only and must be denied on any non-local chain. | A bring-up or deploy that resolves a non-local chain denies the local dev key with `LocalKeyDenied` and performs no transaction; a local run uses the fixture successfully. | Planned security test `test_infra_003_local_keys` (INFRA-003). |

### Composition and observability

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| INFRA-004 | The local stack must compose the chain, contracts, Postgres, indexer, API, dashboard, and relayer, must include a chain explorer, and must require no service outside that composition for a default bring-up. | A clean bring-up lists and starts every listed component and the explorer; the local smoke test passes with no external chain or network dependency beyond image and package retrieval. | Planned integration test `test_infra_004_composition` (INFRA-004). |
| INFRA-005 | Postgres must be the local read model, must use a named volume, and must be resettable by the documented reset command. | The named volume persists across a container restart; the documented reset removes it; no local database file is committed. | Planned integration test `test_infra_005_postgres_volume` (INFRA-005). |
| INFRA-006 | The local indexer must take its chain ID, factory address, genesis gas treasury address, replay origin, and ABI version from the local deployment artifact under INDEXER-002, and its finality depth and retained reorg window from the committed local configuration, and must not hold a hardcoded deployment address. | The resolved indexer configuration matches the artifact for the five artifact inputs and the configuration for the finality depth and retained reorg window; a missing or mismatched artifact or configuration stops startup; a source scan finds no hardcoded deployment address outside the fixture. | Planned integration test `test_infra_006_indexer_config` (INFRA-006). |
| INFRA-007 | The local API must read the same local store as the indexer, must expose `/v1/health` and `/v1/readiness` under C-19, and must not read the chain. | Readiness is `503` before the first indexed commit and `200` after; health answers with the store stopped; the API resolves without a chain endpoint. | Planned integration test `test_infra_007_api_reads` (INFRA-007). |
| INFRA-008 | The local dashboard must read only the C-19 API, must carry no chain or RPC endpoint, and must be served in the stack. | The dashboard renders seeded data through the API only; with the chain stopped and the API up, the views still render; a bundle scan finds no RPC endpoint. | Planned integration test `test_infra_008_dashboard_reads` (INFRA-008). |
| INFRA-009 | The local relayer must run with its own dev operational key, and the demo community must include that dev relayer on its initial allowlist so a sponsored path is testable; the relayer key must remain local. | A sponsored submission against the demo community passes preflight and is submitted on the local chain; the relayer operational address is on the seeded allowlist; a non-local target denies the local key. | Planned integration test `test_infra_009_relayer` (INFRA-009). |
| INFRA-010 | Every required local component must expose a health or readiness signal and declare, in the committed configuration schema, a health-check interval and a maximum wait. Bring-up must poll the signal and, when a required component has not reported healthy within its maximum wait, fail with `ComponentUnhealthy` instead of reporting ready. | Each component declares an interval and a maximum wait in the schema; with a component forced unhealthy and a short configured maximum wait, bring-up exits non-zero with `ComponentUnhealthy` and the component name; a healthy component does not fail. | Planned integration test `test_infra_010_health` (INFRA-010). |
| INFRA-011 | Every required local component must write structured logs to stdout that are retrievable with `docker compose -f infra/docker-compose.yml logs <service>`, and `devup` must print that command. A failed component must be visible in those logs. | Logs for each component are retrievable with the printed command; a forced failure appears with the component name and a non-secret message; no secret, private key, mnemonic, or signed payload appears in a log. | Planned observability test `test_infra_011_logs` (INFRA-011). |
| INFRA-012 | The local chain explorer must show the local chain state, including the deployed factory, genesis gas treasury, and demo community addresses, at the documented URL. | The explorer answers at the documented URL; each deployed address resolves to on-chain state and recent transactions; the URL is reported by bring-up. | Planned integration test `test_infra_012_explorer` (INFRA-012). |

### Configuration and versions

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| INFRA-013 | The stack must read configuration through one committed schema plus environment variables, and must deny a missing required value or an invalid value before starting a required component. | Every consumed variable appears in the schema; a missing required value or a wrong type stops bring-up with an error that names the variable and echoes no secret; `devup` resolves every value. | Planned configuration test `test_infra_013_config_schema` (INFRA-013). |
| INFRA-014 | The local repository must contain no secret, private key, mnemonic, or API key; `.env.example` must contain placeholders only; local dev keys must be marked as insecure fixtures. | A secret scan of the repository finds no secret; `.env.example` has placeholders only; every fixture key carries the insecure marker. | Planned security test `test_infra_014_no_secrets` (INFRA-014). |
| INFRA-015 | Every tool, runtime, database, and container image version used by the stack must be pinned, and a floating or unpinned version must be denied. | A clean bring-up resolves only pinned versions; an unpinned tag or version fails validation; the resolved versions are reported. | Planned configuration test `test_infra_015_pinned_versions` (INFRA-015). |
| INFRA-016 | A version change of a pinned tool or image must require the approved upgrade path and must not be applied silently by bring-up, deploy, or reset. | A changed pin is rejected without an approved change; a pinned set is reproducible across two clean runs; bring-up does not pull a floating version. | Planned configuration test `test_infra_016_version_change` (INFRA-016). |

### Bring-up, deploy, seed, and reset

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| INFRA-017 | One documented command must bring up the chain and contracts with all required local components and configured services, and must apply the deterministic deployment as part of that path or report the exact next deploy step. | `./infra/scripts/devup.sh` brings up a clean environment; every required component reaches healthy; the deployment is applied or the exact next step is printed; the documented commands for deploy, seed, reset, logs, health, and explorer are printed; the command exits non-zero on failure. | Planned integration test `test_infra_017_devup` (INFRA-017). |
| INFRA-018 | Bring-up must be idempotent and must never leave a half-initialized stack reported as ready. | A second bring-up of a running stack changes no deployment artifact and creates no duplicate component; a failed bring-up is not reported ready. | Planned integration test `test_infra_018_devup_idempotent` (INFRA-018). |
| INFRA-019 | The stack must deny any operation whose target chain is not the configured local chain, including a mainnet or production chain ID. | `deploy`, `seed`, `reset`, and `devup` against a non-local chain ID are denied with `NonLocalTargetDenied` before any transaction or volume operation; a local target succeeds. | Planned security test `test_infra_019_non_local_denied` (INFRA-019). |
| INFRA-020 | Contract deployment must follow the contracts deployment order, must use fixed salts and nonces, and must produce deterministic addresses for the same configuration and chain. | Two clean deploys produce the same factory, genesis gas treasury, and implementation addresses; the order matches the documented deployment order; no address depends on the submitter, gas price, or block data. | Planned deterministic test `test_infra_020_deterministic_deploy` (INFRA-020). |
| INFRA-021 | Deployment must write the local deployment artifact with the configured chain ID, addresses, transaction hashes, deployment block, replay origin, ABI version, commit SHA, implementation versions, and the C-12 `owner`, `minimum`, `initial`, and `maximum` values under the immutable range rule. Deployment must derive the replay origin as the earlier of the factory deployment block and the genesis gas treasury deployment block and verify it on the local chain: no event from the factory address or the genesis gas treasury address exists in any block below the replay origin. For this check, an event is any log emitted by one of those two addresses, independent of topic, decodability, or whether it belongs to the protocol event set. A preexisting chain that fails this check must be denied with `ReplayOriginInvalid` and require reset. | The artifact contains every listed field; `0 < minimum <= initial <= maximum` holds; the replay origin equals the earlier of the factory and genesis gas treasury deployment blocks, and a scan of every block below it on the local chain finds no log from either address, including an unknown-topic or undecodable log; a preexisting chain with such a log aborts with `ReplayOriginInvalid`; a re-deploy of an unchanged configuration produces an equivalent artifact; a mismatch aborts before writing. | Planned deterministic test `test_infra_021_artifact` (INFRA-021). |
| INFRA-022 | Deployment must be idempotent: re-running `deploy` against an unchanged chain and matching artifact must make no destructive change and must not report an error, and a conflicting artifact must abort without overwriting it. A matching artifact means its chain ID, addresses, replay origin, ABI version, and implementation versions equal the deterministic derivation for the current configuration and chain, and every artifact address has code; other chain state, including extra blocks, balances, and demo data, is outside the comparison and does not cause a conflict. When the deterministic deployment already exists on the local chain but the local artifact is missing, deploy must regenerate an equivalent artifact from the deterministic derivation without redeploying or overwriting contract code; when the on-chain state does not match the deterministic derivation, deploy must abort with `DeployConflict` and require reset. | A second deploy makes no destructive change and exits successfully; a conflicting artifact aborts with `DeployConflict`; the first artifact is unchanged; an artifact that matches the derivation while the chain has extra blocks or changed balances exits successfully without conflict; a difference in a compared identity field aborts with `DeployConflict`; deleting the artifact and re-running deploy regenerates an equivalent artifact with no new deployment transaction; a non-matching on-chain state aborts with `DeployConflict` and requires reset. | Planned integration test `test_infra_022_deploy_idempotent` (INFRA-022). |
| INFRA-023 | Demo seeding must be local-only and idempotent, must create the demo community through the real C-11 creation path, and must not insert protocol rows into Postgres directly. It must record the local seed marker only after the demo community is fully created, and on re-run it must reconcile from chain and marker: no community creates it, a matching community writes the marker and is a no-op, and a deployment or community that does not match the deterministic fixture returns `SeedPartial` and requires reset. A matching demo community is evaluated from chain state, not from the artifact: the factory registry and its `CommunityCreated` event for the derived community address must contain exactly one entry, and that entry's membership, treasury, governance, and funding addresses must equal the addresses in that event; the derived community address is the deterministic derivation from the fixed seed config and factory salt. The seed marker, the read model, and the local artifact are caches or local state and do not determine the match. Seed requires an artifact consistent with the deployment under INFRA-022 and returns `ArtifactMismatch` before evaluating the match when the artifact is missing or inconsistent. | Seed creates exactly one demo community with three distinct members and a funded pool; a second seed creates no duplicate community or nonce; an interrupted seed that stopped before creation is resumed on re-run and creates the demo community exactly once; an interrupted seed that stopped after creation writes the marker with no duplicate; a community address or module address that differs from the registry entry returns `SeedPartial`; with the artifact missing or inconsistent and a seed marker present, seed returns `ArtifactMismatch` and does not treat the marker as a match; a scan finds no direct protocol-row insert. | Planned integration test `test_infra_023_seed` (INFRA-023). |
| INFRA-024 | A seed attempt against a non-local chain must be denied before any transaction, and production data must never be seeded or imported. | A seed with a non-local target denies with `NonLocalTargetDenied`; the local stack contains no production data source or import path. | Planned security test `test_infra_024_seed_local_only` (INFRA-024). |
| INFRA-025 | Reset must restore the local stack to a clean, redeployed, and reseeded-equivalent state deterministically, and must remove local chain and Postgres data without touching any non-local target. | A reset followed by bring-up produces the same artifact addresses as a clean bring-up; the named volume and chain state are replaced; a non-local target denies with `NonLocalTargetDenied`. | Planned deterministic test `test_infra_025_reset` (INFRA-025). |

### Verification and failing paths

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| INFRA-026 | The local smoke test must verify the chain, contracts, indexer, API, and dashboard together, from the deployed factory and seeded community through the indexed read model to the API response and dashboard data. | The local smoke test checks the local chain ID, the factory and genesis treasury, the seeded community, the indexed freshness, an API community response, and a dashboard render of seeded data; a broken required component fails it. | Planned local smoke test `test_infra_026_smoke` (INFRA-026). |
| INFRA-027 | A failed deploy or seed whose side effect is not atomic must produce an observable failure with a non-secret log and a non-zero exit and must not report success. | An induced deploy or seed failure exits non-zero, names the failing step, and leaves no partial artifact or duplicate community on reset; success is never reported for a failure. | Planned failure test `test_infra_027_failure_visibility` (INFRA-027). |
| INFRA-028 | An ABI, artifact, or implementation version mismatch between the local artifact and a running component must stop that component with an observable failure and must not serve mixed-release data. | A mismatched ABI or version stops the affected component with an error that names the mismatch; the API does not serve data from the mismatched deployment. | Planned integration test `test_infra_028_version_mismatch` (INFRA-028). |

### Boundaries and limits

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| INFRA-029 | C-32 must not define the deployment artifact schema, field names, or version identity, the production hosting target, the production key custody, the database migration tool, or the target L2; those remain C-33 or open decisions. | The spec contains no artifact schema, hosting, custody, migration-tool, or L2 definition; the artifact fields it requires are cited as C-33 inputs; the open decisions remain open. | Planned boundary test `test_infra_029_boundaries` (INFRA-029). |
| INFRA-030 | C-32 must not define CI gate configuration or cross-stack E2E scenarios; it may require the stack commands and local smoke test that C-34 and C-35 invoke. | The spec defines no path filter, required check, workflow, or E2E scenario; the commands and local smoke test it names are the inputs C-34 and C-35 consume. | Planned boundary test `test_infra_030_ci_e2e_boundary` (INFRA-030). |
| INFRA-031 | C-32 must not prescribe protocol behavior or duplicate C-01–C-12 or C-30 rules; where the stack needs a protocol value it must consume the owner spec or the C-33 artifact. | The spec states no protocol rule of its own; every protocol value it uses cites its owner spec or the C-33 artifact; no duplicated governance, rust, funding, membership, or UI rule appears. | Planned boundary test `test_infra_031_protocol_boundary` (INFRA-031). |
| INFRA-032 | The local deployment artifact must be generated by `infra/` and consumed by the SDK, services, dashboard, and E2E without any hand-written address binding, and it must not be edited by hand. | The artifact is generated by deploy and carries a generated marker; the indexer, API, dashboard, relayer, and E2E read it; a hand-written address outside a local fixture is denied; an edit to the artifact without a re-deploy is detected. | Planned consumer-boundary test `test_infra_032_artifact_consumers` (INFRA-032). |

## Errors and events

The stack produces operational errors; it produces no on-chain event and no protocol error. A protocol transaction sent during deploy or seed surfaces the owner error unchanged.

| Error | Meaning | Effect |
|---|---|---|
| `NonLocalTargetDenied` | The resolved target chain is not the configured local chain. | No transaction, volume operation, or deploy. |
| `LocalKeyDenied` | A local dev fixture key was resolved for a non-local chain. | No transaction; the key is not used. |
| `MissingConfiguration` | A required configuration value is absent. | Bring-up stops before the dependent component. |
| `InvalidConfiguration` | A configuration value has the wrong type or an invalid value. | Bring-up stops with the variable named and no secret echoed. |
| `UnpinnedVersion` | A tool or image version is not pinned. | Bring-up stops; no floating version is pulled. |
| `ComponentUnhealthy` | A required component did not report healthy within its configured maximum wait. | Bring-up exits non-zero and names the component. |
| `DeployConflict` | A local artifact disagrees with the current configuration or chain state, or the on-chain deployment does not match the deterministic derivation. | Deploy aborts without overwriting; reset is required. |
| `ReplayOriginInvalid` | The local chain has a factory or genesis gas treasury event below the derived replay origin. | Deploy aborts; reset is required. |
| `ArtifactMismatch` | A component or seed cannot resolve a local artifact consistent with the deployment, or a component's ABI or implementation version does not match the local artifact. | The component or seed stops with an observable failure. |
| `SeedAlreadyPresent` | The demo community from a prior seed is present under the same fixture. | Seed is a no-op; no duplicate community or nonce. |
| `SeedPartial` | The local deployment or demo community does not match the deterministic fixture. | Seed aborts; reset is required. |

## Invariants

1. **Local only.** Every required component and every local dev key targets the configured local chain; no production data enters the stack.
2. **One source of addresses.** The local deployment artifact is the only source of local addresses; no component hardcodes a deployment address.
3. **Reproducible.** The same configuration and chain fixture produce the same addresses and read model across clean runs.
4. **Idempotent.** A second deploy or seed makes no destructive change and reports no false error.
5. **Disposable.** Reset removes local chain and Postgres data and restores the same deterministic state.
6. **Visible failure.** A required component that fails is observed through a non-zero exit, a health signal, and a log; silent success is denied.
7. **Seeded through the protocol.** The demo community is created through C-11, not injected; the read model is derived by C-17.
8. **Pinned.** Tool and image versions are fixed; a change follows the approved upgrade path.

## Deterministic examples

The examples use local fixture chain ID `31337`, a fresh chain, and a clean Postgres. The addresses in the examples are illustrative and fixed by the fixture; the deterministic requirement applies to the equality relations, not to a literal address. The local chain runner remains an open decision; Anvil is the current default and supplies the default deterministic accounts.

**Example 1 — First bring-up.**

Input: clean repository, no chain, empty Postgres, resolved local configuration from the committed schema.

Expected result: `./infra/scripts/devup.sh` starts the chain, Postgres, indexer, API, dashboard, relayer, and explorer; `GET /v1/health` returns `200` with `data.status: "ok"` and every freshness output unavailable; `GET /v1/readiness` returns `503`; each component reports healthy; the artifact is not yet generated when deploy is a separate step, and the exact next step (`./infra/scripts/deploy.sh local`) is printed.

**Example 2 — Deterministic and idempotent deploy.**

Input: run the deploy twice against the same clean chain and the same configuration.

Expected result: the first deploy writes the local artifact with chain ID `31337`, one factory address, one genesis gas treasury address, a replay origin equal to the earlier of the factory and genesis gas treasury deployment blocks, the ABI version, the transaction hashes, the deployment block, and the four genesis inputs that satisfy `0 < minimum <= initial <= maximum`; a scan below the replay origin finds no log from the factory address or the genesis gas treasury address. The second deploy exits successfully, reports `DeployConflict` only if a compared identity field disagrees, and otherwise changes no address. The factory, treasury, and implementation addresses are equal across the two deploys. Extra blocks or changed balances do not cause a conflict; a difference in chain ID, address, replay origin, ABI version, or implementation version aborts with `DeployConflict`. Deleting the artifact and re-running deploy regenerates an equivalent artifact with no new deployment transaction.

**Example 3 — Idempotent seed.**

Input: `./infra/scripts/seed.sh local` twice against the seeded chain.

Expected result: the first seed creates exactly one demo community with three distinct members through the factory, transfers `min(amount, pool balance)` from the genesis gas treasury to the funding pool, writes the local seed marker, and the indexer derives the read model; the second seed returns `SeedAlreadyPresent`, creates no second community and no second nonce, and the community count is unchanged. An interrupted seed that stopped before creation is resumed on re-run and creates the demo community exactly once; an interrupted seed that stopped after creation writes the marker with no duplicate; a community whose community address or module addresses differ from the deterministic derivation returns `SeedPartial` and requires reset. The API returns the seeded community with its indexed block height.

**Example 4 — Deterministic reset.**

Input: a running, seeded stack; then `./infra/scripts/reset.sh`.

Expected result: reset removes the chain state and the named volume, brings the stack back up, redeploys, and reseeds; the resulting factory, treasury, and community addresses equal those from a clean bring-up. A second full cycle produces the same addresses.

**Example 5 — Non-local target denied.**

Input: `./infra/scripts/deploy.sh mainnet` or any target whose chain ID is not `31337`.

Expected result: the command denies with `NonLocalTargetDenied`, sends no transaction, starts no component, and touches no volume. A local dev key resolved for that target would be denied with `LocalKeyDenied`.

**Example 6 — Unpinned version.**

Input: a resolved configuration that names a tool or image version as `latest`.

Expected result: bring-up stops with `UnpinnedVersion`, reports the offending variable, starts no component that depends on it, and pulls no floating version.

**Example 7 — Unhealthy component.**

Input: the API pointed at a stopped Postgres.

Expected result: `GET /v1/health` still returns `200` with every freshness output unavailable and `provisional` false (API-057); `GET /v1/readiness` returns `503` (API-058); the bring-up reports the API readiness failure non-zero and names the component; the local smoke test fails.

## Open decisions

No item below is promoted to a requirement. Each is tracked by the `infra/AGENTS.md` open decisions and `docs/architecture/decisions.md` §13.3.

- **Local chain runner:** Anvil versus another EVM devnet. Anvil is the current default and supplies the deterministic dev accounts in the examples; any alternative must supply equivalent fixed, documented dev accounts and deterministic blocks.
- **Production hosting and orchestration target:** out of C-32; affects C-33 and production.
- **Deployment artifact schema and versioning:** C-33 owns it; C-32 requires only the artifact fields and the generated marker.
- **Secret manager and production key custody:** out of C-32; the local stack uses environment values and local fixture keys only.
- **Database migration tool:** affects the local Postgres reset path and C-33; not selected here.
- **Target EVM L2 and RPC provider:** out of C-32; local uses one local devnet.
- **Local breakdown of the requirement range:** C-33 and C-34 share the `INFRA` area. INFRA-001–INFRA-032 are reserved for C-32; C-33 and C-34 take later unused INFRA IDs. C-33 depends on C-32 and is written after it; the range is not renumbered.

## Test map

| Test family | Requirement IDs |
|---|---|
| Local chain, dev accounts, and local-only keys | INFRA-001–INFRA-003 |
| Composition and observability | INFRA-004–INFRA-012 |
| Configuration, secrets, and pinned versions | INFRA-013–INFRA-016 |
| Bring-up, deploy, seed, and reset | INFRA-017–INFRA-025 |
| Smoke test and failing paths | INFRA-026–INFRA-028 |
| Boundaries with C-33, C-34, C-01–C-12, and C-30 | INFRA-029–INFRA-032 |

## References

- [`infra/AGENTS.md`](../../../infra/AGENTS.md) and [`infra/constitution.md`](../../../infra/constitution.md)
- [`docs/architecture/deployment.md`](../../architecture/deployment.md) and [`docs/architecture/decisions.md`](../../architecture/decisions.md)
- [`docs/specs/C-11-factory-community-creation/spec.md`](../C-11-factory-community-creation/spec.md) (C-11), [`docs/specs/C-12-factory-genesis-gas/spec.md`](../C-12-factory-genesis-gas/spec.md) (C-12)
- [`docs/specs/C-17-indexer-ingestion/spec.md`](../C-17-indexer-ingestion/spec.md) (C-17), [`docs/specs/C-18-indexer-read-model/spec.md`](../C-18-indexer-read-model/spec.md) (C-18)
- [`docs/specs/C-19-api-public-reads/spec.md`](../C-19-api-public-reads/spec.md) (C-19), [`docs/specs/C-20-relayer-sponsored-submission/spec.md`](../C-20-relayer-sponsored-submission/spec.md) (C-20)
- [`docs/specs/C-13-sdk-core-bindings/spec.md`](../C-13-sdk-core-bindings/spec.md) (C-13), [`docs/specs/C-21-wallet-core-keys-and-signing/spec.md`](../C-21-wallet-core-keys-and-signing/spec.md) (C-21), [`docs/specs/C-30-dashboard-community-views/spec.md`](../C-30-dashboard-community-views/spec.md) (C-30)
- [`docs/specs/capability-map.md`](../capability-map.md) row C-32 and [`docs/specs/README.md`](../README.md)
- [Clarification log](../../clarification-log.md) Q-124–Q-127, Q-131, Q-176, Q-177, Q-294–Q-296
