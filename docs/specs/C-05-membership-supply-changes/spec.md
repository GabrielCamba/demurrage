# Membership supply changes

**Status:** accepted
**Area:** `MEMBERSHIP`
**Requirement IDs:** MEMBERSHIP-037–MEMBERSHIP-055
**Last updated:** 2026-12-08

## Context

C-04 defines the membership registry: the authoritative record of addresses, aliases, active or inactive status, and approved member values. C-03 defines the authorized mint and burn, the burn-account-first amount, the socialized shortfall, the burn cap, and supply conservation. This spec connects the two. It defines the supply effect of an add, a change of approved member value, and a removal, and it defines the resulting supply target.

The supply target is the community's target circulating supply as defined in the glossary: the sum of the approved member values of all active members. It always equals the total active approved member value exposed by C-04. C-05 owns the supply effects and the relationship between total supply and the supply target.

Membership is the source of truth for approved values. Governance mutates membership only through the allowed proposal types defined by C-08 and C-09; membership requests the authorized mint or burn from the token. The token performs the amount it is given and does not consult membership, as defined by C-03. C-05 defines the amount and the membership eligibility of each change.

The target approved value of an add-member or change-member-value action is the approved value in the proposal payload. A value change computes its signed delta against the approved value in force at execution. A removal burns the approved value in force at execution, as required by the membership constitution and Q-009. The value in force is captured at the start of the transition, before the membership state change, so the removal burn uses the value that the membership event reports.

The membership change and its supply effect form one atomic transition. A denial reverts the whole transition. A capped burn is not a denial: the token burns every available balance, forgives the remainder, and the membership change still applies, as defined by C-03 and Q-031. Within a successful transition the membership change is applied and its event emitted before the supply effect and its events.

The initial registration of the three ceremony signers and the initial supply step at community creation belong to C-11. This spec applies to post-creation add, change, and removal actions only. The initial state is assumed to leave total supply equal to the sum of the initial approved values; C-11 owns that step.

Rust accrual, settlement, balances, transfers, and allowances are defined by C-01 and C-02. This spec references them where the supply effect triggers settlement and does not restate them.

## Scope and non-goals

**In scope**

- The supply effect of an add of a non-member and of a rejoin.
- The supply effect of a value increase and of a value decrease.
- The supply effect of a removal, including the use of the value in force at execution.
- The value used at execution for each action and the point at which it is captured.
- The supply target and the resulting target after each action.
- The relationship between total supply and the supply target, including forgiveness after a capped burn.
- The atomicity and observable order of the membership change and the supply effect.
- The preconditions and denials of the three actions at the supply boundary.
- The errors and events of these changes, and the invariants that connect membership and supply.
- Deterministic examples and the planned tests.

**Non-goals**

- The rust formula, rate changes, settlement, the rust remainder, and the escrow. See C-01.
- Balances, transfers, approvals, allowance decay, and the spendable balance. See C-02.
- The internal mechanics of mint and burn: burn-account-first debit, socialized allocation, largest remainder, ascending-address tie-break, burn cap, and supply conservation. See C-03.
- The membership registry: identity, alias, status, approved value domain, and queries. See C-04.
- Proposal creation, the proposal snapshot, the member snapshot, voting, abstention, approval thresholds, duration, limits, cooldown, and execution eligibility. See C-08.
- The allowed proposal types and the configuration bounds. See C-09.
- Treasury custody, proposal-bound spending, sync, and accounting. See C-06.
- The ceremony, factory authorization, deployment, initial registration, and the initial supply step. See C-11.
- A candidate state, a pending membership, or a membership effect before an action executes.
- Wallet, dashboard, API, indexer, and SDK implementation; function names, ABI, storage layout, and concrete integer width.

## Actors and permissions

| Actor | Allowed | Denied |
|---|---|---|
| Governance | Execute a passed add-member, change-member-value, or remove-member action that produces the supply effect defined here | Arbitrary calldata; a direct token mint or burn; bypassing membership; a supply effect outside an allowed action |
| Membership | Apply the registry change and request the authorized mint or burn for the amount computed here | Spend treasury funds; vote; hold balances; mint or burn outside a governance-approved action |
| Token | Perform the authorized mint or burn and its settlement and burn allocation under C-01 and C-03 | Mutate membership; choose or recompute the amount; consult member status |
| Factory | Register the three initial members and perform the initial supply step at creation under C-11 | Produce a post-creation add, change, or removal effect; mint or burn after creation |
| Treasury | Hold tokens; be a contributor to a socialized burn under C-03 | Trigger or authorize a membership change or a supply effect; be settled for rust |
| Any address holding a positive spendable balance | Contribute to a socialized burn under C-03 | Avoid a socialized burn; mutate membership or supply |
| Any address | Read membership and supply state; execute a passed proposal as allowed by C-08 | Mutate membership or supply without an executed allowed action |
| Indexer and API | Read the membership and supply events and expose derived data | Become authoritative; mutate membership or supply |

