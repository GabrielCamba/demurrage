# E2E Scenarios

**Status:** accepted
**Area:** E2E
**Requirement IDs:** E2E-001–E2E-049
**Last updated:** 2026-12-09

## Context

`e2e/` owns the cross-stack scenarios that prove the Demurrage workspaces work together. A scenario drives the real contracts, indexer, Postgres read model, API, relayer, and dashboard against a local Anvil chain. The chain is authoritative; the indexer, API, and dashboard are caches. A scenario therefore asserts the on-chain effect first and the cache presentation second.

This spec defines the scenario catalogue, the fixture and isolation rules, the signing harness, the time control, the smoke and full suites, and the failure-artifact contract. It verifies behavior owned elsewhere; it defines no protocol, contract, wallet, service, dashboard, local-stack, artifact, or CI gate rule. Every scenario cites the owner requirement IDs it validates.

The `e2e/` constitution requires full-stack scenarios, a minimal pinned stack, clean state per run, spec-linked scenarios, real user paths, local networks only, isolation and stability, failure artifacts, and fast gates. This spec turns those principles into testable E2E requirements.

## Scope and non-goals

In scope:

- The scenario catalogue for the three-party ceremony, payment, governance creation, voting and execution, member join, removal and slashing, outsider flow, gas sponsorship, and dashboard read paths.
- Happy paths and the observable failure paths enumerated in the catalogue.
- Per-scenario fixtures, deterministic accounts, scenario-owned communities, and their boundary with the C-32 local seed.
- Chain snapshot and revert isolation, per-worker read-model isolation, parallelism, readiness, and time control.
- The TypeScript E2E signing harness, its real signed bytes, and its QR fixtures.
- The smoke and full suites, their composition, runtime budget, and stability criterion.
- Failure-artifact capture, retention, secret exclusion, and the rule that artifacts are not truth.

Non-goals:

- Unit tests, Android instrumentation tests, Compose UI tests, and manual QA. Android UI coverage stays in `wallet/android-app/` and links the same requirement IDs (ANDROID-093).
- The local stack composition, commands, ports, images, and devnet runner; C-32 owns them.
- The deployment manifest, addresses, schema, generation, verification, and publication; C-33 owns them.
- CI path filters, required checks, job names, retries, and quarantine mechanics; C-34 owns them.
- Protocol, contract, service, wallet-flow, and dashboard behavior; C-01–C-31 own it.
- The dashboard-to-wallet connection channel; it remains an open decision.
- Testnet and mainnet scenarios. They require an explicit gated pipeline that C-35 does not define.

## Actors and permissions

| Actor | Role | Allowed | Denied |
|---|---|---|---|
| Scenario runner | Executes a scenario, its assertions, and its teardown | Read chain, services, and dashboard; drive the signing harness; take and revert chain snapshots; reset the worker read model; write failure artifacts | Change protocol state outside the scenario steps; weaken a production check; write fixtures into Postgres directly |
| E2E signing harness | Derives disposable local accounts, builds C-10/C-11/C-15/C-16 payloads, signs bytes, and broadcasts transactions | Sign with local throwaway keys; submit self-paid transactions and relay intents; encode and decode QR payloads through the SDK | Hold or use a production key, mnemonic, or funded account; impersonate a wallet UI; mock protocol behavior |
| Dashboard visitor | Playwright browser context reading public views | Open the four public views and the proposal preview; follow pagination and manual retry | Sign, submit, connect a production wallet, or require login |
| Indexer, API, relayer, Postgres, Anvil | Real services under test | Serve reads; index events; sponsor allowed intents; hold the local read model | Be replaced by a double or a hand-written stub in a scenario |
| Fixture author | Defines the per-scenario accounts, community, balances, funding, and proposals | Create fixture state through real protocol paths | Insert protocol rows directly; reuse another scenario's mutable state |

Only local, throwaway identities are permitted. A scenario that requires a non-local chain, a production key, or production data is denied.

## State and data

### Scenario record

| Field | Meaning | Owner |
|---|---|---|
| `scenarioId` | The `E2E-NNN` requirement the scenario implements | C-35 |
| `title` | The human-readable scenario name | C-35 |
| `ownerRequirementIds` | The C-01–C-34 requirement IDs the scenario validates | C-35 |
| `suite` | `smoke`, `full`, or both | C-35 |
| `community` | The scenario-owned community created through the factory | C-35 fixture |
| `accounts` | The scenario's disjoint deterministic accounts and roles | C-35 fixture |
| `fixtures` | The declared balances, funding, allowlist, and proposals | C-35 fixture |
| `timePlan` | The explicit timestamps the scenario sets or advances to | C-35 |
| `testName` | The planned test name containing the `E2E-NNN` ID | C-35 |

### Run baseline

The run baseline is the post-deploy, post-seed chain and read-model state from which every scenario starts. It carries:

