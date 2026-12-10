# Proposal builders, validators, and canonical action payloads

**Status:** accepted
**Area:** SDKPROP
**Requirement IDs:** SDKPROP-001–SDKPROP-076
**Last updated:** 2026-12-08

## Context

`packages/sdk-proposals/` is the shared, stateless TypeScript layer that the wallet, the dashboard, and the cross-stack tests use to construct and preflight the five allowed proposal actions. It turns caller-supplied action fields into a typed action, validates the static payload conditions that C-09 owns, computes the advisory snapshot arithmetic that C-08 fixes at creation, encodes the canonical action payload, and returns a structured preview.

C-08 owns the proposal lifecycle: creation, the on-chain member snapshot, the proposal limit, the cooldown, voting, tally, approval, execution, idempotency, and retry. C-09 owns the five allowed action types, their exact payloads, their effects, the configuration parameter table, the static payload validation, and the payload errors. C-04, C-05, C-06, C-07, and C-01 own the state-dependent conditions and effects that execute after a proposal passes. C-13 owns generated bindings, domain types, `Result`, typed errors, and the outer creation call. C-14 owns rust and supply math.

This spec defines only the SDK projection: what the builders accept, what the validators check, what the encoder produces, what the preview contains, how failures are typed, and where the package boundary ends. It defines no protocol behavior and no on-chain effect. A successful builder or validator result is preflight advice; the chain remains authoritative.

C-15 does not replace C-09. The C-09 requirements and configuration table are the single normative source for the action set, payloads, bounds, and static validation. The tables in this spec are projections for the SDK's typed surface; if a projection disagrees with C-09, C-09 wins and C-15 is corrected.

The alias is optional. An absent or empty alias remains absent (`GOVERNANCE-050`), and C-09 does not validate alias content or uniqueness (`GOVERNANCE-051`). The active or inactive status of a target is an execution-time condition owned by C-04 (`GOVERNANCE-047`); an add of an active target and a remove of an inactive target are accepted at build time. There is no proposal deadline field in C-08 or C-09; the lifecycle uses `duration` and `endTimestamp`. Q-140 records the resolution of the constitutional conflict and the approved amendment to [`packages/sdk-proposals/constitution.md`](../../../packages/sdk-proposals/constitution.md).

For this package, the canonical-encoding and golden-test principles apply to the action payload. The outer proposal-creation calldata remains owned by C-13 under Q-143; C-15 does not compose it.

Consumers are `WALLETFLOW` (C-26), `DASHBOARD` (C-31), and `E2E` (C-35). They supply the action fields and the creation context, consume the typed result, and compose the outer proposal-creation call with the C-13 generated binding.

## Scope and non-goals

In scope:

- Exactly five typed builders, one per C-09 action type, with no generic builder and no arbitrary calldata.
- The exact C-09 payload shapes for add member, change member value, remove member, spend treasury, and change configuration.
- Static payload validation mirroring C-09: type, shape, canonical addresses, non-zero member targets, a spend recipient distinct from the caller-supplied treasury address, positive amounts and values, known parameter, inclusive bounds, allowlist form, arbitrary contract target and selector denial, and the value domain.
- Snapshot-aware creation context provided by the caller: prospective member snapshot, `N`, threshold, `requiredYes`, duration, `endTimestamp`, creator, and creation timestamp; no live membership or configuration read.
- Canonical, deterministic action-payload encoding, golden vectors for every action type and configuration form, byte equality with Solidity, and encoding versioning.
- A structured, decoded preview with the action type, payload, owner module, effect category, and creation-context values, without user-interface strings and without C-14 math.
- A typed failure surface: `Result<T, E>`, C-09-mirrored static validation codes, SDK-only malformed-input codes, `GOVERNANCE-082` precedence, inert denials, and no string matching.
- Purity: no network, RPC, transport, chain client, file I/O, database, UI, ambient clock, randomness, storage, or side effect.
- Semantic versioning, boundaries with C-08, C-09, C-13, C-14, C-16, C-24, C-26, C-31, and C-34, and the execution boundary with C-04, C-05, C-06, C-07, and C-01.
- Deterministic examples and a planned test map for every requirement.

Non-goals:

- Proposal creation, the on-chain snapshot, the proposal limit, the cooldown, voting, tally, approval, execution, idempotency, and retry; see C-08.
- Action effects, execution-time authorization, execution-time validation, and owner-module errors; see C-09, C-04, C-05, C-06, C-07, and C-01.
- Alias validity, alias content, and alias uniqueness; active or inactive target status at execution; treasury balance; allowlist membership; token supply and rust.
- The mathematics of C-14 and any rust, supply, mint, or burn projection.
- QR payload codecs (C-16), the wallet ceremony flow (C-24), the wallet governance flow (C-26), and the dashboard proposal form and presentation (C-31).
- User-interface strings, localization, rendering, formatting, and presentation decisions.
- Proposal identifiers, creator, timestamps, execution records, signatures, nonces, and deadlines inside an action payload; the builder neither produces nor accepts them in that payload.
- RPC, network, chain client, transport, file I/O, database, UI, ambient clock, randomness, storage, and side effects.
- The ABI and generated bindings of C-13, the deployment addresses and artifacts of C-33, and the CI gates of C-34.
- Function names, module format, package manager, Node runtime, storage layout, and code.
- New action types, new protocol errors, and on-chain events.

## Actors and permissions

| Actor | Allowed | Denied |
|---|---|---|
| Caller (wallet flow, dashboard flow, E2E) | Provide action fields, the creation context, and the treasury address for a spend validation; consume the typed action, canonical payload, preview, and typed failure | Rely on a preflight result as chain truth; omit a required input; supply a live chain client or ambient clock; construct calldata manually |
| `sdk-proposals` | Build, validate, encode, and preview the five allowed actions; compute advisory snapshot arithmetic; return typed results | Read membership, configuration, treasury balance, allowlist, token supply, or rust; open a connection; sign, submit, execute, or render; define protocol behavior |
| C-13 generated bindings | Provide domain types, `Result`, typed errors, the governance action type, and the outer creation call | Be hand-written, redefined, or deep-imported |
| C-14 | Provide rust and supply math when a consumer requests it | Be duplicated by C-15 or exposed as a proposal-preview projection |
| C-04, C-05, C-06, C-07, C-01 | Validate execution-time state and apply effects under their own specs | Be predicted, duplicated, or wrapped by C-15 |
| C-08 and C-09 | Define the lifecycle, the action set, the payloads, the bounds, and the static rules that C-15 projects | Be replaced by a preflight result |
| C-16, C-24, C-26, C-31, C-34 | Consume C-15 or enforce its obligations | Be implemented inside C-15 |
| Chain | Remain the authoritative source for proposal creation, validation, and execution | Be replaced by a builder or preview |

Only the package entry point is a public surface. C-15 has no privileged actor; every consumer receives the same typed, read-only building and preflight surface.

## State and data

`packages/sdk-proposals/` owns no durable state. Every item below is an input, a derived value, or an output.

| Item | Meaning |
|---|---|
| Action type | One of the five C-09 types: add member, change member value, remove member, spend treasury, or change configuration. |
| Typed action | The action type plus the exact payload fields of that type. It is not a generic object and contains no arbitrary contract target, selector, or calldata. |
| Canonical action payload | The deterministic encoding of the typed action, produced from the C-13 generated governance action type. It is the action payload only, not the outer creation calldata. |
| Creation context | The caller-supplied prospective snapshot, threshold percentage, duration, creator, and creation timestamp used for advisory snapshot arithmetic. It is not the on-chain proposal snapshot. |
| Treasury address | The caller-supplied canonical community treasury address used only for the spend-recipient comparison. It is not the creation context and is never read from the chain. |
| Prospective member snapshot | The caller-supplied set of addresses expected to be active at creation. It is not the C-08 member snapshot and has no authority. |
| Derived snapshot values | `N`, `requiredYes`, and `endTimestamp` computed from the creation context. |
| Structured preview | The decoded result containing the action type, canonical payload, owner module, effect category, and the creation-context values `N`, `thresholdPercent`, `requiredYes`, `endTimestamp`, `creator`, and `createdAt`. |
| Proposal preflight failure | A discriminated failure returned by C-15. It mirrors a C-09 static payload error or reports malformed SDK input; it is not a protocol error. |
| Effect category | The machine-readable classification `mint`, `burn`, `mint-or-burn`, `treasury-spend`, or `configuration-change`. |
| Golden vector | A fixed typed input and its expected canonical payload bytes, used to compare C-15 against the C-13 binding and Solidity. |
| Package version | The semantic version of the published `sdk-proposals` package. |
| ABI version | The C-13 version identity of the generated governance action type used for encoding. |

The package stores nothing between calls. It keeps no cache, file, database, connection, or module-level mutable value. Callers own all state, including the current time, the snapshot, the configuration, the chain client, and the key material.

### Action model

The action set is closed. The table projects C-09; C-09 is authoritative for the fields and effects.