Execution authority belongs to governance; an address that submits an execution transaction does not gain membership or supply authority. The factory has no post-creation supply role.

## State and data

| Item | Meaning |
|---|---|
| Approved member value | The active member's current value recorded by C-04. |
| Payload value | The approved member value carried by the approved add or change proposal. It is the target value of the action. |
| Value in force at execution | The approved member value read at the start of the transition, before the membership state change. It is used for a removal burn and for computing the signed delta of a value change. |
| Supply delta (signed) | For a value change, the payload value minus the value in force at execution. A positive signed delta produces a mint; a negative signed delta produces a burn; a zero signed delta has no supply effect. |
| Supply target | The sum of the approved member values of all active members. It is derived from the registry and always equals the total active approved member value exposed by C-04. |
| Mint amount | The payload value for an add or rejoin; the positive signed delta for a value increase. |
| Burn target | The value in force at execution for a removal; the magnitude of the negative signed delta, which is the value in force minus the payload value, for a value decrease. |
| Burned amount | The amount C-03 actually burns, which is allowed to be less than the burn target after the burn cap. |
| Forgiven amount | The burn target minus the burned amount under the C-03 burn cap. It is transient and is not stored. |
| Total supply | The ERC-20 supply defined by C-01 and C-02 and changed only by C-03. |
| Transition | The atomic unit of one executed membership action and its supply effect. |

C-05 adds no target value beyond the registry's active total. The signed deltas and the forgiven amount are derived or transient. C-03 owns the burn allocation and keeps no surplus accumulator; C-05 owns the target comparison.

C-04 requires every active member to have a positive approved value. A removal burn target and the magnitude of a value decrease are therefore positive for every valid action; a target of zero is unreachable through a valid membership action and is not a C-05 case.

## Requirements

### Authority, atomicity, and execution model

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| MEMBERSHIP-037 | A supply effect defined by this spec must occur only as part of an executed allowed membership action: add member, change member value, or remove member. The authorized chain must be: governance executes the allowed action; membership applies the registry change and requests the mint or burn; the token performs the authorized supply change. C-05 must not grant authority, must not define an independent supply trigger, must not allow a caller to bypass a step in the chain, and must not allow any address to mint or burn through membership outside those actions. The initial supply step at community creation belongs to C-11 and is not a C-05 effect. | An executed add, change, and removal each produce exactly the effect defined here; no other proposal type produces a supply effect; a creation-time initial mint is attributed to C-11, not C-05; the chain cannot be shortened because C-03 denies a direct token supply call and C-04 denies a direct membership mutation; no address can trigger a membership-driven mint or burn without an executed allowed action. | Planned access-control and integration test `test_supply_effect_requires_allowed_action` (MEMBERSHIP-037). |
| MEMBERSHIP-038 | The membership change and its supply effect must form one atomic transition. On success, both the membership change and the C-03 supply effect must be applied, including a capped burn and its forgiven amount. On denial, no membership state, supply target, total supply, balance, allowance, checkpoint, escrow, or event must change. This includes a C-03 supply or allocation denial and a C-01 rust denial raised inside the supply step. A capped burn or a forgiven amount must not be treated as a denial and must not revert the membership change. | A successful add, change, and removal apply both parts; each denial in the error table reverts the whole transition with no membership, supply, balance, allowance, or event change; a capped burn that forgives part of the target still applies the membership change and does not revert. | Planned integration and invariant test `test_transition_is_atomic` (MEMBERSHIP-038). |
| MEMBERSHIP-039 | Within a successful transition the order must be: the validations that the action performs before the supply request, including the C-04 preconditions in MEMBERSHIP-041 and MEMBERSHIP-042; the membership state change and its C-04 event; then the supply request, the supply effect with any C-01 settlement block, and its C-03 events. A denial that can only be determined by the supply effect, including a C-03 supply or allocation denial and a C-01 rust denial, is a denial of the whole transition; it must revert the membership state change and its event, and no order is observable. C-05 does not require those conditions to be checked before the membership state change. The value in force used for a removal or value-reduction burn must be captured at the start of the transition, before the membership state change, and must be the value applied to the burn. A denied transition must emit no event. | An add emits the activation event before the mint events; a change emits the value-change event before the mint or burn events; a removal emits the removal event before the burn events; the removal burn target equals the value read before the removal; a C-04 precondition denial emits nothing; a C-03 or C-01 denial raised in the supply step reverts the membership change and emits no event. | Planned event and golden-vector test `test_observable_order_and_capture` (MEMBERSHIP-039). |
| MEMBERSHIP-040 | The target approved value of an add-member or change-member-value action must be exactly the approved member value in the approved proposal payload. A change must compute its signed supply delta against the approved value in force at execution. A removal must burn the approved value in force at execution. C-05 must not recompute the target value of an add or change from any state other than the approved payload, and must not substitute the value recorded at proposal creation for the value in force at execution in a removal or a change delta. | An add mints the payload value regardless of any balance; a change from 100 to 120 mints 20; a change from 100 to 80 burns 20; if the value in force fell to 90 before execution, a payload of 120 mints 30 and sets 120; a removal after a value change burns the value in force, not the value at proposal creation. | Planned unit and integration test `test_execution_time_value` (MEMBERSHIP-040). |

