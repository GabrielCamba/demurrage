# Governance actions and configuration

**Status:** accepted
**Area:** GOVERNANCE
**Requirement IDs:** GOVERNANCE-042–GOVERNANCE-088
**Last updated:** 2026-12-07

## Context

C-08 defines the lifecycle of a proposal: who is allowed to create one, the snapshot, the tally, the approval condition, execution, idempotency, and retry. This spec defines the other half of a proposal: the typed action it carries and the effect a passed action is allowed to apply.

The action set is closed. A proposal carries exactly one action of one of five types: add member, change member value, remove member, spend treasury, or change configuration. Any other type, arbitrary calldata, arbitrary target, and free-text content are denied. The proposal is its action; v1 has no description, metadata, or attachment stored on chain.

Configuration is a closed set of named parameters. Each parameter has one stable identifier, one owner module, one type, one inclusive range, and one effect. A configuration action changes exactly one parameter to an absolute value. The five governance parameters, the rust rate, the three funding limits, and the relayer allowlist are the complete set.

C-08 owns creation eligibility, the proposal limit, the cooldown, the member snapshot, `N`, the threshold fixed at creation, the required yes count, the voting window, the tally, passage, execution, idempotency, and retry. This spec owns the allowed types, payload shapes, the static payload validation that C-08 invokes at creation, the effects, the configuration bounds, the configuration and allowlist events that C-07 delegates here, and the errors of the payload and of the allowlist mutation.

The behavior here applies the [governance constitution](../../../contracts/governance/constitution.md): allowed proposal types only, no arbitrary calldata, permissionless idempotent execution, and bounded configuration. It also applies the membership, token, treasury, and funding constitutions for the effects those modules own. Decisions Q-110 to Q-113 in the [clarification log](../../clarification-log.md) fix the granularity, the allowlist mutation, the absolute-value semantics, and the validation boundary used here.

C-08 already occupies `GOVERNANCE-001` to `GOVERNANCE-041`. This spec continues at `GOVERNANCE-042` and does not reuse or renumber an existing identifier, as required by the [spec conventions](../README.md).

## Scope and non-goals

In scope:

- The five allowed action types and the denial of every other type.
- The exact payload of each action type, the single owner module, and the authorized effect.
- The single-action rule, the denial of free text, arbitrary calldata, arbitrary targets, and multi-parameter configuration.
- The normative table of configuration parameters: stable identifier, owner module, type, bounds, and effect.
- Configuration effects for governance parameters, the rust rate, funding limits, and the relayer allowlist, with links to the owning specs.
- Static payload validation at creation and the boundary with state-dependent validation at execution.
- The C-09 payload errors, the allowlist errors that C-09 defines and funding raises at execution, the configuration and allowlist events, and the action invariants.
- Deterministic examples for every action type, for the bounds, for the denials, and for the creation-versus-execution boundary.

Non-goals:

- Lifecycle, creation eligibility, the proposal limit, the cooldown, the snapshot, the tally, the approval threshold arithmetic, voting, passage, execution, idempotency, and retry; see C-08 [`C-08-governance-proposals/spec.md`](../C-08-governance-proposals/spec.md).
- The internal effects of add, change, and remove, including preconditions, execution-time value capture, burns, and socialization; see C-04 and C-05.
- Treasury custody, the spend checks, accounting, sync, and the treasury's own record of a used proposal identifier; see C-06.
- Deposits, sponsorship charges, budget accounting, fixed windows, and relayer authentication; see C-07 and C-20.
- The rust formula, rate compounding, precision, settlement, and the piecewise rate history; see C-01.
- Membership records, address identity, aliases, approved values, and rejoin mechanics; see C-04.
- Genesis gas, the protocol owner, and factory creation; see C-11 and C-12.
- Proposal builders, previews, QR, wallet, dashboard, indexer, and API behavior; see C-15, C-16, C-26, and C-31.
- Code, stack, function names, signatures, storage layout, and libraries.

Ownership boundary: C-08 invokes the C-09 validation at creation and propagates its error unchanged (GOVERNANCE-003 and GOVERNANCE-013). C-09 must not define the lifecycle, the snapshot, the tally, or the execution record. C-04, C-05, C-06, C-07, and C-01 own the internal mechanics of their effects; C-09 defines which effect is authorized and its bounds.

## Actors and permissions

| Actor | Allowed | Denied |
|---|---|---|
| Active member | Create any of the five allowed types within the C-08 proposal limit and cooldown; vote; execute an approved proposal | Create as an outsider or inactive member; carry free text, arbitrary calldata, an arbitrary target, or more than one action; bundle configuration parameters |
| Governance module | Call the owner module of the declared action; set a governance parameter; pass the executing proposal identifier to the treasury | Call an arbitrary contract or selector; call the treasury for a non-spend action; call membership for a configuration action; hold community funds |
| Membership module | Apply add, change, and remove under C-04 and the C-05 supply effect | Spend treasury funds; change configuration; vote; mint or burn outside an executed membership action |
| Treasury module | Apply a proposal-bound spend under C-06 | Mint or burn; change configuration; change membership; verify proposal passage |
| Token module | Apply the rust rate change under C-01 | Change any other parameter; spend treasury funds; change membership |
| Funding module | Apply the per-transaction cap, per-member rate limit, rate-limit period, and relayer allowlist under C-07 | Spend community tokens; change membership; change a governance or token parameter |
| Any address | Execute an approved proposal under C-08; read state | Create a proposal without active membership; vote without membership; change configuration or the allowlist directly |

An active member is allowed to propose any allowed type. C-08 owns eligibility, the per-address proposal limit, and the cooldown; C-09 defines no per-type eligibility restriction.

## State and data

An action is the typed content of a proposal. It has one type, one payload, and one owner module.

| Item | Meaning |
|---|---|
| Action type | One of add member, change member value, remove member, spend treasury, or change configuration. |
| Action payload | The exact field set defined for the action type. No free-text, metadata, or arbitrary byte field exists. |
| Owner module | The only module an action is allowed to call: membership for the three membership types, treasury for a spend, and the module that owns the changed parameter for a configuration action. |
| Executing proposal identifier | The C-08 proposal identifier of the proposal being executed. The treasury spend uses it; it is not a payload field. |
| Configuration parameter | A stable identifier from the configuration parameter table. |
| Configuration value | The new absolute value of one scalar parameter, or the add or remove operation and relayer address for the allowlist. |

Action payloads:

| Action type | Payload fields | Owner module | Authorized effect |
|---|---|---|---|
| Add member | Target address, optional alias, approved value | Membership | C-05 add or rejoin: create or reactivate the record, apply the alias under C-04, mint the approved value, increase the supply target |
| Change member value | Target address, new approved value | Membership | C-05 value change: set the value; mint the positive delta or burn the negative delta against the value in force at execution |
| Remove member | Target address | Membership | C-05 removal: mark inactive, set the value to zero, burn the value in force at execution |
| Spend treasury | Recipient address, amount | Treasury | C-06 proposal-bound transfer of the amount to the recipient; record the executing proposal identifier |
| Change configuration | Parameter identifier and new absolute scalar value, or the relayer allowlist identifier, one operation (add or remove), and one relayer address | Module owning the parameter | Set the named parameter under its owner spec |

### Configuration parameters

The identifiers and bounds in this table are normative. Every bound is inclusive.