| Action type | Payload fields | Owner module | Effect category |
|---|---|---|---|
| Add member | Target address, optional alias, approved value | Membership | `mint` |
| Change member value | Target address, new approved value | Membership | `mint-or-burn` |
| Remove member | Target address | Membership | `burn` |
| Spend treasury | Recipient address, amount | Treasury | `treasury-spend` |
| Change configuration | One parameter identifier and one absolute scalar value, or the relayer allowlist identifier, one add or remove operation, and one relayer address | Governance, token, or funding, by parameter | `configuration-change` |

A change-member-value action has no single direction at build time. C-05 determines whether execution mints or burns by comparing the payload with the value in force at execution (`GOVERNANCE-056`). C-15 must not predict that direction; the preview reports `mint-or-burn`.

### Configuration parameter projection

The identifiers and bounds are the C-09 table. Every bound is inclusive. The table below is a projection for the SDK mapping; C-09 is authoritative. C-15 must not invent an alias, a default, or a narrower domain.

| Stable identifier | Owner module | Form | Bounds |
|---|---|---|---|
| `governance.approval-threshold` | Governance | Scalar integer percentage | 1–100 |
| `governance.voting-duration` | Governance | Scalar seconds | 3600–2592000 |
| `governance.proposal-limit` | Governance | Scalar proposal count | 1–20 |
| `governance.rolling-window` | Governance | Scalar seconds | 3600–2592000 |
| `governance.creation-cooldown` | Governance | Scalar seconds | 0–604800 |
| `token.rust-rate` | Token | Scalar integer in `1e-18` rate units | 0–`2^256 - 1` |
| `funding.per-transaction-cap` | Funding | Scalar native base units | 1–`2^256 - 1` |
| `funding.per-member-rate-limit` | Funding | Scalar native base units | 1–`2^256 - 1` |
| `funding.rate-limit-period` | Funding | Scalar seconds | 1–`2^256 - 1` |
| `funding.relayer-allowlist` | Funding | One add or remove operation and one relayer address | Non-zero relayer; no maximum size |

### Creation context

The creation context is explicit. C-15 uses the supplied values exactly, substitutes no default, and validates only the arithmetic preconditions of the context: `thresholdPercent` within 1–100, `durationSeconds` greater than zero, and a derived `endTimestamp` inside the representation domain. The threshold range keeps `requiredYes` in 1–`N`; the positive duration keeps `endTimestamp > createdAt`. The remaining C-09 configuration ranges are not revalidated here and remain owned by C-08 and C-09.

| Field | Type | Meaning |
|---|---|---|
| `snapshot` | Set of canonical addresses | Prospective active-member addresses at creation; unique and canonical. |
| `thresholdPercent` | `bigint` | Approval threshold percentage supplied by the caller; must be in 1–100. |
| `durationSeconds` | `bigint` | Voting duration in seconds supplied by the caller; must be positive. |
| `creator` | Address | Address expected to create the proposal; must be in the snapshot. |
| `createdAt` | `bigint` | Unix-seconds creation timestamp supplied by the caller; must be in the representation domain. |
| `N` | `bigint` | Derived: the number of distinct snapshot addresses. |
| `requiredYes` | `bigint` | Derived: `ceil(thresholdPercent * N / 100)`; with a valid threshold and a non-empty snapshot, in 1–`N`. |
| `endTimestamp` | `bigint` | Derived: `createdAt + durationSeconds`; must be in the representation domain. |

C-15 does not validate the proposal limit, the rolling proposal window, the creation cooldown, live active status, treasury balance, allowlist membership, token supply, or rust. Those conditions are owned by C-08 and the relevant owner module.

## Requirements

The requirements in this section define the SDK's observable behavior. They cite C-09, C-08, and C-13 for the underlying rules; those accepted requirements remain the normative source. A change to a C-09 payload or bound updates the C-15 projection; it does not create a second protocol rule.

### Action model and builders

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| SDKPROP-001 | The package must expose exactly five typed action builders, one for each C-09 action type: add member, change member value, remove member, spend treasury, and change configuration. A generic builder, catch-all action, fallback action, or escape hatch is denied. An action type outside the five is not representable by the typed surface and, when presented at runtime, must be denied with `UnsupportedProposalType`. | The export inventory contains exactly five builders and no generic builder; each builder produces its own action type; a runtime sixth type returns `UnsupportedProposalType`; no proposal is built. | Planned unit test `test_sdkprop_001_five_typed_builders` (SDKPROP-001). |
| SDKPROP-002 | Each builder must accept only the exact payload fields of its C-09 action and must return exactly those fields. An action must not carry an arbitrary contract target, selector, or calldata field. On a non-configuration action, a missing, extra, or mixed field is denied with `InvalidActionPayload`. On a recognized change-configuration action, an arbitrary contract target or selector is denied with `ActionTargetDenied`, and any other invalid form is denied with `InvalidConfigurationPayload`. A configuration payload with no recognizable identifier is denied with `InvalidActionPayload`. Free text, metadata, attachments, and arbitrary bytes are denied as extra fields. | Each exact payload is accepted; a non-configuration missing or extra field returns `InvalidActionPayload`; a non-configuration arbitrary contract target or selector returns `InvalidActionPayload`; a configuration arbitrary contract target or selector returns `ActionTargetDenied`; any other invalid configuration form returns `InvalidConfigurationPayload`; an unrecognizable configuration payload returns `InvalidActionPayload`; a description and a byte blob are denied. | Planned unit and fuzz test `test_sdkprop_002_exact_payload_fields` (SDKPROP-002). |
| SDKPROP-003 | A builder input or output must not contain a proposal identifier, creator, creation timestamp, end timestamp, execution record, signature, nonce, or deadline inside the action payload. A payload carrying one of these fields is denied with `InvalidActionPayload` on a non-configuration action and with `InvalidConfigurationPayload` on a recognized change-configuration action; an arbitrary contract target or selector field follows SDKPROP-002. | The builder output contains only the typed action and its payload; an extra proposal identifier, creator, timestamp, execution record, signature, nonce, or deadline is denied with the action-class code; no builder generates one. | Planned unit test `test_sdkprop_003_no_lifecycle_fields` (SDKPROP-003). |
| SDKPROP-004 | The add-member builder must accept exactly a target address, an optional alias, and an approved value. An absent or empty alias must remain absent; the builder must not synthesize an alias, validate alias content, or check alias uniqueness. | An add with no alias and an add with an empty alias are accepted and the alias remains absent; a duplicate alias and an invalid alias content are accepted; an extra field is denied. | Planned unit test `test_sdkprop_004_add_builder` (SDKPROP-004). |
| SDKPROP-005 | The change-member-value builder must accept exactly a target address and a new approved value. It must not require or read the current value. | The exact two-field payload is accepted; an extra field is denied; no current-value input is required or accepted. | Planned unit test `test_sdkprop_005_change_value_builder` (SDKPROP-005). |
| SDKPROP-006 | The remove-member builder must accept exactly a target address. | An address-only payload is accepted; any extra field is denied. | Planned unit test `test_sdkprop_006_remove_builder` (SDKPROP-006). |
| SDKPROP-007 | The spend-treasury builder must accept exactly a recipient address and a positive amount. It must not accept a proposal identifier; the executing identifier is supplied by C-08 at execution. | Recipient and amount are accepted; a proposal identifier field is denied; the builder output contains no identifier. | Planned unit test `test_sdkprop_007_spend_builder` (SDKPROP-007). |
| SDKPROP-008 | The change-configuration builder must accept exactly one parameter identifier and either one absolute scalar value, or, for the relayer allowlist, exactly one add or remove operation and one relayer address. A batch, full-list replacement, empty-list payload, mixed scalar-and-allowlist form, delta, relative change, or expected-current field is denied with `InvalidConfigurationPayload`. | A scalar parameter is accepted; an allowlist add and an allowlist remove are accepted; a batch, a replacement, an empty list, a mixed form, a delta, and an expected-current field are denied. | Planned unit and fuzz test `test_sdkprop_008_configuration_builder` (SDKPROP-008). |
| SDKPROP-009 | The change-configuration builder must map each C-09 configuration identifier to its owner module and form. It must not accept an alias, a renamed identifier, a default, or a parameter outside the C-09 table; an unknown identifier is denied with `UnknownConfigurationParameter`. | All ten identifiers map to the expected owner module and form; an alias and an unknown identifier are denied; no default is applied. | Planned unit test `test_sdkprop_009_configuration_mapping` (SDKPROP-009). |
| SDKPROP-010 | A builder must return the typed action and its canonical action payload only. It must not return the outer proposal-creation calldata, the threshold, the duration, or any lifecycle field; the caller composes the outer creation call with the C-13 generated binding. | The output contains the typed action and the action payload; no outer calldata or lifecycle field is returned; a fixture caller composes the outer call with the C-13 binding. | Planned unit test `test_sdkprop_010_builder_output` (SDKPROP-010). |
| SDKPROP-011 | Building an action must not apply an effect, emit an event, or change state. Building is a pure transformation from inputs to the typed action and canonical payload. | No module effect or event occurs; repeated builds with equal inputs return equal results; no state changes. | Planned unit test `test_sdkprop_011_build_is_pure` (SDKPROP-011). |