### Preconditions and zero delta

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| MEMBERSHIP-041 | An add-member action must be denied when the target address is already active, using the C-04 error for an active target. It must be allowed for an address with no membership record and for an address with an inactive record, subject to C-04. A denied add must change no membership state, supply target, total supply, or event. | An add of an active member is denied with the C-04 active-target error; an add of a non-member and of an inactive member succeed; the denial produces no supply effect and no state or event change. | Planned unit and integration test `test_add_precondition` (MEMBERSHIP-041). |
| MEMBERSHIP-042 | A change-member-value or remove-member action must be denied when the target address is not an active member, using the C-04 error for a non-member or for an inactive member as applicable. A denied change or removal must change no membership state, supply target, total supply, or event. | A change or removal of an address with no record is denied with the C-04 not-member error; a change or removal of an inactive member is denied with the C-04 not-active error; no supply effect and no state or event change. | Planned unit and integration test `test_change_and_remove_precondition` (MEMBERSHIP-042). |
| MEMBERSHIP-043 | An add-member action for an address with an inactive record must be a new activation with the payload approved value. It must mint exactly the payload value, must not net it against the inactive record's former value, and must not reactivate implicitly or retain the former value. The supply target must increase by the full payload value. Alias behavior is C-04's. | An inactive member whose former value was 200 rejoins with payload 150; the target increases by 150 and 150 is minted, not a net change and not 200; the record count does not increase; no implicit reactivation occurs without an executed add. | Planned unit and integration test `test_rejoin_mints_full_value` (MEMBERSHIP-043). |
| MEMBERSHIP-044 | A change-member-value whose payload value equals the approved value in force at execution must be allowed. It must apply the membership change and its C-04 value-change event, must change the supply target by zero, must request no mint or burn, and must emit no supply event. It must not be denied as a no-op. | A change from 120 to 120 succeeds; the C-04 event reports 120 and 120; no mint, burn, transfer, or supply event is emitted; total supply and target are unchanged. | Planned unit and event test `test_zero_delta_change` (MEMBERSHIP-044). |

### Add and rejoin effect

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| MEMBERSHIP-045 | A successful add of a non-member or a rejoin must activate the member under C-04, increase the supply target by the payload value, and mint exactly that value to the member's address through the C-03 authorized path. Total supply must increase by exactly that value. No other account's balance is allowed to change, apart from the C-01 settlement that the mint triggers. | With target and total supply 600 and members 100, 200, and 300, adding a member with 50 makes the target and total supply 650 and credits the member with 50; the mint recipient is the member; no other balance changes beyond C-01 settlement. | Planned integration test `test_add_mints_payload` (MEMBERSHIP-045). |

