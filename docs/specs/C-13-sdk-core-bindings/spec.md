# SDK core bindings, domain types, and deployment views

**Status:** accepted
**Area:** SDKCORE
**Requirement IDs:** SDKCORE-001–SDKCORE-097
**Last updated:** 2026-12-08

## Context

`packages/sdk-core/` is the shared, stateless TypeScript layer that every other client and service builds on. It turns contract artifacts into generated bindings, defines the domain types that value-bearing data uses, decodes contract reverts into typed results, and exposes the deployment addresses published by `infra/`.

The package exists so that the wallet, the relayer, the services, the dashboard, and the cross-stack tests read one definition of an ABI, one representation of an amount, and one decoding of a revert. It is not a client: it holds no connection, no key, no clock, and no state. Consumers execute; `sdk-core` describes and validates.

This spec projects the accepted protocol specs C-01–C-12 into types, generated bindings, and failures. It does not restate their rules. The artifact and versioning boundary is owned by C-33, and the CI gate that enforces synchronization is owned by C-34; this spec defines the obligation those specs enforce.

## Scope and non-goals

In scope:

- Generated bindings for every protocol contract, their functions, events, errors, and shared types.
- Deterministic generation, generated-file header, committed output, no manual editing, and golden comparison against artifacts.
- Stateless, platform-neutral purity: no RPC, network, file I/O, database, UI, clock, randomness, transport, or side effects.
- The public API surface: package exports, no deep imports, requirement-ID TSDoc, one test per export, no `any`, no TypeScript suppression.
- Branded domain types, `bigint` values, strict parsers, and canonical forms.
- Typed failures returned as discriminated results, including generated contract errors and the standard revert forms.
- A generated deployment registry and the `Deployment` and `CommunityDeployment` views.
- Semantic versioning and fail-closed ABI/deployment compatibility.
- Boundaries with C-14–C-21, C-33, and C-34.

Non-goals:

- Any protocol rule of C-01–C-12. `sdk-core` projects them and never redefines them.
- Tokenomics math and previews (C-14), proposal builders and validators (C-15), QR codecs (C-16).
- Ingestion and reorgs (C-17), read model (C-18), public API (C-19), sponsored submission (C-20), key custody and signing (C-21).
- The concrete deployment manifest or artifact schema (C-33) and the CI gates (C-34).
- UI, wallet flows, dashboard, services, E2E scenarios, and display formatting.
- The generation tool, Node runtime, module format, package manager, storage layout, function names, and code.
- Concrete addresses, concrete releases, secrets, and production deployment.

## Actors and permissions

| Actor | Allowed | Denied |
|---|---|---|
| `contracts/` artifacts | Provide ABIs, shared types, error declarations, and event declarations as generation input | Depend on `sdk-core`; contain client logic |
| `infra/` deployment artifacts (C-33) | Provide chain IDs, releases, addresses, and version metadata as generation input | Depend on `sdk-core`; be produced or edited by `sdk-core` |
| `sdk-core` | Generate and export bindings, domain types, failures, and deployment views; decode reverts; validate input strictly | Open a connection, read a file, keep state, define a protocol rule, hold a key, sign, or format a value |
| Consumer SDK packages | Import public exports and consume the domain types | Deep-import internals; edit generated output |
| Wallet core and flows (C-21, C-23–C-28) | Import public exports; own the chain client, keys, and execution | Expect `sdk-core` to connect, sign, or execute |
| Relayer, indexer, and API (C-17–C-20) | Import public exports; own ingestion, submission, and persistence | Expect `sdk-core` to run a service, ingest, or persist |
| Dashboard (C-30, C-31) | Import public exports; own presentation | Write protocol state; expect formatted values |
| E2E (C-35) | Import public exports; use local fixtures | Treat `sdk-core` as a source of truth |
| CI (C-34) | Enforce synchronization, tests, types, and lint | Redefine an artifact or a requirement |

Only the package entry point is a public surface. `sdk-core` has no privileged actor: every consumer has the same read-only typed access, and no consumer may write into the package at runtime.

## State and data

`sdk-core` owns no durable state. Every item below is a type, a generated constant, or derived data bundled with the package.

| Item | Meaning |
|---|---|
| Artifact input | The contract artifact and shared-type output that generation reads. It is the source of truth for a binding. |
| Generated binding | A client description generated from one contract artifact. It is not hand-written. |
| Generated error type | A type generated from one ABI custom error, carrying that error's declared fields. It is a projection, not a new protocol error. |
| Domain type | A branded type defined by this spec that makes a value's unit and meaning explicit. See [`docs/glossary.md`](../../glossary.md). |
| Typed error | A decoded failure returned in a result value. See [`docs/glossary.md`](../../glossary.md). |
| Result | A discriminated value with a success case and a failure case. |
| Failure discriminant | The category of a failure: input rejection, contract error, unknown selector, empty revert, `Error(string)`, `Panic(uint256)`, decode failure, missing deployment, community not found, or version mismatch. |
| Raw revert data | The exact bytes returned by a revert, preserved unchanged in every revert-derived failure. |
| Failure payload | The documented fields a failure carries: a revert-derived failure adds the raw revert data and context, and a non-revert failure carries no revert bytes. |
| Deployment registry | The generated, committed map from chain ID and release identity to deployment addresses and version metadata. See [`docs/glossary.md`](../../glossary.md). It is not the factory community registry. |
| Release identity | The opaque, non-empty C-33 release label of a deployment artifact, compared by exact bytes. |
| ABI version | The version identity of the bindings generated from an artifact set; it is distinct from the release identity and may differ from it. |
| Representation domain | The inclusive integer range a numeric domain value can carry: `0` to `2^256 - 1`, mirrored from the ABI `uint256` width, with the chain ID additionally greater than zero. It is a representation boundary, not a protocol bound. |
| Package version | The semantic version of the published package. |
| Canonical form | The single canonical value representation of a domain: lowercase `0x` hex for an address or hash, exactly 65 bytes for a signature, and an integer for a numeric domain. |
| Input form | An external encoding a parser accepts for a domain. Every accepted input form must map to the same canonical form without loss. |

The package stores nothing between calls. It keeps no cache, no file, no database, no connection, and no module-level mutable value. Callers own all state, including the current time, the nonce, the deadline, the chain client, and the key material.

The deployment views do not invent a schema. `CommunityDeployment` mirrors the C-11 registry entry returned by FACTORY-037 and adds the 0-based index reported by the FACTORY-035 event, which is not a tuple field. The factory and genesis gas treasury addresses are the values published per Q-127. C-33 supplies the release labels and version metadata; the field set is anchored in accepted C-11 and C-12 decisions, so it does not depend on the not-yet-written C-33 schema.

## Requirements