| Stable identifier | Owner module | Type and unit | Bounds | Effect at execution |
|---|---|---|---|---|
| `governance.approval-threshold` | Governance | Integer percentage points | 1–100 | Sets the approval threshold C-08 uses for proposals created after execution. |
| `governance.voting-duration` | Governance | Seconds | 3600–2592000 | Sets the voting duration C-08 uses for proposals created after execution. |
| `governance.proposal-limit` | Governance | Integer proposal count | 1–20 | Sets the maximum proposals per active member per rolling window used at creation after execution. |
| `governance.rolling-window` | Governance | Seconds | 3600–2592000 | Sets the rolling window used by the proposal limit after execution. |
| `governance.creation-cooldown` | Governance | Seconds | 0–604800 | Sets the cooldown between creations used at creation after execution. |
| `token.rust-rate` | Token | Integer in units of `1e-18` of the annual nominal rate | 0–`2^256 - 1`; a negative value is out-of-domain and is denied before C-09 validation under GOVERNANCE-088; no protocol maximum below the domain | Sets the annual nominal rust rate; C-01 applies it immediately and piecewise at execution. |
| `funding.per-transaction-cap` | Funding | Native-coin base units | 1–`2^256 - 1`; no universal default | Sets the maximum sponsorship for one transaction. |
| `funding.per-member-rate-limit` | Funding | Native-coin base units | 1–`2^256 - 1`; no universal default | Sets the maximum sponsorship for one member in one rate-limit window. |
| `funding.rate-limit-period` | Funding | Seconds | 1–`2^256 - 1`; no universal default | Sets the rate-limit window length and, on execution, starts a new anchored window under C-07. |
| `funding.relayer-allowlist` | Funding | Set of distinct non-zero addresses | Any size, including zero entries; entries must be non-zero and unique | Adds or removes exactly one relayer; an empty allowlist denies every sponsorship. |

The default values for the governance parameters are owned by C-08 and C-11, not by this table: 50%, 7 days, 2 proposals, 7 days, and 24 hours. This spec fixes only the bounds. The initial rust rate and the initial funding limits and allowlist are ceremony inputs owned by C-11; this spec fixes only their domains and later-change rules.

## Requirements

### Allowed types and action model

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| GOVERNANCE-042 | The allowed action set must contain exactly five types: add member, change member value, remove member, spend treasury, and change configuration. No other type, generic action, fallback action, or escape hatch is allowed. C-08 owns the denial with `ProposalTypeDenied`; this spec defines the set that denial enforces. | Each of the five types with a valid payload is allowed; a sixth type, including change alias, set name, set symbol, set decimals, set initial members, and arbitrary call, is denied with the C-08 error; no proposal outside the five is recorded; a denial changes no state and emits no event. | Planned unit and fuzz test `test_allowed_action_set` (GOVERNANCE-042). |
| GOVERNANCE-043 | An action must match exactly one payload shape in the State and data table. C-08 owns the rule that a proposal carries one action; this requirement fixes that the single action cannot combine two payload shapes or carry free text. For the four non-configuration types, a payload with a missing field, an extra field, fields from two types, free text, a description, metadata, an attachment, or arbitrary bytes must be denied with `InvalidActionPayload`. A change-configuration action that carries a recognized parameter identifier is governed by GOVERNANCE-064, and its form errors are `InvalidConfigurationPayload`, except a target or selector field, which is governed by GOVERNANCE-044. A change-configuration action with no recognizable parameter identifier is denied with `InvalidActionPayload`. The action is the only proposal content; no free-text field exists. | Each non-configuration type's exact field set is accepted; a missing field and an extra field are denied with `InvalidActionPayload`; a payload mixing add and spend fields is denied; a description field and a byte blob are denied. A configuration payload with a recognized identifier and an extra non-target field is denied with `InvalidConfigurationPayload`; one with a target or selector field is denied with `ActionTargetDenied`; one with no recognizable identifier is denied with `InvalidActionPayload`. Nothing is recorded and no event is emitted. | Planned unit and fuzz test `test_action_payload_shape` (GOVERNANCE-043). |
| GOVERNANCE-044 | An action must not name a contract, address, selector, or calldata to call. The called module must be the owner module fixed by the action type and, for configuration, by the parameter identifier. An action that names a target, a selector, or arbitrary calldata must be denied with `ActionTargetDenied`. | No accepted payload contains a target or selector; an action naming an arbitrary contract, the token for an add, the treasury for a parameter change, or a raw call is denied; only the owner modules in the payload table are reachable; a denial records nothing. | Planned unit and fuzz test `test_no_arbitrary_target` (GOVERNANCE-044). |
| GOVERNANCE-045 | A change-configuration action must carry exactly one parameter identifier and one new absolute value. For the relayer allowlist it must carry exactly one operation, add or remove, and one relayer address. More than one parameter, a batch, a full-list replacement, or a mixed add-and-remove payload must be denied with `InvalidConfigurationPayload`. | One parameter is allowed; two parameters are denied; a full-list replacement is denied; add and remove in one action are denied; nothing is recorded and no event is emitted. | Planned unit and fuzz test `test_one_configuration_parameter` (GOVERNANCE-045). |
| GOVERNANCE-046 | At creation, C-09 must validate only static payload conditions: the type is in the allowed set; the payload shape is exact; each required address is valid under this spec; each amount and approved value is positive; the configuration parameter is known; and the configuration value is within its bounds. C-09 must not read membership status, alias uniqueness, treasury balance, allowlist membership, or token supply at creation. A static failure must be denied with the C-09 error, and C-08 must propagate that error unchanged under its creation precedence. | Each static failure produces its C-09 error before cooldown and proposal limit are evaluated; a statically valid payload with a state-invalid target is accepted at creation; no state read changes the result; a denied creation consumes no proposal identifier, count, cooldown, or event. | Planned unit and integration test `test_static_validation_at_creation` (GOVERNANCE-046). |
| GOVERNANCE-047 | The owner module must validate every state-dependent condition at execution: active, inactive, or absent membership; alias uniqueness; the active value total; token supply and rust limits; treasury spendable balance and the used proposal identifier; and allowlist membership. C-09 must not require these checks at creation. An execution failure must revert the action, leave the proposal approved and retryable under C-08, and propagate the owner module error unchanged; C-09 defines no wrapper error. | A statically valid add of an active member is accepted and later denied at execution with the C-04 error; the proposal stays approved; a retry after the member is removed succeeds; no C-09 error wraps a C-04, C-05, C-06, C-07, C-03, or C-01 error. | Planned integration test `test_state_validation_at_execution` (GOVERNANCE-047). |
| GOVERNANCE-048 | An action effect must apply only during a successful execution. Creation and voting must not call an owner module, mint, burn, transfer, change a parameter, or change the allowlist. The effect must be part of the single successful execution; C-08 owns execution, idempotency, and retry. | Creation and voting change no external module state and emit no action event; execution applies the effect once; a second execution is denied with the C-08 `AlreadyExecuted` error; a revert leaves no effect and no action event. | Planned integration and invariant test `test_effect_only_on_execution` (GOVERNANCE-048). |
| GOVERNANCE-049 | An action must produce only its declared effect. Add, change, and remove must affect only membership and the C-05 supply effect; spend must affect only the C-06 transfer and spend record; configuration must affect only the named parameter of its owner module. No action is allowed to change another parameter, mint or burn outside a membership action, move treasury funds outside a spend, or change membership outside the three membership types. | A spend changes no supply, membership, allowance, or configuration; an add changes no treasury or funding state; a configuration change changes no membership, supply, treasury, or other parameter; the allowlist changes only through its own parameter. | Planned invariant test `test_effect_isolation` (GOVERNANCE-049). |