### Value-change effect

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| MEMBERSHIP-046 | When the payload value of a change-member-value exceeds the value in force at execution, the approved value must become the payload value, the supply target must increase by the positive signed delta, and that amount must be minted to the member's address through C-03. Total supply must increase by exactly the positive signed delta. | Value in force 100 and payload 120: the signed delta is `+20`; `20` is minted to the member, the target increases by `20`, total supply increases by `20`, and the new value is `120`. | Planned unit and integration test `test_value_increase_mints_delta` (MEMBERSHIP-046). |
| MEMBERSHIP-047 | When the payload value of a change-member-value is below the value in force at execution, the approved value must become the payload value, the supply target must decrease by the magnitude of the negative signed delta, and that magnitude must be burned with the member as the burn account through C-03. The burn must consume the member's spendable balance first and socialize any shortfall under C-03. Total supply must decrease by the burned amount. | Value in force `120` and payload `80`: the signed delta is `-40`; the target decreases by `40`, the burn target is `40`, the member's balance is consumed first, a shortfall is socialized under C-03, total supply decreases by the burned amount, and the new value is `80`. | Planned unit and integration test `test_value_decrease_burns_delta` (MEMBERSHIP-047). |
| MEMBERSHIP-048 | The direction of a change-member-value supply effect must be determined at execution by comparing the payload value with the value in force, not by the direction in the proposal at creation. A payload above the value in force must produce a positive signed delta and a mint; a payload below must produce a negative signed delta and a burn; an equal payload must produce a zero signed delta and follow MEMBERSHIP-044. The result must be deterministic when other proposals changed the value between creation and execution. A recomputed mint that would exceed the token numeric domain must be denied atomically with the C-03 error; a recomputed burn that reaches the cap must still apply the membership change under MEMBERSHIP-050. | A proposal created as a raise from `100` to `120` executes after another change lowered the value to `90`; it mints `30` and sets `120`. A proposal created as a reduction from `120` to `80` executes after another change raised the value to `130`; it burns `50` and sets `80`. A delta that becomes zero executes under MEMBERSHIP-044. A recomputed mint that overflows is denied with the C-03 error and reverts the transition; a recomputed burn that reaches the cap applies the membership change. | Planned unit, fuzz, and boundary test `test_change_direction_at_execution` (MEMBERSHIP-048) and boundary test `test_change_direction_with_token_boundary` (MEMBERSHIP-048). |

### Removal effect

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| MEMBERSHIP-049 | A successful removal must mark the member inactive with a current approved value of zero under C-04, decrease the supply target by the value in force at execution, and burn that value with the member as the burn account through C-03. The burn must consume the member's spendable balance first and socialize any shortfall under C-03. The C-04 removal event must report the value in force before removal. A balance above the burn target follows C-03 and remains with the removed member as an outsider. | With value in force `200` at execution, removal makes the record inactive with value zero, decreases the target by `200`, uses a burn target of `200`, and the C-04 removal event reports `200`; a balance above `200` follows C-03 and remains with the removed member. | Planned integration and golden-vector test `test_removal_burns_execution_value` (MEMBERSHIP-049). |
| MEMBERSHIP-050 | When a removal or value-reduction burn is capped under C-03, the membership change must still apply in the same atomic transition. The supply target must decrease by the full burn target: the value in force at execution for a removal, or the magnitude of the negative signed delta for a value decrease. The burned amount, the forgiven amount, and the resulting total-supply relationship follow C-03 and MEMBERSHIP-052. The transition must not be denied for insufficient balances. | A removal with a burn target of `200` and available balances of `90` burns `90` and forgives `110`; the member becomes inactive and the target decreases by `200`; total supply falls by `90`; no error is raised; a later add mints its full payload without offsetting the `110`, and the resulting excess follows MEMBERSHIP-052. | Planned unit and integration test `test_capped_burn_still_applies_change` (MEMBERSHIP-050). |

### Supply target and total supply

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| MEMBERSHIP-051 | The supply target must equal the sum of the approved member values of all active members and must equal the total active approved member value exposed by C-04 after every successful transition. No transition is allowed to produce a supply target different from that total. An inactive member must contribute zero. | After each add, rejoin, value change, and removal the supply target equals the C-04 active total; an inactive member contributes zero; no transition produces a target different from the active total; a read of the target matches the sum of active values. | Planned unit and invariant test `test_supply_target_equals_active_total` (MEMBERSHIP-051). |
| MEMBERSHIP-052 | Each successful transition must preserve the difference between total supply and the supply target, except that a capped burn increases the difference by the forgiven amount. A mint increases both by the same amount; a covered burn decreases both by the same amount; a zero-delta change changes neither. Starting from the C-11 initial state where total supply equals the initial target, total supply must be greater than or equal to the target, must equal it when no amount has been forgiven, and must exceed it by exactly the sum of forgiven amounts after any capped burn. C-05 must keep no surplus accumulator, and a later mint must not reduce the difference. | With no forgiven amount, total supply equals the target after each add, value change, and removal; after a capped burn that forgives 2, total supply exceeds the target by 2; a later add of 50 increases both total supply and target by 50 and leaves the excess at 2; no operation stores or offsets the excess. | Planned invariant and fuzz test `test_total_supply_relationship` (MEMBERSHIP-052). |