### Generated bindings

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| SDKCORE-001 | `sdk-core` must export a generated binding for every contract in the protocol artifact set: the `shared` interfaces and types, token, membership, treasury, governance, factory, funding, the genesis gas treasury, and the per-community intent consumer. | The generated index lists one binding per contract in the artifact set with no contract missing; a fixture artifact set with one added contract produces exactly one added binding; the intent consumer binding is present under SDKCORE-097. | Planned unit test `test_sdkcore_001_binding_coverage` (SDKCORE-001). |
| SDKCORE-002 | Every generated binding must expose a typed descriptor for each ABI function, a typed event type for each ABI event, and a typed error type for each ABI custom error. | For a fixture ABI, the counts and names of function descriptors, event types, and error types equal the ABI entries, and no entry is untyped. | Planned unit test `test_sdkcore_002_binding_surface` (SDKCORE-002). |
| SDKCORE-003 | Generated bindings must be derived from the contract artifacts, and shared types must come from `contracts/shared`; `sdk-core` must not import contract source, `services/`, `wallet/`, or `apps/` code. | The dependency graph contains no import from `contracts/`, `services/`, `wallet/`, or `apps/`; a fixture import of any of them fails the dependency check. | Planned unit test `test_sdkcore_003_dependency_direction` (SDKCORE-003). |
| SDKCORE-004 | Generation must be deterministic: the same artifact inputs must produce byte-identical output, with stable ordering and no timestamp, randomness, machine path, environment value, or locale in the output. | Two generations from the same artifact set are byte-identical, and two generations on different machines and locales are byte-identical. | Planned unit test `test_sdkcore_004_determinism` (SDKCORE-004). |
| SDKCORE-005 | Every generated file must begin with the exact header `AUTO-GENERATED — DO NOT EDIT` and must name its source artifact and release identity. | Each generated file starts with the exact header and names its artifact source and release; a generated file without either fails. | Planned unit test `test_sdkcore_005_generated_header` (SDKCORE-005). |
| SDKCORE-006 | Generated files must be committed to the repository. | A clean checkout contains the generated files under the generated source directory, and deleting them then running generation restores the same bytes. | Planned repository test `test_sdkcore_006_generated_committed` (SDKCORE-006). |
| SDKCORE-007 | Manual editing of a generated file is denied; a binding change must come from regenerating from the artifact. | A one-character manual edit is detected by the golden comparison, and regeneration restores the artifact-derived bytes. | Planned unit test `test_sdkcore_007_no_manual_edit` (SDKCORE-007). |
| SDKCORE-008 | A golden test must compare the committed generated bindings against the source artifacts and fail on any difference. | The golden test passes on an in-sync tree and fails when an ABI entry, an error, or an event differs from the committed binding. | Planned golden test `test_sdkcore_008_abi_golden` (SDKCORE-008). |
| SDKCORE-009 | Regenerated output must equal the committed output, and a difference must fail the build; C-34 owns the CI gate that enforces this. | A simulated drift between an artifact and a committed binding produces a failing check. | Planned regeneration test `test_sdkcore_009_regeneration_diff` (SDKCORE-009). |
| SDKCORE-010 | Hand-written contract bindings are denied anywhere in `sdk-core`; a contract ABI, function descriptor, event type, or error type must exist only in generated output. | A source scan finds no hand-written ABI or contract binding outside generated output, and a fixture hand-written binding fails the check. | Planned unit test `test_sdkcore_010_no_handwritten_bindings` (SDKCORE-010). |

### Purity

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| SDKCORE-011 | `sdk-core` must not perform an RPC call or any network access, and must expose no transport, client, or endpoint in its public API. | Calling every exported function with network primitives stubbed to fail produces no network attempt, and the public API contains no transport, client, or endpoint member. | Planned unit test `test_sdkcore_011_no_network` (SDKCORE-011). |
| SDKCORE-012 | `sdk-core` must not read or write a file at runtime; bindings and the deployment registry must be bundled data, not filesystem reads. | With filesystem access stubbed to fail, every exported function still returns its documented result. | Planned unit test `test_sdkcore_012_no_file_io` (SDKCORE-012). |
| SDKCORE-013 | `sdk-core` must not use a database, cache, or durable persistence, and must expose no persistence API. | The package has no database or cache dependency and no persistence member in its public API. | Planned unit test `test_sdkcore_013_no_persistence` (SDKCORE-013). |
| SDKCORE-014 | `sdk-core` must not depend on DOM, React, Android, Kotlin, or any platform UI runtime. | The dependency graph contains no UI or platform runtime, and the package builds without a DOM environment. | Planned unit test `test_sdkcore_014_platform_neutral` (SDKCORE-014). |
| SDKCORE-015 | `sdk-core` must not read an ambient clock or randomness; a timestamp, nonce, deadline, or identifier must be an explicit input. | With clock and entropy sources stubbed to fail, every exported function still returns its documented result, and no API reads ambient time or entropy. | Planned unit test `test_sdkcore_015_no_clock_or_randomness` (SDKCORE-015). |
| SDKCORE-016 | Exported functions must be pure and stateless: equal inputs must produce equal outputs, with no module-level mutable state and no side effect. | Repeated calls with equal inputs return equal results, two independent imports share no mutable state, and no exported function mutates its input. | Planned unit test `test_sdkcore_016_pure_and_stateless` (SDKCORE-016). |

### Public API

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| SDKCORE-017 | The public API must exist only through the package entry point and its declared exports. | Every documented export is reachable from the package entry point, and no public API is reachable only through an internal path. | Planned unit test `test_sdkcore_017_public_exports` (SDKCORE-017). |
| SDKCORE-018 | Deep imports into `sdk-core` internals, including generated files, are denied for consumers, who must use the package exports. | An import of an internal path fails resolution through the package export map, and the entry-point import succeeds. | Planned unit test `test_sdkcore_018_no_deep_imports` (SDKCORE-018). |
| SDKCORE-019 | Every exported function and type must cite its `SDKCORE` requirement ID in TSDoc. | A documentation check finds a requirement ID in the TSDoc of each export, and an export without one fails. | Planned unit test `test_sdkcore_019_tsdoc_requirement_id` (SDKCORE-019). |
| SDKCORE-020 | Every exported function must have at least one unit test. | The export inventory and the test inventory match, and an export without a mapped test fails. | Planned unit test `test_sdkcore_020_export_tests` (SDKCORE-020). |
| SDKCORE-021 | `any` in the public API is denied. | A type-level check finds no `any` in an exported signature or exported type, and a fixture export using `any` fails. | Planned unit test `test_sdkcore_021_no_any_public_api` (SDKCORE-021). |
| SDKCORE-022 | `@ts-ignore` and `@ts-expect-error` without an approved ADR are denied. | A source scan finds no suppression directive without a linked approved ADR, and a fixture suppression fails. | Planned unit test `test_sdkcore_022_no_ts_suppression` (SDKCORE-022). |

### Domain types

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| SDKCORE-023 | `sdk-core` must define branded domain types for address, chain ID, community ID, token amount, native amount, timestamp, duration, 32-byte hash, 65-byte signature, and rate. | Each listed type exists as an exported branded type, and an unbranded `string` or `bigint` of the same shape is not assignable. | Planned unit test `test_sdkcore_023_domain_type_set` (SDKCORE-023). |
| SDKCORE-024 | Every numeric domain value must use `bigint`: token amount, native amount, chain ID, timestamp, duration, and rate. | Each numeric domain type's content is `bigint`, and assigning a `number` is rejected. | Planned unit test `test_sdkcore_024_bigint_values` (SDKCORE-024). |
| SDKCORE-025 | `number` and floating point are denied for value-bearing fields, including decimals, percentages, and ratios. | A type-level check finds no `number` in a value-bearing exported field or parameter, and a `number` argument fails to type-check. | Planned unit test `test_sdkcore_025_no_number` (SDKCORE-025). |
| SDKCORE-026 | Parsers must be strict: they must accept only their documented canonical input, must not coerce, trim, round, or infer, and must return a typed failure for any other input. | For each domain type, a table of valid and invalid literals yields only the documented successes and typed failures, and no invalid literal is coerced. | Planned unit test `test_sdkcore_026_strict_parsing` (SDKCORE-026). |
| SDKCORE-027 | An address must use canonical lowercase `0x`-prefixed 40-hex-digit form, and a parser must reject uppercase digits, a missing prefix, a wrong length, and non-hex characters. | A lowercase 40-hex literal parses, and the uppercase, unprefixed, short, long, and non-hex variants each return the address input failure. | Planned unit test `test_sdkcore_027_address_canonical` (SDKCORE-027). |
| SDKCORE-028 | A 32-byte hash must use canonical lowercase `0x`-prefixed 64-hex-digit form with the same rejection rules as an address. | A lowercase 64-hex literal parses, and the uppercase, short, long, and non-hex variants fail. | Planned unit test `test_sdkcore_028_hash_canonical` (SDKCORE-028). |
| SDKCORE-029 | Chain ID must be a positive `bigint`; zero and negative values are denied. | A positive chain ID parses, and zero and a negative value return the chain-ID failure. | Planned unit test `test_sdkcore_029_chain_id` (SDKCORE-029). |
| SDKCORE-030 | `CommunityId` must be the 20-byte community address and must contain no chain ID; any operation that resolves a community must take the chain ID as a separate argument. | A `CommunityId` equals its address bytes and exposes no chain field, and a community resolution without a chain ID does not type-check. | Planned unit test `test_sdkcore_030_community_id` (SDKCORE-030). |
| SDKCORE-031 | `TokenAmount` and `NativeAmount` must be distinct types that are not assignable to each other. | Assigning a token amount where a native amount is required fails to type-check, and the reverse also fails. | Planned unit test `test_sdkcore_031_amount_distinction` (SDKCORE-031). |
| SDKCORE-032 | Timestamp and duration must be distinct `bigint` types; a timestamp is Unix seconds and a duration is a count of seconds. | Assigning a duration where a timestamp is required fails, and parsing preserves the integer value. | Planned unit test `test_sdkcore_032_timestamp_duration` (SDKCORE-032). |
| SDKCORE-033 | Rate must be a `bigint` in units of `1e-18` of the annual nominal rate; its integer representation follows SDKCORE-082, and `sdk-core` must not impose a protocol bound beyond that representation; whether a rate is allowed remains owned by C-01 and C-09. | A rate value round-trips as its integer; `0` and `2^256 - 1` parse; a negative value returns the input failure; no `sdk-core` verdict reproduces a C-01 or C-09 bound. | Planned unit test `test_sdkcore_033_rate` (SDKCORE-033). |
| SDKCORE-034 | A 65-byte signature must be exactly 65 bytes in `r`, then `s`, then `v` order without reinterpretation; signature validity remains owned by C-10. | A 65-byte literal parses to the same bytes, 64 and 66 bytes fail, and a high-`s` or non-27/28 `v` value is preserved without a `sdk-core` verdict. | Planned unit test `test_sdkcore_034_signature65` (SDKCORE-034). |
| SDKCORE-035 | Domain values must be constructible only through a parser or a validating constructor; a caller must not create an invalid value directly. | An unvalidated cast or object literal is rejected by the type system or the constructor, and every construction path validates its input. | Planned unit test `test_sdkcore_035_opaque_construction` (SDKCORE-035). |
| SDKCORE-036 | `sdk-core` must not convert implicitly between token amount, native amount, rate, base units, and display units; a conversion must be explicit and owned by a spec, with previews owned by C-14. | No exported function converts between the listed units, and a caller cannot obtain a converted value implicitly. | Planned unit test `test_sdkcore_036_no_implicit_conversion` (SDKCORE-036). |
| SDKCORE-037 | Domain values must be immutable: an exported function must not mutate an input or return a value that aliases mutable caller state. | Calling every exported function leaves its inputs unchanged, and returned values are new or frozen values. | Planned unit test `test_sdkcore_037_value_immutability` (SDKCORE-037). |