### Add member

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| GOVERNANCE-050 | An add-member action must carry exactly a target address, an optional alias, and an approved value. The alias must be carried unchanged; an absent or empty alias must remain absent under C-04. No other field is allowed. | Address, value, and address, alias, and value payloads are allowed; an extra field is denied with `InvalidActionPayload`; an empty alias is treated as absent and is not invented by C-09. | Planned unit test `test_add_payload` (GOVERNANCE-050). |
| GOVERNANCE-051 | The add-member static validation must require a non-zero target address and a positive approved value. The zero address must be denied with `InvalidActionAddress`; a zero approved value must be denied with `InvalidActionAmount`. A negative or otherwise out-of-domain approved value is denied under GOVERNANCE-088 and produces no C-09 error. C-09 excludes only the zero address as a membership target; C-04 owns membership eligibility and does not exclude the treasury address. Alias content and uniqueness must not be validated by C-09. | The zero address is denied; a zero value is denied; value 1 and the base-unit maximum are allowed; a negative value is denied under GOVERNANCE-088; a duplicate alias is accepted at creation; the treasury address is accepted as a non-zero target; alias validity is left to C-04; no state changes on denial. | Planned boundary and fuzz test `test_add_static_validation` (GOVERNANCE-051). |
| GOVERNANCE-052 | On successful execution, an add-member action must call membership under C-04 and C-05, create an active record for a non-member or reactivate the inactive record, apply the alias under C-04, and mint exactly the approved value to the member. The supply target must increase by the approved value. No other module or effect is allowed. | A non-member becomes active with the alias and value; an inactive member rejoins with the full payload value, not a net or former value; the mint equals the payload; the supply target increases by the payload; no treasury or funding state changes. | Planned integration test `test_add_effect` (GOVERNANCE-052). |
| GOVERNANCE-053 | An add-member action for an inactive address must be allowed at creation and must rejoin under C-05. An add for an address that is active at execution must be denied by C-04 with its active-target error; C-09 must not deny it at creation. | An inactive target is accepted at creation and rejoins at execution; an active target is accepted at creation and denied at execution with the C-04 error; the proposal remains approved; after removal, a retry succeeds. | Planned integration test `test_add_rejoin_and_active_target` (GOVERNANCE-053). |

### Change member value

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| GOVERNANCE-054 | A change-member-value action must carry exactly a target address and a new approved value. No other field is allowed. | Address and value are accepted; an extra field is denied with `InvalidActionPayload`; no other payload shape is accepted. | Planned unit test `test_change_value_payload` (GOVERNANCE-054). |
| GOVERNANCE-055 | The change-member-value static validation must require a non-zero target address and a positive approved value. The zero address must be denied with `InvalidActionAddress`; a zero value must be denied with `InvalidActionAmount`. A negative or otherwise out-of-domain approved value is denied under GOVERNANCE-088 and produces no C-09 error. C-09 excludes only the zero address as a membership target; C-04 owns membership eligibility and does not exclude the treasury address. C-09 must not check active status or the value in force. | Zero address and zero value are denied; value 1 and the base-unit maximum are allowed; a negative value is denied under GOVERNANCE-088; an inactive target is accepted at creation; the treasury address is accepted as a non-zero target; no state changes on denial. | Planned boundary test `test_change_value_static_validation` (GOVERNANCE-055). |
| GOVERNANCE-056 | On successful execution, membership must set the approved value to the payload value under C-04 and apply the C-05 signed delta against the value in force at execution: a payload above the value in force mints the difference, a payload below burns the difference, and an equal payload applies a zero delta and is allowed. Direction must be determined at execution, not at creation. A payload equal to the value in force must not be denied. | 100 to 120 mints 20; 120 to 80 burns 40; 120 to 120 emits the C-04 event with equal values and no supply event; a proposal created as a raise that executes after a prior reduction mints the recomputed difference; no other module changes. | Planned unit and integration test `test_change_value_effect` (GOVERNANCE-056). |

### Remove member

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| GOVERNANCE-057 | A remove-member action must carry exactly a target address. No other field is allowed. | An address-only payload is accepted; an extra field is denied with `InvalidActionPayload`; no other payload shape is accepted. | Planned unit test `test_remove_payload` (GOVERNANCE-057). |
| GOVERNANCE-058 | The remove-member static validation must require a non-zero target address. The zero address must be denied with `InvalidActionAddress`. C-09 excludes only the zero address as a membership target; C-04 owns membership eligibility and does not exclude the treasury address. C-09 must not check active status or the value in force. | The zero address is denied; an active address and an inactive address are both accepted at creation; the treasury address is accepted as a non-zero target; no state changes on denial. | Planned boundary test `test_remove_static_validation` (GOVERNANCE-058). |
| GOVERNANCE-059 | On successful execution, membership must mark the member inactive, set the current approved value to zero, and burn the value in force at execution under the C-05 removal-burn rules. A capped burn must still apply the removal. The alias must be retained under C-04. No other effect is allowed. | A removal makes the record inactive with value zero and burns the execution-time value; a capped burn still removes the member; a balance above the burn target remains under C-03 and C-05; no treasury or funding state changes. | Planned integration test `test_remove_effect` (GOVERNANCE-059). |

### Spend treasury

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| GOVERNANCE-060 | A spend-treasury action must carry exactly a recipient address and a positive amount. It must not carry a proposal identifier; the identifier passed to the treasury must be the executing proposal's identifier supplied by C-08. A payload carrying an identifier or any extra field must be denied with `InvalidActionPayload`. | Recipient and amount are accepted; an identifier field is denied; the treasury receives exactly the executing proposal identifier; no other field is accepted. | Planned unit test `test_spend_payload` (GOVERNANCE-060). |
| GOVERNANCE-061 | The spend static validation must require a recipient that is non-zero and not the treasury, and a positive amount. The zero address and the treasury address must be denied with `InvalidActionAddress`; a zero amount must be denied with `InvalidActionAmount`. A negative or otherwise out-of-domain amount is denied under GOVERNANCE-088 and produces no C-09 error. C-09 must not read the treasury balance or membership. | The zero recipient and the treasury recipient are denied; amount 1 and the base-unit maximum are allowed; a zero amount is denied; a negative amount is denied under GOVERNANCE-088; an outsider recipient is accepted; no balance or membership read changes the result. | Planned boundary and access-control test `test_spend_static_validation` (GOVERNANCE-061). |
| GOVERNANCE-062 | On successful execution, governance must call the treasury under C-06 with the recipient, the amount, and the executing proposal identifier. The treasury must transfer the amount as a proposal-bound spend and record the identifier. Any non-zero recipient other than the treasury must be allowed, including a non-member; C-09 must not consult membership. The spend must not mint, burn, create or consume an allowance, or change the rust rate. | A transfer to a member and to an outsider both succeed; `TreasurySpend` reports the executing identifier; supply, allowance, and the rust rate are unchanged; no membership call is made. | Planned integration test `test_spend_effect` (GOVERNANCE-062). |
| GOVERNANCE-063 | The treasury spendable balance and the used proposal identifier must be checked only by C-06 at execution. An insufficient balance or a duplicate identifier must revert the whole spend, record no identifier, and leave the proposal approved and retryable under C-08. C-09 must not deny the payload for either condition. | A spend above the balance is accepted at creation and denied at execution with the C-06 error; a retry after the balance grows succeeds; a duplicate identifier is denied by C-06; no identifier is recorded on failure. | Planned integration test `test_spend_execution_balance` (GOVERNANCE-063). |