### Events, denials, and errors

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| MEMBERSHIP-053 | A successful transition must emit the C-04 membership event before the C-03 supply events and must emit the C-03 events for every positive mint or burn. A zero-delta change must emit the C-04 event and no supply event. Starting from the creation state defined by C-11 and the complete C-04 and C-03 event stream, the combined events must be sufficient for an indexer to reconstruct the supply target, total supply, and every positive membership-driven mint or burn, including a capped burn's forgiven amount. | An add emits activation then mint events; an increase emits the value-change event then mint events; a decrease or removal emits the membership event then burn events; a zero-delta change emits only the membership event; a capped burn emits the membership event, the burn events, and a burn report with a non-zero forgiven amount; starting from the C-11 creation state, replaying the complete C-04 and C-03 event stream reconstructs the target and total supply. | Planned event and golden-vector test `test_supply_change_events` (MEMBERSHIP-053). |
| MEMBERSHIP-054 | A denied transition must change no membership state, supply target, total supply, exact or visible balance, allowance, checkpoint, or escrow, and must emit no membership and no supply event. This must hold for every denial in the error table, including a C-04 alias or state denial that occurs before the supply effect, a C-03 token-level denial, and a C-01 rust denial. | For every error in the error table the registry, target, total supply, balances, allowances, checkpoints, and escrow are unchanged and no event is emitted; an add denied by a duplicate alias leaves the target and supply unchanged and mints nothing; a later valid transition observes the pre-denial state. | Planned unit and event test `test_denial_is_atomic_and_silent` (MEMBERSHIP-054) and integration test `test_membership_denial_no_supply` (MEMBERSHIP-054). |
| MEMBERSHIP-055 | C-05 must define no new token-level error. A precondition or registry denial must use the error defined by C-04 and is raised before the membership state change. A token supply denial must use the error defined by C-03, and a rust-arithmetic denial must use the error defined by C-01; both are determined by the supply effect and revert the whole transition under MEMBERSHIP-038. C-05 does not require those conditions to be checked before the membership state change. Because C-04 preconditions are checked before the supply request, a C-04 error takes precedence when both conditions hold. C-05 must not mask, replace, or reorder those errors. | An add of an active member reports the C-04 error before any membership change; a value that would exceed the active-total bound reports the C-04 error; a token supply denial, including a `SupplyOverflow` caused by a total supply already above the target after prior forgiveness, reports the C-03 error and reverts the membership change and its event; a rust overflow during settlement reports the C-01 error and reverts the membership change and its event; no C-05-specific error exists. | Planned unit and boundary test `test_error_ownership` (MEMBERSHIP-055) and boundary test `test_supply_overflow_with_prior_forgiveness` (MEMBERSHIP-055); planned integration test `test_rust_overflow_reverts_transition` (MEMBERSHIP-055). |

## Errors and events

### Errors

C-05 defines no new error. The transition reports the error of the layer that denies it, and the denial is atomic under MEMBERSHIP-054 and MEMBERSHIP-038. A C-04 precondition error is raised before the membership state change; a C-03 or C-01 error is determined by the supply effect and reverts the membership change and its event.

| Source | Error | Raised when |
|---|---|---|
| C-04 | `UnauthorizedCaller` | The action is not executed by the authority defined by C-04. |
| C-04 | `ZeroAddress` | A membership subject is the zero address. |
| C-04 | `AlreadyActiveMember` | An add targets an active member. |
| C-04 | `NotMember` | A change or removal targets an address with no record. |
| C-04 | `NotActiveMember` | A change or removal targets an inactive member. |
| C-04 | `InvalidAlias`, `AliasTaken` | A rejoin supplies an invalid or duplicate alias. |
| C-04 | `InvalidApprovedValue` | An add, rejoin, or value change would leave an active member with a zero value. |
| C-04 | `ActiveValueOverflow` | The transition would make the active approved value total exceed the maximum representable total supply. |
| C-03 | `UnauthorizedSupplyChange`, `ZeroAddress` | The token supply path is reached without authorization or with a zero address. These guards are not reachable through a valid C-05 transition because C-04 checks authorization and the zero address first. |
| C-03 | `SupplyOverflow`, `BurnAllocationOverflow` | The mint or burn arithmetic is outside the token numeric domain under C-03. |
| C-01 | `RustComputationOverflow` | The settlement triggered by the supply effect produces an unrepresentable rust value. |

A capped burn, a forgiven amount, and a zero-delta change are not errors. Insufficient balances never deny a removal or a value reduction; C-03 caps the burn and C-05 applies the membership change.

### Events

C-05 defines no new event. It fixes the order between the C-04 membership event and the C-03 supply events.

| Source | Event | Emitted when |
|---|---|---|
| C-04 | `MemberActivated` | A non-member is added or an inactive member rejoins; emitted before the mint events. |
| C-04 | `MemberValueChanged` | An active member's value changes, including a zero-delta change; emitted before the mint or burn events. |
| C-04 | `MemberRemoved` | An active member is removed; reports the value in force before removal and is emitted before the burn events. |
| C-03 | `Transfer`, `Mint` | An add or value increase mints the payload value or the positive signed delta. |
| C-03 | `Transfer`, `BurnAllocated`, `Burn` | A removal or value decrease burns the target; the `Burn` event reports the target, burn-account-first, socialized, forgiven, and new total supply. |