### Typed errors

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| SDKCORE-038 | A fallible exported function must return a discriminated `Result` with a success case and a failure case; an expected failure must not be thrown. | Each fallible export returns a success or failure discriminant, and a table of expected failures produces failure values with no thrown exception. | Planned unit test `test_sdkcore_038_result_contract` (SDKCORE-038). |
| SDKCORE-039 | Each ABI custom error must have a generated typed failure variant carrying its decoded fields with their generated types. | Decoding a fixture revert for each ABI error yields the matching variant with equal decoded fields. | Planned unit test `test_sdkcore_039_generated_error_variants` (SDKCORE-039). |
| SDKCORE-040 | A revert whose selector is outside a binding's error set must produce a distinct unknown-selector failure carrying the raw data and the selector. | Decoding `0xdeadbeef` followed by a 32-byte payload yields the unknown-selector failure with the same bytes and selector. | Planned unit test `test_sdkcore_040_unknown_selector` (SDKCORE-040). |
| SDKCORE-041 | Empty revert data must produce a distinct empty-revert failure. | Decoding `0x` yields the empty-revert failure and no decoded name. | Planned unit test `test_sdkcore_041_empty_revert` (SDKCORE-041). |
| SDKCORE-042 | The standard `Error(string)` revert must produce a distinct failure with the decoded string, matched by selector and not by message content. | Decoding selector `0x08c379a0` with an ABI-encoded string yields the error-string failure and the exact decoded text. | Planned unit test `test_sdkcore_042_error_string` (SDKCORE-042). |
| SDKCORE-043 | The standard `Panic(uint256)` revert must produce a distinct failure carrying the panic code as a `bigint`. | Decoding selector `0x4e487b71` with code `17` yields the panic failure with `17n`. | Planned unit test `test_sdkcore_043_panic` (SDKCORE-043). |
| SDKCORE-044 | Revert data that matches a known selector but cannot be decoded as its declared fields must produce a distinct decode-failure carrying the raw data and the selector. | A truncated `Error(string)` payload and a short custom-error payload each yield the decode-failure variant with the raw bytes preserved. | Planned unit test `test_sdkcore_044_decode_failure` (SDKCORE-044). |
| SDKCORE-045 | A failure derived from a contract revert must carry the raw revert data and a context value as defined by SDKCORE-089, which may be empty; a failure that does not originate from a revert must carry its documented payload and no revert bytes, as defined by SDKCORE-091. | Each revert-derived failure exposes the raw data and a context value, empty when no binding or function is supplied, and each non-revert failure exposes only its documented payload. | Planned unit test `test_sdkcore_045_error_context` (SDKCORE-045). |
| SDKCORE-046 | String matching on a revert message or error text is denied. | The source contains no comparison against a decoded message to classify a failure, and classification uses the selector and the variant. | Planned unit test `test_sdkcore_046_no_string_matching` (SDKCORE-046). |
| SDKCORE-047 | `sdk-core` must not define a new protocol error, rename an error, reorder denial precedence, or reinterpret a C-01–C-12 error; decoding must preserve the ABI name and field order. | The generated error inventory equals the contract error inventory, a decode preserves name and field order, and no `sdk-core`-specific protocol error exists. | Planned unit test `test_sdkcore_047_no_protocol_error_redefinition` (SDKCORE-047). |

### Deployment addresses

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| SDKCORE-048 | `sdk-core` must include a generated, committed deployment registry built from the C-33 deployment artifacts. | The registry is present in the package and derived from the fixture artifacts, and a fixture artifact set produces a matching registry entry. | Planned unit test `test_sdkcore_048_deployment_registry` (SDKCORE-048). |
| SDKCORE-049 | The deployment registry must be keyed by chain ID and release identity, and a lookup must require both. | A lookup with a chain ID and a release identity returns that deployment, and a lookup missing either does not type-check. | Planned unit test `test_sdkcore_049_registry_key` (SDKCORE-049). |
| SDKCORE-050 | A lookup for a chain ID or release identity that is not in the registry must return a distinct deployment-not-found failure and must not fall back to another entry. | An unknown chain and an unknown release identity each return deployment-not-found, and no other entry is returned. | Planned unit test `test_sdkcore_050_deployment_missing` (SDKCORE-050). |
| SDKCORE-051 | Hardcoded deployment addresses are denied in `sdk-core` outside local test fixtures. | A scan finds no deployment address literal outside a fixture directory, and the registry is the only runtime source. | Planned unit test `test_sdkcore_051_no_hardcoded_addresses` (SDKCORE-051). |
| SDKCORE-052 | `sdk-core` must expose a `Deployment` view containing the chain ID, release identity, factory address, genesis gas treasury address, and the ABI version. | A registry lookup returns a `Deployment` with every listed field populated from the artifact, and the package version is read from the package-level value of SDKCORE-062 rather than repeated as a deployment field. | Planned unit test `test_sdkcore_052_deployment_view` (SDKCORE-052). |
| SDKCORE-053 | `sdk-core` must expose a `CommunityDeployment` view containing the C-11 registry entry fields returned by FACTORY-037 (community address, config hash, creator, membership, treasury, governance, funding, name, and symbol) and the 0-based registry index reported by the FACTORY-035 event. | Every tuple field equals the C-11 registry entry for the fixture, the index equals the 0-based index in the `CommunityCreated` event, and no tuple field is omitted or added. | Planned unit test `test_sdkcore_053_community_deployment_view` (SDKCORE-053). |
| SDKCORE-054 | C-33 owns the deployment manifest schema, the addresses, and artifact versioning; `sdk-core` must consume them and must not define, derive, or validate a deployment address itself. | `sdk-core` contains no manifest schema, address derivation, or deployment procedure, and changing a fixture artifact changes only registry data. | Planned unit test `test_sdkcore_054_artifact_boundary` (SDKCORE-054). |
| SDKCORE-055 | `sdk-core` must not fetch, download, or parse a deployment artifact at runtime; the registry must be bundled data. | With network and filesystem stubbed to fail, a registry lookup still succeeds from bundled data. | Planned unit test `test_sdkcore_055_no_runtime_fetch` (SDKCORE-055). |
| SDKCORE-056 | Deployment and community views must treat module addresses as opaque addresses and must not infer a role, permission, or wiring beyond the labeled field. | A view exposes no derived role or permission member, and changing an address value changes only that field. | Planned unit test `test_sdkcore_056_opaque_module_addresses` (SDKCORE-056). |
| SDKCORE-057 | `sdk-core` must expose the set of supported chain ID and release identity pairs so a consumer can detect an unsupported deployment without guessing. | The supported set equals the registry keys, and a consumer can test membership for every registry entry. | Planned unit test `test_sdkcore_057_supported_deployments` (SDKCORE-057). |

