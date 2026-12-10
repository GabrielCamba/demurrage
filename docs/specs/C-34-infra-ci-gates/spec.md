# CI gates

**Status:** accepted
**Area:** `INFRA`
**Requirement IDs:** INFRA-073–INFRA-112
**Last updated:** 2026-12-10

## Context

C-34 owns the continuous-integration gates that decide whether a change may merge. `infra/AGENTS.md` states the binding rules: every pull request runs affected contract, SDK, service, wallet, dashboard, and E2E checks; path filters select jobs but every required check must report success; lint, format, typecheck, build, tests, generated-artifact diff, and secret scanning are gates; GitHub Actions are pinned to commit SHAs; workflow tokens use least privilege; CI logs never print secrets, private keys, mnemonics, or signed payloads; caches are rebuildable and never contain secrets; a failing required check blocks merge. `infra/constitution.md` makes the same rules non-negotiable and denies additional tooling without an approved ADR.

This spec defines the gate system: how changed paths select jobs, which gates each workspace must run in each phase, how required checks aggregate and how a skipped job is prevented from counting as success, what the generated-artifact diff compares, how secret scanning and dependency audit are governed, how workflows are hardened, and how concurrency, timeouts, retries, quarantines, toolchain pins, and the gates themselves are tested. It does not define the local stack (C-32), the deployment artifact schema, generation, verification, or publication (C-33), the cross-stack scenarios and fixtures (C-35), the content of any workspace test, or any protocol rule. It does not define release approval, production deployment, or key custody.

The repository has no scaffolded workspace, workflow, script, or artifact. The commands in each workspace `AGENTS.md` are the target contract, not available commands; C-34 treats them as the interface each gate will call and does not present them as executable. Every test named here is planned.

The dependency direction in the root `AGENTS.md` fixes the affected set. A contract change regenerates the bindings, and the bindings feed every SDK package, service, wallet, dashboard, and E2E workspace; a shared contract change reaches every contract module. C-13 requires regenerated output to equal the committed output (SDKCORE-009) and C-33 requires immutable published artifacts and deterministic projections. C-19 requires an OpenAPI contract test and forbids ad-hoc endpoints (API-003, API-004). These obligations are enforced here by selection and required checks; their content stays with their owners.