- the deployment identity from the C-33 local artifact;
- the C-32 seed marker;
- the replay origin of the local deployment;
- an Anvil snapshot identifier taken before the first scenario;
- the worker's isolated Postgres schema name.

A scenario must not start when any baseline item is missing or inconsistent.

### Fixture set

| Fixture | Must declare | Created through |
|---|---|---|
| Accounts | Role, canonical address, deterministic local key reference | The documented local dev accounts or a deterministic derivation from a local fixture seed |
| Community | Name, symbol, rust rate, three signers, aliases, approved values, governance parameters, funding parameters, allowlist | The real factory ceremony and creation |
| Balances | Initial approved values and any additional transfer | The initial mint and real token transfers |
| Funding | Native deposit amount and relayer allowlist | A real native deposit and an allowlist entry created through the real path |
| Proposal | Action type, action fields, creator, and intended outcome | A real governance creation and, when needed, real votes |

The fixture set is declarative data consumed by the harness. It is never a source of expected on-chain values.

### Scenario manifest

The `scenario manifest` is the committed E2E record that maps each `E2E-NNN` to its scenario, test, suite membership, fixture set, and owner requirement IDs. The manifest is the only mapping C-35 owns; C-34 owns the check that enforces requirement-ID coverage and the artifact or document gates around it.