### Static validation

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| SDKPROP-012 | Static validation must reject an action whose payload does not match exactly one C-09 payload shape. A missing, extra, or mixed field on a non-configuration action, including an arbitrary contract target, selector, or calldata field, returns `InvalidActionPayload`; a recognized change-configuration action with a target or selector field returns `ActionTargetDenied`; a recognized change-configuration action with any other invalid form returns `InvalidConfigurationPayload`; a configuration payload with no recognizable identifier returns `InvalidActionPayload`. | Each non-configuration exact shape is accepted; each missing, extra, or mixed field is denied with the stated code; a non-configuration target or selector extra field is `InvalidActionPayload`; a recognized configuration target or selector field is `ActionTargetDenied`; any other invalid configuration form is `InvalidConfigurationPayload`; an unrecognizable configuration payload is `InvalidActionPayload`. | Planned unit and fuzz test `test_sdkprop_012_payload_shape` (SDKPROP-012). |
| SDKPROP-013 | Static validation must deny any action that names a contract, an arbitrary contract target, a selector, or calldata. The only owner module is the one fixed by the action type or configuration identifier. In a non-configuration action, an arbitrary contract target, selector, or calldata field is an extra field and returns `InvalidActionPayload` under SDKPROP-012; in a recognized change-configuration action, it returns `ActionTargetDenied`. | An arbitrary contract, a token contract target for an add, a treasury contract target for a parameter change, a selector, and raw calldata are denied; a non-configuration target or selector extra field returns `InvalidActionPayload`; a configuration target or selector field returns `ActionTargetDenied`; only the owner modules are reachable; no arbitrary contract target is accepted. | Planned unit and fuzz test `test_sdkprop_013_no_target_or_selector` (SDKPROP-013). |
| SDKPROP-014 | Every address input must be parsed in the C-13 canonical form: `0x` followed by 40 lowercase hexadecimal digits. A non-canonical address is a malformed SDK input and returns `MalformedInput`; it is not a C-09 error. A zero membership target returns `InvalidActionAddress`. | A canonical address is accepted; uppercase, unprefixed, short, long, and non-hex addresses return `MalformedInput`; a zero membership target returns `InvalidActionAddress`. | Planned unit test `test_sdkprop_014_addresses` (SDKPROP-014). |
| SDKPROP-015 | A spend recipient must be non-zero and distinct from the caller-supplied treasury address. Either condition returns `InvalidActionAddress`; C-15 must not read the treasury balance or membership. The treasury address must be supplied explicitly, must be non-zero, and must be in canonical form; a missing, zero, or non-canonical treasury address returns `MalformedInput` before the recipient check. The comparison uses the canonical 20-byte values after SDKPROP-014 parsing. | A zero recipient and the treasury recipient are denied; a non-canonical recipient returns `MalformedInput` before comparison; a missing, zero, or non-canonical treasury address returns `MalformedInput` before the recipient check; a non-zero outsider and a non-zero member are accepted; no balance or membership read occurs. | Planned boundary test `test_sdkprop_015_spend_recipient` (SDKPROP-015). |
| SDKPROP-016 | An approved value or spend amount must be positive. Zero returns `InvalidActionAmount`; 1 and `2^256 - 1` are allowed. | A zero approved value and a zero spend amount are denied; 1 and the domain maximum are accepted; no state changes on denial. | Planned boundary test `test_sdkprop_016_positive_values` (SDKPROP-016). |
| SDKPROP-017 | Every numeric payload value and every numeric creation-context input (`thresholdPercent`, `durationSeconds`, and `createdAt`) must be in the inclusive representation domain `0` to `2^256 - 1`. A negative or greater-than-maximum value returns `ValueOutOfDomain`; it must produce no C-09 error. A non-`bigint` runtime representation returns `MalformedInput` at the SDK boundary. | 0 and `2^256 - 1` are in domain; `-1` and `2^256` return `ValueOutOfDomain`; a non-`bigint` context input returns `MalformedInput`; no C-09 code is produced. | Planned boundary and fuzz test `test_sdkprop_017_value_domain` (SDKPROP-017). |
| SDKPROP-018 | A configuration parameter must be one of the ten C-09 identifiers. An unknown identifier, including `name`, `symbol`, `decimals`, `initial-members`, `token-address`, `treasury-address`, `protocol-owner`, and `genesis-gas-amount`, returns `UnknownConfigurationParameter`. | Each of the ten identifiers is accepted; each listed non-parameter and an arbitrary identifier are denied with `UnknownConfigurationParameter`. | Planned unit and boundary test `test_sdkprop_018_known_parameter` (SDKPROP-018). |
| SDKPROP-019 | A scalar configuration value must be within the inclusive bounds of its C-09 table row. A value below or above the row's bounds returns `ConfigurationValueOutOfBounds`; zero is denied where the row excludes zero; the upper bound `2^256 - 1` is allowed where the row states it. | Each parameter at its lower and upper bound is accepted; one below and one above are denied; zero is denied for a zero-excluding row; the maximum is accepted for a row whose upper bound is the domain maximum. | Planned boundary and fuzz test `test_sdkprop_019_configuration_bounds` (SDKPROP-019). |
| SDKPROP-020 | A relayer-allowlist action must carry exactly one operation, add or remove, and exactly one relayer address. A zero relayer returns `InvalidActionAddress`; a full-list replacement, batch, empty-list payload, missing operation or address, or a scalar/allowlist field mix returns `InvalidConfigurationPayload`. | Add and remove are accepted; a zero relayer is denied; a replacement, batch, empty list, missing field, and mixed form are denied with `InvalidConfigurationPayload`. | Planned unit test `test_sdkprop_020_allowlist_form` (SDKPROP-020). |
| SDKPROP-021 | Within static C-09 validation, the first failing check must determine the code in this order: action class decodability (`InvalidActionPayload`), arbitrary contract target or selector (`ActionTargetDenied`), configuration form (`InvalidConfigurationPayload`), address validity (`InvalidActionAddress`), amount or value validity (`InvalidActionAmount`), parameter known (`UnknownConfigurationParameter`), value within bounds (`ConfigurationValueOutOfBounds`). This order mirrors `GOVERNANCE-082` after the SDK boundary rejections of SDKPROP-047 and SDKPROP-048. For a non-configuration action, an arbitrary contract target or selector is an extra field and is caught by the action-class check, returning `InvalidActionPayload`; for a recognized configuration action, it is caught by the target-or-selector check, returning `ActionTargetDenied`. | Overlapping failures follow the stated order; a non-configuration target or selector extra field returns `InvalidActionPayload`; a configuration target or selector field returns `ActionTargetDenied` and precedes a configuration-form error and a zero address; a bad configuration form beats a zero address; a zero address beats a zero amount; an unknown parameter beats an out-of-bounds value; the first failure is reported. | Planned unit and fuzz test `test_sdkprop_021_static_precedence` (SDKPROP-021). |
| SDKPROP-022 | C-15 must classify a failure by its discriminated code and must not use string matching, message text, or error-name substring comparison. The C-09-mirrored codes are preflight codes, not protocol errors, and must not be described as on-chain reverts. | A source scan finds no string comparison used to classify a failure; each code is distinct; the documentation labels the codes as preflight. | Planned unit test `test_sdkprop_022_no_string_matching` (SDKPROP-022). |
| SDKPROP-023 | Static validation must not read live membership, alias, treasury balance, token supply, allowlist membership, or governance configuration. An add of an active target, a change-member-value of an inactive target, a remove of an inactive target, a duplicate alias, a spend above the balance, an allowlist add of an existing relayer, and an allowlist remove of an absent relayer must all be accepted when their static payload is valid. | Each state-dependent case is accepted at build time; no live read occurs; the execution-time denial remains owned by the relevant module. | Planned integration and boundary test `test_sdkprop_023_no_state_dependent_denial` (SDKPROP-023). |