C-01 settlement events occur inside the supply effect before the corresponding mint or burn event, as defined by C-03 and C-02. C-05 does not redefine them. A zero-delta change emits only the C-04 event.

## Invariants

1. **Atomic transition.** A membership change and its supply effect are applied together or not at all. See MEMBERSHIP-038.
2. **Coupling.** Every positive membership-driven mint or burn has its membership change, and every membership change with a non-zero signed delta has its supply effect. See MEMBERSHIP-037, MEMBERSHIP-045, MEMBERSHIP-046, MEMBERSHIP-047, and MEMBERSHIP-049.
3. **Target identity.** The supply target equals the sum of active approved values after every transition. See MEMBERSHIP-051.
4. **Supply bound.** Starting from the C-11 initial state, total supply is greater than or equal to the supply target; the difference is the sum of forgiven amounts. See MEMBERSHIP-052.
5. **No surplus accumulator.** No surplus is recorded or offset, and a later mint does not reduce the difference caused by a forgiven amount. See MEMBERSHIP-050 and MEMBERSHIP-052.
6. **Determinism.** The effect depends only on the payload value, the value in force at execution, and the C-03 burn snapshot. See MEMBERSHIP-040 and MEMBERSHIP-048.
7. **Execution-time capture.** The value used for a removal or value-reduction burn is captured before the membership state change and is not affected by it. See MEMBERSHIP-039 and MEMBERSHIP-049.
8. **Zero-delta inertia.** A change to the value in force applies the membership change and produces no supply effect. See MEMBERSHIP-044.
9. **Order.** On a successful transition, the membership event precedes the supply events of the same transition. See MEMBERSHIP-039 and MEMBERSHIP-053.
10. **Denial silence.** A denied transition changes no state and emits no event. See MEMBERSHIP-054.
11. **Recipient and burn subject.** A mint credits the member address; a removal or value-reduction burn names the member as the burn account. See MEMBERSHIP-045, MEMBERSHIP-047, and MEMBERSHIP-049.
12. **Single source.** The supply target always equals the registry's active total; no transition produces a different value. See MEMBERSHIP-051.

## Deterministic examples

All examples use whole base units unless stated. `bu` abbreviates base units and `ru` abbreviates rust units; `1 bu = 10^18 ru`. The rust rate is `0` and no rust is due, so settlement blocks are no-ops unless stated. Addresses `A`, `B`, `C`, `D`, `E`, `T` are distinct, with `A < B < C < D < E < T` in ascending address order; `T` is the treasury.

### Example 1: add a non-member (join mint)

**Input.** Active members `A = 100 bu`, `B = 200 bu`, `C = 300 bu`. Supply target `600 bu`, total supply `600 bu`. Balances: `A = 100`, `B = 200`, `C = 300 bu`, treasury `0`. Governance executes an add of `D` with no alias and payload `50 bu`.

**Expected.** `D` is active with value `50 bu`. Supply target `650 bu`; total supply `650 bu`. `D` receives `50 bu`; no other balance changes. Events: `MemberActivated` for `D` with no alias and `50 bu`; then `Transfer` from the zero address to `D` for `50 bu` and `Mint` for `D`, `50 bu`, new total supply `650 bu`.

### Example 2: value increase

**Input.** From Example 1, values `A = 100`, `B = 200`, `C = 300`, `D = 50 bu`; supply target and total supply `650 bu`. Governance changes `A` from `100 bu` to `120 bu`.

**Expected.** The signed delta is `+20 bu`; `20 bu` is minted to `A`. Supply target `670 bu`; total supply `670 bu`; `A` value `120 bu`. Events: `MemberValueChanged` for `A`, `100 bu`, `120 bu`; then `Transfer` from the zero address to `A` for `20 bu` and `Mint` for `A`, `20 bu`, new total supply `670 bu`.

### Example 3: value decrease with a socialized shortfall

**Input.** Active values `A = 120`, `B = 200`, `C = 300`, `D = 50 bu`; supply target and total supply `670 bu`. Balances: `A = 30`, `B = 200`, `C = 300`, `D = 50`, treasury `T = 90 bu`. Governance changes `A` from `120 bu` to `80 bu`.