## Requirements

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| E2E-001 | Every scenario must exercise the real contracts, indexer, read model, API, and the dashboard or relayer path it names. Stubbing, faking, or replacing protocol behavior is denied. | Validates `INDEXER-001`, `API-052`, `DASHBOARD-002`: the run resolves every address from the C-33 local artifact and a scenario that substitutes a contract, indexer, API, or relayer fails the run. | `E2E-001 real-stack-boundary` (planned) |
| E2E-002 | A scenario must consume SDK public exports, generated ABIs, and service HTTP interfaces. Importing a service, wallet, or dashboard `src/`, hand-writing calldata, or reading Postgres directly is denied. | Validates `SDKCORE-001`, `SDKCORE-010`, `SDKCORE-018`, `API-001`: the dependency check shows only public package exports and HTTP calls, and no hand-written selector or raw SQL in the scenario. | `E2E-002 public-interface-only` (planned) |
| E2E-003 | The scenario catalogue in this spec must be implemented exactly once, and a scenario outside the catalogue is denied. | Validates `DASHBOARD-010`, `INFRA-030`: the scenario manifest lists every `E2E-NNN` once with one test, and an unlisted scenario fails the manifest check. | `E2E-003 catalogue-completeness` (planned) |
| E2E-004 | Every scenario must name the `E2E-NNN` and at least one owner requirement ID it validates, and a scenario without an owner ID is denied. | Validates `INFRA-086`: each manifest entry and each test name carries its `E2E-NNN`, and an entry with an empty owner set is rejected. | `E2E-004 scenario-traceability` (planned) |
| E2E-005 | Every scenario must assert the on-chain effect before asserting the indexer, API, or dashboard representation. A cache-only assertion is denied. | Validates `INDEXER-001`, `API-054`, `DASHBOARD-006`: the assertion order in the scenario reads the receipt, event, or chain state first, and a scenario that asserts only a cache fails review. | `E2E-005 chain-is-truth` (planned) |
| E2E-006 | Every scenario must run against the local devnet chain ID published in the C-33 local artifact. A testnet or mainnet chain ID is denied. | Validates `INFRA-003`, `INFRA-019`, `INFRA-024`: the harness rejects a chain ID that differs from the local artifact before any transaction. | `E2E-006 local-chain-only` (planned) |
| E2E-007 | Every account must be a documented local dev account or a deterministic per-scenario derivation of a local fixture key. Production keys, funded non-local keys, and real mnemonics are denied. | Validates `INFRA-002`, `INFRA-003`, `WALLETCORE-013`: a secret scan of scenario sources and fixtures finds no production key or mnemonic, and the harness refuses a non-local key. | `E2E-007 throwaway-accounts` (planned) |
| E2E-008 | Every run must start from the run baseline: deployed contracts, the C-32 seed, the local artifact, and the replay origin. A scenario must not assume state from another scenario. | Validates `INFRA-023`, `INFRA-025`, `INFRA-028`: a run without a seed marker, artifact, or replay origin fails before the first scenario, and reordering the scenarios changes no result. | `E2E-008 run-baseline` (planned) |
| E2E-009 | Every scenario must create its own community through the real factory with its own three signers. Reusing the C-32 demo community as the scenario subject is denied. | Validates `FACTORY-018`, `FACTORY-023`, `FACTORY-035`: the created community address differs per scenario, and the demo community is unchanged after the run. | `E2E-009 scenario-community` (planned) |
| E2E-010 | Fixtures must create state only through real protocol paths: factory creation, token transfers, native deposits, allowlist changes, and governance actions. Direct Postgres inserts, updates, or storage writes are denied. | Validates `INDEXER-133`, `INFRA-023`: the fixture path emits the expected events and the read model derives the rows, with no direct SQL mutation. | `E2E-010 fixture-provenance` (planned) |
| E2E-011 | Scenario accounts must be deterministic and disjoint from every other scenario's accounts. | Validates `INFRA-002`, `WALLETCORE-004`: two scenario manifests contain no shared address, and the same fixture seed reproduces the same addresses. | `E2E-011 deterministic-accounts` (planned) |
| E2E-012 | Every fixture must declare its community, accounts, balances, funding, allowlist, and proposals, and a fixture with an undeclared field or an undeclared creation path is denied. | Validates `INFRA-023`, `FACTORY-028`: the fixture schema rejects an unknown field and the scenario logs each declared creation path. | `E2E-012 fixture-declaration` (planned) |
| E2E-013 | A fixture must not carry an expected on-chain or served value; every expected value must come from an independent chain read, receipt, event, or the C-19 response under test. | Validates `INDEXER-001`, `API-043`: a fixture that declares an expected value is rejected, and the scenario recomputes the expectation from chain data or the served response. | `E2E-013 fixture-not-truth` (planned) |
| E2E-014 | Before each scenario the runner must take an Anvil snapshot of the run baseline and revert to it after the scenario, including after a failure. | Validates `INFRA-025`, `INDEXER-030`: the snapshot and revert calls are recorded, and the baseline block number and state hashes are identical before and after the scenario. | `E2E-014 snapshot-revert` (planned) |
| E2E-015 | Each parallel worker must use an isolated Postgres schema, and after a revert the worker must truncate its schema and restart the indexer from the C-33 replay origin before the next scenario. | Validates `INDEXER-028`, `INDEXER-043`, `API-058`: worker schemas are disjoint, and a scenario after a reset observes a rebuilt read model at the replay origin. | `E2E-015 read-model-reset` (planned) |
| E2E-016 | Parallel workers must use disjoint accounts, communities, schemas, and ports. A shared mutable community, row, or port is denied. | Validates `INFRA-010`, `INDEXER-021`: a parallel run with two workers produces no cross-worker address or row, and no port collision. | `E2E-016 parallel-isolation` (planned) |
| E2E-017 | A scenario must wait for an explicit readiness condition with a bounded timeout. A fixed sleep or a wait on elapsed wall-clock time is denied. | Validates `API-058`, `INFRA-010`, `INDEXER-049`: the scenario polls a documented readiness signal, and a scenario containing a fixed sleep fails review. | `E2E-017 readiness-over-sleeps` (planned) |
| E2E-018 | Time-dependent scenarios must set the chain timestamp explicitly through the Anvil test-time controls of the Anvil instance required by the `e2e/` constitution. Dependence on the wall clock, and a time assertion without its recorded timestamp, are denied. | Validates `GOVERNANCE-006`, `GOVERNANCE-017`, `TOKEN-004`: the harness sets an explicit next-block timestamp before each time-dependent step and records it, the same timestamps reproduce the same passage, status, and rust result, and a missing control fails with `E2ETimeControlUnavailable` instead of a wall-clock wait. | `E2E-018 time-control` (planned) |
| E2E-019 | The E2E signing harness must derive the disposable accounts, build typed payloads through the SDK packages, sign real bytes, and broadcast real transactions. It must not impersonate a wallet UI or hold a production identity. | Validates `WALLETCORE-022`, `WALLETCORE-032`, `WALLETFLOW-245`: the harness signs an envelope and a self-paid transaction that the chain accepts, and its key source is a local fixture only. | `E2E-019 signing-harness-scope` (planned) |
| E2E-020 | The harness must sign exactly the bytes it validated and must submit those same bytes: the C-10 envelope or transaction the scenario checked. Re-encoding, normalising, or substituting payload fields is denied. | Validates `WALLETCORE-029`, `RELAYER-031`, `SDKCORE-094`: a mutated field produces a rejected signature, and the valid path produces the expected event and actor. | `E2E-020 signed-bytes` (planned) |
| E2E-021 | Ceremony and proposal QR inputs must be produced and consumed through the C-16 codec and the C-22 validation surface. A hand-built envelope or a bypassed scanner rule is denied. | Validates `SDKQR-043`, `SDKQR-046`, `WALLETQR-026`, `WALLETQR-072`: the QR fixture round-trips through the shared codec, and a malformed envelope is denied with the owner error. | `E2E-021 qr-through-sdk` (planned) |
| E2E-022 | The ceremony scenario must complete the three-party ceremony and assert the created community, its three initial members, the initial supply, the empty treasury, the registered funding pool, and the genesis allocation. | Validates `FACTORY-013`, `FACTORY-023`, `FACTORY-029`, `FACTORY-030`, `FACTORY-033`, `FACTORY-047`, `MEMBERSHIP-001`, `INDEXER-077`, `API-010`, `DASHBOARD-016`: the chain shows one `CommunityCreated` and one `GenesisAllocation`, the registry count increases by one, and the API and dashboard show the same community. | `E2E-022 ceremony-happy-path` (planned) |
| E2E-023 | The payment scenario must transfer from an active member to an outsider and assert the sender and recipient balances, the rust credit to the treasury, and the indexed and served result. | Validates `TOKEN-042`, `TOKEN-050`, `TOKEN-065`, `TREASURY-006`, `INDEXER-015`, `API-013`, `DASHBOARD-017`: the receipt shows the `Transfer` and settlement events, the sender decreases by the principal, the recipient increases by the principal or one base unit more, and the treasury credit matches the owner rule. | `E2E-023 payment-happy-path` (planned) |
| E2E-024 | The governance lifecycle scenario must create an allowed proposal, cast votes, advance to the end timestamp, execute once, and assert the owner-module effect and the treasury spend. | Validates `GOVERNANCE-004`, `GOVERNANCE-005`, `GOVERNANCE-014`, `GOVERNANCE-025`, `GOVERNANCE-028`, `GOVERNANCE-032`, `GOVERNANCE-035`, `GOVERNANCE-062`, `TREASURY-018`, `INDEXER-103`, `INDEXER-106`: one `ProposalCreated`, one vote per voter, one `ProposalExecuted`, one spend row, and the recipient balance increases by the amount. | `E2E-024 governance-lifecycle` (planned) |
| E2E-025 | The member-join scenario must execute an add-member proposal and assert the active record, the minted approved value, the increased supply target and total supply, and the indexed and served member row. | Validates `MEMBERSHIP-023`, `MEMBERSHIP-043`, `MEMBERSHIP-045`, `GOVERNANCE-052`, `TOKEN-071`, `INDEXER-082`, `API-012`, `DASHBOARD-019`: the target becomes active with the payload alias and value, the mint event matches the value, and the read model shows the new active member. | `E2E-025 member-join` (planned) |
| E2E-026 | The removal/slashing scenario must assert the inactive status, the zero approved value, the reserved alias, the burn of the value in force at execution, the supply decrease, the treasury contribution to a socialized shortfall, and the removed member's lack of voting rights. | Validates `MEMBERSHIP-025`, `MEMBERSHIP-049`, `MEMBERSHIP-050`, `TOKEN-074`, `TOKEN-075`, `TOKEN-076`, `GOVERNANCE-018`, `INDEXER-083`, `INDEXER-091`: the membership event precedes the burn events, total supply and supply target decrease by the burned amount, and a later vote by the removed member is denied. | `E2E-026 removal-slashing` (planned) |
| E2E-027 | The outsider scenario must assert that an invited outsider holds and transfers community tokens, pays their own gas, and has no governance or sponsorship rights. | Validates `MEMBERSHIP-011`, `TOKEN-051`, `GOVERNANCE-001`, `GOVERNANCE-020`, `FUNDING-012`: the outsider transfer succeeds, the outsider vote is denied, and the sponsorship attempt is denied with the owner error and leaves the self-paid path open. | `E2E-027 outsider` (planned) |
| E2E-028 | The allowed-sponsorship scenario must submit a member relay intent, assert the forwarded effect attributed to the member, the confirmed submission, and the funding charge and usage. | Validates `RELAYER-005`, `RELAYER-035`, `RELAYER-053`, `RELAYER-058`, `FUNDING-012`, `FUNDING-013`, `TOKEN-096`, `INDEXER-101`: the chain shows the member as the resolved actor, the funding charge equals the actual gas cost, and the served funding activity matches. | `E2E-028 sponsorship-allowed` (planned) |
| E2E-029 | The denied-sponsorship scenario must force an observable denial, assert that the owner error is surfaced unchanged, and assert that the self-paid fallback executes the same operation exactly once. | Validates `RELAYER-069`, `FUNDING-013`, `FUNDING-030`, `WALLETFLOW-488`, `WALLETFLOW-492`, `WALLETFLOW-494`: the denial notice carries the owner error, the chain shows exactly one operation effect, and no funding charge or usage is recorded for the denied attempt. | `E2E-029 sponsorship-denied-fallback` (planned) |
| E2E-030 | The dashboard read-path scenario must render the landing and directory, the community detail sections, the proposal detail, and the status page, each with its freshness caption; the full suite must also render the C-31 proposal preview against the seeded API without signing. | Validates `DASHBOARD-013`, `DASHBOARD-016`, `DASHBOARD-025`, `DASHBOARD-029`, `DASHBOARD-030`, `DASHBOARD-105`, `DASHBOARD-107`, `API-039`, `API-040`: every view shows the indexed block height and freshness timestamp of its own response, the preview shows the action, target, amount, community, and source block, and a missing caption or missing preview field fails the scenario. | `E2E-030 dashboard-read-paths` (planned) |
| E2E-031 | The ceremony-failure scenario must deny a malformed, wrong-version, wrong-checksum, wrong-community, wrong-chain, or replayed QR input and assert that no community is created. | Validates `SDKQR-046`, `SDKQR-052`, `SDKQR-085`, `WALLETQR-033`, `WALLETQR-038`, `FACTORY-016`, `FACTORY-043`: each input yields its owner denial, the registry count is unchanged, and no `CommunityCreated` is emitted. | `E2E-031 ceremony-denied-qr` (planned) |
| E2E-032 | The insufficient-signature scenario must deny submission of a zero-, one-, or two-signature ceremony envelope and assert that no deployment occurs. | Validates `FACTORY-013`, `FACTORY-014`, `WALLETFLOW-114`, `WALLETFLOW-123`: the flow refuses to submit below three signatures, and the chain shows no deployment, no initial mint, and no registry entry. | `E2E-032 ceremony-insufficient-signatures` (planned) |
| E2E-033 | The payment-failure scenario must deny an insufficient balance, a zero recipient, a flow-level zero amount, and a wrong-chain payment, and assert that no balance, supply, or allowance changes. | Validates `TOKEN-043`, `TOKEN-044`, `WALLETFLOW-206`, `WALLETFLOW-220`, `WALLETFLOW-223`: each denial uses its owner error, no event is emitted, and the balances, supply, and allowance are unchanged. | `E2E-033 payment-denials` (planned) |
| E2E-034 | The rejected-proposal scenario must produce a proposal whose yes count is below the required yes count at the end timestamp, deny execution, and assert that no action effect occurs. | Validates `GOVERNANCE-023`, `GOVERNANCE-025`, `GOVERNANCE-030`: the passage result is `rejected`, execution is denied with the owner error, and no membership, supply, or treasury effect is observed. | `E2E-034 governance-rejected` (planned) |
| E2E-035 | The vote-window scenario must deny a vote at or after the end timestamp and deny execution before the end timestamp. | Validates `GOVERNANCE-017`, `GOVERNANCE-029`: the late vote and the early execution each return the owner denial, and no tally, execution record, or action effect changes. | `E2E-035 governance-window` (planned) |
| E2E-036 | The duplicate-execution scenario must execute a passed proposal once and deny the second execution, asserting one execution record and one spend. | Validates `GOVERNANCE-032`, `GOVERNANCE-033`, `TREASURY-010`, `INDEXER-106`: the second execution returns the owner denial, the chain shows one `ProposalExecuted`, and the read model stores exactly one execution row. | `E2E-036 governance-duplicate-execution` (planned) |
| E2E-037 | The resilience read scenario must make the read path stale, unavailable, or rate-limited and assert that the API reports the condition and the dashboard shows a stale snapshot, an unavailable state, or a rate-limited state instead of fresh data. | Validates `API-042`, `API-055`, `API-056`, `API-058`, `API-059`, `API-061`, `DASHBOARD-029`, `DASHBOARD-030`, `DASHBOARD-043`: an unavailable read model yields an unavailable envelope or a labeled stale snapshot, a 429 renders the rate-limited state with the served `Retry-After` value and a manual retry, and no view presents the condition as live or final. | `E2E-037 api-stale-unavailable-rate-limited` (planned) |
| E2E-038 | The wrong-chain scenario must deny a write whose chain or deployment binding does not match the local artifact, and assert that no transaction and no signature is produced. | Validates `WALLETCORE-041`, `WALLETCORE-049`, `WALLETFLOW-098`, `WALLETFLOW-120`, `INFRA-019`: the harness refuses the mismatched binding before broadcast, and the chain shows no new transaction. | `E2E-038 wrong-chain` (planned) |
| E2E-039 | The reorg scenario must revert the chain beneath an already indexed head and assert that the indexer rolls back to the common ancestor, removes the orphaned rows, and serves the new head. | Validates `INDEXER-032`, `INDEXER-033`, `INDEXER-034`, `INDEXER-035`, `INDEXER-127`, `INDEXER-128`: the served indexed block height equals the common ancestor, no row references a non-canonical block, and no duplicate canonical record exists. | `E2E-039 reorg-rollback` (planned) |
| E2E-040 | The smoke suite must contain exactly five scenario groups — ceremony, payment, governance lifecycle, sponsorship with allowed and denied-with-fallback paths, and dashboard read paths — and must be a strict subset of the full suite. | Validates `INFRA-085`: the smoke selector resolves to the five named groups, the sponsorship group selects `E2E-028` and `E2E-029`, and every selected ID is also selected by the full suite. | `E2E-040 smoke-composition` (planned) |
| E2E-041 | The smoke suite must complete within 480 seconds of test execution after readiness, excluding stack bring-up; a run above the budget fails the suite. | Validates `INFRA-085`, `INFRA-105`: the suite records its start, readiness, and end timestamps, and a run above 480 seconds is reported as a failure, not a warning. | `E2E-041 smoke-budget` (planned) |
| E2E-042 | The full suite must contain every catalogue scenario, including every failure path, and must run in nightly and release checks through the C-34 gate. | Validates `INFRA-085`: the full selector resolves to every `E2E-NNN`, and a catalogue ID missing from the full run fails the manifest check. | `E2E-042 full-composition` (planned) |
| E2E-043 | A suite must be declared stable only after the smoke suite passes twenty consecutive runs and the full suite five consecutive runs on the same commit with no retry. A scenario that fails twice in twenty runs is quarantined, not ignored. | Validates `INFRA-085`, `INFRA-106`: the suite publishes a consecutive-run report, a suite without the required streak is labeled unstable and never reported as passing, and a quarantined test is excluded only through a C-34 quarantine entry. | `E2E-043 stability-evidence` (planned) |
| E2E-044 | A scenario must not skip, mark as expected failure, raise a protocol bound, loosen an assertion, or disable a production check to pass. | Validates `INFRA-085`, `INFRA-103`: review finds no skipped scenario, no relaxed bound, and no changed production error expectation, and removing the defect restores the failure. | `E2E-044 no-weakening` (planned) |
| E2E-045 | On a scenario failure the runner must capture a screenshot and a Playwright trace, the indexer, API, relayer, and dashboard logs, a logical dump of the worker's Postgres schema, and a chain-state summary. Video is denied by default. | Validates `INDEXER-058`, `API-062`, `INFRA-011`: the failure bundle contains every named artifact, the dump belongs to the failing worker's schema, and the chain summary covers the scenario's block range and addresses. | `E2E-045 failure-artifact-capture` (planned) |
| E2E-046 | Failure-artifact bundles must be retained for 14 days and then discarded, and local bundles must live under a git-ignored directory. | Validates `INFRA-103`: the retention policy metadata states 14 days, a bundle older than the period is removed, and no bundle path is tracked by Git. | `E2E-046 failure-artifact-retention` (planned) |
| E2E-047 | Before a failure-artifact bundle is stored or published, it must be scanned for mnemonics, private keys, API keys, and production data; a bundle that matches is denied and the run fails. | Validates `WALLETCORE-013`, `INDEXER-058`, `INFRA-103`: the scan covers every captured file, a seeded fixture secret makes the scan fail, and the offending bundle is not published. | `E2E-047 failure-artifact-secrets` (planned) |
| E2E-048 | Each failure-artifact bundle must be named for its run and scenario, stored outside the repository tree, and readable only by the run's authorized operators. | Validates `INFRA-103`: the bundle path contains the run identity and the `E2E-NNN`, the stored copy is outside the working tree, and an unauthorized read is denied. | `E2E-048 failure-artifact-access` (planned) |
| E2E-049 | A failure artifact must never be treated as a source of truth or used to satisfy an assertion; expected values come only from the chain, receipts, events, or the C-19 response under test. | Validates `INDEXER-001`, `API-054`: a scenario that reads an expected value from a bundle fails review, and deleting every bundle changes no assertion. | `E2E-049 artifacts-not-truth` (planned) |