### Snapshot-aware creation context

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| SDKPROP-024 | Snapshot-aware validation must require an explicit creation context containing a prospective member snapshot, a threshold percentage, a duration in seconds, a creator address, and a creation timestamp. At the typed API boundary, a missing or wrongly typed context field is a compile-time error; at an untyped runtime boundary, it returns `MalformedInput`. It must not use a default, an ambient clock, live membership, or live governance configuration. | A complete context is accepted; a missing or wrongly typed field is a compile-time error at the typed boundary and `MalformedInput` at an untyped boundary; no default or ambient clock is used; no live read occurs. | Planned unit test `test_sdkprop_024_creation_context` (SDKPROP-024). |
| SDKPROP-025 | The prospective member snapshot must be a set of unique addresses in C-13 canonical form. Uniqueness is by the canonical 20-byte value: a non-canonical address returns `MalformedInput` before the uniqueness check, and a duplicate canonical address returns `MalformedInput`. The member count `N` must equal the number of distinct canonical snapshot addresses. | A unique canonical set is accepted; a non-canonical address returns `MalformedInput` before the uniqueness check; a duplicate canonical address returns `MalformedInput`; `N` equals the set size; order does not affect `N`. | Planned unit test `test_sdkprop_025_snapshot_set` (SDKPROP-025). |
| SDKPROP-026 | The creator must be present in the prospective member snapshot. A creator outside the snapshot returns `InvalidCreationContext`. | A creator in the snapshot is accepted; a creator outside the snapshot is denied; no other state is consulted. | Planned unit test `test_sdkprop_026_creator_in_snapshot` (SDKPROP-026). |
| SDKPROP-027 | Snapshot-aware validation must compute `requiredYes = ceil(thresholdPercent * N / 100)` using integer `bigint` arithmetic, with no floating point, no truncation, and no rounding mode other than ceiling. The threshold must be within the C-09 `governance.approval-threshold` bounds 1–100; a threshold of 0 or above 100 returns `InvalidCreationContext`. With a valid threshold and a non-empty snapshot, `requiredYes` must be in 1–`N`. The boundary cases `N = 3, 50% -> 2`; `N = 5, 50% -> 3`; `N = 3, 1% -> 1`; and `N = 3, 100% -> 3` are required. | Each boundary case returns the stated value; threshold 0 and 101 return `InvalidCreationContext`; `requiredYes` is in 1–`N` for a non-empty snapshot; no floating-point operation is used; a non-integer intermediate is rounded up. | Planned unit and boundary test `test_sdkprop_027_required_yes` (SDKPROP-027). |
| SDKPROP-028 | Snapshot-aware validation must compute `endTimestamp = createdAt + durationSeconds`. A zero duration returns `InvalidCreationContext` under `GOVERNANCE-006`; a negative duration returns `ValueOutOfDomain` under SDKPROP-017 before the creation-context check. The derived end timestamp must be in `0..2^256 - 1` and greater than `createdAt`; an overflow or an end timestamp not greater than the creation timestamp returns `InvalidCreationContext`. | A positive duration produces the exact sum; zero duration returns `InvalidCreationContext`; a negative duration returns `ValueOutOfDomain`; a sum above `2^256 - 1` returns `InvalidCreationContext`; no result has `endTimestamp <= createdAt` or an end timestamp outside the representation domain. | Planned unit and boundary test `test_sdkprop_028_end_timestamp` (SDKPROP-028). |
| SDKPROP-029 | The result of snapshot-aware validation is advisory preflight. C-15 must not claim that a proposal will be created, approved, or executed, and must not treat the prospective snapshot as the on-chain proposal snapshot. | The result is labeled advisory; no output asserts creation, approval, or execution; the on-chain snapshot remains owned by C-08. | Planned unit test `test_sdkprop_029_advisory` (SDKPROP-029). |
| SDKPROP-030 | Snapshot-aware validation must not validate the proposal limit, the rolling proposal window, the creation cooldown, or live active status. Those conditions remain owned by C-08 and the membership module at creation and execution. | The creation context has no limit, window, cooldown, or live-status input; no denial is produced for them; no live status read occurs. | Planned boundary test `test_sdkprop_030_limit_cooldown_out_of_scope` (SDKPROP-030). |
| SDKPROP-031 | Snapshot-aware validation must not read or copy the on-chain member snapshot. The caller-supplied prospective snapshot is the only snapshot input, and the derived `N`, `requiredYes`, and `endTimestamp` are returned with the preview. | No chain read occurs; the supplied snapshot is the only snapshot used; the three derived values are returned. | Planned unit test `test_sdkprop_031_snapshot_is_caller_supplied` (SDKPROP-031). |

### Canonical encoding

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| SDKPROP-032 | The canonical action payload must be encoded with the C-13 generated governance action type. C-15 must not hand-write an ABI type string, selector, tuple layout, or encoder. | Encoding uses the generated binding; a source scan finds no hand-written ABI type string or selector; a fixture binding change is reflected in the output. | Planned unit test `test_sdkprop_032_generated_encoding` (SDKPROP-032). |
| SDKPROP-033 | Encoding must be deterministic: identical typed actions must produce byte-identical payloads. Field order must be stable; no timestamp, randomness, locale, machine path, environment value, or map iteration order must affect the bytes. | Two encodes of equal input are byte-identical; encodes on different machines and locales are byte-identical; no ambient input changes the bytes. | Planned unit test `test_sdkprop_033_deterministic_encoding` (SDKPROP-033). |
| SDKPROP-034 | Encoding must represent addresses as their 20 bytes, integers as unsigned 256-bit values, and aliases as the exact supplied byte sequence or absent. `number` and floating point are denied for value-bearing fields. | An address encodes as its 20 bytes; a `bigint` encodes as a `uint256`; an alias preserves its exact bytes; a `number` argument does not type-check. | Planned unit test `test_sdkprop_034_encoding_values` (SDKPROP-034). |
| SDKPROP-035 | C-15 must define a golden vector for each action type and for both configuration forms: scalar, allowlist add, and allowlist remove. Each vector must pin the exact typed input, the expected payload fields, and the canonical action payload bytes determined by the C-13 binding. | At least five action-type vectors plus an allowlist add and an allowlist remove vector exist; each pins the input, the payload fields, and the canonical bytes; the scalar configuration vector is present. | Planned golden test `test_sdkprop_035_golden_vectors` (SDKPROP-035). |
| SDKPROP-036 | Every golden vector's encoded payload must equal the Solidity encoding byte for byte. A mismatch is a release blocker and must fail the golden test. | Each vector equals the Solidity encoding; a one-byte fixture mismatch fails the test. | Planned golden test `test_sdkprop_036_solidity_byte_equality` (SDKPROP-036). |
| SDKPROP-037 | Manual construction of action calldata, manual ABI encoding, and manual selector or tuple assembly are denied. A caller must use the builder's canonical payload and the C-13 creation binding. | A source scan finds no manual calldata path; only the builder produces the action payload; a manual fixture path is absent. | Planned unit test `test_sdkprop_037_no_manual_calldata` (SDKPROP-037). |
| SDKPROP-038 | The encoded payload must be identified by the C-15 package major version and the C-13 ABI version it targets. A C-13 ABI change requires regenerated golden vectors, a compatible C-15 version, and a spec update; an incompatible combination must fail closed and return no payload. | The version metadata is readable; an incompatible ABI version returns a failure and no payload; a compatible change regenerates the vectors. | Planned unit test `test_sdkprop_038_encoding_version` (SDKPROP-038). |

### Structured preview

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| SDKPROP-039 | The structured preview must contain the action type, the canonical action payload, the owner module, the effect category, and the creation-context values `N`, `thresholdPercent`, `requiredYes`, `endTimestamp`, `creator`, and `createdAt`. | Every listed field is present; each value equals its input or derived value; no required field is omitted. | Planned unit test `test_sdkprop_039_preview_fields` (SDKPROP-039). |
| SDKPROP-040 | The effect category must be `mint` for add member, `burn` for remove member, `mint-or-burn` for change member value, `treasury-spend` for spend treasury, and `configuration-change` for change configuration. For change member value, C-15 must not predict whether execution mints or burns; the direction remains owned by C-05 at execution. | Each action maps to its category; a change-member-value preview reports `mint-or-burn`; no mint or burn direction is predicted. | Planned unit test `test_sdkprop_040_effect_category` (SDKPROP-040). |
| SDKPROP-041 | The owner module must be `membership` for the three membership actions, `treasury` for spend treasury, and the C-09 owner module of the selected parameter for change configuration: `governance`, `token`, or `funding`. | Each action maps to its owner module; a configuration preview reports the parameter's owner module; no arbitrary module is reported. | Planned unit test `test_sdkprop_041_owner_module` (SDKPROP-041). |
| SDKPROP-042 | The preview payload must equal the builder's canonical action payload exactly, with the same fields, values, and units. The preview must not transform, normalize, annotate, or extend the payload. | The preview payload equals the builder payload; no extra or missing field exists; no value is transformed. | Planned unit test `test_sdkprop_042_preview_payload_identity` (SDKPROP-042). |
| SDKPROP-043 | The preview must not contain user-interface strings, localized labels, display formatting, rendering, or presentation decisions. Action types, owner modules, and effect categories must be stable machine-readable identifiers. | No display string or locale appears in the preview; the identifiers are stable; a rendering consumer supplies its own labels. | Planned unit test `test_sdkprop_043_no_ui_strings` (SDKPROP-043). |
| SDKPROP-044 | The preview must not compute C-14 tokenomics. It must not return a computed rust, supply, burn, or mint projection; the effect category is a label, not a computed amount. A consumer that needs a projection composes C-14 separately. | No computed rust, supply, burn, or mint projection is returned; the effect category is not a computed amount; no C-14 math is duplicated; a consumer composes C-14 separately. | Planned boundary test `test_sdkprop_044_no_tokenomics_math` (SDKPROP-044). |