### Configuration

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| GOVERNANCE-064 | A change-configuration action must carry exactly one parameter identifier and one new absolute value. For the relayer allowlist it must carry the parameter identifier, one operation (add or remove), and one relayer address. The value must be absolute; a delta, a relative change, or an expected-current value field must be denied with `InvalidConfigurationPayload`. A payload that carries the allowlist identifier with a scalar value field, or a scalar parameter identifier with an operation or relayer address field, must be denied with `InvalidConfigurationPayload`. An extra field that names a contract, address, selector, or calldata is denied with `ActionTargetDenied` under GOVERNANCE-044; any other extra or missing field on a recognized change-configuration action is an invalid configuration form and must be denied with `InvalidConfigurationPayload`. | Identifier and value are accepted; a delta or an expected-current field is denied; an allowlist add and an allowlist remove are accepted; a full-list replacement is denied; an allowlist identifier with a scalar value is denied; a scalar identifier with an operation or relayer address is denied; a target or selector field is denied with `ActionTargetDenied`; any other extra or missing field is denied with `InvalidConfigurationPayload`; no other field is accepted. | Planned unit and fuzz test `test_configuration_payload` (GOVERNANCE-064). |
| GOVERNANCE-065 | Only the parameters in the configuration parameter table are allowed. An unknown identifier must be denied with `UnknownConfigurationParameter`. Name, symbol, decimals, initial members, contract addresses, the protocol owner, the genesis gas amount, and every other field outside the table are not configuration parameters and must be denied as unknown. | Each table identifier is accepted; `name`, `symbol`, `decimals`, `initial-members`, `token-address`, `treasury-address`, `protocol-owner`, `genesis-gas-amount`, and an arbitrary identifier are denied; no state changes. | Planned unit and boundary test `test_configuration_parameter_set` (GOVERNANCE-065). |
| GOVERNANCE-066 | Every configuration value must be within the inclusive bounds in the configuration parameter table. A value outside its bounds must be denied with `ConfigurationValueOutOfBounds`; a zero duration, a zero proposal limit, a zero funding cap, a zero rate limit, and a zero period are outside their bounds and must be denied. The bounds apply at creation. A value outside the payload's value domain is governed by GOVERNANCE-088, not by this requirement. | Each parameter at its lower and upper bound is accepted; one below and one above are denied; zero is denied where the bound excludes zero; an out-of-domain value is denied under GOVERNANCE-088 and produces no C-09 bounds error; no state changes on denial. | Planned boundary and fuzz test `test_configuration_bounds` (GOVERNANCE-066). |
| GOVERNANCE-067 | A configuration action that sets a scalar parameter to its current value must be allowed. It must execute successfully and must emit the owner module configuration event with equal previous and new values. It must not be denied as a no-op. The relayer allowlist has no same-value form; an add of an existing relayer and a remove of an absent relayer are governed by GOVERNANCE-079. | The same value for each scalar parameter is accepted and emitted with equal values; no other effect occurs; no denial is raised. For the allowlist, an add of an existing relayer and a remove of an absent relayer are denied under GOVERNANCE-079, not treated as same-value changes. | Planned unit and event test `test_configuration_same_value` (GOVERNANCE-067). |
| GOVERNANCE-068 | Execution of a configuration action must apply the payload's declared change. For a scalar parameter, execution must write the absolute payload value, overwriting any value set by an earlier execution, and execution must not be denied because the current value differs from the value at creation. For the relayer allowlist, execution must apply the single add or remove operation to the set; the operation is not an absolute list value and does not replace the set. Scalar values and allowlist operations apply in execution order; the later execution determines the resulting scalar value or set state. | Two scalar proposals, 50 to 60 and 50 to 70, execute in order and the final value is 70; in reverse order the final value is 60; neither is denied for a stale expected value; both emit events with their actual previous values. An allowlist add followed by a remove leaves the address absent; a remove followed by an add leaves it present; neither operation replaces the whole set. | Planned unit and integration test `test_configuration_execution_order` (GOVERNANCE-068). |
| GOVERNANCE-069 | A configuration change must not alter any value that C-08 fixes at creation, and must not recalculate a settled sponsorship or a recorded charge. C-08 owns the fixed proposal values and their timing, and C-07 owns settled sponsorship and window transition. A configuration change applies only to behavior after its execution. | An existing proposal's fixed values are unchanged after a configuration change; a settled sponsorship is unchanged; no retroactive recomputation occurs. | Planned integration test `test_configuration_future_only` (GOVERNANCE-069). |
| GOVERNANCE-070 | A configuration action must not require or read any precondition beyond the static validation and, for the relayer allowlist, the add-or-remove membership condition. It must not depend on membership status, member count, treasury balance, token supply, rust accrual, funding usage, or another proposal. It must execute against the named parameter alone. | A governance parameter change executes with zero active members, an empty treasury, and no funding; a funding change executes with no members; an allowlist change executes with no sponsorship; no unrelated state is read or changed. | Planned integration test `test_configuration_no_extra_precondition` (GOVERNANCE-070). |
| GOVERNANCE-071 | The governance parameters must be exactly `governance.approval-threshold`, `governance.voting-duration`, `governance.proposal-limit`, `governance.rolling-window`, and `governance.creation-cooldown`, with the bounds in the configuration parameter table. They must be changeable only through a change-configuration action; no other action and no direct call is allowed to change them. C-08 owns when the stored value is read and which creation uses which value. | Each identifier changes through a proposal; an attempt through another action or a direct call is denied; values outside the bounds are denied at creation. | Planned unit and integration test `test_governance_parameter_bounds` (GOVERNANCE-071). |
| GOVERNANCE-072 | The rust rate parameter must be `token.rust-rate`, an integer in units of `1e-18` of the annual nominal rate. It must be non-negative and must have no protocol maximum. A negative value is outside the value domain and is denied under GOVERNANCE-088; C-09 defines no bounds error for it. Zero must be allowed. | Zero is allowed; one `1e-18` unit is allowed; the domain maximum is allowed; a negative value is denied under GOVERNANCE-088 and produces no C-09 error; no protocol maximum below the domain exists; no state changes on denial. | Planned boundary and fuzz test `test_rust_rate_domain` (GOVERNANCE-072). |
| GOVERNANCE-073 | On successful execution, the token must set the rust rate to the payload value. C-01 owns the immediate, piecewise application, the absence of retroactive effect, accrual, precision, checkpoint, and settlement. The token must emit `RustRateChanged` as defined by C-01. A change to the same rate must be allowed and must emit the event. The execution timestamp is the effective timestamp for the rate change; the field name and definition are owned by C-01. | The stored rate equals the payload after execution; `RustRateChanged` reports the previous rate, the new rate, and the execution timestamp; the same rate emits equal values; no state other than the rate and its event changes; a negative rate is denied under GOVERNANCE-088. | Planned unit and golden-vector test `test_rust_rate_effect` (GOVERNANCE-073). |
| GOVERNANCE-074 | The per-transaction cap must be `funding.per-transaction-cap`, a positive native-coin amount. There must be no universal default and no protocol maximum below the native amount domain. A zero value must be denied with `ConfigurationValueOutOfBounds`; an out-of-domain value is denied under GOVERNANCE-088. | The minimum positive amount and the domain maximum are accepted; zero is denied; no default is applied; an out-of-domain value is denied under GOVERNANCE-088; no state changes on denial. | Planned boundary test `test_funding_cap` (GOVERNANCE-074). |
| GOVERNANCE-075 | The per-member rate limit must be `funding.per-member-rate-limit`, a positive native-coin amount per member per rate-limit window. There must be no universal default and no protocol maximum below the native amount domain. A zero value must be denied with `ConfigurationValueOutOfBounds`; an out-of-domain value is denied under GOVERNANCE-088. | The minimum positive amount and the domain maximum are accepted; zero is denied; no default is applied; an out-of-domain value is denied under GOVERNANCE-088; a denial changes no funding state. | Planned boundary test `test_funding_member_limit` (GOVERNANCE-075). |
| GOVERNANCE-076 | The rate-limit period must be `funding.rate-limit-period`, a positive number of seconds. There must be no universal default and no protocol maximum below the native domain. A zero period must be denied with `ConfigurationValueOutOfBounds`; an out-of-domain value is denied under GOVERNANCE-088. On execution, a period change must set the window anchor to the execution timestamp, start a new window, and exclude usage from the previous period, as defined by C-07. | One second and the domain maximum are accepted; zero is denied; an out-of-domain value is denied under GOVERNANCE-088; after a period change at `t`, the first charge after the change starts a new window and prior usage does not count; no retroactive charge is created. | Planned unit and boundary test `test_funding_period` (GOVERNANCE-076). |
| GOVERNANCE-077 | A funding configuration change must apply only to sponsorship charges executed after it. A charge already settled must not be recalculated, and usage already recorded must be treated as defined by C-07. The values in force at a charge's execution point must be the ones C-07 uses under FUNDING-021. | A charge before the change uses the old cap, limit, and period; a charge after uses the new value; a settled charge is unchanged; a period change does not re-window prior charges retroactively. | Planned integration test `test_funding_future_only` (GOVERNANCE-077). |
| GOVERNANCE-078 | A relayer-allowlist change must carry the `funding.relayer-allowlist` identifier, exactly one operation, add or remove, and exactly one relayer address. A full-list replacement is a payload that carries a list or set field, or more than one address. An empty-list payload is a payload that carries the identifier with an empty list or set field, or with no address field, instead of one operation and one address. A full-list replacement, a batch, an empty-list payload, or a payload with extra or missing fields must be denied with `InvalidConfigurationPayload`. | Add and remove are accepted; a replacement and a batch are denied; an empty-list payload is denied; a payload with an extra or missing field is denied with `InvalidConfigurationPayload`; no other field is accepted. | Planned unit test `test_allowlist_payload` (GOVERNANCE-078). |
| GOVERNANCE-079 | An add of an address already on the allowlist must be denied at execution with `RelayerAlreadyOnAllowlist`. A remove of an address not on the allowlist must be denied at execution with `RelayerNotOnAllowlist`. Both conditions are state-dependent and must not be denied at creation. A denial must leave the allowlist unchanged and emit no allowlist event; C-08 keeps the proposal approved. | A duplicate add is accepted at creation and denied at execution; an absent remove is accepted at creation and denied at execution; the allowlist is unchanged in both cases; no event is emitted; the proposal stays approved. | Planned unit and integration test `test_allowlist_duplicate_and_absent` (GOVERNANCE-079). |
| GOVERNANCE-080 | The allowlist must contain only distinct non-zero addresses. An add or remove of the zero address must be denied at creation with `InvalidActionAddress`. C-09 excludes only the zero address; any other non-zero address, including a contract or system address, is allowed, and C-07 owns whether it can operate as a relayer. Duplicates must not be created. The allowlist must have no maximum size and must be allowed to become empty by removing its last entry. | The zero address is denied for add and remove; a non-zero contract or system address is accepted at creation; a duplicate add is denied at execution; no duplicate entry is stored; zero entries are allowed after removing the last relayer; no maximum size is enforced. | Planned boundary and invariant test `test_allowlist_integrity` (GOVERNANCE-080). |
| GOVERNANCE-081 | On successful execution, funding must add or remove the relayer. An empty allowlist must deny every sponsorship under FUNDING-013 until an add executes. The allowlist must be independent of membership under FUNDING-014. The change must apply only to charges after execution. | An add allows the relayer for later charges; a remove denies it; an empty allowlist denies all sponsorships; an outsider relayer is allowed if listed and a member is denied if not listed; an earlier charge is unchanged. | Planned integration test `test_allowlist_effect` (GOVERNANCE-081). |