## Errors and events

C-35 defines no protocol error and no on-chain event. A denial observed by a scenario must be the owner error from the cited spec, surfaced unchanged.

The E2E harness defines these local failures. They are test failures, not protocol errors, and they never appear in a public API or a chain response:

| Code | Condition | Required action |
|---|---|---|
| `E2EBaselineMissing` | The artifact, seed marker, replay origin, or snapshot is missing or inconsistent | Fail before the first scenario |
| `E2EChainMismatch` | The chain ID or deployment binding differs from the local artifact | Deny the write and fail the scenario |
| `E2EReadinessTimeout` | A readiness condition is not met within the bounded timeout | Fail with the last observed readiness output |
| `E2ETimeControlUnavailable` | The Anvil instance required by the `e2e/` constitution exposes no test-time control | Fail the time-dependent scenario; never fall back to a wall-clock wait |
| `E2EFixtureConflict` | A fixture uses an address, community, schema, or port owned by another scenario | Fail before any transaction |
| `E2EScenarioUntraced` | A scenario lacks an `E2E-NNN` or an owner requirement ID | Fail the manifest check |
| `E2ESmokeBudgetExceeded` | The smoke suite exceeds 480 seconds of test execution | Fail the suite |
| `E2EArtifactSecretDetected` | A failure-artifact bundle matches a secret or production-data pattern | Deny publication and fail the run |