### Versioning

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| SDKCORE-058 | The package version must use semantic versioning. | The package metadata version is a valid semantic version, and a non-semver version fails the check. | Planned unit test `test_sdkcore_058_semver` (SDKCORE-058). |
| SDKCORE-059 | A breaking ABI or public type change must require a major version, a spec update, and the updated consumers in the same change. | A fixture breaking change without a major bump and consumer update fails the change check, and the complete change passes. | Planned unit test `test_sdkcore_059_breaking_change` (SDKCORE-059). |
| SDKCORE-060 | Generated output must carry an ABI version and a release identity, and a consumer that combines bindings with a deployment entry whose ABI version differs must receive a distinct version-mismatch failure and no data; a different release identity is a missing entry, not a version mismatch. | Matching ABI versions return data, a fixture ABI mismatch returns version-mismatch with no deployment value, and a different release identity returns deployment-not-found. | Planned unit test `test_sdkcore_060_version_compatibility` (SDKCORE-060). |
| SDKCORE-061 | A version mismatch must fail closed: `sdk-core` must not degrade, partially decode, ignore an unknown field, or fall back to another release identity. | A mismatch produces only the version-mismatch failure, with no partial result, warning-only result, or fallback. | Planned unit test `test_sdkcore_061_fail_closed` (SDKCORE-061). |
| SDKCORE-062 | The public API must expose the package version, the ABI version, and the release identity of the bindings in use. | Each version value is readable from the public API and equals the generated metadata. | Planned unit test `test_sdkcore_062_version_metadata` (SDKCORE-062). |

### Boundaries

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| SDKCORE-063 | C-14 owns demurrage and supply math and previews; `sdk-core` must provide types and bindings only and must not compute a preview or a supply value. | No exported function computes rust, supply, or a preview, and a preview request resolves to C-14. | Planned boundary test `test_sdkcore_063_tokenomics_boundary` (SDKCORE-063). |
| SDKCORE-064 | C-15 owns proposal builders, validators, and canonical proposal encoding; `sdk-core` must not build, validate, or encode a proposal action. | No exported function constructs or validates a proposal payload. | Planned boundary test `test_sdkcore_064_proposals_boundary` (SDKCORE-064). |
| SDKCORE-065 | C-16 owns QR payload codecs, checksums, and strict QR parsing; `sdk-core` must not encode, decode, or validate a QR payload. | No exported function produces or consumes a QR payload. | Planned boundary test `test_sdkcore_065_qr_boundary` (SDKCORE-065). |
| SDKCORE-066 | C-17 owns event ingestion, reorg handling, and finality; `sdk-core` must not ingest logs, persist events, or track a block height. | No exported function accepts a log stream or returns ingestion state. | Planned boundary test `test_sdkcore_066_ingestion_boundary` (SDKCORE-066). |
| SDKCORE-067 | C-18 owns the read model and its entities; `sdk-core` must not define a read-model entity or query. | No exported type or function represents an indexed entity or query. | Planned boundary test `test_sdkcore_067_read_model_boundary` (SDKCORE-067). |
| SDKCORE-068 | C-19 owns the public API routes, pagination, and API error surface; `sdk-core` must not define a route, cursor, or API response envelope. | No exported type or function represents an HTTP or GraphQL route, cursor, or response envelope. | Planned boundary test `test_sdkcore_068_api_boundary` (SDKCORE-068). |
| SDKCORE-069 | C-20 owns sponsored submission, signed-intent validation, and relay idempotency; `sdk-core` must not validate or submit a signed intent. | No exported function authenticates a relayer, validates a signed intent, or submits a transaction. | Planned boundary test `test_sdkcore_069_relayer_boundary` (SDKCORE-069). |
| SDKCORE-070 | C-21 owns key custody, derivation, signing, and the chain client; `sdk-core` must not hold a key, derive a key, sign, or connect to a chain. | No exported function accepts a private key, returns a signature, or opens a connection. | Planned boundary test `test_sdkcore_070_wallet_core_boundary` (SDKCORE-070). |
| SDKCORE-071 | C-33 owns artifact production, deployment, and the manifest schema; `sdk-core` must only consume the artifacts as generated input. | The package contains no deploy script, manifest writer, or artifact producer. | Planned boundary test `test_sdkcore_071_artifact_consumption` (SDKCORE-071). |
| SDKCORE-072 | C-34 owns the CI gates; `sdk-core` must state the synchronization obligation and must not define or configure a gate. | The spec and the package define no CI workflow or gate configuration, and the obligation is testable by a local regeneration diff. | Planned boundary test `test_sdkcore_072_ci_boundary` (SDKCORE-072). |
| SDKCORE-073 | `sdk-core` must project C-01–C-12 into types, bindings, and failures only; it must not restate, relax, or change a protocol rule, bound, or precedence. | Every `sdk-core` behavior traces to a C-01–C-12 rule or an `SDKCORE` rule, and a fixture conflicting rule fails review. | Planned boundary test `test_sdkcore_073_projection_only` (SDKCORE-073). |
| SDKCORE-074 | `sdk-core` must not format, localize, or present a value; display formatting and unit presentation belong to consumers. | No exported function returns a formatted, localized, or display string for a value. | Planned boundary test `test_sdkcore_074_no_formatting` (SDKCORE-074). |

### Security

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| SDKCORE-075 | `sdk-core` must treat every external input as untrusted and must parse it strictly before use; malformed input, meaning input outside the declared canonical form, must return a typed failure. | Fuzz and malformed-input tables produce only typed failures, with no crash, coercion, or partial value. | Planned unit test `test_sdkcore_075_untrusted_input` (SDKCORE-075). |
| SDKCORE-076 | `sdk-core` must not contain a secret, private key, mnemonic, API key, or production data in source, generated output, tests, or fixtures. | A secret scan finds no secret, and a planted fixture secret fails the scan. | Planned security test `test_sdkcore_076_no_secrets` (SDKCORE-076). |
| SDKCORE-077 | `sdk-core` must not log addresses, aliases, proposal content, payloads, or signatures, and must not log by default. | With logging captured, no exported function emits a log, and the package has no logging dependency. | Planned unit test `test_sdkcore_077_no_logging` (SDKCORE-077). |
| SDKCORE-078 | `sdk-core` must not emit telemetry or analytics. | No exported function sends an event, and the package has no telemetry dependency. | Planned unit test `test_sdkcore_078_no_telemetry` (SDKCORE-078). |
| SDKCORE-079 | `sdk-core` must not use `eval`, the `Function` constructor, dynamic code execution, or unsanitized HTML. | A source scan finds no dynamic execution primitive. | Planned unit test `test_sdkcore_079_no_dynamic_execution` (SDKCORE-079). |

### Events

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| SDKCORE-080 | `sdk-core` must emit no on-chain event and must define no new event; generated event types are projections of contract events only. | The event inventory equals the contract event inventory, and no `sdk-core`-only event exists. | Planned unit test `test_sdkcore_080_event_projection` (SDKCORE-080). |

### Confirmed review clarifications