### Errors, events, and observability

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| GOVERNANCE-082 | This spec must define the creation payload errors `InvalidActionPayload`, `ActionTargetDenied`, `InvalidActionAddress`, `InvalidActionAmount`, `UnknownConfigurationParameter`, `ConfigurationValueOutOfBounds`, and `InvalidConfigurationPayload`, and the execution allowlist errors `RelayerAlreadyOnAllowlist` and `RelayerNotOnAllowlist`. For a change-configuration action that carries a recognized parameter identifier, the configuration form errors are `InvalidConfigurationPayload`; `InvalidActionPayload` applies to the four non-configuration types and to a configuration payload that cannot be recognized as a change-configuration action. The two allowlist errors are defined here because C-09 owns the allowlist change; funding raises them when it applies the action, and C-07 references them. When more than one creation error holds, the first check in this order must determine the error: type allowed (C-08 error); action class decodability (`InvalidActionPayload`); target or selector (`ActionTargetDenied`); configuration form (`InvalidConfigurationPayload`); address validity (`InvalidActionAddress`); amount or value validity (`InvalidActionAmount`); parameter known (`UnknownConfigurationParameter`); value within bounds (`ConfigurationValueOutOfBounds`). A denial must change no state and emit no event. | Each error is produced by its condition; overlapping failures follow the stated order; a type failure reports the C-08 error before any C-09 error; an extra field on a configuration action reports `InvalidConfigurationPayload`, while an extra field on a non-configuration action reports `InvalidActionPayload`; an out-of-domain value produces no C-09 error; no state or event changes. | Planned unit and fuzz test `test_payload_error_set` (GOVERNANCE-082). |
| GOVERNANCE-083 | An execution failure from membership, token, treasury, or funding must propagate unchanged. C-09 must define no wrapper, normalization, or replacement for `AlreadyActiveMember`, `NotActiveMember`, `NotMember`, `AliasTaken`, `InvalidApprovedValue`, `ActiveValueOverflow`, a C-03 supply error, a C-01 rust error, `InsufficientBalance`, `DuplicateProposalId`, `TreasuryRecipientDenied`, or any other owner error. C-08 must keep the proposal approved and retryable. | Each owner error surfaces unchanged; the proposal stays approved; no C-09 error appears for a state failure; a retry is allowed where C-08 permits it. | Planned integration and boundary test `test_execution_error_propagation` (GOVERNANCE-083). |
| GOVERNANCE-084 | This spec must define `GovernanceConfigurationChanged`, `FundingConfigurationChanged`, and `RelayerAllowlistChanged`. Each scalar configuration event must carry the parameter identifier, the previous value, the new value, and the execution timestamp. `RelayerAllowlistChanged` must carry the parameter identifier, the relayer address, the add or remove operation, and the execution timestamp. `RustRateChanged` is defined by C-01 and must not be redefined; for that event, the effective timestamp is the execution timestamp of the rate change, and the field name and definition are owned by C-01. Membership, supply, and treasury events are defined by C-04, C-03, and C-06 and must not be redefined. | Each configuration event carries its fields and is emitted once; the rust, membership, supply, and treasury events match their owner specs; no event is defined twice; the rate-change effective timestamp equals its execution timestamp. | Planned event and golden-vector test `test_configuration_events` (GOVERNANCE-084). |
| GOVERNANCE-085 | A successful action must emit its owner-module events before the C-08 `ProposalExecuted` event. A creation, a vote, a denied action, and a reverted action must emit no action event. A configuration action must emit exactly one configuration event, including when the value is unchanged. | Membership and supply events precede `ProposalExecuted`; a configuration event precedes `ProposalExecuted`; denials and reverts emit nothing; a same-value change emits exactly one event. | Planned event and invariant test `test_event_order` (GOVERNANCE-085). |
| GOVERNANCE-086 | The C-08 `ProposalCreated` and `ProposalExecuted` events and the configuration events defined by this spec, starting from the C-11 creation state, must be sufficient to reconstruct every configuration parameter value, the current relayer allowlist, and every allowlist add and remove. Reconstruction of membership, supply, treasury, and rust effects is owned by C-04, C-03, C-06, and C-01 and is not claimed here. | Replaying the C-08 and C-09 events reproduces each configuration parameter and the allowlist; every add and remove is attributable; no configuration change is missing; membership, supply, treasury, and rust reconstruction is not asserted. | Planned invariant test `invariant_governance_configuration_reconstruction` (GOVERNANCE-086). |
| GOVERNANCE-087 | A static payload denial must record no proposal, consume no proposal identifier, and change no proposal count, cooldown, or event. An execution denial or revert under this spec must leave all action-relevant state unchanged and emit no action event; the proposal must remain approved and retryable under C-08. | Each C-09 creation error leaves identifiers, counts, cooldowns, and events unchanged; each execution denial leaves the target state unchanged; a later valid retry succeeds where C-08 allows it. | Planned unit and integration test `test_action_denials_inert` (GOVERNANCE-087). |

### Value domain boundary

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| GOVERNANCE-088 | C-09 must validate only values that are inside the payload value's domain. A value outside that domain, including a negative amount, a negative approved value, and a negative rust rate, must be denied before C-09 validation at the interface boundary and must produce no C-09 error. C-09 defines no error for an out-of-domain value. A value inside the domain but outside a parameter's configured bounds is governed by GOVERNANCE-066. Every static check in this spec applies to an in-domain value. | A negative amount, a negative approved value, and a negative rust rate are rejected before C-09 and produce no C-09 error; an in-domain value at the minimum and maximum is validated by the applicable C-09 rule; an in-domain value outside a parameter's bounds is denied under GOVERNANCE-066; no state changes on rejection. | Planned boundary and fuzz test `test_value_domain_boundary` (GOVERNANCE-088). |