A scenario asserts a protocol event only through its generated SDK event type and its decoded fields. A scenario must not assert on a log string, an internal database column, or a UI label as proof of a protocol effect.

## Invariants

1. Every scenario starts from the run baseline and its own community and accounts.
2. No scenario depends on another scenario's order or state.
3. Every protocol assertion reads chain state, a receipt, or a decoded event before a cache.
4. No scenario runs on a non-local chain or with a non-local key.
5. No scenario weakens a production check to pass.
6. Every `E2E-NNN` maps to exactly one test and one scenario-manifest entry.
7. The smoke suite is a strict subset of the full suite.
8. Every failure-artifact bundle is free of secrets and is not a source of truth.
9. Chain time moves only through explicit, recorded timestamps.
10. After a revert to the baseline, no canonical read-model row references a block above the common ancestor.
11. The same fixture inputs, timestamps, and chain inputs produce the same observed result.
12. The C-32 demo community is unchanged after a run that created its own communities.

## Deterministic examples

### Example 1 — Ceremony

Inputs: three signers `A < B < C`, approved values 1000, 2000, and 3000 base units, rust rate 0, funding cap 100, member limit 100, period 3600 seconds, allowlist `[R]`, genesis gas amount `G > 0`, and genesis pool balance `P > 0`.