### Failure surface

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| SDKPROP-045 | Every fallible builder, validator, encoder, and preview function must return `Result<T, E>` with a success case and a failure case. An expected validation failure must not be thrown. | Each fallible export returns a success or failure discriminant; a table of expected failures produces failure values with no thrown exception. | Planned unit test `test_sdkprop_045_result_contract` (SDKPROP-045). |
| SDKPROP-046 | `E` must include exactly the C-09-mirrored static codes: `InvalidActionPayload`, `ActionTargetDenied`, `InvalidActionAddress`, `InvalidActionAmount`, `UnknownConfigurationParameter`, `ConfigurationValueOutOfBounds`, and `InvalidConfigurationPayload`. | All seven codes exist; no C-09 code is renamed, omitted, or added. | Planned unit test `test_sdkprop_046_c09_codes` (SDKPROP-046). |
| SDKPROP-047 | `E` must include the SDK-only codes `MalformedInput`, `ValueOutOfDomain`, `UnsupportedProposalType`, and `InvalidCreationContext`. These codes are not protocol errors and must not be emitted by an on-chain contract. | The four codes exist; none appears in the contract ABI; each is documented as SDK-only. | Planned unit test `test_sdkprop_047_sdk_only_codes` (SDKPROP-047). |
| SDKPROP-048 | When more than one failure holds, the first failing check must determine the result in this order: canonical input form (`MalformedInput`); value domain (`ValueOutOfDomain`); supported action type (`UnsupportedProposalType`); static C-09 order (`SDKPROP-021`); creation context (`InvalidCreationContext`). A denied call must return no payload, preview, or partial result. | Overlapping failures follow the stated order; the first failure is reported; a negative threshold or duration returns `ValueOutOfDomain` before any context check; a zero threshold, a threshold above 100, a zero duration, or an end-timestamp overflow returns `InvalidCreationContext`; no partial payload or preview is returned. | Planned unit and fuzz test `test_sdkprop_048_failure_precedence` (SDKPROP-048). |
| SDKPROP-049 | Failure classification must use the discriminated code and must not use string matching, message comparison, or error-name parsing. | A source scan finds no string comparison used to classify a failure; classification uses the code. | Planned unit test `test_sdkprop_049_no_string_matching_failures` (SDKPROP-049). |
| SDKPROP-050 | A denial must be inert: it must not return a canonical payload or preview, must not mutate an input, must not emit an event, and must not change any state. | Each failure returns no payload or preview; inputs are unchanged; no event or state change occurs. | Planned unit test `test_sdkprop_050_denials_inert` (SDKPROP-050). |
| SDKPROP-051 | The C-09-mirrored codes are SDK preflight codes. C-15 must not define a new protocol error, rename a C-09 error, change C-09's on-chain precedence, or wrap an owner-module execution error. Owner-module errors remain owned by C-04, C-05, C-06, C-07, and C-01 and are not predicted by C-15. | No new protocol error exists; no C-09 error is renamed; no owner error is wrapped; an execution-time owner error is not produced by C-15. | Planned boundary test `test_sdkprop_051_no_protocol_error_redefinition` (SDKPROP-051). |

### Purity

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| SDKPROP-052 | The package must not perform an RPC call or any network access and must expose no transport, endpoint, or chain client. | With network primitives stubbed to fail, every export still returns its documented result; the public API contains no transport, endpoint, or chain-client member. | Planned unit test `test_sdkprop_052_no_network` (SDKPROP-052). |
| SDKPROP-053 | The package must not read or write files, a database, a cache, or any storage at runtime. | With filesystem and database access stubbed to fail, every export still returns its documented result; no persistence member exists. | Planned unit test `test_sdkprop_053_no_persistence` (SDKPROP-053). |
| SDKPROP-054 | The package must not depend on DOM, React, Android, Kotlin, or any UI runtime and must not render or format a value. | The dependency graph contains no UI runtime; no export returns a formatted or rendered value; the package builds without a DOM environment. | Planned unit test `test_sdkprop_054_platform_neutral` (SDKPROP-054). |
| SDKPROP-055 | The package must not read an ambient clock or randomness. A timestamp, duration, snapshot, and all other inputs must be explicit. | With clock and entropy sources stubbed to fail, every export still returns its documented result; no API reads ambient time or entropy. | Planned unit test `test_sdkprop_055_no_clock_or_randomness` (SDKPROP-055). |
| SDKPROP-056 | Exported functions must be pure and stateless: equal inputs must produce equal results, no module-level mutable state is allowed, and no function must mutate an input. | Repeated calls with equal inputs return equal results; two independent imports share no mutable state; no input is mutated. | Planned unit test `test_sdkprop_056_pure_stateless` (SDKPROP-056). |
| SDKPROP-057 | The package must not log, emit telemetry, or disclose addresses, aliases, proposal content, or payloads, and must not contain secrets, private keys, mnemonics, API keys, or production data. | With logging captured, no export emits a log; a secret scan finds no secret; no telemetry dependency exists. | Planned unit and security test `test_sdkprop_057_no_logging_or_secrets` (SDKPROP-057). |
| SDKPROP-058 | The package must not use `eval`, the `Function` constructor, dynamic code execution, or unsanitized HTML. `any` in the public API and `@ts-ignore` without an approved ADR are denied. A new runtime dependency without an approved ADR is denied. | A source scan finds no dynamic execution primitive; a type-level check finds no `any` in the public API; a suppression without an approved ADR fails; a dependency addition without an approved ADR fails. | Planned unit test `test_sdkprop_058_no_dynamic_code_or_any` (SDKPROP-058). |

### Versioning

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| SDKPROP-059 | The package version must use semantic versioning. | The package metadata version is a valid semantic version; a non-semver version fails. | Planned unit test `test_sdkprop_059_semver` (SDKPROP-059). |
| SDKPROP-060 | A breaking change to a builder input type, action payload shape, preview field, or failure discriminant must require a major version, a spec update, and updated consumers in the same change. | A fixture breaking change without a major bump, spec update, and consumer update fails the change check; the complete change passes. | Planned unit test `test_sdkprop_060_breaking_change` (SDKPROP-060). |
| SDKPROP-061 | C-15 must declare the C-13 ABI version it encodes against and must fail closed when the generated binding ABI version differs. A change to the C-13 ABI requires regenerated golden vectors and a compatible C-15 release. | A matching ABI version returns data; a mismatch returns a failure and no payload; a changed ABI requires regenerated vectors. | Planned unit test `test_sdkprop_061_abi_compatibility` (SDKPROP-061). |
| SDKPROP-062 | C-15 must state the synchronization and golden-vector obligations that CI enforces. C-34 owns the CI gate; C-15 must not define or configure a workflow. | The spec states the obligation; the package defines no CI workflow or gate configuration; a local regeneration diff is testable. | Planned boundary test `test_sdkprop_062_ci_obligation` (SDKPROP-062). |

### Boundaries

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| SDKPROP-063 | C-08 owns proposal creation, the on-chain snapshot, the proposal limit, the cooldown, voting, tally, approval, execution, idempotency, and retry. C-15 must not create a proposal, allocate an identifier, or predict passage or execution. | No export creates a proposal or allocates an identifier; no export returns a passage or execution prediction; creation remains a C-08 operation. | Planned boundary test `test_sdkprop_063_governance_lifecycle_boundary` (SDKPROP-063). |
| SDKPROP-064 | C-09 owns the five action types, their payloads, effects, configuration bounds, and static validation rules. C-15 mirrors only the static payload validation needed to build and preflight an action and must not apply an action effect or define a new action type. The C-09 requirements and configuration table remain the single normative source; if a C-15 projection disagrees, C-09 wins and C-15 is corrected. | No export applies an effect or defines a sixth type; every mirrored rule cites C-09; a fixture divergence is a C-15 defect and not a protocol change; the action set remains closed. | Planned boundary test `test_sdkprop_064_governance_actions_boundary` (SDKPROP-064). |
| SDKPROP-065 | C-13 owns generated bindings, domain types, `Result`, typed errors, and the outer creation call. C-15 consumes them and must not redefine, hand-write, or deep-import them. | No hand-written binding or domain type exists; imports use the package entry point; the outer creation call remains a C-13 binding. | Planned boundary test `test_sdkprop_065_sdk_core_boundary` (SDKPROP-065). |
| SDKPROP-066 | C-14 owns rust and supply math and previews. C-15 must not compute or duplicate that math and must not include a computed rust, supply, mint, or burn projection in the proposal preview; the effect category is a label, not a computed amount. C-14 remains the only owner of the math; a consumer that needs a projection composes C-14 separately. | No C-15 export computes rust or supply math; the proposal preview contains no computed projection; the effect category is not a computed amount; a consumer composes C-14 separately. | Planned boundary test `test_sdkprop_066_tokenomics_boundary` (SDKPROP-066). |
| SDKPROP-067 | C-16 owns QR payload codecs, checksums, and strict QR parsing. C-15 must not encode, decode, or validate a QR payload. | No export produces or consumes a QR payload; no QR dependency exists. | Planned boundary test `test_sdkprop_067_qr_boundary` (SDKPROP-067). |
| SDKPROP-068 | C-24 owns the wallet ceremony flow. C-15 must not implement ceremony state, QR exchange, or community creation. | No export represents ceremony state or creation; C-15 only builds proposal actions. | Planned boundary test `test_sdkprop_068_ceremony_boundary` (SDKPROP-068). |
| SDKPROP-069 | C-26 owns the wallet governance flow, including signing and submission. C-15 must not sign, submit, or hold a key. | No export signs, submits, or accepts a private key; the wallet flow owns those steps. | Planned boundary test `test_sdkprop_069_wallet_governance_boundary` (SDKPROP-069). |
| SDKPROP-070 | C-31 owns the dashboard proposal form and presentation. C-15 must not define a form, layout, label, or server-side write. | No export defines a form, layout, label, or write; the dashboard consumes the preview. | Planned boundary test `test_sdkprop_070_dashboard_boundary` (SDKPROP-070). |
| SDKPROP-071 | C-34 owns CI gates. C-15 states the obligations for golden vectors, type checks, and regeneration diffs but must not define a CI workflow or gate configuration. | The spec states the obligations; no workflow or gate configuration exists in C-15. | Planned boundary test `test_sdkprop_071_ci_boundary` (SDKPROP-071). |
| SDKPROP-072 | C-04, C-05, C-06, C-07, and C-01 own alias validity and uniqueness, active status, treasury balance and used proposal identifier, allowlist membership, and token supply and rust. C-15 must not deny a statically valid action for any of those conditions; the owner module validates them at execution and its error propagates unchanged. | Each state-dependent condition is accepted at build time; no owner-module error is produced or wrapped by C-15; execution remains owned by the module. | Planned boundary test `test_sdkprop_072_execution_owner_boundary` (SDKPROP-072). |