## Errors and events

### Errors

C-09 creation errors:

| Error | Condition | State and events |
|---|---|---|
| `InvalidActionPayload` | For a non-configuration type, the payload has a missing, extra, or mixed field, carries free text, a description, metadata, an attachment, arbitrary bytes, or a proposal identifier where the shape forbids it. For a change-configuration action, this error applies only when no recognizable parameter identifier is present. | No proposal is recorded; no identifier, count, or cooldown changes; no event. |
| `ActionTargetDenied` | The action names a contract, address, selector, or calldata to call, or names a target other than the owner module of the declared type or parameter. | No proposal is recorded; no event. |
| `InvalidActionAddress` | A required address is the zero address, or a treasury-spend recipient is the treasury address. | No proposal is recorded; no event. |
| `InvalidActionAmount` | An approved value or spend amount is zero. A negative or otherwise out-of-domain value is denied under GOVERNANCE-088 and produces no C-09 error. | No proposal is recorded; no event. |
| `UnknownConfigurationParameter` | The parameter identifier is not in the configuration parameter table, including name, symbol, decimals, initial members, contract addresses, protocol owner, and genesis gas amount. | No proposal is recorded; no event. |
| `ConfigurationValueOutOfBounds` | A scalar configuration value is outside its inclusive bounds, including a zero duration, a zero proposal limit, a zero funding cap, a zero rate limit, and a zero period. A value outside the payload's value domain is denied under GOVERNANCE-088, not by this error. | No proposal is recorded; no event. |
| `InvalidConfigurationPayload` | A recognized change-configuration action has an extra or missing field other than a target or selector field, more than one parameter, a batch, a full-list replacement, an empty-list payload, a mixed add-and-remove payload, a scalar-and-allowlist field mix, a delta, a relative change, or an expected-current value field. | No proposal is recorded; no event. |

C-09 execution errors for the relayer allowlist, raised by funding at execution:

| Error | Condition | State and events |
|---|---|---|
| `RelayerAlreadyOnAllowlist` | An add names an address already on the allowlist. | The allowlist is unchanged; no event; the proposal remains approved and retryable. |
| `RelayerNotOnAllowlist` | A remove names an address not on the allowlist. | The allowlist is unchanged; no event; the proposal remains approved and retryable. |

Errors owned elsewhere are propagated unchanged and are not redefined here: `ProposalTypeDenied` from C-08; membership errors from C-04 and C-05; supply errors from C-03; rust errors from C-01; treasury errors from C-06. C-09 defines no wrapper for any of them. A negative amount, a negative approved value, or a negative rust rate is out-of-domain and is denied under GOVERNANCE-088; it produces no C-09 error. The two allowlist errors are defined by C-09 and raised by funding when it applies the allowlist action; C-07 references them and does not redefine them.

### Events

| Event | Owner | When emitted | Fields |
|---|---|---|---|
| `GovernanceConfigurationChanged` | C-09, emitted by governance | A governance scalar parameter changes successfully, including a same-value change. | Parameter identifier, previous value, new value, execution timestamp. |
| `FundingConfigurationChanged` | C-09, emitted by funding | A funding scalar parameter changes successfully, including a same-value change. | Parameter identifier, previous value, new value, execution timestamp. |
| `RelayerAllowlistChanged` | C-09, emitted by funding | A relayer is added or removed successfully. | Parameter identifier, relayer address, operation (add or remove), execution timestamp. |
| `RustRateChanged` | C-01 | A rust rate change executes, including a same-rate change. | Previous rate, new rate, effective timestamp, in `1e-18` rate units. |
| `ProposalExecuted` | C-08 | After the action events of a successful execution. | Identifier and executing address. |

Membership and supply events (`MemberActivated`, `MemberValueChanged`, `MemberRemoved`, and the C-03 supply events) are defined by C-04 and C-03. Treasury events (`Transfer` and `TreasurySpend`) are defined by C-02 and C-06. A creation, a vote, a denial, a revert, and a read emit no event from this spec.

## Invariants

1. **Allowed-set closure.** Every proposal action has exactly one of the five allowed types; no other type, generic action, or fallback exists.
2. **Typed payload.** Every action matches exactly one payload shape; no action mixes types or carries free text, metadata, or arbitrary bytes.
3. **Owner-only target.** Every action calls exactly one module, the owner of its type or parameter; no arbitrary target or selector is reachable.
4. **Execution-only effect.** No action effect exists before a successful execution, and every effect belongs to that single execution.
5. **Effect isolation.** An action changes only its declared effect and no other module, parameter, supply, treasury, funding, or membership state.
6. **Bounded configuration.** Every stored scalar parameter is within its table bounds, and every allowlist entry is non-zero and unique.
7. **Scalar absolute writes.** A scalar parameter equals the last successfully executed payload value for that parameter; no delta and no expected-current state is stored. The allowlist is a set mutated by add and remove, not an absolute list value.
8. **Future-only configuration.** A configuration change never alters a fixed proposal value or a settled sponsorship, and it applies only to behavior after execution.
9. **Allowlist integrity.** The allowlist contains distinct non-zero addresses, has no maximum size, and is allowed to be empty.
10. **Non-negative rust rate.** The stored rust rate is an integer greater than or equal to zero with no protocol maximum.
11. **Inert denials.** A static payload denial records no proposal and changes no identifier, count, cooldown, or event; an execution denial leaves all action-relevant state unchanged and the proposal retryable.
12. **Configuration reconstruction.** The C-08 and C-09 events reconstruct every configuration parameter and every allowlist change from the C-11 creation state; membership, supply, treasury, and rust reconstruction are owned by C-04, C-03, C-06, and C-01.

## Deterministic examples

Notation: `A`, `B`, `C`, `D`, and `E` are distinct addresses; `T` is the treasury address; `X` is an outsider; `R1` and `R2` are distinct relayer addresses. Values are in base units (`bu`). Native amounts are in the chain's native base unit. Times are seconds from the creation of the first proposal at `t0`. Unless stated otherwise, the community has `A`, `B`, and `C` active, `N = 3`, a 50% threshold, `requiredYes = 2`, a 7-day duration (`604800` seconds), a proposal limit of 2 per rolling 7-day window, and a 24-hour cooldown (`86400` seconds). A proposal is approved at its end timestamp and executed at or after it. The rust rate is expressed in `1e-18` units; 10% is `100000000000000000` and 15% is `150000000000000000`. Proposal identifiers in the examples are labels for readability; they do not imply sequential allocation, and a denied creation consumes no identifier.

### Example 1: add a non-member

- Input: `A` creates proposal `1`, type add member, target `D`, alias `dana`, approved value `100 bu`. `A` and `B` vote yes. Execution at `t0 + 7d`.
- Expected: `D` becomes active with alias `dana` and value `100 bu`; `100 bu` is minted to `D`; the supply target increases by `100 bu`; the C-04 activation event and the C-03 mint event precede `ProposalExecuted` for `1`.

### Example 2: rejoin an inactive member

- Input: `E` has an inactive record with a former value of `200 bu`. Proposal `2`, type add member, target `E`, alias `erin`, approved value `150 bu`, executes.
- Expected: `E` is active again with value `150 bu`; `150 bu` is minted, not `200 bu` and not a net change; the record count does not increase; the supply target increases by `150 bu`.

### Example 3: raise an approved value

- Input: `B` has `100 bu`. Proposal `3`, type change member value, target `B`, new value `120 bu`, executes.
- Expected: `B` has `120 bu`; the signed delta is `+20 bu`; `20 bu` is minted to `B`; the supply target increases by `20 bu`; the C-04 value-change event reports `100 bu` and `120 bu`.

### Example 4: lower an approved value