Expected result:

- One `CommunityCreated` at registry index 0 and one community address equal to the token address.
- Active member count 3, total active approved value 6000, total supply 6000, treasury token balance 0.
- Three activation events in ascending address order.
- One genesis allocation of `min(G, P)`, recorded as a funding deposit; the funding `accountedBalance` equals `min(G, P)`.
- The API community detail and the dashboard community page show the same address, name, symbol, count, and supply.

### Example 2 — Payment at a zero rust rate

Inputs: community with total supply 1000, member `M` holding 1000, outsider `O` holding 0, rust rate 0, and a transfer of 400 from `M` to `O` in one block at timestamp `t0`.

Expected result:

- `Transfer(M, O, 400)`; sender visible balance 600; recipient visible balance 400.
- Total supply stays 1000; treasury token balance stays 0; no rust settlement credit.
- The indexer records one ordinary transfer row; the API supply resource still reports 1000; the dashboard supply section shows the same served value.

### Example 3 — Rejected proposal

Inputs: snapshot size `N = 3`, approval threshold 50%, so `requiredYes = ceil(50 × 3 / 100) = 2`; votes yes 1, no 0, abstain 1; evaluation at `endTimestamp`.

Expected result:

- Passage result `rejected`; status `rejected`.
- `execute(proposalId)` is denied with the C-08 `ProposalNotApproved` error.
- No membership, supply, or treasury effect; no spend row; no execution row.