**Expected.** The signed delta is `-40 bu`; its magnitude, `40 bu`, is the burn target; `A` is the burn account. Burn-account-first amount: `30 bu` from `A`; shortfall `10 bu`. Positive balances after that amount: `B = 200`, `C = 300`, `D = 50`, `T = 90 bu`; total `640 bu`. Quotas: `B` `3.125`, `C` `4.6875`, `D` `0.78125`, `T` `1.40625`; integer shares `B = 3`, `C = 4`, `D = 0`, `T = 1 bu`; two remaining units go to the largest fractional remainders `D` and `C`. Final shares: `B = 3`, `C = 5`, `D = 1`, `T = 1 bu`. Burned amount `40 bu`; forgiven `0 bu`. Supply target and total supply `630 bu`; balances `A = 0`, `B = 197`, `C = 295`, `D = 49`, `T = 89 bu`. Events: `MemberValueChanged` for `A`, `120 bu`, `80 bu`; then `A` `Transfer` and `BurnAllocated` for `30 bu`; then `B` for `3 bu`, `C` for `5 bu`, `D` for `1 bu`, `T` for `1 bu` in ascending address order; then `Burn` with `A`, target `40 bu`, burn-account-first `30 bu`, socialized `10 bu`, forgiven `0 bu`, new total supply `630 bu`.

### Example 4: removal uses the value in force at execution

**Input.** Active values `A = 100`, `B = 200`, `C = 300`, `D = 50 bu`; supply target and total supply `650 bu`. Balances: `A = 100`, `B = 200`, `C = 300`, `D = 50 bu`, treasury `0`. A removal proposal for `A` was created when `A = 100 bu`. Before it executes, a value change sets `A` to `70 bu`, burning `30 bu` from `A`; `A` now has balance `70 bu`, and supply target and total supply are `620 bu`. The removal then executes.

**Expected.** The removal burns the value in force, `70 bu`, not the value at proposal creation. `A` becomes inactive with value `0 bu`; its balance `70 bu` is consumed. Supply target and total supply `550 bu`; active values `B = 200`, `C = 300`, `D = 50 bu`. Events: `MemberRemoved` for `A` and `70 bu`; then `Transfer` from `A` to the zero address and `BurnAllocated` for `70 bu`; then `Burn` with `A`, target `70 bu`, burn-account-first `70 bu`, socialized `0 bu`, forgiven `0 bu`, new total supply `550 bu`.

### Example 5: capped burn with the membership change applied

**Input.** Active values: only `A = 10 bu`; supply target `10 bu`; total supply `10 bu`. `A` exact balance `0.9 × 10^18 ru` (spendable `0`, remainder `0.9 × 10^18 ru`). Outsider `B` exact balance `8.9 × 10^18 ru` (spendable `8 bu`, remainder `0.9 × 10^18 ru`). Uncollected rust `0.2 × 10^18 ru`. `A` is removed; the value in force is `10 bu`.

**Expected.** Burn-account-first amount `0` because `A` has no spendable balance. Shortfall `10 bu`; the only positive spendable balance available is `B = 8 bu`, so the shortfall exceeds the available balances. C-03 burns `8 bu` from `B` and forgives `2 bu`. `A` becomes inactive with value `0 bu`; supply target `0 bu`; total supply falls to `2 bu` and exceeds the target by the forgiven `2 bu`. `A` keeps its `0.9 × 10^18 ru` remainder; `B` is left with exact `0.9 × 10^18 ru`; the `0.2 × 10^18 ru` escrow is unchanged. Events: `MemberRemoved` for `A` and `10 bu`; then `B` `Transfer` and `BurnAllocated` for `8 bu`; then `Burn` with `A`, target `10 bu`, burn-account-first `0`, socialized `8 bu`, forgiven `2 bu`, new total supply `2 bu`. The transition succeeds and does not revert for insufficient balances.

### Example 6: zero-delta change

**Input.** From Example 1, `D = 50 bu`, supply target and total supply `650 bu`, `D` balance `50 bu`. Governance changes `D` from `50 bu` to `50 bu`.

**Expected.** The change is allowed. `D` remains active with value `50 bu`; supply target and total supply remain `650 bu`; `D` balance remains `50 bu`. Events: one `MemberValueChanged` for `D`, `50 bu`, `50 bu`; no mint, burn, transfer, or supply event.

### Example 7: rejoin mints the full payload value

**Input.** From the end of Example 4, `A` is inactive with value `0 bu` and balance `0 bu`; active values `B = 200`, `C = 300`, `D = 50 bu`; supply target and total supply `550 bu`. Governance adds `A` with no alias and payload `60 bu`.