- Input: `B` has `120 bu`. Proposal `4`, type change member value, target `B`, new value `80 bu`, executes.
- Expected: `B` has `80 bu`; the signed delta is `-40 bu`; `40 bu` is burned with `B` as the burn account, consuming `B`'s balance first and socializing any shortfall under C-05; the supply target decreases by `40 bu`.

### Example 5: set the same approved value

- Input: `B` has `120 bu`. Proposal `5`, type change member value, target `B`, new value `120 bu`, executes.
- Expected: the change is allowed; the C-04 event reports `120 bu` and `120 bu`; the signed delta is zero; no mint, burn, or supply event is emitted; the supply target is unchanged.

### Example 6: remove a member

- Input: `C` has `100 bu` and a spendable balance of `100 bu`. Proposal `6`, type remove member, target `C`, executes.
- Expected: `C` is inactive with current value `0 bu`; the alias is retained; `100 bu` is burned; the supply target decreases by `100 bu`; the C-04 removal event reports `100 bu`; no treasury or funding state changes.

### Example 7: spend treasury

- Input: treasury spendable balance `500 bu`; proposal `7`, type spend treasury, recipient `X`, amount `120 bu`, executes.
- Expected: `120 bu` moves from `T` to `X`; `TreasurySpend` reports the executing proposal identifier `7`, recipient `X`, amount `120 bu`, and the resulting accounted balance; total supply, allowances, membership, and the rust rate are unchanged; `X` need not be a member.

### Example 8: spend to a denied recipient

- Input: proposal `8` names the zero address as recipient with amount `10 bu`; proposal `9` names `T` as recipient with amount `10 bu`.
- Expected: both creations are denied with `InvalidActionAddress`; no proposal identifier is consumed, no count or cooldown changes, and no event is emitted. Q-090 excludes the treasury address from the non-zero recipient rule.

### Example 9: change the approval threshold

- Input: four active members `A` to `D`, so `N = 4`; threshold `50%`, `requiredYes = 2`. Proposal `10` sets `governance.approval-threshold` to `60` and executes at `t0 + 7d`. A proposal `11` is created at `t0 + 8d`. A proposal `12` was created at `t0`, before the change, and ends at `t0 + 7d`.
- Expected: `GovernanceConfigurationChanged` reports the identifier, previous `50`, new `60`, and the execution timestamp. Proposal `11` uses `60%`, so `requiredYes = ceil(60 * 4 / 100) = 3`. Proposal `12` keeps `50%` and `requiredYes = 2`; its snapshot, `N`, and end timestamp are unchanged.

### Example 10: threshold bounds

- Input: proposals set `governance.approval-threshold` to `0`, `1`, `100`, and `101`.
- Expected: `0` and `101` are denied at creation with `ConfigurationValueOutOfBounds`; `1` and `100` are accepted. At `N = 3`, `1%` fixes `requiredYes = 1` and `100%` fixes `requiredYes = 3` under C-08.

### Example 11: change the rust rate

- Input: rust rate `10%` (`100000000000000000`). Proposal `13` sets `token.rust-rate` to `15%` (`150000000000000000`) and executes at `t0 + 7d`.
- Expected: `RustRateChanged` reports the previous rate, the new rate, and the execution timestamp; C-01 applies the old rate up to the timestamp and the new rate after it; accrual before the timestamp is unchanged; there is no retroactive effect. A proposal setting the same `15%` is allowed and emits `RustRateChanged` with equal values under TOKEN-026. A proposal setting `-1` is denied under GOVERNANCE-088 before C-09 validation and produces no C-09 error.

### Example 12: add a relayer

- Input: the allowlist is `{R1}`. Proposal `14` adds `R2`. Proposal `15` adds `R1`.
- Expected: proposal `14` is accepted at creation and executes, so the allowlist becomes `{R1, R2}` and `RelayerAllowlistChanged` reports `R2` and add. Proposal `15` is accepted at creation because allowlist membership is state-dependent; at execution it is denied with `RelayerAlreadyOnAllowlist`, the allowlist stays `{R1, R2}`, no event is emitted, and the proposal remains approved.

### Example 13: remove a relayer and empty the allowlist

- Input: the allowlist is `{R1}`. Proposal `16` removes `R1`; proposal `17` removes `R1` again.
- Expected: proposal `16` executes and the allowlist becomes empty; `RelayerAllowlistChanged` reports `R1` and remove. Until an add executes, every sponsorship is denied with the C-07 `RelayerNotAllowed` error, because an empty allowlist denies under FUNDING-013. Proposal `17` is denied at execution with `RelayerNotOnAllowlist` and changes nothing.

### Example 14: a disallowed action type

- Input: a proposal carries the type change alias for `A`.
- Expected: creation is denied with the C-08 `ProposalTypeDenied` error before any C-09 payload check; no identifier is consumed; no count or cooldown changes; no event. Alias changes do not exist in v1; an alias is set only by an add or rejoin payload.

### Example 15: arbitrary target or calldata

- Input: a proposal carries an add-member payload plus a target contract and a raw call; a second proposal carries a spend payload plus an extra selector.
- Expected: both creations are denied with `ActionTargetDenied`; no proposal is recorded and no event is emitted. C-09 never forwards a caller-supplied target, selector, or calldata.

### Example 16: two proposals change the same parameter

- Input: proposals `18` and `19` both set `governance.approval-threshold`, from `50` to `60` and from `50` to `70`. Both are approved. `18` executes first, then `19`.
- Expected: the final value is `70`; the first event reports `50` to `60` and the second reports `60` to `70`; neither execution is denied for a stale expected value. If `19` executes first and `18` second, the final value is `60`.

### Example 17: duration and cooldown bounds

- Input: proposals set `governance.voting-duration` to `0`, `3599`, `3600`, `2592000`, and `2592001`; proposals set `governance.creation-cooldown` to `0`, `604800`, and `604801`.
- Expected: `0`, `3599`, and `2592001` are denied for duration; `3600` and `2592000` are accepted. `0` and `604800` are accepted for cooldown; `604801` is denied. Every denial is `ConfigurationValueOutOfBounds` at creation, with no state change.

### Example 18: creation validation versus execution validation

- Input: proposal `20` adds `D` with approved value `100 bu`. At creation, `D` has no record and the payload is statically valid, so creation succeeds. Before `20` executes, proposal `21` adds `D`. `20` executes at `t0 + 8d`.
- Expected: `20` is denied at execution by C-04 with its active-target error; the proposal keeps passage result `approved`, records no execution, and emits no action event. `D` is removed at `t0 + 9d`; a retry of `20` against the execution-time state succeeds, the status becomes `executed`, and a further attempt is denied with `AlreadyExecuted` under C-08.

### Example 19: spend above the execution-time balance

- Input: the treasury spendable balance is `50 bu`. Proposal `22` spends `120 bu` to `X`. Creation is statically valid.
- Expected: execution is denied by C-06 with `InsufficientBalance`; no proposal identifier is recorded; the proposal remains approved and retryable. The treasury later holds `150 bu`; a retry succeeds and records the identifier.

### Example 20: more than one parameter or an unknown parameter

- Input: proposal `23` sets the threshold to `60` and the duration to `3600` in one action. Proposal `24` sets the parameter `name` to `example`. Proposal `25` sets `token.decimals` to `6`.
- Expected: `23` is denied with `InvalidConfigurationPayload`; `24` and `25` are denied with `UnknownConfigurationParameter`; none records a proposal or emits an event. Name, symbol, decimals, initial members, contract addresses, the protocol owner, and the genesis gas amount are not configuration parameters.

### Example 21: change a funding cap

- Input: `funding.per-transaction-cap` is `100` native units. Proposal `26` sets it to `200` and executes at `t0 + 7d`. A sponsorship charge of `100` was settled at `t0 + 1d`; a charge of `180` executes at `t0 + 8d`.
- Expected: `FundingConfigurationChanged` reports the identifier, previous `100`, new `200`, and the timestamp. The settled charge is unchanged and is not recalculated. The later charge is evaluated against `200` under FUNDING-021 and is allowed if the other C-07 checks pass.