These requirements make the input form, numeric representation, revert decoding, failure context, and lookup precedence explicit. They refine the representation boundary and the failure surface; they change no protocol rule and preserve the meaning of every earlier requirement, which is read together with this table.

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| SDKCORE-081 | A hex-domain input must be accepted only in its declared input forms: an address and a 32-byte hash accept only a canonical lowercase `0x`-prefixed hex string, and a 65-byte signature accepts exactly two input forms, a sequence of exactly 65 octets, where each octet is an integer from `0` to `255`, or a canonical lowercase `0x`-prefixed 130-hex-digit string, which must produce the same canonical 65-byte value; an empty `0x` is denied for every hex-domain type. | Address and hash accept only the lowercase hex-string form; both signature forms yield identical bytes; `0x` is denied for all three; a bytes input to an address or hash fails; a signature sequence with fewer or more than 65 elements, or with an element outside `0` to `255`, fails. | Planned unit test `test_sdkcore_081_input_forms` (SDKCORE-081). |
| SDKCORE-082 | A numeric domain value must be in the inclusive representation domain `0` to `2^256 - 1`; the chain ID must additionally be positive; a negative value is an input failure for every numeric domain; zero is a valid representation for amount, timestamp, duration, and rate, and any stricter rule is owned by the consuming spec. | `0` parses for amount, timestamp, duration, and rate; `2^256 - 1` parses; `2^256` and `-1` each return the input failure; chain ID `0` fails. | Planned unit test `test_sdkcore_082_numeric_domain` (SDKCORE-082). |
| SDKCORE-083 | Revert decoding must be exact: trailing bytes after a complete decode, a `Panic(uint256)` payload that is not exactly 32 bytes, an `Error(string)` payload with a malformed offset or length or invalid UTF-8, and a custom-error payload with trailing bytes must each produce a decode failure with the raw data; a valid empty string decodes to empty text, a valid long string decodes completely, and a `Panic(uint256)` code of `0` or `2^256 - 1` decodes completely, and none of these is a decode failure. | Each malformed fixture yields the decode failure with the raw bytes, and no partial decoded value is returned; the empty string yields empty text, a long valid string yields its full text, and panic codes `0` and `2^256 - 1` decode to their values. | Planned unit test `test_sdkcore_083_strict_revert_decoding` (SDKCORE-083). |
| SDKCORE-084 | A community lookup for a `CommunityId` absent from the registry for a valid chain ID and release identity must return a distinct community-not-found failure and must not return a zeroed view or another community. | A present community returns its view, and an absent community returns community-not-found with the requested chain ID, release identity, and community ID. | Planned unit test `test_sdkcore_084_community_missing` (SDKCORE-084). |
| SDKCORE-085 | The release identity must be an opaque, non-empty C-33 string compared exactly; empty or whitespace-only input is an input failure, and no trimming, case folding, or normalization is allowed; any non-ASCII character is part of the opaque label and is accepted when C-33 publishes it. | `1.0.0` matches the entry; `1.0.0 `, `1.0.0` with a trailing newline, `v1.0.0`, and the empty string each return the release input failure; a published non-ASCII label matches only an exact, identical string. | Planned unit test `test_sdkcore_085_release_identity` (SDKCORE-085). |
| SDKCORE-086 | The ABI/deployment compatibility check must occur at the deployment and community lookup that binds a registry entry to the generated bindings; the registry entry must record the ABI version used to generate it, and a difference from the package ABI version must return version-mismatch and no view. | A matching entry returns the view, a fixture mismatch at lookup returns version-mismatch with no view, and no other operation returns version-mismatch. | Planned unit test `test_sdkcore_086_compatibility_point` (SDKCORE-086). |
| SDKCORE-087 | The `Result` contract covers every documented failure discriminant; a caller type error must be a compile-time error, and a violated internal invariant must not be converted into a documented domain failure. | Each documented failure is returned, a fixture invariant violation is not reported as a domain failure, and a `number` argument does not type-check. | Planned unit test `test_sdkcore_087_failure_scope` (SDKCORE-087). |
| SDKCORE-088 | A numeric domain parser must accept exactly two input forms: a `bigint` and a canonical unsigned decimal string with no sign, no leading zero unless the value is exactly `0`, no separator, no whitespace, no exponent, no hex prefix, and no fractional part. | `0n` and `"0"` parse; `+1`, `-0`, `01`, `1e18`, `0x10`, `1.0`, a value with a surrounding space, and the empty string each return the input failure; the canonical string of zero is `0`. | Planned unit test `test_sdkcore_088_numeric_input_forms` (SDKCORE-088). |
| SDKCORE-089 | A revert-derived failure must carry a context value that is empty when the decode has no binding and no supplied function, contains the binding's contract identifier whenever a decode is performed against that binding, and contains the caller-supplied called function whenever the caller supplies it; the function identifier must never be inferred. | Decoding without a binding yields an empty context, decoding against a binding yields the contract identifier, decoding with a supplied function yields that exact identifier, and no failure invents a context value. | Planned unit test `test_sdkcore_089_failure_context` (SDKCORE-089). |
| SDKCORE-090 | A deployment lookup must evaluate input validation, deployment entry presence, and ABI/deployment compatibility, in that order, and must not evaluate a community; a community lookup must evaluate the same three steps and then community presence last. The first failing step determines the failure, so a version mismatch takes precedence over an absent community, a missing entry returns deployment-not-found with no version or community check, and an invalid input returns the domain-specific input failure before any lookup. | A valid deployment entry returns its view without a community step; a valid entry with a present community returns a community view; a valid entry with a version mismatch and an absent community returns version mismatch; a valid entry with a matching version and an absent community returns community not found; a missing entry returns deployment not found; an empty release identity returns the release input failure. | Planned unit test `test_sdkcore_090_lookup_precedence` (SDKCORE-090). |
| SDKCORE-091 | The failure payload table in [Errors and events](#errors-and-events) is the single definition of every payload; each failure discriminant must carry exactly the payload that table defines for it and no other, a non-revert failure must carry no revert bytes or context, and a revert-derived failure must add the context value of SDKCORE-089. | Each discriminant's payload equals its table row, no non-revert failure carries revert bytes or context, and each revert-derived failure carries a context value, empty when no binding or function is supplied. | Planned unit test `test_sdkcore_091_failure_payload` (SDKCORE-091). |
| SDKCORE-092 | The ABI version must be a non-empty opaque string declared by both the generated binding metadata and the registry entry, compared exactly, with no trimming, case folding, or normalization; it is distinct from the release identity and follows the same input rules as SDKCORE-085; an empty or whitespace-only ABI version in either source is invalid and must fail generation, must never be returned as a lookup result, and is handled at lookup by SDKCORE-095. | A matching ABI version compares equal, a case or whitespace variant fails, and a fixture with an empty ABI version in binding metadata or in a registry entry fails generation. | Planned unit test `test_sdkcore_092_abi_version_form` (SDKCORE-092). |
| SDKCORE-093 | A version-mismatch failure must carry the expected ABI version, the actual ABI version, and the release identity of the entry; the expected ABI version is the one declared by the bindings in use, the actual ABI version is the one recorded in the deployment entry, and all three values are always present; a different release identity is not a version-mismatch case and must produce deployment-not-found under SDKCORE-050. | A lookup with bindings of ABI version `1.0.0` against an entry of ABI version `2.0.0` carries expected `1.0.0`, actual `2.0.0`, and the entry release identity; a lookup for a different release identity returns deployment-not-found. | Planned unit test `test_sdkcore_093_mismatch_payload` (SDKCORE-093). |
| SDKCORE-094 | A revert that decodes as a generated ABI custom error must resolve to exactly one contract-error failure carrying the error name, its decoded fields in declared order, the raw data, and the context defined by SDKCORE-089; it must not also be reported as an unknown selector or a decode failure. | A fixture custom-error revert yields the contract-error failure with the expected name and fields, a decode without a binding carries an empty context, and the same input yields no second discriminant. | Planned unit test `test_sdkcore_094_contract_error_discriminant` (SDKCORE-094). |
| SDKCORE-095 | If a registry entry with an empty or whitespace-only ABI version, or an invalid release identity, is observed at lookup, the lookup must return input rejection for that entry and no view, and must not compare versions or return a partial view. | A fixture invalid entry yields input rejection and no view, and no version-mismatch result is produced. | Planned unit test `test_sdkcore_095_invalid_entry_guard` (SDKCORE-095). |
| SDKCORE-096 | An invalid registry entry must be rejected as input rejection in the deployment-entry domain, with a reason code that names the defect; when an entry has more than one defect, the release identity defect is reported before the ABI version defect; the guard applies to the stored entry after the caller argument validation of SDKCORE-090 and before compatibility. | An entry with an invalid release identity and an invalid ABI version yields input rejection for the deployment-entry domain with the release identity reason, and after correcting the release identity it yields the ABI version reason; a caller with an invalid release argument still yields the release identity input failure of SDKCORE-090. | Planned unit test `test_sdkcore_096_invalid_entry_precedence` (SDKCORE-096). |

### Intent consumer binding

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| SDKCORE-097 | `sdk-core` must export a generated binding for the per-community intent consumer defined by [`C-11x-factory-relay-intent-consumer/spec.md`](../C-11x-factory-relay-intent-consumer/spec.md) (FACTORY-093–FACTORY-112), including its functions, events, and errors, and for the factory `intentConsumerOf` read. The consumer is part of the protocol artifact set. The binding must follow the same generation, header, golden, public-export, and no-hand-written rules as SDKCORE-001–SDKCORE-010. C-20 and the relayer must use the generated binding and must not hand-write it. | The generated index lists the consumer binding; its function, event, and error counts match the consumer ABI; the factory binding includes `intentConsumerOf`; golden regeneration passes; no hand-written consumer binding exists; no `IntentConsumerCreated` event exists. | Planned unit and golden test `test_sdkcore_097_intent_consumer_binding` (SDKCORE-097). |

## Errors and events

`sdk-core` returns failures; it does not raise protocol errors and does not emit events. Contract reverts remain the errors of C-01–C-12 and are only decoded here. The failure discriminants below are the SDK boundary surface; they are not protocol errors.

| Failure discriminant | Produced when | Carries |
|---|---|---|
| Input rejection | A parser or validating constructor receives input outside the canonical form for its domain. | The rejected domain and a reason code. The rejected raw value is not echoed into a log. |
| Contract error | A revert decodes as a generated ABI custom error. | The error name, its decoded fields in declared order, the raw data, and the context of SDKCORE-089. |
| Unknown selector | A revert selector is not in the binding's error set. | The 4-byte selector, the raw revert data, and the context of SDKCORE-089. |
| Empty revert | The revert data is empty. | Empty raw data and the context of SDKCORE-089. |
| `Error(string)` | The selector is `0x08c379a0` and the payload decodes as a string. | The decoded text, the raw data, and the context of SDKCORE-089. |
| `Panic(uint256)` | The selector is `0x4e487b71` and the payload decodes as a code. | The panic code as a `bigint`, the raw data, and the context of SDKCORE-089. |
| Decode failure | A known selector's payload does not decode as its declared fields. | The selector, the raw data, and the context of SDKCORE-089. |
| Deployment not found | No registry entry exists for the requested chain ID and release identity. | The requested chain ID and release identity. |
| Community not found | No registry entry exists for the requested community ID in the registry for a valid chain ID and release identity. | The requested chain ID, release identity, and community ID. |
| Version mismatch | The binding ABI version and the deployment entry ABI version differ. | The expected ABI version, the actual ABI version, and the release identity of the entry, as defined by SDKCORE-093. |

Decoding a generated contract error preserves its ABI name, its declared field order, and its decoded field types. Decoding is exact: a revert either decodes completely or yields the decode failure with its raw data, and trailing or malformed bytes are never partially returned. Lookup failures follow SDKCORE-090, and each failure carries exactly the payload enumerated by SDKCORE-091. This spec adds no protocol error, no event, and no on-chain behavior. C-01–C-12 own every error name, every precedence rule, and every event field; C-13 only projects them.

## Invariants

1. **Artifact equality.** The committed generated output equals the output regenerated from the artifacts. See SDKCORE-004, SDKCORE-008, and SDKCORE-009.
2. **No manual or hand-written bindings.** A binding exists only as generated output. See SDKCORE-007 and SDKCORE-010.
3. **Purity.** No exported behavior opens a connection, touches a file, uses a clock or entropy, keeps state, or produces a side effect. See SDKCORE-011 through SDKCORE-016.
4. **One public surface.** Every public API is reachable from the package entry point only. See SDKCORE-017 and SDKCORE-018.
5. **Unit safety.** Value-bearing data uses `bigint`, token and native amounts are distinct, and no `number` enters a value-bearing field. See SDKCORE-024, SDKCORE-025, and SDKCORE-031.
6. **Community identity.** `CommunityId` is the community address, and the chain ID is always a separate input. See SDKCORE-029 and SDKCORE-030.
7. **Exhaustive typed failure.** Every revert resolves to exactly one failure discriminant, including a generated contract error, and no expected failure is thrown. See SDKCORE-038 through SDKCORE-045 and SDKCORE-094.
8. **No string matching.** Failure classification never depends on message text. See SDKCORE-046.
9. **Registry is a derived cache.** The deployment registry comes from C-33 artifacts and is never a source of truth. See SDKCORE-048, SDKCORE-051, SDKCORE-054, and SDKCORE-055.
10. **Fail-closed versioning.** A version mismatch returns an error and no data. See SDKCORE-060 and SDKCORE-061.
11. **No protocol logic.** `sdk-core` contains no protocol rule, math, builder, codec, read model, route, submission, key, or UI. See SDKCORE-063 through SDKCORE-074.
12. **No secrets and no disclosure.** The package contains no secret and logs nothing. See SDKCORE-076 through SDKCORE-078.
13. **No new events.** Event types are projections, and the package emits nothing. See SDKCORE-080.
14. **Numeric representation.** Every numeric domain value is an integer within the ABI width and is never negative; zero is a representation, not a protocol verdict. See SDKCORE-082.
15. **Exact decoding.** A revert either decodes completely or returns the decode failure with raw data. See SDKCORE-083.
16. **No empty identity.** A missing deployment or community is a typed failure, never a zeroed view. See SDKCORE-050 and SDKCORE-084.
17. **One lookup order.** Validation, then deployment presence, then compatibility, and, only for a community lookup, community presence; the first failure wins. See SDKCORE-090.
18. **Failure payload exactness.** Every failure carries exactly its table payload, and only a revert-derived failure carries revert bytes. See SDKCORE-091.
19. **Context presence.** Every revert-derived failure carries a context value, empty when no binding or function is supplied. See SDKCORE-089 and SDKCORE-091.
20. **Entry validity before compatibility.** A stored entry that fails its own validity check is rejected before any version comparison. See SDKCORE-095 and SDKCORE-096.

## Deterministic examples

All examples use local fixtures. No example contacts a network, reads a file, or reads a clock.

### Example 1: Address canonical form

Input `0x00000000000000000000000000000000000000ab` parses to an address with the same 20 bytes.
Inputs `0x00000000000000000000000000000000000000AB`, `00000000000000000000000000000000000000ab`, `0xab`, `0x00000000000000000000000000000000000000000`, and `0x00000000000000000000000000000000000000ag` each return the address input failure. See SDKCORE-027.

### Example 2: Token and native amounts

Input `"1000000000000000000"` to the token-amount parser returns token amount `1000000000000000000n`, which is one whole token at 18 decimals.
The same literal to the native-amount parser returns native amount `1000000000000000000n`.
A `number` argument such as `1` at either parser's value-bearing parameter does not type-check.
Passing the token amount to a native-amount parameter does not type-check. See SDKCORE-024, SDKCORE-025, and SDKCORE-031.

### Example 3: Community ID

Input: chain ID `8453n` and community address `0x00000000000000000000000000000000000000cd`.
The community-ID parser returns a `CommunityId` with the same 20 bytes and no chain field.
A community lookup is called as `(8453n, communityId)`; calling it with only `communityId` does not type-check. See SDKCORE-030.

### Example 4: Custom error decode

Fixture ABI error: `ExampleError(uint256 code,address account)`.
Input: the error selector concatenated with ABI-encoded `7` and `0x00000000000000000000000000000000000000ab`.
Result: failure `ExampleError`, with `code = 7n`, `account = 0x00000000000000000000000000000000000000ab`, and the input bytes as raw data. See SDKCORE-039.

### Example 5: Unknown selector

Input: `0xdeadbeef` followed by 32 zero bytes.
Result: unknown-selector failure with selector `0xdeadbeef` and the input bytes as raw data. No name is reported. See SDKCORE-040.

### Example 6: Empty revert

Input: `0x`.
Result: empty-revert failure with empty raw data. See SDKCORE-041.

### Example 7: `Error(string)`

Input: selector `0x08c379a0` followed by the ABI encoding of the string `denied`.
Result: error-string failure with text `denied` and the input bytes as raw data. The classification uses the selector, not the text. See SDKCORE-042.

### Example 8: `Panic(uint256)`

Input: selector `0x4e487b71` followed by the 32-byte encoding of `17`.
Result: panic failure with `17n` and the input bytes as raw data. See SDKCORE-043.

### Example 9: Decode failure

Input: selector `0x08c379a0` followed by the single byte `0x00`.
Result: decode-failure with selector `0x08c379a0` and the input bytes as raw data. No text is reported. See SDKCORE-044.

### Example 10: Deployment lookup

Fixture registry entry: chain ID `31337n`, release identity `1.0.0`, factory `0x00000000000000000000000000000000000000f1`, genesis gas treasury `0x00000000000000000000000000000000000000f2`, ABI version `1.0.0`.
Result of `(31337n, "1.0.0")`: a `Deployment` with the chain ID, release identity, factory, genesis gas treasury, and ABI version. The package version is read from the package-level value, not from this view.
Result of a community lookup for `0x00000000000000000000000000000000000000cd`: a `CommunityDeployment` with every FACTORY-037 entry field (community, config hash, creator, membership, treasury, governance, funding, name, symbol) and the 0-based index reported by `CommunityCreated`. A community lookup for `0x00000000000000000000000000000000000000ce` within the same entry returns community-not-found carrying the chain ID, the release identity, and `0x00000000000000000000000000000000000000ce`; no zeroed view is returned. See SDKCORE-052, SDKCORE-053, and SDKCORE-084.

### Example 11: Missing deployment

Input: `(1n, "1.0.0")` against the registry of Example 10.
Result: deployment-not-found failure carrying `1n` and `1.0.0`. No entry from another chain is returned. See SDKCORE-050.

### Example 12: Version mismatch

Input: bindings with ABI version `2.0.0` used against a deployment entry with release identity `1.0.0` and ABI version `1.0.0`.
Result: version-mismatch failure carrying expected ABI version `2.0.0`, actual ABI version `1.0.0`, and release identity `1.0.0`. No deployment value is returned. The check occurs at the deployment lookup. See SDKCORE-060, SDKCORE-061, SDKCORE-086, and SDKCORE-093.

### Example 13: Deterministic regeneration

Running generation twice from the same artifact set produces byte-identical files, and the first line of each file is `AUTO-GENERATED — DO NOT EDIT`.
Changing one character in a generated file makes the golden comparison fail with a diff at that character. See SDKCORE-004, SDKCORE-005, SDKCORE-007, and SDKCORE-008.

### Example 14: No network, file, clock, or entropy

Input: the decode of Example 5, with network, filesystem, clock, and entropy sources replaced by stubs that throw.
Result: the same unknown-selector failure, with no stub invoked. See SDKCORE-011, SDKCORE-012, and SDKCORE-015.

### Example 15: Public surface

Importing from the package entry point succeeds.
Importing from an internal generated path, for example `<package>/src/generated/...`, fails resolution through the package export map.
A `number` passed to a value-bearing parameter fails to type-check. See SDKCORE-018, SDKCORE-021, and SDKCORE-025.

### Example 16: Numeric representation domain

The token-amount parser returns `0n` for input `0` and `115792089237316195423570985008687907853269984665640564039457584007913129639935n` for that value, which is `2^256 - 1`.
Inputs `115792089237316195423570985008687907853269984665640564039457584007913129639936`, which is `2^256`, and `-1` each return the input failure.
The timestamp parser returns `0n` for `0` and the input failure for `-1`. The duration parser behaves the same way.
The rate parser returns `0n` for `0` and the input failure for `-1`. C-01 owns the rule that a zero rate disables rust.
The chain-ID parser returns the input failure for `0` and for `115792089237316195423570985008687907853269984665640564039457584007913129639936`, and parses `1`. See SDKCORE-082 and SDKCORE-033.

### Example 17: Signature representation

Input bytes: 32 zero bytes, then 32 zero bytes, then the single byte `0x00`, for 65 bytes in total. The signature parser returns the same 65 bytes and preserves `v` as `0x00`.
The same value written as `0x` followed by 130 zero hex digits parses to the same bytes.
A 64-byte value, a 66-byte value, and `0x` each return the input failure.
A 65-byte value with `v = 0x23` and a high `s` parses without a `sdk-core` verdict; C-10 owns signature validity. See SDKCORE-034, SDKCORE-081, and SDKCORE-047.

### Example 18: Strict revert decoding

Input: selector `0x4e487b71` followed by 31 bytes. Result: decode failure with the raw data.
Input: selector `0x08c379a0` with a complete ABI string followed by one extra byte. Result: decode failure with the raw data.
Input: selector `0x08c379a0` with an offset that points outside the payload. Result: decode failure with the raw data.
Input: selector `0x08c379a0` with a string whose bytes are the single byte `0xff`, which is invalid UTF-8. Result: decode failure with the raw data.
No partial string or partial code is returned in any case.
Input: selector `0x08c379a0` with a valid ABI encoding of the empty string. Result: error-string failure with empty text, not a decode failure.
Input: selector `0x08c379a0` with a valid ABI encoding of a 1024-byte string. Result: error-string failure with the full 1024-byte text. See SDKCORE-083.

### Example 19: Release identity

The registry contains release identity `1.0.0`.
The lookup with `1.0.0` returns the entry.
The lookups with `1.0.0 ` (trailing space), `1.0.0` followed by a newline, `v1.0.0`, and the empty string each return the release input failure, and no lookup is performed. See SDKCORE-085.

### Example 20: Numeric input forms

Input `1000n` returns `1000n`. Input `"1000"` returns `1000n`, and its canonical string is `1000`.
Input `"0"` returns `0n`, and its canonical string is `0`.
Inputs `"+1"`, `"-0"`, `"01"`, `"1e18"`, `"0x10"`, `"1.0"`, `" 1"`, and `""` each return the input failure, and a `number` argument does not type-check. See SDKCORE-088 and SDKCORE-025.

### Example 21: Lookup precedence

Fixture A: entry `(31337n, "1.0.0")` with ABI version `1.0.0`, community `0x00000000000000000000000000000000000000cd` present and `0x00000000000000000000000000000000000000ce` absent.
Lookup `(31337n, "1.0.0", 0x00000000000000000000000000000000000000cd)` returns the community view, and lookup `(31337n, "1.0.0", 0x00000000000000000000000000000000000000ce)` returns community not found.
Fixture B: the same entry with ABI version `2.0.0` against bindings of ABI version `1.0.0`.
Lookup `(31337n, "1.0.0", 0x00000000000000000000000000000000000000ce)` returns version mismatch, not community not found.
Lookup `(1n, "1.0.0")` returns deployment not found. Lookup `(31337n, "")` returns the release input failure and performs no lookup. See SDKCORE-090.

### Example 22: Signature octet domain

A sequence of 65 elements, each an integer from `0` to `255`, parses to a signature of 65 bytes.
A sequence of 65 elements containing `256` returns the input failure, and so does a sequence of 64 or 66 elements.
The canonical form and the 130-hex-digit input form produce the same 65 bytes. See SDKCORE-081.

### Example 23: Deployment-only lookup and mismatch payload

Fixture A: entry `(31337n, "1.0.0")` with ABI version `1.0.0`, used with bindings of ABI version `1.0.0`.
The deployment lookup returns the `Deployment` view and performs no community step.
Fixture B: the same entry with ABI version `2.0.0`, used with bindings of ABI version `1.0.0`.
The deployment lookup returns version mismatch carrying expected ABI version `1.0.0`, actual ABI version `2.0.0`, and release identity `1.0.0`; no view is returned.
A deployment lookup for `(31337n, "1.0.1")` against the same registry returns deployment not found, not version mismatch. See SDKCORE-060, SDKCORE-090, and SDKCORE-093.

### Example 24: Contract error and context

Fixture ABI error: `ExampleError(uint256 code,address account)`.
Input: the error selector concatenated with ABI-encoded `7` and `0x00000000000000000000000000000000000000ab`, decoded without a binding.
Result: contract-error failure with name `ExampleError`, `code = 7n`, `account = 0x00000000000000000000000000000000000000ab`, the raw data, and no contract or function identifier.
The same input decoded against the token binding carries the token contract identifier. The input yields no unknown-selector or decode-failure result. See SDKCORE-039, SDKCORE-089, and SDKCORE-094.

### Example 25: Panic code extremes

Input: selector `0x4e487b71` followed by the 32-byte encoding of `0`. Result: panic failure with `0n`.
Input: selector `0x4e487b71` followed by the 32-byte encoding of `115792089237316195423570985008687907853269984665640564039457584007913129639935`, which is `2^256 - 1`. Result: panic failure with that value.
Neither input is a decode failure. See SDKCORE-043 and SDKCORE-083.

### Example 26: Invalid ABI version and Unicode release identity

A registry entry whose ABI version is the empty string or a single space is invalid; generation fails and no lookup result is produced.
A registry entry with release identity `versión-1` and ABI version `2.0.0`, used with bindings of ABI version `1.0.0`, returns version mismatch carrying expected ABI version `1.0.0`, actual ABI version `2.0.0`, and release identity `versión-1`. See SDKCORE-092 and SDKCORE-093.

### Example 27: Empty context without a binding

Inputs: the unknown-selector fixture of Example 5, the empty revert of Example 6, the `Error(string)` of Example 7, the `Panic(uint256)` of Example 8, and the decode failure of Example 9, each decoded without a binding and without a supplied function.
Result: each failure carries an empty context value with no contract and no function identifier, and keeps its own payload. See SDKCORE-089 and SDKCORE-091.

### Example 28: Invalid entry guard

A registry entry whose ABI version is a single space, observed at lookup without passing through generation.
Result: input rejection for the deployment entry and no view; no version comparison and no version-mismatch result.
A registry entry with an empty release identity behaves the same way. See SDKCORE-092 and SDKCORE-095.

### Example 29: Invalid entry with multiple defects

A registry entry whose release identity is the empty string and whose ABI version is a single space, observed at lookup.
Result: input rejection in the deployment-entry domain with the release identity reason; no view and no version comparison.
After the fixture release identity is corrected to `1.0.0` and the ABI version is still a single space, the same lookup yields input rejection in the deployment-entry domain with the ABI version reason.
A caller that passes an empty release identity argument still receives the release identity input failure of SDKCORE-090, before any entry is examined. See SDKCORE-090, SDKCORE-095, and SDKCORE-096.

## Open decisions

No open decision blocks this spec. The reviews of 2026-12-08 are resolved by SDKCORE-081–SDKCORE-096, and the spec is accepted.

Implementation choices that this spec does not decide, and that do not change protocol behavior, remain with the workspace instructions and [`docs/architecture/decisions.md`](../../architecture/decisions.md): the generation tool and command, the Node runtime target, the module format, the package manager, the concrete package name, and the concrete byte-sequence type used by the public API.

Two accepted-neighbour items stay owned elsewhere and are consumed here: C-33 owns the deployment manifest schema, the addresses, and artifact versioning, and its spec is not yet written; C-34 owns the CI gate that enforces regeneration equality, and its spec is not yet written. Neither gap changes a `SDKCORE` requirement, and neither may be resolved inside this spec.

The public representation of a community in URLs and API responses remains owned by C-18 and C-19; this spec fixes `CommunityId` as the community address and leaves transport encoding to them.

## Test map

All tests are planned; no SDK package exists yet. Unit and golden tests make no live network call and use local fixtures only.

| Suite | Requirements |
|---|---|
| Binding coverage and surface | SDKCORE-001, SDKCORE-002, SDKCORE-097 |
| Dependency and source-of-truth checks | SDKCORE-003, SDKCORE-010 |
| Determinism, header, commit, edit denial, golden, regeneration | SDKCORE-004, SDKCORE-005, SDKCORE-006, SDKCORE-007, SDKCORE-008, SDKCORE-009 |
| Purity | SDKCORE-011, SDKCORE-012, SDKCORE-013, SDKCORE-014, SDKCORE-015, SDKCORE-016 |
| Public API | SDKCORE-017, SDKCORE-018, SDKCORE-019, SDKCORE-020, SDKCORE-021, SDKCORE-022 |
| Domain types | SDKCORE-023, SDKCORE-024, SDKCORE-025, SDKCORE-026, SDKCORE-027, SDKCORE-028, SDKCORE-029, SDKCORE-030, SDKCORE-031, SDKCORE-032, SDKCORE-033, SDKCORE-034, SDKCORE-035, SDKCORE-036, SDKCORE-037 |
| Typed errors | SDKCORE-038, SDKCORE-039, SDKCORE-040, SDKCORE-041, SDKCORE-042, SDKCORE-043, SDKCORE-044, SDKCORE-045, SDKCORE-046, SDKCORE-047 |
| Deployment registry and views | SDKCORE-048, SDKCORE-049, SDKCORE-050, SDKCORE-051, SDKCORE-052, SDKCORE-053, SDKCORE-054, SDKCORE-055, SDKCORE-056, SDKCORE-057 |
| Versioning | SDKCORE-058, SDKCORE-059, SDKCORE-060, SDKCORE-061, SDKCORE-062 |
| Boundaries | SDKCORE-063, SDKCORE-064, SDKCORE-065, SDKCORE-066, SDKCORE-067, SDKCORE-068, SDKCORE-069, SDKCORE-070, SDKCORE-071, SDKCORE-072, SDKCORE-073, SDKCORE-074 |
| Security | SDKCORE-075, SDKCORE-076, SDKCORE-077, SDKCORE-078, SDKCORE-079 |
| Events | SDKCORE-080 |
| Review clarifications | SDKCORE-081, SDKCORE-082, SDKCORE-083, SDKCORE-084, SDKCORE-085, SDKCORE-086, SDKCORE-087 |
| Review clarifications, second pass | SDKCORE-088, SDKCORE-089, SDKCORE-090 |
| Review clarifications, third pass | SDKCORE-091, SDKCORE-092, SDKCORE-093, SDKCORE-094 |
| Review clarifications, fourth pass | SDKCORE-095, SDKCORE-096 |

## References

- [Spec conventions](../README.md)
- [Capability map](../capability-map.md) (C-13)
- [Glossary](../../glossary.md)
- [Clarification log](../../clarification-log.md) (Q-128–Q-131)
- [SDK core constitution](../../../packages/sdk-core/constitution.md)
- [Packages instructions](../../../packages/AGENTS.md)
- [Contracts instructions](../../../contracts/AGENTS.md)
- [Shared contracts constitution](../../../contracts/shared/constitution.md)
- [Client architecture](../../architecture/clients.md) (§8.3)
- [Deployment and runtime](../../architecture/deployment.md)
- [Containers](../../architecture/containers.md)
- [Architecture decisions](../../architecture/decisions.md)
- [Token rust: C-01](../C-01-token-rust/spec.md)
- [Token ERC-20: C-02](../C-02-token-erc20/spec.md)
- [Token supply: C-03](../C-03-token-supply/spec.md)
- [Membership registry: C-04](../C-04-membership-registry/spec.md)
- [Membership supply changes: C-05](../C-05-membership-supply-changes/spec.md)
- [Treasury: C-06](../C-06-treasury-custody-and-spending/spec.md)
- [Funding: C-07](../C-07-funding-sponsorship/spec.md)
- [Governance proposals: C-08](../C-08-governance-proposals/spec.md)
- [Governance actions: C-09](../C-09-governance-actions/spec.md)
- [Shared signed payloads: C-10](../C-10-shared-signed-payloads/spec.md)
- [Factory community creation: C-11](../C-11-factory-community-creation/spec.md)
- [Factory genesis gas: C-12](../C-12-factory-genesis-gas/spec.md)
- [Intent consumer for sponsored submission](../C-11x-factory-relay-intent-consumer/spec.md)
- [Relayer sponsored submission: C-20](../C-20-relayer-sponsored-submission/spec.md)