### Example 4 — Denied sponsorship with self-paid fallback

Inputs: active member `M`, an empty relayer allowlist, a prepared 100-base-unit token transfer, and one self-paid fallback confirmation.

Expected result:

- The sponsored attempt returns the C-20 fallback signal carrying the C-07 allowlist denial.
- The self-paid transaction executes once; the chain shows exactly one `Transfer` of 100.
- The funding `accountedBalance` and the member usage are unchanged, because no charge occurred.
- A second execution of the same operation is denied by the C-28 mutual-exclusion rule.

### Example 5 — Reorg after an indexed head

Inputs: the indexer has committed head 10; the chain is reverted to block 8; replacement blocks `9'` and `10'` are mined with different block hashes and no protocol events.

Expected result:

- The indexer finds common ancestor 8, removes or marks the rows above 8, and reapplies `9'` and `10'`.
- The served indexed block height is 10 at the assertion point, with the replacement block hashes.
- No served row carries provenance from the orphaned blocks 9 or 10; no canonical record is duplicated; a row from the orphaned block 9 is no longer served.

## Open decisions

These remain open and are not requirements. They must not block the scenarios defined above.

- **Android emulator coverage in CI.** Out of C-35. The Android UI keeps its instrumentation tests in `wallet/android-app/`, and `ANDROID-093` records that C-35 does not drive the app or consume its test tags.
- **Testnet gating.** Out of C-35. No scenario in this spec runs on a testnet or mainnet chain.
- **How the local indexer and API are started per suite.** C-32 owns the stack commands and process composition; C-35 requires only readiness and isolation.
- **Signing library for the E2E signing harness.** Whether it reuses an already pinned dependency or needs a new dependency and an ADR under the `e2e/` constitution.
- **Failure-injection mechanism for the stale, unavailable, and rate-limited scenario.** Whether it stops a service, disables its readiness, forces a 429, or injects a fault, when the chosen mechanism would add a dependency.
- **Failure-artifact storage backend.** C-35 fixes content, retention, naming, and secret exclusion; the CI artifact service is an implementation choice outside C-35.
- **Whether Playwright drives the production dashboard build or a development server.** A C-32/C-33 implementation choice; C-35 requires the four views and their freshness captions.