**Expected.** `A` is active with value `60 bu`; the record count does not increase. Supply target and total supply `610 bu`; `A` receives `60 bu`; the former value is not netted. Events: `MemberActivated` for `A` with no alias and `60 bu`; then `Transfer` from the zero address to `A` for `60 bu` and `Mint` for `A`, `60 bu`, new total supply `610 bu`.

### Example 8: a C-04 denial produces no mint

**Input.** Active members `A` with alias `alice` and value `100 bu`, `B = 200 bu`, `C = 300 bu`; supply target and total supply `600 bu`; balances `A = 100`, `B = 200`, `C = 300 bu`, treasury `0`. Governance attempts to add `A`, already active, with payload `50 bu`. Separately, governance attempts to add `E`, a non-member, with alias `alice` and payload `50 bu`.

**Expected.** Both attempts are denied. Adding `A` is denied with the C-04 active-target error; adding `E` is denied with the C-04 alias-taken error. Supply target and total supply remain `600 bu`; no mint occurs; no membership or supply event is emitted; `E` has no membership record. The supply effect is not applied for either attempt.

## Open decisions

None for C-05. Q-084–Q-088 are recorded in the clarification log; C-05 was accepted on 2026-12-07 and is normative. The following are owned by other specs:

- Proposal lifecycle, snapshot, voting, thresholds, duration, limits, cooldown, and execution eligibility: C-08.
- Allowed proposal types, action payloads, and configuration bounds: C-09.
- Burn-account-first debit, socialized allocation, largest remainder, tie-break, burn cap, and supply conservation: C-03.
- Registry identity, alias, status, approved value domain, and queries: C-04.
- Rust accrual, settlement, escrow, and the rust remainder: C-01; the ERC-20 surface and allowances: C-02.
- Treasury custody, sync, and accounting after a socialized burn: C-06.
- The ceremony, initial registration, and the initial supply step: C-11.
- Client previews and supply displays: C-14, C-25, and C-30.

## Test map

All tests are planned; none exists yet. The test column in the requirements table is the authoritative mapping from each requirement to at least one test.

| Suite | Requirements |
|---|---|
| Unit | MEMBERSHIP-041, MEMBERSHIP-042, MEMBERSHIP-044, MEMBERSHIP-046, MEMBERSHIP-047, MEMBERSHIP-048, MEMBERSHIP-051, MEMBERSHIP-054, MEMBERSHIP-055 |
| Integration | MEMBERSHIP-037, MEMBERSHIP-038, MEMBERSHIP-040, MEMBERSHIP-041, MEMBERSHIP-042, MEMBERSHIP-043, MEMBERSHIP-045, MEMBERSHIP-046, MEMBERSHIP-047, MEMBERSHIP-049, MEMBERSHIP-050, MEMBERSHIP-054, MEMBERSHIP-055 |
| Access control | MEMBERSHIP-037, MEMBERSHIP-054, MEMBERSHIP-055 |
| Event | MEMBERSHIP-039, MEMBERSHIP-044, MEMBERSHIP-053, MEMBERSHIP-054 |
| Fuzz and boundary | MEMBERSHIP-048, MEMBERSHIP-052, MEMBERSHIP-055 |
| Invariant | MEMBERSHIP-038, MEMBERSHIP-051, MEMBERSHIP-052 |
| Golden vector | MEMBERSHIP-039, MEMBERSHIP-049, MEMBERSHIP-053 |

## References

- [Docs constitution](../../constitution.md)
- [Spec conventions](../README.md)
- [Glossary](../../glossary.md)
- [Capability map](../capability-map.md)
- [Membership constitution](../../../contracts/membership/constitution.md)
- [Token constitution](../../../contracts/token/constitution.md)
- [Treasury constitution](../../../contracts/treasury/constitution.md)
- [Governance constitution](../../../contracts/governance/constitution.md)
- [Membership registry](../C-04-membership-registry/spec.md)
- [Rust accrual, rate, and settlement](../C-01-token-rust/spec.md)
- [Token ERC-20 surface and spendable balance](../C-02-token-erc20/spec.md)
- [Authorized mint, burn, and supply conservation](../C-03-token-supply/spec.md)
- [Governance proposal lifecycle](../C-08-governance-proposals/spec.md) (C-08)
- [Governance actions and configuration](../C-09-governance-actions/spec.md) (C-09)
- [Treasury custody and proposal-bound spending](../C-06-treasury-custody-and-spending/spec.md) (C-06)
- [Factory community creation](../C-11-factory-community-creation/spec.md) (C-11)
- [Member join and removal flow](../../architecture/flows.md)
- [Authority matrix](../../architecture/onchain.md)
- [Clarification log](../../clarification-log.md)
- [Root `AGENTS.md`](../../../AGENTS.md)