### Example 22: change the rate-limit period

- Input: `funding.rate-limit-period` is `3600` seconds, and member `A` has recorded usage `60` native units in the current window. Proposal `27` sets the period to `7200` and executes at `t0 + 7d`.
- Expected: the anchor becomes `t0 + 7d`, a new window starts, and the previous usage `60` does not count in the new window. A charge after the change is evaluated with period `7200` and the new anchor under C-07; a charge settled before the change is not re-windowed.

### Example 23: configuration form versus action shape

- Input: proposal `28` carries `funding.relayer-allowlist` with a scalar value `100` and no operation or address; proposal `29` carries `governance.approval-threshold` with an add operation and relayer `R1`; proposal `30` carries the allowlist identifier with a list of two addresses `R1` and `R2`; proposal `31` carries the allowlist identifier with zero addresses and an empty list field; proposal `32` carries `governance.approval-threshold` with value `60` and an extra free-text field; proposal `33` carries an add-member payload with an extra free-text field.
- Expected: proposals `28` to `32` are denied with `InvalidConfigurationPayload` because each is a recognized change-configuration action with an invalid configuration form; proposal `33` is denied with `InvalidActionPayload` because it is a non-configuration action with an extra field. None records a proposal or emits an event.

### Example 24: system addresses as targets

- Input: proposal `34` adds `T`, the treasury address, with approved value `50 bu`; proposal `35` adds `G`, the governance contract address, as a relayer.
- Expected: both creations are statically valid because `T` and `G` are non-zero; C-09 excludes only the zero address. C-04 owns the membership outcome for `T`, and C-07 owns whether `G` can operate as a relayer. C-09 raises no address denial.

### Example 25: negative values are out of domain

- Input: a proposal adds a member with approved value `-1 bu`; a proposal spends `-1 bu`; a proposal sets `token.rust-rate` to `-1`.
- Expected: all three are denied under GOVERNANCE-088 before C-09 validation and produce no C-09 error; no proposal is recorded and no event is emitted.

## Open decisions

No blocking open decisions. The following behavior is owned elsewhere and is referenced, not defined here:

- Lifecycle, snapshot, voting, threshold arithmetic, duration, creation limits, cooldown, execution, idempotency, and retry: C-08 [`C-08-governance-proposals/spec.md`](../C-08-governance-proposals/spec.md).
- Membership records, aliases, approved values, rejoin, and membership errors: C-04 [`C-04-membership-registry/spec.md`](../C-04-membership-registry/spec.md).
- Supply effects, preconditions, execution-time value capture, burns, and socialization: C-05 [`C-05-membership-supply-changes/spec.md`](../C-05-membership-supply-changes/spec.md).
- Treasury custody, spend checks, accounting, sync, and the used proposal identifier: C-06 [`C-06-treasury-custody-and-spending/spec.md`](../C-06-treasury-custody-and-spending/spec.md).
- Funding deposits, charges, fixed windows, budget accounting, and relayer authentication: C-07 [`C-07-funding-sponsorship/spec.md`](../C-07-funding-sponsorship/spec.md) and C-20.
- Rust accrual, precision, settlement, and piecewise rate history: C-01 [`C-01-token-rust/spec.md`](../C-01-token-rust/spec.md).
- Genesis gas, the protocol owner, and factory creation: C-11 and C-12.
- Proposal builders, previews, QR, wallet, dashboard, indexer, and API behavior: C-15, C-16, C-26, and C-31.

## Test map

| Planned test | Covers |
|---|---|
| `test_allowed_action_set` | GOVERNANCE-042 |
| `test_action_payload_shape` | GOVERNANCE-043 |
| `test_no_arbitrary_target` | GOVERNANCE-044 |
| `test_one_configuration_parameter` | GOVERNANCE-045 |
| `test_static_validation_at_creation` | GOVERNANCE-046 |
| `test_state_validation_at_execution` | GOVERNANCE-047 |
| `test_effect_only_on_execution` | GOVERNANCE-048 |
| `test_effect_isolation` | GOVERNANCE-049 |
| `test_add_payload` | GOVERNANCE-050 |
| `test_add_static_validation` | GOVERNANCE-051 |
| `test_add_effect` | GOVERNANCE-052 |
| `test_add_rejoin_and_active_target` | GOVERNANCE-053 |
| `test_change_value_payload` | GOVERNANCE-054 |
| `test_change_value_static_validation` | GOVERNANCE-055 |
| `test_change_value_effect` | GOVERNANCE-056 |
| `test_remove_payload` | GOVERNANCE-057 |
| `test_remove_static_validation` | GOVERNANCE-058 |
| `test_remove_effect` | GOVERNANCE-059 |
| `test_spend_payload` | GOVERNANCE-060 |
| `test_spend_static_validation` | GOVERNANCE-061 |
| `test_spend_effect` | GOVERNANCE-062 |
| `test_spend_execution_balance` | GOVERNANCE-063 |
| `test_configuration_payload` | GOVERNANCE-064 |
| `test_configuration_parameter_set` | GOVERNANCE-065 |
| `test_configuration_bounds` | GOVERNANCE-066 |
| `test_configuration_same_value` | GOVERNANCE-067 |
| `test_configuration_execution_order` | GOVERNANCE-068 |
| `test_configuration_future_only` | GOVERNANCE-069 |
| `test_configuration_no_extra_precondition` | GOVERNANCE-070 |
| `test_governance_parameter_bounds` | GOVERNANCE-071 |
| `test_rust_rate_domain` | GOVERNANCE-072 |
| `test_rust_rate_effect` | GOVERNANCE-073 |
| `test_funding_cap` | GOVERNANCE-074 |
| `test_funding_member_limit` | GOVERNANCE-075 |
| `test_funding_period` | GOVERNANCE-076 |
| `test_funding_future_only` | GOVERNANCE-077 |
| `test_allowlist_payload` | GOVERNANCE-078 |
| `test_allowlist_duplicate_and_absent` | GOVERNANCE-079 |
| `test_allowlist_integrity` | GOVERNANCE-080 |
| `test_allowlist_effect` | GOVERNANCE-081 |
| `test_payload_error_set` | GOVERNANCE-082 |
| `test_execution_error_propagation` | GOVERNANCE-083 |
| `test_configuration_events` | GOVERNANCE-084 |
| `test_event_order` | GOVERNANCE-085 |
| `invariant_governance_configuration_reconstruction` | GOVERNANCE-086 |
| `test_action_denials_inert` | GOVERNANCE-087 |
| `test_value_domain_boundary` | GOVERNANCE-088 |

All tests are planned; none exist yet. Test names and metadata carry the requirement IDs they verify, per the [spec conventions](../README.md).

## References

- [Spec conventions](../README.md)
- [Glossary](../../glossary.md)
- [Governance constitution](../../../contracts/governance/constitution.md)
- [Membership constitution](../../../contracts/membership/constitution.md)
- [Token constitution](../../../contracts/token/constitution.md)
- [Treasury constitution](../../../contracts/treasury/constitution.md)
- [Funding constitution](../../../contracts/funding/constitution.md)
- [Token rust](../C-01-token-rust/spec.md) (C-01, accepted)
- [Membership registry](../C-04-membership-registry/spec.md) (C-04, accepted)
- [Membership supply changes](../C-05-membership-supply-changes/spec.md) (C-05, accepted)
- [Treasury custody and proposal-bound spending](../C-06-treasury-custody-and-spending/spec.md) (C-06, accepted)
- [Funding sponsorship](../C-07-funding-sponsorship/spec.md) (C-07, accepted)
- [Governance proposal lifecycle](../C-08-governance-proposals/spec.md) (C-08, accepted)
- [Capability map](../capability-map.md)
- [Clarification log](../../clarification-log.md)
- [Architecture decisions](../../architecture/decisions.md)
- [Root `AGENTS.md`](../../../AGENTS.md)