### Public API, traceability, and value representation

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| SDKPROP-073 | Every exported builder, validator, encoder, and preview function or type must cite its `SDKPROP` requirement ID in TSDoc. | A documentation check finds a requirement ID in the TSDoc of each export; an export without one fails. | Planned unit test `test_sdkprop_073_tsdoc_requirement_id` (SDKPROP-073). |
| SDKPROP-074 | Every exported function must have at least one unit test, and 100% of the public API and value-bearing branches must be covered. Unit tests must make no live network call. | The export inventory and test inventory match; an export without a mapped test fails; coverage meets 100% of the public API and value-bearing branches; network stubs fail no test. | Planned unit test `test_sdkprop_074_export_tests` (SDKPROP-074). |
| SDKPROP-075 | The public API must exist only through the package entry point and its declared exports. Deep imports into package internals are denied. | Every documented export is reachable from the entry point; an internal-path import fails resolution; the entry-point import succeeds. | Planned unit test `test_sdkprop_075_public_exports` (SDKPROP-075). |
| SDKPROP-076 | Every value-bearing input, creation-context field, derived value, preview field, and failure payload must use `bigint`; every address must use the C-13 canonical form. `number` and floating point are denied for value-bearing fields. | A type-level check finds no `number` in a value-bearing field; every numeric value is `bigint`; every address is canonical; a `number` argument does not type-check. | Planned unit test `test_sdkprop_076_bigint_and_addresses` (SDKPROP-076). |

## Errors and events

`packages/sdk-proposals/` returns failures; it does not raise protocol errors and does not emit events. The codes below are the SDK preflight surface. They are not on-chain errors and must not be confused with C-08, C-09, or owner-module reverts.

### C-09-mirrored static codes

| Code | Condition | SDK behavior |
|---|---|---|
| `InvalidActionPayload` | A non-configuration payload has a missing, extra, or mixed field, including an arbitrary contract target, selector, or calldata field; free text, metadata, an attachment, or arbitrary bytes; a configuration payload has no recognizable identifier. | Returns the failure; no payload, preview, or partial result. |
| `ActionTargetDenied` | The action names an arbitrary contract target, selector, or calldata. In a non-configuration action, the action-class check returns `InvalidActionPayload` first; in a recognized configuration action, this code is returned. | Returns the failure; no payload or preview. |
| `InvalidActionAddress` | A required address is zero; a spend recipient is the treasury. A non-canonical address is `MalformedInput`, not this code. | Returns the failure; no payload or preview. |
| `InvalidActionAmount` | An approved value or spend amount is zero. A negative or out-of-domain value is `ValueOutOfDomain`, not this code. | Returns the failure; no payload or preview. |
| `UnknownConfigurationParameter` | The parameter identifier is not one of the ten C-09 identifiers. | Returns the failure; no payload or preview. |
| `ConfigurationValueOutOfBounds` | A scalar configuration value is outside its inclusive C-09 bounds. | Returns the failure; no payload or preview. |
| `InvalidConfigurationPayload` | A recognized configuration action has an invalid form: an extra or missing field other than an arbitrary contract target or selector, more than one parameter, a batch, a replacement, an empty list, a mixed form, a delta, or an expected-current field. | Returns the failure; no payload or preview. |

### SDK-only codes

| Code | Condition | SDK behavior |
|---|---|---|
| `MalformedInput` | An address is non-canonical; a snapshot contains a duplicate or non-canonical address; a numeric input is not a `bigint` or is not in the accepted input form; a required creation-context field is missing or has the wrong runtime shape at an untyped boundary; a treasury address is missing, zero, or non-canonical. At the typed API boundary, a missing or wrongly typed input is a compile-time error. A missing or extra action-payload field is `InvalidActionPayload` or `InvalidConfigurationPayload` under SDKPROP-012. | Returns the failure; no payload or preview. |
| `ValueOutOfDomain` | A numeric payload value or creation-context input is negative or greater than `2^256 - 1`. | Returns the failure; no C-09 code is produced. |
| `UnsupportedProposalType` | A runtime action type is outside the five allowed types. | Returns the failure; it does not emulate the C-08 `ProposalTypeDenied` error. |
| `InvalidCreationContext` | The creator is outside the prospective snapshot; the threshold is 0 or above 100; the duration is zero; the derived end timestamp is outside `0..2^256 - 1` or is not greater than the creation timestamp. A negative threshold or duration is `ValueOutOfDomain`. | Returns the failure; no preview or derived values. |

### Failure precedence

After the SDK boundary checks, the failure order is:

1. `MalformedInput` for non-canonical, missing, zero-treasury, or wrongly shaped input.
2. `ValueOutOfDomain` for a value outside `0..2^256 - 1`.
3. `UnsupportedProposalType` for an action type outside the five.
4. The static C-09 order of `GOVERNANCE-082`, as projected by SDKPROP-021: `InvalidActionPayload`, `ActionTargetDenied`, `InvalidConfigurationPayload`, `InvalidActionAddress`, `InvalidActionAmount`, `UnknownConfigurationParameter`, `ConfigurationValueOutOfBounds`.
5. `InvalidCreationContext` for the creation context.

The first failing check determines the code. A denial returns no payload, no preview, and no partial result. C-15 does not reproduce C-08's creation precedence; the creation-context check is advisory and runs after the static payload checks. C-08 remains authoritative at creation.

C-15 defines no on-chain event and emits none. A successful build or preview emits no event. An owner-module error at execution is owned by C-04, C-05, C-06, C-07, or C-01 and is not wrapped or predicted by C-15.

## Invariants