This spec is accepted and normative as of 2026-12-09, and revised on 2026-12-10 to remove the C-35 suppression now that C-35 is accepted. C-35 is accepted, so the E2E gates are selected and required as defined here. Every unresolved tool choice is listed under [Open decisions](#open-decisions) and is not promoted to a requirement.

## Scope and non-goals

In scope:

- The closed path-class matrix and the affected-set computation, including docs-only changes, `infra/` changes, workflow changes, root configuration, lockfiles, and toolchain pins.
- The gate inventory per workspace family, and the test classes each phase requires.
- The required-check model, stable job names, the aggregator, and the skip, failure, cancellation, and missing-result semantics.
- The generated-artifact diff for bindings, consumer projections, and published deployment artifacts.
- Secret scanning scope and allowlist governance; dependency audit as a gate.
- Workflow hardening: least privilege, SHA-pinned actions, fork isolation, `pull_request_target` denial, cache safety, and log hygiene.
- Concurrency, cancellation, timeouts, retries, flaky-test quarantine, and the phase matrix for pull request, merge queue, nightly, and release checks.
- Toolchain and lockfile pinning as a CI condition.
- Tests for the selection logic, the aggregator, and the workflow configuration.
- The ownership boundaries with C-32, C-33, C-35, and every workspace spec.

Out of scope:

- The local stack composition, bring-up, deploy, seed, reset, health, logs, explorer, or local smoke-test content; C-32 owns them.
- The manifest schema, field names, release identity, ABI version, deterministic deployment, verification, atomic publication, and consumer projections; C-33 owns them.
- Cross-stack E2E scenarios, fixtures, suite composition, and failure artifacts; C-35 owns them.
- The content, coverage criteria, or acceptance criteria of any workspace test; the owning spec and `AGENTS.md` define them.
- Protocol behavior, contracts, governance, rust, treasury, membership, funding, or UI rules.
- Release approval, production deployment, production hosting, key custody, secret manager, migration tooling, target L2, or RPC provider.
- Testnet or mainnet gated pipelines.
- The concrete CI runner, secret scanner, coverage tool, dependency-audit tool, workflow linter, and Android emulator image, which remain open decisions.

## Actors and permissions

| Actor | Allowed | Denied |
|---|---|---|
| Change author | Push a branch, open or update a pull request, read every check and its failure message | Merge with a failed or missing required check; mark a gate successful manually; disable a required job; bypass branch protection |
| Reviewer | Read the selection, the required-check report, the artifact diff, and the secret-scan result; request changes | Change the affected set for a pull request; approve an exception without the required reviewers |
| Infra owner | Maintain the path-class matrix, the job list, the toolchain pins, and the secret-scan allowlist; approve an allowlist entry with a second reviewer | Redefine a workspace test or a protocol rule; choose a new tool without an ADR; edit a published deployment artifact |
| Security reviewer | Review a secret-scan allowlist entry, a dependency-audit exception, and a workflow permission change | Grant a workflow a write scope outside the gated release job |
| CI selector (`ci/select`) | Read the change set; emit the affected set and the selected job list | Run a gate; decide a gate result; read secrets |
| CI aggregator (`ci/required`) | Read each selected job result; fail or pass the single required check | Rerun a job; ignore a selected job; treat a skipped or missing selected job as success |
| Gated release job | Use the write permissions and deployment keys defined by C-33 and the release process | Run on a fork pull request; publish on behalf of a pull request; bypass the required checks |
| Workspace gate | Run the target commands of its workspace; read its own workspace and the pinned toolchain | Write to another workspace; fetch a floating tool; print a secret |
| Fork pull request | Run read-only build and test gates with no secrets | Read a repository secret; obtain a write token; write a cache restored by a trusted run; deploy |
| Bot or automation | Update a pinned action or a lockfile through a reviewed pull request; report a result | Push directly to a protected branch; approve its own exception; suppress a finding |

## State and data

### Change set and affected set

A **change set** is the set of repository paths changed between the pull request base and head commit, or between the merge-queue base and the enqueued head. A **path class** is one row of the closed matrix in [Path classes](#path-classes). The **affected set** is the closed set of gates selected by the change set. The selector also takes the accepted-spec set as an input. Every gate in the matrix has an accepted owner spec; a future gate whose owner spec is not yet accepted is handled by [Owner-spec gap](#owner-spec-gap). The selector emits the affected set, the selected job list, and one reason per selected job. The selector is deterministic: the same change set and accepted-spec set always produce the same affected set.

### Path classes

The matrix is closed. A path belongs to the first matching row.

| Path class | Matches | Selected gates |
|---|---|---|
| Docs | `docs/**` and any `*.md` under `infra/**` | `docs/links`, `docs/ids`, `docs/index`, `docs/structure`, `repo/secret-scan`, `ci/select`, `ci/required` |
| Root documentation | Root `*.md`, including `AGENTS.md` | The docs class |
| Contracts | `contracts/**` | Every contract job, `repo/artifact-diff`, `repo/secret-scan`, every SDK job, every service job, every wallet job, the dashboard jobs, `e2e/smoke`, `ci/select`, `ci/required` |
| SDK package | `packages/<package>/**` | That package's jobs, the dependent package jobs, the dependent service, wallet, and dashboard jobs from [Dependents](#dependents), `e2e/smoke`, `repo/artifact-diff`, `repo/secret-scan`, `ci/select`, `ci/required` |
| Service | `services/<service>/**` | That service's jobs, its dependent service and dashboard jobs from [Dependents](#dependents), `e2e/smoke`, `repo/secret-scan`, `ci/select`, `ci/required` |
| Wallet module | `wallet/<module>/**` | That module's jobs, its dependent wallet jobs from [Dependents](#dependents), `e2e/smoke`, `repo/artifact-diff`, `repo/secret-scan`, `ci/select`, `ci/required` |
| Dashboard | `apps/dashboard/**` | Dashboard jobs, `e2e/smoke`, `repo/secret-scan`, `ci/select`, `ci/required` |
| E2E | `e2e/**` | `e2e/smoke` in a pull request and `e2e/full` in nightly, `repo/secret-scan`, `ci/select`, `ci/required` |
| Infra and global configuration | Any other `infra/**`, `.github/**`, `package.json`, `pnpm-workspace.yaml`, `pnpm-lock.yaml`, `foundry.toml`, `gradle/libs.versions.toml`, and every committed toolchain pin file | Every gate in the closed inventory not suppressed by [Owner-spec gap](#owner-spec-gap), including every workspace job, `infra/config`, `infra/local-smoke` in the merge queue, `repo/ci-config`, and every `repo/*` gate |
| Unclassified | Any path that matches no row above | Every gate not suppressed by [Owner-spec gap](#owner-spec-gap), and `ci/select` fails with `UnclassifiedPath` |

A markdown-only change under `infra/**` is the docs class. Any non-markdown change under `infra/**` is the infra and global configuration class. A new top-level path, a new workspace, or a new configuration file is unclassified until this matrix is extended; it selects every gate and fails the selector, so the addition cannot merge with an unmaintained matrix.

C-35 is accepted, so the matrix selects the E2E jobs as written.

### Owner-spec gap

A selectable gate whose owner spec is not accepted must be suppressed, not invented. The selector must report the gate with the reason `owner_spec_missing`, must not select it, and `ci/required` must report it as `not_required`. The condition must be removed in the same change that accepts the owner spec. A gate that is nevertheless selected while its owner spec is missing must fail with `GateUndefined`.

### Dependents

The dependents are transitive along the root `AGENTS.md` dependency direction. A change to a dependency selects the jobs of every dependent below it. An E2E dependent is selected.

| Changed workspace | Dependent workspaces |
|---|---|
| `contracts` (any module, including `shared`) | Every contract module, `sdk-core`, `sdk-tokenomics`, `sdk-qr`, `sdk-proposals`, `indexer`, `api`, `relayer`, `wallet/core`, `wallet/qr`, `wallet/flows`, `wallet/android-app`, `apps/dashboard`, `e2e` |
| `packages/sdk-core` | `sdk-qr`, `sdk-proposals`, `indexer`, `api`, `relayer`, `wallet/core`, `wallet/qr`, `wallet/flows`, `wallet/android-app`, `apps/dashboard`, `e2e` |
| `packages/sdk-tokenomics` | `sdk-proposals`, `wallet/flows`, `wallet/android-app`, `apps/dashboard`, `e2e` |
| `packages/sdk-qr` | `wallet/qr`, `wallet/flows`, `wallet/android-app`, `e2e` |
| `packages/sdk-proposals` | `wallet/flows`, `wallet/android-app`, `apps/dashboard`, `e2e` |
| `services/indexer` | `api`, `apps/dashboard`, `e2e` |
| `services/api` | `apps/dashboard`, `e2e` |
| `services/relayer` | `e2e` |
| `wallet/core` | `wallet/flows`, `wallet/android-app`, `e2e` |
| `wallet/qr` | `wallet/flows`, `wallet/android-app`, `e2e` |
| `wallet/flows` | `wallet/android-app`, `e2e` |
| `wallet/android-app` | `wallet/android-app` only |
| `apps/dashboard` | `e2e` |
| `e2e` | `e2e` only |
| `docs` | `docs` only |

A contract change reaches every consumer through `sdk-core`; the matrix does not attempt to decide whether an ABI or a comment changed, because a path filter cannot observe that. A docs-only change never selects a build, test, or typecheck job.

### Gate inventory

A job name is `<workspace-slug>/<gate>`. The pair is closed per family.

| Family | Workspace slugs | Gates |
|---|---|---|
| Contracts | `contracts` | `format`, `build`, `test`, `coverage` |
| SDK | `sdk-core`, `sdk-tokenomics`, `sdk-qr`, `sdk-proposals` | `format`, `lint`, `typecheck`, `build`, `test`, `golden`, `coverage` |
| Services | `indexer`, `api`, `relayer` | `format`, `lint`, `typecheck`, `build`, `test`, `integration`, `coverage`; `api` adds `contract`; `indexer` adds `rebuild` |
| Wallet | `wallet-core`, `wallet-qr`, `wallet-flows` | `format`, `lint`, `build`, `test`, `coverage` |
| Android | `android-app` | `format`, `build`, `test`, `android-instrumentation` |
| Dashboard | `dashboard` | `format`, `lint`, `typecheck`, `build`, `test`, `playwright`, `coverage` |
| E2E | `e2e` | `smoke`, `full` |
| Docs | `docs` | `links`, `ids`, `index`, `structure` |
| Infra | `infra` | `config`, `local-smoke` |
| Repository | `repo` | `artifact-diff`, `artifact-verify`, `secret-scan`, `secret-scan-history`, `dependency-audit`, `ci-config` |
| Orchestration | `ci` | `select`, `required` |

A workspace job runs the target command listed in its `AGENTS.md`; C-34 fixes the gate and the phase, not the command. `test` is the unit gate; `integration`, `golden`, `contract`, `playwright`, `android-instrumentation`, `smoke`, `full`, and `rebuild` are the additional test gates. A job outside this table is `CiConfigInvalid` and cannot be required.

### Phases

Every gate has exactly one phase set. A gate that is not in a phase is not run in that phase. A family row applies to every workspace slug in that family; the closed pair list is [Gate inventory](#gate-inventory).

| Gate | Pull request | Merge queue | Nightly | Release checks |
|---|---|---|---|---|
| `docs/*` | required when docs is selected | required when docs is selected | required | required |
| Contracts `format`, `build`, `test` | required when contracts is selected | required | required | required |
| Contracts `coverage` | required when contracts is selected | required | required | required |
| SDK `format`, `lint`, `typecheck`, `build`, `test`, `golden` | required when the package is selected | required | required | required |
| SDK `coverage` | required when the package is selected | required | required | required |
| Services `format`, `lint`, `typecheck`, `build`, `test` | required when the service is selected | required | required | required |
| Services `integration` | required when the service is selected | required | required | required |
| Services `coverage` | required when the service is selected | required | required | required |
| `api/contract` | required when `api` is selected | required | required | required |
| Wallet `format`, `lint`, `build`, `test`, `coverage` | required when the module is selected | required | required | required |
| `android-app` `format`, `build`, `test` | required when selected | required | required | required |
| `android-app/android-instrumentation` | not run | required when selected | required | required |
| `dashboard` `lint`, `typecheck`, `build`, `test`, `coverage` | required when selected | required | required | required |
| `dashboard/playwright` | not run | required when selected | required | required |
| `e2e/smoke` | required when selected | required | required | required |
| `e2e/full` | not run | not run | required | required |
| `indexer/rebuild` | not run | not run | required | required |
| `infra/config` | required when infra is selected | required | required | required |
| `infra/local-smoke` | not run | required when infra is selected | required | required |
| `repo/artifact-diff` | required when selected | required | required | required |
| `repo/artifact-verify` | not run | not run | required | required |
| `repo/secret-scan` | required on every pull request | required | required | required |
| `repo/secret-scan-history` | not run | not run | required | required |
| `repo/dependency-audit` | required when a workspace is selected | required | required | required |
| `repo/ci-config` | required when infra or `.github` is selected | required | required | required |
| `ci/select` | required on every pull request | required | required | required |
| `ci/required` | required on every pull request | required | required | required |

A release check runs the same gates as the nightly column, including `repo/artifact-verify`, against the release candidate commit. The approval that authorizes a release and the deployment itself are outside C-34.

### Quarantine entry and secret-scan allowlist entry

A **quarantine entry** is a committed record with the test identifier, the requirement ID it verifies, an owner, a reason, a tracking ticket, and an expiry date. A quarantined test is still run and reported; it is excluded from the required result of its gate, and it cannot satisfy its requirement.

A **secret-scan allowlist entry** is a committed record with a path or rule pattern, a reason, an owner, and an expiry date. A finding covered by an unexpired entry is reported and does not fail the gate. An expired entry fails the gate. The allowlist never disables a rule globally.

### Toolchain pin set

Each workspace has one committed source of toolchain pins: the Foundry configuration for contracts, the pnpm workspace root and lockfile for TypeScript workspaces, and `gradle/libs.versions.toml` for the wallet. The CI resolves every tool, runtime, database, and image version from that source and from digest-pinned images. A version that is not pinned is `UnpinnedToolchain`. A pin change is a reviewed change and requires an approved ADR under `infra/constitution.md` principle 10.

### Ownership boundary

| Concern | Owner |
|---|---|
| Path-filter matrix, gate inventory, required checks, artifact diff gate, secret-scan gate, workflow hardening, phases, timeouts, retries, quarantine | C-34 |
| Local composition, commands, deploy, seed, reset, health, explorer, local smoke test | C-32 |
| Manifest schema, artifact identity, deterministic deployment, verification, projections, immutability | C-33 |
| Cross-stack scenarios, fixtures, suite composition, failure artifacts | C-35 |
| Test content, coverage threshold, and acceptance criteria of a workspace | The owning workspace spec and `AGENTS.md` |
| Release approval, production deployment, key custody, hosting, secret manager, migration tool, target L2, RPC provider | Out of C-34; release process or open decision |

## Requirements

### Selection and affected set

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| INFRA-073 | CI must compute the affected set from the change set using the closed path-class matrix in [Path classes](#path-classes). The computation must be deterministic: the same change set must always produce the same affected set, independently of the author, labels, commit message, branch name, and previous runs. A path that matches no class must be denied with `UnclassifiedPath`, must select every gate not suppressed by [Owner-spec gap](#owner-spec-gap), and must fail `ci/select`. | Each fixture change set produces exactly the matrix job set; two runs over one change set are equal; changing the author, a label, the commit message, or the branch name changes nothing; an unclassified fixture selects every non-suppressed gate and fails `ci/select`. | Planned selection test `test_infra_073_selection_matrix` (INFRA-073). |
| INFRA-074 | Any change under `contracts/**` must select every contract job, `repo/artifact-diff`, every SDK job, every service job, every wallet job, the dashboard jobs, and `e2e/smoke`, and must not select `e2e/full` in a pull request. | A change to `contracts/token/**` and a change to `contracts/shared/**` each select every contract module job and every consumer job in the contracts row; `e2e/smoke` is selected and `e2e/full` is absent in a pull request. | Planned dependent-selection test `test_infra_074_contract_dependents` (INFRA-074). |
| INFRA-075 | A change under `packages/<package>/**` must select that package's jobs and the dependent jobs in [Dependents](#dependents): `sdk-core` selects `sdk-qr`, `sdk-proposals`, every service, every wallet module, and the dashboard; `sdk-tokenomics` selects `sdk-proposals` and its consumers; `sdk-qr` selects the wallet QR and flow consumers; `sdk-proposals` selects the wallet flow and dashboard consumers. Its E2E dependent is selected. | One fixture per package selects exactly its listed dependents and no unrelated workspace; `sdk-core` selects every listed consumer; `sdk-qr` does not select `services/indexer`. | Planned dependent-selection test `test_infra_075_package_dependents` (INFRA-075). |
| INFRA-076 | A change under `services/<service>/**` must select that service's jobs and its dependents: `indexer` selects `api`, the dashboard, and E2E; `api` selects the dashboard and E2E; `relayer` selects E2E. An E2E dependent is selected. | Each service fixture selects exactly its jobs and listed dependents; `relayer` selects no dashboard job; `indexer` selects `api/contract`. | Planned dependent-selection test `test_infra_076_service_dependents` (INFRA-076). |
| INFRA-077 | A change under `wallet/<module>/**` or `apps/dashboard/**` or `e2e/**` must select that workspace's jobs and its dependents in [Dependents](#dependents). `wallet/android-app` selects itself only; `apps/dashboard` selects `e2e/smoke`; `e2e/**` selects `e2e/smoke` in a pull request and `e2e/full` in nightly. | Each client fixture selects exactly its jobs and dependents; an `android-app` change selects no `e2e` job; an `e2e` change does not select a workspace build. | Planned dependent-selection test `test_infra_077_client_dependents` (INFRA-077). |
| INFRA-078 | A docs-only change set must select `docs/links`, `docs/ids`, `docs/index`, `docs/structure`, `repo/secret-scan`, `ci/select`, and `ci/required`, and must not select a build, test, typecheck, coverage, artifact, or E2E job. A non-markdown `infra/**` change, a `.github/workflows/**` change, a root workspace or lockfile change, or a toolchain-pin change must select every gate not suppressed by [Owner-spec gap](#owner-spec-gap), `infra/config`, `repo/ci-config`, and `infra/local-smoke` in the merge queue. | A `docs/specs/**/spec.md` fixture selects only the docs and secret-scan jobs; an `infra/scripts/deploy.sh` fixture selects every non-suppressed gate and `infra/config`; a `.github/workflows/ci.yml` fixture selects every non-suppressed gate and `repo/ci-config`; `infra/AGENTS.md` is docs-only. | Planned selection test `test_infra_078_docs_infra_global` (INFRA-078). |

### Gate inventory

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| INFRA-079 | Every activated workspace must run exactly the gates listed for its family in [Gate inventory](#gate-inventory) intersected with the phase table in [Phases](#phases), and must not run a gate outside the closed list. A gate suppressed by [Owner-spec gap](#owner-spec-gap) is not run and is reported `owner_spec_missing`. A missing selected job and an extra unlisted job must be denied with `CiConfigInvalid`. | For each workspace fixture, the selected job set equals the family row intersected with the phase, minus a suppressed gate; removing a required job fails; adding an unlisted job fails; a suppressed gate reports `owner_spec_missing`. | Planned inventory test `test_infra_079_gate_inventory` (INFRA-079). |
| INFRA-080 | The contracts gate must run the format check, the build, the full test suite covering unit, fuzz, invariant, and lifecycle integration tests defined by the contract specs, and a coverage report, using the target commands in `contracts/AGENTS.md`. It must not use a live network, a fork endpoint, or a production key. | A contracts job runs the four gates through the target commands; a fixture with a floating pragma, a failing invariant, or a fork endpoint fails; no job resolves a non-local endpoint. | Planned contracts-gate test `test_infra_080_contracts_gate` (INFRA-080). |
| INFRA-081 | Every SDK package gate must install from the committed lockfile and run `format`, `lint`, `typecheck`, `build`, `test`, and its golden vectors; `sdk-core` must run the ABI golden comparison and every package must run the golden vectors its spec defines. An SDK gate must not use a live network. | A package job runs its family gates; a mismatched lockfile fails; a golden-vector mismatch fails; a unit test that opens a socket fails. | Planned SDK-gate test `test_infra_081_packages_gate` (INFRA-081). |
| INFRA-082 | Every service gate must run `format`, `lint`, `typecheck`, `build`, `test`, and `integration` against a local Anvil chain and a local Postgres; `api` must additionally run the OpenAPI contract conformance defined by API-004, and `indexer` must additionally run `indexer/rebuild` in nightly. A service gate must not depend on a public network, a production database, or a production key. | A service job runs the family gates; `api` runs `api/contract`; `indexer` runs `indexer/rebuild` in nightly; a fixture that opens a public RPC or a production database fails; the integration job uses only local fixtures. | Planned services-gate test `test_infra_082_services_gate` (INFRA-082). |
| INFRA-083 | Every wallet module gate must run `format`, `lint`, `build`, `test`, and `coverage` on the JVM in a pull request. `android-app/android-instrumentation` must run in the merge queue and nightly and must not run in a pull request. A wallet gate must not use a live network or a real secure-storage device key. | A wallet job runs the JVM gates; `android-instrumentation` is absent from the pull-request job set and present in the merge-queue set; a fixture that opens a network or reads a real key fails. | Planned wallet-gate test `test_infra_083_wallet_gate` (INFRA-083). |
| INFRA-084 | The dashboard gate must run `format`, `lint`, `typecheck`, `build`, `test`, and `coverage` in a pull request and `dashboard/playwright` in the merge queue and nightly. The Playwright suite must run against a local seeded source and must not call a live chain. The gate must run the accessibility checks defined by C-30 and must not define a new accessibility rule. | A dashboard job runs the Vitest and build gates in a pull request; `playwright` is absent from the pull-request set and present in the merge-queue set; a fixture that calls a public chain fails; the accessibility test IDs map to C-30. | Planned dashboard-gate test `test_infra_084_dashboard_gate` (INFRA-084). |
| INFRA-085 | E2E must run `e2e/smoke` in a pull request and the merge queue, and `e2e/full` in nightly and release checks. C-34 must run and require the suites but must not define a scenario, a fixture, a wait, or a failure artifact; C-35 owns them. A manually selected E2E job outside the selector must fail with `GateUndefined`. | The pull-request set contains `e2e/smoke` and not `e2e/full`, and nightly contains both; a manually selected E2E job fails with `GateUndefined`; a review finds no scenario or fixture in C-34. | Planned E2E-gate test `test_infra_085_e2e_gate` (INFRA-085). |
| INFRA-086 | The docs gate must check internal links, duplicate and unknown requirement IDs, requirement IDs with no mapped test, the spec index range and owner, and the required spec structure, and must fail on any violation. It must run on every docs selection and must not require a workspace build. | A broken internal link, a duplicate ID, an unknown area, an unmapped requirement, and a missing required section each fail; a valid docs tree passes; no workspace build runs. | Planned docs-gate test `test_infra_086_docs_gate` (INFRA-086). |
| INFRA-087 | Coverage must be produced for every workspace that declares a coverage threshold in its `AGENTS.md`, and the gate must fail below that threshold. Where a workspace declares no threshold, the coverage report must be published and must be advisory. C-34 must not introduce a global threshold or a coverage tool. | A contracts fixture below the 100% value-moving-branch threshold fails; a package fixture below its public-API threshold fails; a workspace without a threshold publishes a report and does not fail; the spec names no tool or global number. | Planned coverage-gate test `test_infra_087_coverage` (INFRA-087). |

### Required checks

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| INFRA-088 | `ci/select` must run on every pull request, merge-queue entry, nightly, and release check, must emit the affected set, the selected job list, and one reason per selection, and must be a required check in branch protection. A gate job must not run without a selection output. A selector failure must select every gate and must fail `ci/required`. | A pull request produces one selection output; a job without a selection does not run; a forced selector failure yields `SelectionFailed`, selects every gate, and fails `ci/required`; branch protection requires `ci/select`. | Planned orchestrator test `test_infra_088_select` (INFRA-088). |
| INFRA-089 | Job names must be exactly `<workspace-slug>/<gate>` from [Gate inventory](#gate-inventory); the list is closed. A rename, an alias, a matrix-generated name without a slug, or a job outside the list must be denied with `CiConfigInvalid`. Renaming a required job requires a spec change. | Every workflow job name parses as a listed pair; a job named `test` or `build-all` fails; a renamed required job fails the configuration check; the list in CI equals the table. | Planned naming test `test_infra_089_job_names` (INFRA-089). |
| INFRA-090 | `ci/required` must run regardless of the result of any job it depends on, must read every selected job result, and must pass only when every selected required job is `success`. It must fail with `RequiredCheckNotSuccessful` when a selected job is `failure`, `cancelled`, or `skipped`, and with `RequiredCheckMissing` when a selected job has no result. A job that was not selected must be reported as `not_required` and must not block. It must publish one result per gate. | All-success fixture passes; one selected `skipped` job fails; one selected `cancelled` or missing job fails; one unselected job reports `not_required` and the fixture still passes; the report lists every selected gate. | Planned aggregator test `test_infra_090_required_aggregation` (INFRA-090). |
| INFRA-091 | Branch protection must require `ci/select` and `ci/required` on the exact head SHA. A success recorded on an earlier SHA must not authorize a merge, a force-push must invalidate a prior success, and an administrative bypass of a failed or missing required check must be denied. | A merge at the reported SHA succeeds only with both checks; a commit after success blocks; a force-push blocks; a simulated admin bypass fails the branch-protection check; no `continue-on-error` exists on a required job. | Planned merge-gate test `test_infra_091_merge_gate` (INFRA-091). |

### Generated-artifact diff

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| INFRA-092 | The bindings diff must regenerate the ABIs and bindings from the committed contract artifacts and compare them byte for byte with the committed generated output in `packages/sdk-core`. Any difference must fail with `GeneratedDrift` naming the file, the source artifact, and the generator. | An in-sync fixture passes; a one-character edit, a missing generated file, and an ABI change without regeneration each fail with the file and generator named; regeneration restores the committed bytes. | Planned diff test `test_infra_092_bindings_diff` (INFRA-092). |
| INFRA-093 | The projection diff must regenerate the C-13 deployment registry, the services projection, and the wallet projection from the published manifests, must validate each `artifactHash` and `projectionHash`, and must compare the result byte for byte with the committed projections. The hash validation must run before the byte comparison. A projection whose `artifactHash` or `projectionHash` does not match its manifest must surface the C-33 `ConsumerProjectionStale` unchanged. A projection whose hashes match but whose committed bytes differ from the regenerated bytes must fail with `ProjectionDrift` naming the projection and the manifest. | An in-sync manifest produces identical projections; a content edit that changes a hash surfaces `ConsumerProjectionStale`; a formatting-only difference with equal canonical content fails with `ProjectionDrift`; a projection from a different `artifactHash` surfaces `ConsumerProjectionStale`; the failing projection is named. | Planned diff test `test_infra_093_projection_diff` (INFRA-093). |
| INFRA-094 | The artifact validation must validate every `manifest.json` and `addresses.json` against its C-33 schema, must require `addresses.json` to be the exact projection of the manifest, and must deny any modification, deletion, or move of a published non-local artifact. A move is a deletion of a published path together with the same artifact content at another path. A schema or `addresses.json` consistency failure must surface the C-33 `ArtifactInvalid` unchanged. An immutability violation must fail with `ArtifactDrift`. A new non-local manifest is allowed only as a new `(chainId, releaseIdentity)` directory that passes the same validation; a directory for an existing pair with different content must surface the C-33 `ArtifactConflict` unchanged, and an identical republication is a no-op. The gate must not publish, approve, deploy, or overwrite an artifact. A local artifact is not a published artifact and is outside the immutable rule. C-34 must not re-implement a C-33 rule. | A valid artifact passes; an invalid field or a divergent `addresses.json` surfaces `ArtifactInvalid`; a modified, deleted, or moved published non-local artifact fails with `ArtifactDrift`; a new valid directory passes; an existing pair with different content surfaces `ArtifactConflict`; an identical republication is a no-op; a local artifact modification or deletion is allowed; the surfaced C-33 errors keep their names. | Planned artifact test `test_infra_094_artifact_validation` (INFRA-094). |
| INFRA-095 | The artifact diff and validation must run without a network, a chain, a deployer key, a secret, or a production artifact. They must not auto-commit, auto-push, or overwrite a generated file. A failure message must name the gate, the file, the generator, and the regeneration-and-commit instruction. | The job has no network or key; a fixture that contacts a chain fails the isolation check; a run never writes a commit; the failure message contains the four required elements. | Planned isolation test `test_infra_095_diff_isolation` (INFRA-095). |

### Secret scanning and dependency audit

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| INFRA-096 | Secret scanning must run on every pull request over the diff and every tracked file the change set touches, including generated files, fixtures, and documentation, and must scan the full history in nightly. A finding must fail with `SecretDetected`, naming the rule and the path and never the secret value. | A planted secret in a changed file fails; a secret only in history fails nightly and not in the diff job; the failure names the rule and path; no finding prints the value. | Planned secret-scan test `test_infra_096_secret_scan_scope` (INFRA-096). |
| INFRA-097 | The secret-scan allowlist must be committed, must scope each entry to a path or rule, and must record a reason, an owner, and an expiry date. An entry must require the infra owner and a second reviewer. An expired entry must fail with `AllowlistEntryExpired`; a global rule disable, an allowlist entry without an owner or expiry, and an inline ignore without an owner must be denied. | A valid entry suppresses only its scoped finding; a finding outside its scope still fails; an expired entry fails; an entry without an owner or expiry fails; a global disable fails; the entry records both approvals. | Planned allowlist test `test_infra_097_secret_allowlist` (INFRA-097). |
| INFRA-098 | Every activated workspace must run a dependency audit against its committed lockfile. A known vulnerability in a runtime dependency must fail with `DependencyVulnerability` unless a committed exception records an owner, a reason, and an expiry. A dev-only finding must be reported and must not fail the gate under the default policy; a stricter dev-dependency policy requires an approved ADR. The audit tool and advisory source remain open decisions. | A fixture with a vulnerable runtime dependency fails; a covered exception passes and expires into a failure; a dev-only finding is reported without failing under the default policy; the audit reads only the committed lockfile. | Planned audit test `test_infra_098_dependency_audit` (INFRA-098). |

### Workflow hardening

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| INFRA-099 | Every workflow must declare an explicit least-privilege `permissions` block with `contents: read` as the default; a write scope must be limited to the gated release job. `write-all`, an omitted `permissions` block, and a write scope in a pull-request job must be denied with `WorkflowPermissionDenied`. | Every workflow declares permissions; `contents: read` is the default; a write scope in a pull-request job fails; `write-all` fails; the release job is the only writer. | Planned workflow-security test `test_infra_099_permissions` (INFRA-099). |
| INFRA-100 | Every `uses:` reference must be pinned to a full 40-hex commit SHA, and every container image must be pinned by digest. A floating tag, a branch, `@main`, `@v1`, and an unpinned image must be denied with `ActionNotPinned`. | A SHA-pinned action passes; `actions/checkout@v4` and `@main` fail; a tag-pinned image fails; a digest-pinned image passes; the configuration check reads every workflow. | Planned pinning test `test_infra_100_pinned_actions` (INFRA-100). |
| INFRA-101 | A pull request from a fork must run with no repository secret, no write token, and no deployment key. `pull_request_target` must be denied for every build, test, or checkout workflow. Untrusted code must never be checked out in a privileged context. | A fork fixture receives no secret and a read-only token; a workflow using `pull_request_target` with a checkout fails; no deployment key is reachable from a fork run. | Planned fork test `test_infra_101_fork_isolation` (INFRA-101). |
| INFRA-102 | Every cache must be rebuildable, must be keyed by the lockfile and toolchain pin hash, and must not contain a secret. A fork pull request must not write a cache that a trusted or release run restores. A cache miss must not change a gate result. | A cache key changes with the lockfile; a fixture secret in a cache fails; a fork cache write is not restored by the base branch; a cold cache produces the same result. | Planned cache test `test_infra_102_cache_safety` (INFRA-102). |
| INFRA-103 | CI logs and retained artifacts must never print or contain a secret, private key, mnemonic, signed payload, or production credential. Masking must be enabled, shell tracing that echoes secrets must be denied, and a retained artifact must be scanned before upload. | A planted secret in a log fails; `set -x` around a secret fails; a retained artifact containing a secret fails; a masked value never appears. | Planned log-hygiene test `test_infra_103_log_hygiene` (INFRA-103). |

### Execution policy

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| INFRA-104 | Every workflow must declare a concurrency group keyed by workflow and ref. `cancel-in-progress` is allowed only for a pull request; merge queue, nightly, and release checks must not be cancelled by a newer run. A superseded pull-request run must be cancelled and its result must not count. | Two pull-request runs cancel the older one; a newer merge-queue or nightly run does not cancel the older; a cancelled superseded run is not a success. | Planned concurrency test `test_infra_104_concurrency` (INFRA-104). |
| INFRA-105 | Every job must declare a timeout from the closed table: docs and orchestration jobs 5 minutes; format, lint, typecheck, and configuration jobs 10; unit jobs 15; build, coverage, artifact-diff, audit, and secret-scan jobs 20; contracts test, services integration, artifact verification, E2E smoke, local smoke, and full-history secret scan 30; Android instrumentation 45; E2E full 60. A job that exceeds its timeout must fail with `JobTimeout` and must not be retried automatically. | Each job family carries its timeout; a forced overrun fails with `JobTimeout`; a missing timeout fails the configuration check; no timeout exceeds 60 minutes. | Planned timeout test `test_infra_105_timeouts` (INFRA-105). |
| INFRA-106 | Required gates must not retry automatically. A manual rerun is allowed only for a declared infrastructure cause, must be recorded with the cause and actor, and a repeated failure must still fail. A flaky test is excluded from a required gate only through a quarantine entry with a test identifier, requirement ID, owner, reason, ticket, and expiry. A quarantined test must still run and report, must not satisfy its requirement, and an expired entry must fail with `QuarantineExpired`. A required job must not use `continue-on-error`. | A failed test fails the gate on the first run; a rerun with a declared cause is recorded; a repeated failure fails; a valid quarantine excludes only its test and is reported; an expired quarantine fails; `continue-on-error` on a required job fails. | Planned retry-and-quarantine test `test_infra_106_retries_quarantine` (INFRA-106). |
| INFRA-107 | CI must resolve Foundry, Node, pnpm, JDK, Android SDK, Postgres, and every container image from the committed pin set and must use the same versions as the local environment. A floating version, a missing lockfile, or a divergence between CI and the committed pins must be denied with `UnpinnedToolchain`. A pin change must be reviewed and must require an approved ADR under `infra/constitution.md`. | Every tool resolves to a committed pin; a `latest` tag fails; a lockfile drift fails; a CI-only version fails; a pin change without an ADR fails. | Planned toolchain test `test_infra_107_toolchains` (INFRA-107). |
| INFRA-108 | Release checks must require every gate of the nightly column not suppressed by [Owner-spec gap](#owner-spec-gap), including `repo/artifact-verify`, and must not define the approval or the deployment. `repo/artifact-verify` must run the C-33 verification checks for every published non-local artifact under `infra/deployments/**`, and C-34 must not define those checks. A nightly failure must not block an unrelated pull request, but it must block release checks; a deferred nightly failure must carry an owner and an expiry. | The release-check set equals the nightly column minus every suppressed gate and contains `repo/artifact-verify`; a fixture with two published artifacts runs both verifications and names a failing one; a nightly failure blocks release checks; an unrelated pull request is unaffected; a deferred nightly failure has an owner and an expiry; no approval or deployment step appears in C-34. | Planned phase test `test_infra_108_phases` (INFRA-108). |

### Self-tests and boundaries

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| INFRA-109 | The selector must have a committed fixture matrix with at least one change set per registered workspace, plus docs, infra, global configuration, unclassified, and cross-workspace cases, each with its expected job set. CI must run the selector over every fixture and fail on any difference. Adding a path class or a workspace without updating the fixture matrix must fail. | Every registered workspace has a fixture; the selector output equals every expected set; removing a fixture for a workspace fails; changing the matrix without the fixture fails. | Planned selector self-test `test_infra_109_selection_selftest` (INFRA-109). |
| INFRA-110 | The aggregator must have a committed truth-table test covering `success`, `failure`, `cancelled`, `skipped`, missing, and `not_required` for a selected and an unselected job. CI must run the truth table and must fail when the aggregator result differs. | The truth table covers every result and selection combination; a selected skip fails; an unselected skip passes; a missing selected result fails; a changed aggregator fails the test. | Planned aggregator self-test `test_infra_110_aggregator_selftest` (INFRA-110). |
| INFRA-111 | Every workflow must be linted and validated for syntax, permissions, SHA pins, absence of `pull_request_target`, presence of a timeout, presence of a concurrency group, and job-name membership. A workflow that violates one rule must fail with `CiConfigInvalid`. The linter tool remains an open decision and must be pinned. | A valid workflow passes; one fixture per violated rule fails with `CiConfigInvalid`; the linter is pinned; the configuration job runs on every infra or workflow change. | Planned configuration test `test_infra_111_ci_config_lint` (INFRA-111). |
| INFRA-112 | C-34 must not define the local stack, the deployment artifact schema, generation, verification, or publication, an E2E scenario or fixture, the content or coverage criterion of a workspace test, a protocol rule, release approval, production deployment, or key custody. It must select and require the gates that those owners define, and must link to the owner instead of copying it. | A review finds no C-32, C-33, C-35, workspace-test, protocol, release-approval, deployment, or custody rule in C-34; every consumed rule links to its owner; the open tool decisions remain open. | Planned boundary test `test_infra_112_boundaries` (INFRA-112). |

## Errors and events

CI produces operational errors. It produces no on-chain event and no protocol error. A contract, indexer, API, wallet, or dashboard failure keeps its owner error name and fields unchanged.

| Error | Meaning | Effect |
|---|---|---|
| `UnclassifiedPath` | A changed path matches no path class. | Every gate is selected and `ci/select` fails. |
| `SelectionFailed` | The selector could not compute or emit the affected set. | Every gate is selected and `ci/required` fails. |
| `GateUndefined` | A selected gate has no accepted suite or configuration. | The gate fails; it is never reported as success. |
| `RequiredCheckNotSuccessful` | A selected required job finished as `failure`, `cancelled`, or `skipped`. | `ci/required` fails. |
| `RequiredCheckMissing` | A selected required job has no result. | `ci/required` fails. |
| `CiConfigInvalid` | A job name, gate, workflow, permission, timeout, concurrency group, or pin violates the closed rules. | The configuration check fails and the workflow cannot be required. |
| `WorkflowPermissionDenied` | A workflow declares a broader permission than allowed for its phase. | The configuration check fails. |
| `ActionNotPinned` | An action or image is not pinned to a commit SHA or digest. | The configuration check fails. |
| `ForkSecretDenied` | A fork run attempted to read a secret, a write token, or a deployment key. | The run fails before the privileged step. |
| `GeneratedDrift` | Regenerated bindings differ from the committed output. | The artifact diff fails. |
| `ProjectionDrift` | A regenerated projection differs byte for byte from the committed projection. | The artifact diff fails. |
| `ArtifactDrift` | A published non-local artifact was modified, deleted, or moved. | The artifact validation fails. |
| `SecretDetected` | A secret scan found a value not covered by an unexpired allowlist entry. | The secret-scan gate fails. |
| `AllowlistEntryExpired` | A secret-scan allowlist entry passed its expiry. | The secret-scan gate fails. |
| `DependencyVulnerability` | A dependency audit found a vulnerability without an unexpired exception. | The audit gate fails. |
| `UnpinnedToolchain` | A tool, runtime, database, or image is floating or diverges from the committed pin. | The toolchain check fails. |
| `JobTimeout` | A job exceeded its declared timeout. | The job fails; the gate fails. |
| `QuarantineExpired` | A quarantine entry passed its expiry. | The gate fails. |

C-33 errors are surfaced unchanged and are not C-34 errors:

| Error | Owner | Effect |
|---|---|---|
| `ArtifactInvalid` | C-33 | A manifest, `addresses.json`, or projection violates the C-33 schema or a consistency rule; the artifact validation fails. |
| `ArtifactConflict` | C-33 | A new directory reuses an existing `(chainId, releaseIdentity)` pair with different content; the artifact validation fails. |
| `ConsumerProjectionStale` | C-33 | A projection does not match its manifest `artifactHash` or `projectionHash`; the artifact diff fails. |

A divergent `addresses.json` surfaces `ArtifactInvalid`; a projection whose hashes do not match its manifest surfaces `ConsumerProjectionStale`; a modified, deleted, or moved published non-local artifact fails with C-34 `ArtifactDrift`. A C-32 error from a local smoke command is surfaced unchanged in the same way.

## Invariants

1. **Deterministic selection.** The same change set produces the same affected set; labels, author, branch, and commit message do not change it. See INFRA-073.
2. **Fail closed.** An unclassified path or a selector failure selects every gate and fails the selector. See INFRA-073 and INFRA-088.
3. **No skip is success.** A selected job that is skipped, cancelled, failed, or missing fails `ci/required`; only an unselected job is `not_required`. See INFRA-090.
4. **One head SHA.** A required check authorizes only the exact head SHA it ran on; a later commit or a force-push invalidates it. See INFRA-091.
5. **Closed inventory.** Every job name and gate comes from the closed table; an unknown pair is a configuration failure. See INFRA-079 and INFRA-089.
6. **One source of pins.** CI uses the committed toolchain pins and lockfiles; a floating version is denied. See INFRA-107.
7. **No secret in CI.** Logs, retained artifacts, caches, and projections contain no secret, key, mnemonic, signed payload, or production credential. See INFRA-096 through INFRA-103.
8. **Least privilege.** Every workflow defaults to read-only, and only the gated release job may write. See INFRA-099 and INFRA-101.
9. **No silent retry.** A required gate has no automatic retry and no `continue-on-error`; a quarantine is explicit, owned, and expiring. See INFRA-106.
10. **Rebuildable cache.** A cache miss or eviction changes no gate result. See INFRA-102.
11. **Owner preserves content.** C-34 selects and requires; C-32, C-33, C-35, and the workspace specs keep their rules. See INFRA-112.

## Deterministic examples

The examples use a repository with the workspaces and specs in the current tree and the path-class matrix above. The table is the expected result. The examples describe selection and gate outcomes, not literal commands, because no workspace is scaffolded. A `*` denotes every workspace of that family and every gate of that workspace that the phase table runs.

| Change | Expected selected jobs | Expected `ci/required` |
|---|---|---|
| `docs/specs/C-01-token-rust/spec.md` | `docs/links`, `docs/ids`, `docs/index`, `docs/structure`, `repo/secret-scan`, `ci/select`, `ci/required` | Passes when the four docs jobs and the secret scan pass; every code job is `not_required` and does not block. |
| `contracts/token/src/Token.sol` | `contracts/*`, `sdk-*`, `services/*`, `wallet-*`, `dashboard/*`, `e2e/smoke`, `repo/artifact-diff`, `repo/secret-scan`, `repo/dependency-audit`, `ci/*` | Passes only when every selected job succeeds; `e2e/full` is not selected in the pull request. |
| `packages/sdk-qr/src/codec.ts` | `sdk-qr/*`, `wallet-qr/*`, `wallet-flows/*`, `android-app/*`, `e2e/smoke`, `repo/artifact-diff`, `repo/secret-scan`, `repo/dependency-audit`, `ci/*` | Passes only when every selected job succeeds; no `services/*` job is selected. |
| `infra/scripts/deploy.sh` | Every gate the pull-request phase runs, plus `infra/config` and `repo/ci-config` | Passes only when every selected job succeeds; `infra/local-smoke` is selected only in the merge queue and nightly. |
| `infra/AGENTS.md` | The docs class only | Passes when the docs jobs and the secret scan pass; no build runs. |
| `new-workspace/file.ts` | Every gate | Fails with `UnclassifiedPath` even if every selected job succeeds. |
| A docs-only change with `wallet-core/test` not selected | The docs class; `wallet-core/test` absent | Passes and reports `wallet-core/test` as `not_required`. |

See INFRA-073–INFRA-078 and INFRA-090.

**Example 1 — Selected job skipped.**

Input: a contract change is selected, and `contracts/test` is skipped after a workflow condition change.

Expected result: `ci/required` fails with `RequiredCheckNotSuccessful` and reports `contracts/test` as `skipped`; no other passing job compensates. See INFRA-090.

**Example 2 — Generated drift.**

Input: a contract ABI changes, and `packages/sdk-core/src/generated/token.ts` is not regenerated.

Expected result: `repo/artifact-diff` fails with `GeneratedDrift`, names `token.ts`, the source ABI, and the generator, and instructs to regenerate and commit; the job does not commit or push. See INFRA-092 and INFRA-095.

**Example 3 — Published artifact modified, deleted, or moved.**

Input: a pull request edits `infra/deployments/424242/2026.12.0/manifest.json`, deletes another published manifest, and moves a third to a new path.

Expected result: `repo/artifact-diff` fails each case with `ArtifactDrift`; a published non-local artifact must remain byte-identical at its published path; a new release is a new release identity with a new directory. A local artifact under the C-32 local chain ID is outside the immutable rule, so its modification or deletion does not produce `ArtifactDrift` and is still schema-validated when present. See INFRA-094.

**Example 4 — Stale success.**

Input: `ci/required` passes on commit `A`, then the author pushes commit `B`.

Expected result: the success on `A` does not authorize a merge; branch protection requires a new run on `B`, and a force-push invalidates the prior result. See INFRA-091.

## Open decisions

No item below is promoted to a requirement. The tool choices below remain open and require an approved ADR before the affected gate is implemented; the operational choices are recorded by their owner.

- **Secret scanning tool and rule set:** not selected. C-34 fixes the scan scope, the allowlist governance, and the failure behavior; the scanner and its rules are an ADR.
- **Coverage tool and report format:** not selected. C-34 fixes the per-workspace threshold rule and the advisory default; the tool is open.
- **Dependency audit tool and advisory source:** not selected. C-34 fixes the runtime-dependency failure rule, the default non-blocking dev policy, and the exception record; a stricter dev policy requires an ADR.
- **Workflow linter and action-pinning checker:** not selected. C-34 fixes the validated rules; the linter is an ADR and must be pinned.
- **Android emulator runner and system image:** not selected. C-34 fixes the merge-queue phase and the instrumentation gate; the runner and image are open under `wallet/AGENTS.md`.
- **Chain access for `repo/artifact-verify`:** not selected. C-34 requires the gate and its nightly and release-check phase; the RPC endpoint, credentials, and explorer access remain open under C-33 and the deployment environment.
- **Hosted versus self-hosted runners and runner sizes:** not selected. It affects cost and the timeout table, which is revisable by ADR if the runner changes.
- **Merge-queue enablement and repository plan:** not selected. C-34 defines the merge-queue checks; enabling the queue is a repository setting.
- **Nightly schedule and failure-notification channel:** not selected. C-34 requires the nightly phase and the release block; the exact UTC time and notification channel are operational.
- **Failure-artifact retention period for E2E:** not selected. C-34 fixes that failure artifacts are retained and contain no secret; the period belongs to C-35 and `e2e/AGENTS.md`.
- **Release-check trigger on tag or release branch:** not selected. C-34 defines the check set; the release process chooses the trigger and owns the approval.
- **Testnet gated pipeline:** out of scope. C-34 does not define a testnet deployment gate.

## Test map

| Test family | Requirement IDs |
|---|---|
| Path classes, affected set, and dependents | INFRA-073–INFRA-078 |
| Gate inventory, contracts, SDK, services, wallet, dashboard, E2E, docs, coverage | INFRA-079–INFRA-087 |
| Selector, job names, aggregator, merge gate | INFRA-088–INFRA-091 |
| Bindings diff, projection diff, artifact validation, isolation | INFRA-092–INFRA-095 |
| Secret scanning, allowlist, dependency audit | INFRA-096–INFRA-098 |
| Permissions, pins, fork isolation, cache, log hygiene | INFRA-099–INFRA-103 |
| Concurrency, timeouts, retries, quarantine, toolchains, phases | INFRA-104–INFRA-108 |
| Selector self-test, aggregator self-test, configuration lint, boundaries | INFRA-109–INFRA-112 |

## References

- [`docs/constitution.md`](../../constitution.md), [`infra/constitution.md`](../../../infra/constitution.md), and [`infra/AGENTS.md`](../../../infra/AGENTS.md)
- [`docs/architecture/deployment.md`](../../architecture/deployment.md), [`docs/architecture/security.md`](../../architecture/security.md), and [`docs/architecture/decisions.md`](../../architecture/decisions.md)
- [`docs/glossary.md`](../../glossary.md) and [`docs/clarification-log.md`](../../clarification-log.md) Q-315–Q-316
- [`docs/specs/README.md`](../README.md) and [`docs/specs/capability-map.md`](../capability-map.md) row C-34
- [`docs/specs/C-32-infra-local-stack/spec.md`](../C-32-infra-local-stack/spec.md) (C-32) and [`docs/specs/C-33-infra-deployment-artifacts/spec.md`](../C-33-infra-deployment-artifacts/spec.md) (C-33)
- [`docs/specs/C-13-sdk-core-bindings/spec.md`](../C-13-sdk-core-bindings/spec.md) (C-13), [`docs/specs/C-19-api-public-reads/spec.md`](../C-19-api-public-reads/spec.md) (C-19), and [`docs/specs/C-30-dashboard-community-views/spec.md`](../C-30-dashboard-community-views/spec.md) (C-30)
- C-35 [`C-35-e2e-scenarios/spec.md`](../C-35-e2e-scenarios/spec.md) (accepted); its ownership boundary is cited from [`docs/specs/capability-map.md`](../capability-map.md) row C-35.
- [`contracts/AGENTS.md`](../../../contracts/AGENTS.md), [`packages/AGENTS.md`](../../../packages/AGENTS.md), [`services/AGENTS.md`](../../../services/AGENTS.md), [`wallet/AGENTS.md`](../../../wallet/AGENTS.md), [`apps/dashboard/AGENTS.md`](../../../apps/dashboard/AGENTS.md), and [`e2e/AGENTS.md`](../../../e2e/AGENTS.md)