## Test map

Every test is planned. No suite, scaffold, or run exists yet, so no test is claimed as passing. Ranges in the support row are inclusive. `E2E-043` states the evidence required before an implemented suite is declared stable; it is not a precondition for accepting this spec, and no stability evidence is claimed here.

| Test file (planned) | Scenarios |
|---|---|
| `e2e/tests/ceremony.spec.ts` | `E2E-022`, `E2E-031`, `E2E-032` |
| `e2e/tests/payment.spec.ts` | `E2E-023`, `E2E-033` |
| `e2e/tests/governance.spec.ts` | `E2E-024`, `E2E-034`, `E2E-035`, `E2E-036` |
| `e2e/tests/membership.spec.ts` | `E2E-025`, `E2E-026` |
| `e2e/tests/outsider.spec.ts` | `E2E-027` |
| `e2e/tests/sponsorship.spec.ts` | `E2E-028`, `E2E-029` |
| `e2e/tests/dashboard.spec.ts` | `E2E-030`, `E2E-037` |
| `e2e/tests/resilience.spec.ts` | `E2E-038`, `E2E-039` |
| `e2e/support/` | `E2E-001`–`E2E-021`, `E2E-040`–`E2E-049` |

| Suite | Requirements |
|---|---|
| Smoke | Five groups: ceremony (`E2E-022`), payment (`E2E-023`), governance lifecycle (`E2E-024`), sponsorship (`E2E-028` and `E2E-029`), and dashboard read paths (`E2E-030`); the suite-level requirements `E2E-040` and `E2E-041` apply |
| Full | Every `E2E-NNN`, including the failure paths `E2E-031`–`E2E-039`; `E2E-042` and `E2E-043` apply |

The smoke selection is ceremony, payment, governance lifecycle, sponsorship allowed, sponsorship denied with fallback, and dashboard read paths. The sponsorship group contains two scenarios in one test file and counts as one of the five groups.

## References

- [Spec conventions](../README.md)
- [Capability map](../capability-map.md)
- [Glossary](../../glossary.md)
- [Architecture: key flows](../../architecture/flows.md)
- [Architecture: clients](../../architecture/clients.md)
- [Architecture: deployment and runtime](../../architecture/deployment.md)
- [Architecture: security and trust boundaries](../../architecture/security.md)
- [E2E constitution](../../../e2e/constitution.md)
- [E2E agent instructions](../../../e2e/AGENTS.md)
- [Infra local stack](../C-32-infra-local-stack/spec.md) (C-32)
- [Infra deployment artifacts](../C-33-infra-deployment-artifacts/spec.md) (C-33)
- [Infra CI gates](../C-34-infra-ci-gates/spec.md) (C-34)
- [Token ERC-20](../C-02-token-erc20/spec.md) (C-02)
- [Membership registry](../C-04-membership-registry/spec.md) (C-04)
- [Membership supply changes](../C-05-membership-supply-changes/spec.md) (C-05)
- [Governance proposals](../C-08-governance-proposals/spec.md) (C-08)
- [Governance actions](../C-09-governance-actions/spec.md) (C-09)
- [Factory community creation](../C-11-factory-community-creation/spec.md) (C-11)
- [Factory genesis gas](../C-12-factory-genesis-gas/spec.md) (C-12)
- [SDK QR payloads](../C-16-sdk-qr-payloads/spec.md) (C-16)
- [Indexer ingestion](../C-17-indexer-ingestion/spec.md) (C-17)
- [Indexer read model](../C-18-indexer-read-model/spec.md) (C-18)
- [API public reads](../C-19-api-public-reads/spec.md) (C-19)
- [Relayer sponsored submission](../C-20-relayer-sponsored-submission/spec.md) (C-20)
- [Wallet core keys and signing](../C-21-wallet-core-keys-and-signing/spec.md) (C-21)
- [Wallet QR validation](../C-22-wallet-qr-validation/spec.md) (C-22)
- [Wallet ceremony](../C-24-wallet-ceremony/spec.md) (C-24)
- [Wallet payments](../C-25-wallet-payments/spec.md) (C-25)
- [Wallet governance](../C-26-wallet-governance/spec.md) (C-26)
- [Wallet membership](../C-27-wallet-membership/spec.md) (C-27)
- [Wallet sponsorship](../C-28-wallet-sponsorship/spec.md) (C-28)
- [Android app experience](../C-29-android-app-experience/spec.md) (C-29)
- [Dashboard community views](../C-30-dashboard-community-views/spec.md) (C-30)
- [Dashboard proposal flow](../C-31-dashboard-proposal-flow/spec.md) (C-31)