1. **Allowed-set closure.** Exactly five action types and five builders exist; no generic builder, fallback, or escape hatch exists. See SDKPROP-001.
2. **Single action.** A builder produces exactly one typed action and one canonical payload. See SDKPROP-001 and SDKPROP-010.
3. **Exact payload.** Every action matches exactly one C-09 payload shape; no action mixes types or carries free text, metadata, or arbitrary bytes. See SDKPROP-002, SDKPROP-008, and SDKPROP-012.
4. **Owner-only target.** Every action targets only its owner module; no arbitrary contract target or selector is reachable. See SDKPROP-013 and SDKPROP-041.
5. **No lifecycle data in the payload.** The action payload contains no proposal identifier, creator, timestamp, execution record, signature, nonce, or deadline. See SDKPROP-003.
6. **Alias is optional.** An absent or empty alias remains absent; C-15 does not validate alias content or uniqueness. See SDKPROP-004 and SDKPROP-023.
7. **Static versus execution.** C-15 validates only static payload conditions; state-dependent conditions are accepted at build time and remain owned by the execution modules. See SDKPROP-023 and SDKPROP-072.
8. **Snapshot arithmetic.** The threshold is in 1–100, `N` equals the distinct snapshot size, `requiredYes = ceil(thresholdPercent * N / 100)` is in 1–`N` for a non-empty snapshot, and `endTimestamp = createdAt + durationSeconds` is in the representation domain and greater than `createdAt`. See SDKPROP-025 through SDKPROP-028.
9. **Creator inclusion.** A successful snapshot-aware result has its creator in the prospective snapshot. See SDKPROP-026.
10. **Advisory result.** No preflight result asserts creation, approval, or execution; the chain remains authoritative. See SDKPROP-029.
11. **Deterministic encoding.** Equal typed actions produce byte-identical payloads, with no ambient or nondeterministic input. See SDKPROP-033.
12. **Golden equality.** Every golden vector equals the Solidity encoding byte for byte. See SDKPROP-035 and SDKPROP-036.
13. **Typed failure.** Every expected failure is a discriminated `Result` failure, never a thrown exception. See SDKPROP-045 through SDKPROP-048.
14. **No string matching.** Failure classification never depends on message text or error-name parsing. See SDKPROP-022 and SDKPROP-049.
15. **Inert denials.** A denial returns no payload or preview, mutates no input, and emits nothing. See SDKPROP-050.
16. **Bigint and canonical addresses.** Value-bearing fields use `bigint`; addresses use the C-13 canonical form. See SDKPROP-014, SDKPROP-017, and SDKPROP-076.
17. **Purity.** No network, file, database, UI, clock, randomness, storage, or side effect exists. See SDKPROP-052 through SDKPROP-058.
18. **No presentation.** The preview contains no UI string, localization, formatting, or C-14 math. See SDKPROP-043 and SDKPROP-044.
19. **Version compatibility.** A breaking type or payload change requires a major version and a spec update; an ABI mismatch fails closed. See SDKPROP-059 through SDKPROP-061.
20. **No new protocol behavior.** C-15 defines no new action, protocol error, event, or effect. See SDKPROP-051 and SDKPROP-063 through SDKPROP-072.
21. **Traceability and public surface.** Every export cites its requirement ID, has a unit test, and is reachable only from the package entry point. See SDKPROP-073 through SDKPROP-075.
22. **Value representation.** Every value-bearing field uses `bigint`, every address is canonical, and no `number` or floating point enters a value-bearing field. See SDKPROP-076.

## Deterministic examples

Notation: `A1`, `B2`, `C3`, `D4`, and `E5` are distinct member addresses; `X` is an outsider; `T` is the treasury address; `R1` and `R2` are distinct relayers. Addresses are canonical lowercase `0x` plus 40 hexadecimal digits. Values are in base units (`bu`); `100 bu` means `100 * 10^18`. Times are Unix seconds. The payload fields are shown as a structured tuple; their encoded bytes are the canonical action payload and are pinned in the C-15 golden vector for the C-13 governance ABI, and must equal the Solidity encoding under SDKPROP-036. The exact hex literal is not normative in this spec because the C-13 ABI is generated; the golden vector pins it.

Default example context: snapshot `{A1, B2, C3}`, `N = 3`, `thresholdPercent = 50`, `requiredYes = 2`, `createdAt = 1767225600`, `durationSeconds = 604800`, `endTimestamp = 1767830400`, creator `A1`.

### Example 1: add a non-member

- Input: add `D4` with alias `dana` and approved value `100 bu`.
- Expected typed action: add member, target `D4`, alias present `dana`, approved value `100 * 10^18`.
- Expected payload fields: `("add-member", D4, present("dana"), 100 * 10^18)`.
- Expected preview: owner module `membership`, effect category `mint`, `N = 3`, `thresholdPercent = 50`, `requiredYes = 2`, `endTimestamp = 1767830400`, creator `A1`, `createdAt = 1767225600`.
- Expected encoding: golden vector `GV-ADD-001`; bytes equal to the Solidity encoding. See SDKPROP-004, SDKPROP-035, SDKPROP-036, SDKPROP-039, and SDKPROP-040.

### Example 2: change an approved value

- Input: change `B2` to `120 bu`.
- Expected payload fields: `("change-member-value", B2, 120 * 10^18)`.
- Expected preview: owner module `membership`, effect category `mint-or-burn`. The preview does not claim a mint or a burn; C-05 determines the direction at execution.
- Expected encoding: golden vector `GV-CHANGE-001`. See SDKPROP-005, SDKPROP-040, and SDKPROP-056.

### Example 3: remove a member

- Input: remove `C3`.
- Expected payload fields: `("remove-member", C3)`.
- Expected preview: owner module `membership`, effect category `burn`.
- Expected encoding: golden vector `GV-REMOVE-001`. See SDKPROP-006, SDKPROP-040, and SDKPROP-035.

### Example 4: spend treasury

- Input: recipient `X`, amount `120 bu`.
- Expected payload fields: `("spend-treasury", X, 120 * 10^18)`.
- Expected preview: owner module `treasury`, effect category `treasury-spend`; no proposal identifier appears in the payload.
- Expected encoding: golden vector `GV-SPEND-001`. See SDKPROP-007, SDKPROP-040, and SDKPROP-060.

### Example 5: change a scalar configuration parameter

- Input: `governance.approval-threshold` with absolute value `60`.
- Expected payload fields: `("change-configuration", "governance.approval-threshold", 60)`.
- Expected preview: owner module `governance`, effect category `configuration-change`.
- Expected encoding: golden vector `GV-CONFIG-SCALAR-001`. See SDKPROP-008, SDKPROP-009, SDKPROP-019, and SDKPROP-041.

### Example 6: add a relayer to the allowlist

- Input: `funding.relayer-allowlist`, operation `add`, relayer `R1`.
- Expected payload fields: `("change-configuration", "funding.relayer-allowlist", add, R1)`.
- Expected preview: owner module `funding`, effect category `configuration-change`.
- Expected encoding: golden vector `GV-CONFIG-ALLOWLIST-ADD-001`. A remove uses `GV-CONFIG-ALLOWLIST-REMOVE-001`. See SDKPROP-008 and SDKPROP-020.

### Example 7: static denials

- Add with member target `0x0000000000000000000000000000000000000000`: `InvalidActionAddress`.
- Spend with amount `0`: `InvalidActionAmount`.
- `governance.approval-threshold` with value `101`: `ConfigurationValueOutOfBounds`.
- `token.rust-rate` with `0` and with `2^256 - 1`: accepted; with `-1` and `2^256`: `ValueOutOfDomain`.
- Parameter `name` with value `example`: `UnknownConfigurationParameter`.
- `funding.relayer-allowlist` with scalar `100` and no operation or relayer: `InvalidConfigurationPayload`.
- Add with an extra free-text field: `InvalidActionPayload`.
- Add with an extra arbitrary contract-target field: `InvalidActionPayload`.
- Add with an extra selector field: `InvalidActionPayload`.
- Change configuration with an arbitrary contract-target field: `ActionTargetDenied`.
- Add with member target `0x00000000000000000000000000000000000000A1` (uppercase): `MalformedInput`.
- Spend with recipient `0x00000000000000000000000000000000000000FF` (uppercase form of the treasury): `MalformedInput` before the treasury comparison.
- Spend without a treasury address input or with the zero treasury address: `MalformedInput`.
- Add with approved value `-1`: `ValueOutOfDomain`, with no C-09 code.

See SDKPROP-012 through SDKPROP-021 and SDKPROP-048.

### Example 8: snapshot arithmetic

- `N = 3`, threshold `50` -> `requiredYes = 2`.
- `N = 5`, threshold `50` -> `requiredYes = 3`.
- `N = 3`, threshold `1` -> `requiredYes = 1`.
- `N = 3`, threshold `100` -> `requiredYes = 3`.
- `N = 3`, threshold `0` -> `InvalidCreationContext`.
- `N = 3`, threshold `101` -> `InvalidCreationContext`; `requiredYes` is not computed as 4.
- Creator `D4` outside the snapshot `{A1, B2, C3}` -> `InvalidCreationContext`.
- Empty snapshot `{}` -> `InvalidCreationContext` because the creator is absent.
- Snapshot with `0x00000000000000000000000000000000000000a1` twice: `MalformedInput`.
- Snapshot with `0x00000000000000000000000000000000000000A1` and `0x00000000000000000000000000000000000000a1`: `MalformedInput` for the non-canonical form before the duplicate check.
- `createdAt = 0`, `durationSeconds = 604800` -> accepted; `endTimestamp = 604800`.
- `durationSeconds = 0` -> `InvalidCreationContext`.
- `durationSeconds = -1` -> `ValueOutOfDomain`.
- `thresholdPercent = -1` -> `ValueOutOfDomain`.
- `durationSeconds = 1.5` (a `number`) at an untyped boundary -> `MalformedInput`; at the typed boundary a `number` does not type-check.
- `createdAt = 2^256 - 1`, `durationSeconds = 1` -> `InvalidCreationContext` because the derived `endTimestamp` overflows the representation domain.

See SDKPROP-025 through SDKPROP-028.

### Example 9: state-dependent cases are accepted at build time

- Add `D4` when `D4` is active: accepted; execution is owned by C-04.
- Change `B2` when `B2` is inactive: accepted; execution is owned by C-04.
- Remove `E5` when `E5` is inactive: accepted; execution is owned by C-04.
- Add `D4` with alias `dana` when `dana` is already used: accepted; alias uniqueness is owned by C-04.
- Spend `120 bu` when the treasury holds `50 bu`: accepted at build time; execution is owned by C-06.
- Add `R1` to the allowlist when `R1` is already present: accepted at build time; execution is owned by C-07.
- Remove `R2` from the allowlist when `R2` is absent: accepted at build time; execution is owned by C-07.

No live read occurs. See SDKPROP-023 and SDKPROP-072.

### Example 10: precedence

- Add with an arbitrary contract-target/selector field and a zero member target: `InvalidActionPayload`.
- Change configuration with an arbitrary contract-target/selector field and a zero address: `ActionTargetDenied`.
- Change configuration with an invalid form and a zero address: `InvalidConfigurationPayload`.
- Add with a zero member target and a zero approved value: `InvalidActionAddress`.
- Change configuration with an unknown parameter and an out-of-bounds value: `UnknownConfigurationParameter`.
- Add with an uppercase address and a zero approved value: `MalformedInput`.
- Add with a negative approved value and an arbitrary contract-target/selector field: `ValueOutOfDomain`.
- A runtime type outside the five with a negative value: `ValueOutOfDomain`; with an in-domain value: `UnsupportedProposalType`.

See SDKPROP-021 and SDKPROP-048.

### Example 11: determinism

- Two builds of Example 1 produce byte-identical canonical payloads.
- Changing the machine, locale, environment, or wall clock does not change the payload.
- A build with network, filesystem, database, clock, and entropy sources stubbed to fail still produces the same payload.

See SDKPROP-033, SDKPROP-052, SDKPROP-053, and SDKPROP-055.

### Example 12: preview has no presentation or tokenomics

- The preview for Example 1 contains `mint`, `membership`, the payload, and the creation-context values.
- It contains no localized label, no formatted amount, no display string, and no rust or supply projection.
- A consumer that wants a supply preview composes C-14 separately.

See SDKPROP-039, SDKPROP-043, and SDKPROP-044.

## Open decisions

No open decision blocks this spec. The C-15 interview and review are closed by Q-140 through Q-145, and the P0 constitutional conflict is resolved by Q-140 with the approved amendment to [`packages/sdk-proposals/constitution.md`](../../../packages/sdk-proposals/constitution.md).

Implementation choices that this spec does not decide, and that do not change protocol behavior, remain with the workspace instructions and [`docs/architecture/decisions.md`](../../architecture/decisions.md): function names, module format, Node runtime, package manager, concrete package name, the concrete byte-sequence type used by the public API, whether the preview is a separate call or part of the build result, and the exact fixture format for golden vectors.

C-16, C-24, C-26, C-31, and C-34 are not yet written. Their boundaries are referenced from the [capability map](../capability-map.md) and do not change a `SDKPROP` requirement. C-35 (E2E) is also not yet written; its scenarios consume the C-15 golden vectors and typed failures. C-33 owns the deployment manifest schema and the addresses; C-15 consumes only the C-13 generated ABI and defines no artifact schema.

## Test map

All tests are planned; no SDK package exists yet. Unit and golden tests make no live network call and use local fixtures only. Test names and metadata carry the requirement IDs they verify.

| Suite | Planned tests | Requirements |
|---|---|---|
| Action model and builders | `test_sdkprop_001_five_typed_builders`, `test_sdkprop_002_exact_payload_fields`, `test_sdkprop_003_no_lifecycle_fields`, `test_sdkprop_004_add_builder`, `test_sdkprop_005_change_value_builder`, `test_sdkprop_006_remove_builder`, `test_sdkprop_007_spend_builder`, `test_sdkprop_008_configuration_builder`, `test_sdkprop_009_configuration_mapping`, `test_sdkprop_010_builder_output`, `test_sdkprop_011_build_is_pure` | SDKPROP-001–SDKPROP-011 |
| Static validation | `test_sdkprop_012_payload_shape`, `test_sdkprop_013_no_target_or_selector`, `test_sdkprop_014_addresses`, `test_sdkprop_015_spend_recipient`, `test_sdkprop_016_positive_values`, `test_sdkprop_017_value_domain`, `test_sdkprop_018_known_parameter`, `test_sdkprop_019_configuration_bounds`, `test_sdkprop_020_allowlist_form`, `test_sdkprop_021_static_precedence`, `test_sdkprop_022_no_string_matching`, `test_sdkprop_023_no_state_dependent_denial` | SDKPROP-012–SDKPROP-023 |
| Snapshot-aware creation context | `test_sdkprop_024_creation_context`, `test_sdkprop_025_snapshot_set`, `test_sdkprop_026_creator_in_snapshot`, `test_sdkprop_027_required_yes`, `test_sdkprop_028_end_timestamp`, `test_sdkprop_029_advisory`, `test_sdkprop_030_limit_cooldown_out_of_scope`, `test_sdkprop_031_snapshot_is_caller_supplied` | SDKPROP-024–SDKPROP-031 |
| Canonical encoding | `test_sdkprop_032_generated_encoding`, `test_sdkprop_033_deterministic_encoding`, `test_sdkprop_034_encoding_values`, `test_sdkprop_035_golden_vectors`, `test_sdkprop_036_solidity_byte_equality`, `test_sdkprop_037_no_manual_calldata`, `test_sdkprop_038_encoding_version` | SDKPROP-032–SDKPROP-038 |
| Structured preview | `test_sdkprop_039_preview_fields`, `test_sdkprop_040_effect_category`, `test_sdkprop_041_owner_module`, `test_sdkprop_042_preview_payload_identity`, `test_sdkprop_043_no_ui_strings`, `test_sdkprop_044_no_tokenomics_math` | SDKPROP-039–SDKPROP-044 |
| Failure surface | `test_sdkprop_045_result_contract`, `test_sdkprop_046_c09_codes`, `test_sdkprop_047_sdk_only_codes`, `test_sdkprop_048_failure_precedence`, `test_sdkprop_049_no_string_matching_failures`, `test_sdkprop_050_denials_inert`, `test_sdkprop_051_no_protocol_error_redefinition` | SDKPROP-045–SDKPROP-051 |
| Purity | `test_sdkprop_052_no_network`, `test_sdkprop_053_no_persistence`, `test_sdkprop_054_platform_neutral`, `test_sdkprop_055_no_clock_or_randomness`, `test_sdkprop_056_pure_stateless`, `test_sdkprop_057_no_logging_or_secrets`, `test_sdkprop_058_no_dynamic_code_or_any` | SDKPROP-052–SDKPROP-058 |
| Versioning | `test_sdkprop_059_semver`, `test_sdkprop_060_breaking_change`, `test_sdkprop_061_abi_compatibility`, `test_sdkprop_062_ci_obligation` | SDKPROP-059–SDKPROP-062 |
| Boundaries | `test_sdkprop_063_governance_lifecycle_boundary`, `test_sdkprop_064_governance_actions_boundary`, `test_sdkprop_065_sdk_core_boundary`, `test_sdkprop_066_tokenomics_boundary`, `test_sdkprop_067_qr_boundary`, `test_sdkprop_068_ceremony_boundary`, `test_sdkprop_069_wallet_governance_boundary`, `test_sdkprop_070_dashboard_boundary`, `test_sdkprop_071_ci_boundary`, `test_sdkprop_072_execution_owner_boundary` | SDKPROP-063–SDKPROP-072 |
| Public API, traceability, and value representation | `test_sdkprop_073_tsdoc_requirement_id`, `test_sdkprop_074_export_tests`, `test_sdkprop_075_public_exports`, `test_sdkprop_076_bigint_and_addresses` | SDKPROP-073–SDKPROP-076 |

## References

- [Spec conventions](../README.md)
- [Docs constitution](../../constitution.md)
- [Capability map](../capability-map.md) (C-15)
- [Glossary](../../glossary.md)
- [Clarification log](../../clarification-log.md) (Q-140–Q-145)
- [SDK proposals constitution](../../../packages/sdk-proposals/constitution.md)
- [Packages instructions](../../../packages/AGENTS.md)
- [Client architecture](../../architecture/clients.md) (§8.3)
- [Containers](../../architecture/containers.md)
- [Architecture decisions](../../architecture/decisions.md)
- [Governance proposal lifecycle](../C-08-governance-proposals/spec.md) (C-08, accepted)
- [Governance actions and configuration](../C-09-governance-actions/spec.md) (C-09, accepted)
- [SDK core bindings](../C-13-sdk-core-bindings/spec.md) (C-13, accepted)
- [Tokenomics previews](../C-14-sdk-tokenomics-previews/spec.md) (C-14, accepted)
- [Membership registry](../C-04-membership-registry/spec.md) (C-04, accepted)
- [Membership supply changes](../C-05-membership-supply-changes/spec.md) (C-05, accepted)
- [Treasury custody and spending](../C-06-treasury-custody-and-spending/spec.md) (C-06, accepted)
- [Funding sponsorship](../C-07-funding-sponsorship/spec.md) (C-07, accepted)
- [Root `AGENTS.md`](../../../AGENTS.md)
