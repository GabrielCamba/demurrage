# Funding and gas sponsorship

**Status:** accepted
**Area:** `FUNDING`
**Requirement IDs:** FUNDING-001–FUNDING-035
**Last updated:** 2026-12-08

## Context

Each community has one funding pool. The pool holds native gas and pays the gas cost of sponsored transactions for that community's active members. It does not custody the community token, rust, or any other asset. Deposits are permissionless; sponsorship is bounded by a per-transaction cap, a per-member rate limit, a rate-limit period, and the community's relayer allowlist.

C-07 defines the funding pool's authorization, limits, accounting, denial, reconciliation, and economic effect. It is mechanism-agnostic: it does not choose between an ERC-4337 paymaster and an EIP-712 meta-transaction. C-20 owns the sponsorship mechanism, relayer authentication, the signed intent, signature, chain ID, nonce, deadline, target, selector, value, submission idempotency, and relayer-service behavior. C-07 therefore defines the charge that follows a sponsored submission, not the submission itself.

C-04 is the source of membership status. Only an active member at the charge's execution point is eligible; an outsider and an inactive member are denied. C-09 owns the proposal action that changes funding limits and the relayer allowlist, its bounds, and the C-09 events. C-07 owns the fixed-window semantics that apply when a new period or limit is in force. C-11 owns the ceremony, the initial funding configuration, and the wiring that registers a community's funding pool. C-12 owns the protocol-level genesis gas treasury, the protocol owner, the immutable range, and the genesis allocation; C-07 treats the allocation as an ordinary native deposit.

The funding pool is not the genesis gas treasury and is not the community treasury. The genesis gas treasury holds protocol-level native gas and funds new communities through C-12. The community treasury holds the community token and is the rust sink under C-06. The funding pool holds native gas only and is the per-community sponsorship budget.

This spec references the constitutions and the existing specs. It does not restate their rules; the capabilities it depends on are defined by C-09, C-11, C-12, and C-20.

## Scope and non-goals

**In scope**

- One native-gas funding pool and budget per community, with isolation between communities.
- Permissionless native deposits and their accounting.
- The active-membership gate for sponsorship.
- The relayer allowlist, including the empty allowlist.
- The per-transaction cap, per-member rate limit, rate-limit period, and fixed rate-limit window.
- Preflight advisory behavior, the post-submission sponsorship charge, its accounting, and its atomic denial.
- The accountability of sponsored gas, including a sponsored transaction whose internal operation reverts.
- Reconciliation of unsolicited native transfers.
- Read queries, errors, events, invariants, deterministic examples, and planned tests.

**Non-goals**

- The choice between an ERC-4337 paymaster and an EIP-712 meta-transaction; C-20 owns the mechanism and selects the EIP-712 meta-transaction with the per-community intent consumer. C-07 stays mechanism-agnostic and does not depend on the selected mechanism.
- Signed-intent validation, signature, chain ID, nonce, deadline, target, selector, value, submission idempotency, and relayer-service behavior. See C-20 and C-10.
- The protocol-level genesis gas treasury, the protocol owner, the immutable range, and the genesis allocation rules. See C-12 and C-11. C-07 sees the allocation only as a native deposit.
- Proposal lifecycle, action encoding, configuration bounds, and the governance action that changes funding configuration. See C-08 and C-09. C-07 defines only how the fixed rate-limit window uses the values in force and how it transitions when a new period or limit is in force.
- The self-paid fallback and wallet user experience. See C-28.
- Gas estimation, gas prices, and the relayer's compensation policy.
- The community token, rust, mint, burn, and the token treasury. See C-01, C-02, C-03, and C-06.
- UI, SDK, API, indexer, code, function names, signatures, storage layout, and libraries.

## Actors and permissions

| Actor | Allowed | Denied |
|---|---|---|
| Any address | Deposit native gas; reconcile the pool; read funding state | Charge sponsorship; withdraw budget; change accounting outside a deposit, charge, or reconciliation |
| Active member | Be the subject of a sponsorship charge; deposit; reconcile; read | Charge unless also an allowed relayer; mutate funding state; force a charge |
| Inactive member | Deposit; reconcile; read; submit a self-paid transaction outside Funding | Be the subject of a sponsorship charge; vote through Funding; change membership through Funding |
| Outsider | Deposit; reconcile; read; submit a self-paid transaction outside Funding | Be the subject of a sponsorship charge; consume the community budget |
| Allowed relayer | Present an authenticated sponsorship charge after submission; deposit; reconcile; read | Charge for a non-active member; charge outside the cap, rate limit, or budget; charge with a used key; withdraw; mutate membership or token state |
| Non-allowed relayer | Deposit; reconcile; read | Consume the community budget; present a sponsorship charge |
| Community governance | Change the funding configuration and relayer allowlist through C-09 | Spend or withdraw funding directly; bypass the charge checks; mutate membership or token state |
| C-20 sponsorship mechanism | Authenticate the relayer; present the authenticated relayer, member, charge key, and actual gas cost to Funding | Present an unauthenticated relayer; bypass Funding checks; mutate funding state |
| Factory | Register the funding pool and set the initial configuration under C-11; deposit a genesis allocation under C-12 | Control the pool after creation; withdraw; change limits or allowlist after creation |
| Genesis gas treasury | Transfer a bounded genesis allocation to a new funding pool under C-12 | Control the pool; withdraw from it; change its configuration |
| Funding module | Account for native gas; enforce membership, allowlist, limits, budget, and key uniqueness; reconcile | Mint, burn, vote, manage membership, calculate rust, or custody the community token |
| Membership module | Supply active status to Funding under C-04 | Charge sponsorship; change funding accounting |
| Indexer, API, and clients | Read events and queries; present funding state | Become authoritative; write protocol state |

The relayer allowlist is independent of membership. A relayer may be an active member, an inactive member, or an outsider. The sponsored member must independently be active.

## State and data

| Item | Meaning |
|---|---|
| Funding pool | The per-community contract that holds native gas and accounts for sponsorships. |
| Budget | The pool's actual native-coin balance available for sponsorship. It is not `accountedBalance`. |
| Actual native balance | The pool's native-coin balance, read from chain state. It is authoritative for the budget check. |
| `accountedBalance` | The pool's recorded native-gas balance in native-coin base units: recorded deposits plus reconciled inflows minus successful sponsorship charges. It is bookkeeping, not a spending limit. |
| Deposit | A positive native transfer that executes the pool's deposit path and succeeds. It increases the actual balance and `accountedBalance`. A direct native transfer that executes the deposit path is a deposit. |
| Unsolicited native inflow | A native transfer that bypasses the deposit path. It increases the actual balance without changing `accountedBalance` until reconciliation. |
| Reconciliation | A permissionless, idempotent operation that sets `accountedBalance` to the actual native balance when they differ, in either direction. |
| Sponsorship charge | The native amount a successful sponsorship removes from the budget and settles with the relayer that advanced the gas. |
| Charge key | An opaque identifier for one sponsored transaction, defined and authenticated by C-20. Funding treats it as opaque and records a key only after a successful charge. |
| Native amount | An integer number of native-coin base units in the EVM 256-bit unsigned domain. Caps, limits, deposits, charges, `accountedBalance`, and usage must be representable; Funding must not wrap or truncate. |
| Active member | An address whose C-04 membership status is active at the charge's execution point. |
| Allowed relayer | An address on the community's relayer allowlist. |
| Relayer allowlist | The per-community set of relayers allowed to consume that community's budget. It may be empty. |
| Per-transaction cap | The maximum native amount one sponsorship charge may consume. It is set by C-11 and changed by C-09. |
| Per-member rate limit | The maximum native amount all successful sponsorship charges for one member may consume in one rate-limit window. It is set by C-11 and changed by C-09. |
| Rate-limit period | The positive number of seconds in one fixed rate-limit window. It is set by C-11 and changed by C-09. |
| Rate-limit window | The half-open interval `[anchor + k * period, anchor + (k + 1) * period)` for a non-negative integer `k`, where `k = floor((timestamp - anchor) / period)`. The anchor is the Unix epoch initially and becomes the change timestamp after a period change under FUNDING-022. |
| Usage | The sum of a member's successful sponsorship charges in the current rate-limit window, across all relayers. |
| Genesis allocation | The C-12 transfer from the protocol-level genesis gas treasury to a new community's funding pool. It is an ordinary native deposit in C-07. |

The glossary defines funding pool, budget, gas sponsorship, sponsored transaction, per-transaction cap, per-member rate limit, rate-limit period, relayer, allowed relayer, native coin, active member, outsider, accounted balance, and genesis gas treasury. This spec uses those terms and does not redefine them.

## Requirements

### Pool, asset, and authority

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| FUNDING-001 | Each community must have one funding pool with one native-gas budget. A charge must consume only the budget of the community whose member and relayer it names. A member or relayer of another community must not consume this community's budget, and this community's pool must not consume another community's budget. A cross-community attempt is denied by the first failing check in FUNDING-025. | A sponsorship for an active member with an allowed relayer in community `C1` succeeds against `C1`'s pool; the same member with a relayer allowed only in `C2` is denied; a member active only in `C2` is denied against `C1`; neither pool's balance or accounting changes on either denial. | Planned integration and access-control test `test_pool_isolation` (FUNDING-001). |
| FUNDING-002 | The funding pool must hold exactly one asset as custody: the chain's native coin. It must not accept as custody, account for, spend, or recover the community token, rust, or any other ERC-20 token. A direct transfer of another asset must not change the actual native balance, `accountedBalance`, budget, usage, or any funding event, and Funding must expose no recovery path. Native coin that arrives without executing the deposit path remains native gas and is handled by FUNDING-009. | A direct community-token or other ERC-20 transfer leaves all funding state and events unchanged; no funding operation moves that asset; a native inflow that bypasses the deposit path is reconciled only as native gas under FUNDING-009; no funding query reports a token or rust balance. | Planned access-control and surface test `test_native_only_custody` (FUNDING-002). |
| FUNDING-003 | The funding pool must have no withdrawal, owner, admin, or emergency path. The only native outflow allowed is a successful sponsorship charge under FUNDING-027. No address, including governance, the factory, the protocol owner, or an allowed relayer, is allowed to withdraw or redirect budget outside a charge. | A review of the external surface finds no withdrawal, owner, admin, or emergency path; governance, factory, protocol owner, relayer, member, and outsider attempts to move native gas outside a charge are denied; only a valid charge reduces the actual balance. | Planned access-control test `test_no_withdrawal_or_admin` (FUNDING-003). |
| FUNDING-004 | Funding must contain no protocol logic. It must not mint, burn, vote, manage membership, calculate rust, change supply, or modify treasury state. It must only account for native gas, enforce sponsorship limits, enforce the relayer allowlist, and reconcile its own balance. | No funding operation changes token supply, rust, membership, votes, treasury, or governance state; a valid charge changes only funding accounting and native balances. | Planned access-control test `test_no_protocol_logic` (FUNDING-004). |

### Deposits and accounting

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| FUNDING-005 | Any address is allowed to deposit native gas into a community's funding pool. A positive deposit must increase the pool's actual native balance and `accountedBalance` by the deposited amount and must emit `NativeDeposit` with the depositor, the amount, and the resulting `accountedBalance`. A native transfer that executes the deposit path is a deposit, whether it is a direct transfer from an externally owned account or from a contract. A deposit must not require membership, allowlist status, governance, or a proposal. | An outsider, an inactive member, an active member, an allowed relayer, a non-allowed relayer, and a contract each deposit successfully; a direct native transfer that executes the deposit path emits `NativeDeposit`; each deposit increases actual and accounted by the amount; no authorization is required. | Planned unit and access-control test `test_permissionless_deposit` (FUNDING-005). |
| FUNDING-006 | A zero-value deposit and a zero-value unsolicited native inflow are allowed but must be no-ops: they must not change the actual native balance, `accountedBalance`, budget, or usage, and they must not emit an event. | A zero-value native transfer through either path changes no accounting value and emits no event; a later positive deposit or reconciliation is unaffected. | Planned boundary test `test_permissionless_deposit` (FUNDING-006). |
| FUNDING-007 | A genesis gas allocation under C-12 is an ordinary native deposit into the new community's funding pool. Funding must not define the allocation amount, its source, the protocol owner, its range, or its eligibility; C-12 and C-11 own those rules. A positive allocation must increase the pool's actual balance and `accountedBalance` and emit `NativeDeposit` like any other deposit. | A genesis allocation of `G` native units increases actual and accounted by `G` and emits `NativeDeposit`; a zero allocation follows FUNDING-006; Funding performs no owner, range, source, or eligibility check. | Planned integration test `test_genesis_allocation_deposit` (FUNDING-007). |
| FUNDING-008 | `accountedBalance` must be the funding pool's recorded native-gas balance, expressed in native-coin base units. It must equal recorded deposits plus reconciled inflows minus successful sponsorship charges. It must never be expressed in community-token base units, rust units, or a token balance. | After deposits, charges, and reconciliations, `accountedBalance` equals recorded inflows minus successful charges; every value is a native-coin integer; no token or rust unit appears. | Planned unit and invariant test `test_accounted_balance` (FUNDING-008). |
| FUNDING-009 | Reconciliation must be permissionless and idempotent, and must reconcile native inflows that bypassed the deposit path and any external anomaly that makes the two balances differ. Any address is allowed to reconcile at any time. If the actual native balance equals `accountedBalance`, reconciliation must change no state and emit no event. If they differ, reconciliation must set `accountedBalance` to the actual native balance and emit `FundingReconciled` with the previous value, the new value, and the observed actual balance. The observed actual balance is greater than `accountedBalance` after an unsolicited inflow, or lower only as an external anomaly; reconciliation corrects either direction. A zero-value unsolicited inflow is a no-op. A second reconciliation on the same state must be a no-op. | An outsider reconciles a native inflow that bypassed the deposit path; `accountedBalance` becomes the actual balance and one event is emitted; an immediate second call changes nothing and emits nothing; equal balances and a zero-value unsolicited inflow produce no state change and no event; a lower actual balance is corrected; no role is required. | Planned unit, event, and access-control test `test_reconciliation` (FUNDING-009). |
| FUNDING-010 | A charge's budget check must use the pool's actual native balance, not `accountedBalance`. An unsynchronized native inflow must be spendable immediately. A successful charge must set `accountedBalance` to the resulting actual native balance, reconciling any unsynchronized difference. | With `accountedBalance` below the actual balance, a charge within the cap, rate limit, actual balance, and a fresh key succeeds and sets `accountedBalance` to the resulting balance; with the actual balance below the charge, the charge is denied even if `accountedBalance` is higher; `accountedBalance` is never a spending limit. | Planned unit and boundary test `test_charge_uses_actual_balance` (FUNDING-010). |
| FUNDING-011 | `accountedBalance` must change only through a positive deposit, a successful sponsorship charge, or a reconciliation that finds a difference. No other operation, including a failed charge, a denied charge, a zero-value deposit, an allowlist change, or a membership change, is allowed to change it. | Each allowed path changes it by the expected amount; each other operation leaves it unchanged; a failed charge and a no-op reconciliation emit nothing. | Planned invariant test `test_accounted_balance_paths` (FUNDING-011). |

### Membership and relayer authorization

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| FUNDING-012 | Only an active member of the community is eligible for gas sponsorship at the charge's execution point. An outsider, an address with no membership record, and an inactive member are denied with `NotActiveMember`. Funding must read active status from C-04 and must not mutate membership, status, alias, or approved member value. | An active member charge succeeds when the other checks pass; an outsider and an inactive member are denied; no membership state changes; C-04 is the only source of active status. | Planned access-control and integration test `test_membership_gate` (FUNDING-012). |
| FUNDING-013 | Only a relayer on the community's relayer allowlist, as presented by the C-20 sponsorship mechanism after C-20 authenticates it, is allowed to consume that community's budget. Funding must check the presented relayer identity against the allowlist and must not authenticate it. A presented identity that is not on the allowlist is denied with `RelayerNotAllowed`. An empty allowlist is allowed and denies every sponsorship until C-09 adds a relayer. The allowlist is per community; C-11 sets the initial allowlist and C-09 owns later changes. | An authenticated allowed relayer presented by C-20 succeeds; a presented relayer not on the allowlist is denied; an empty allowlist denies an otherwise valid sponsorship; an allowlist entry in another community does not authorize this community; no budget or usage changes on denial. | Planned access-control test `test_relayer_allowlist` (FUNDING-013). |
| FUNDING-014 | The relayer allowlist must be independent of membership. A relayer presented by C-20 is allowed to consume budget if it is on the allowlist, whether it is an active member, an inactive member, or an outsider. The sponsored member must independently satisfy FUNDING-012. The relayer and the member are allowed to be the same address if both conditions hold. | An outsider relayer on the allowlist sponsors an active member; an inactive member relayer on the allowlist sponsors an active member; a member relayer on the allowlist sponsors an active member; an active member who is not on the allowlist is denied as a relayer; no membership is required for the relayer role. | Planned access-control test `test_relayer_allowlist` (FUNDING-014). |
| FUNDING-015 | Funding must not authenticate the relayer and must not validate a signed intent, signature, chain ID, nonce, deadline, target, selector, value, or submission idempotency. C-20 owns those checks. Funding must accept a relayer identity only from the C-20 sponsorship mechanism and must not expose a public path that accepts an arbitrary caller-supplied relayer identity. Funding must rely on C-20's authenticated relayer identity and its presentation of the member, the charge key, and the actual gas cost, and must enforce only its own membership, allowlist, limit, budget, key, and accounting rules. Funding's key rule is single-charge accounting under FUNDING-028, not a judgment that a submission is a retry. | The charge surface accepts a relayer identity only through the C-20 mechanism; a direct arbitrary caller cannot assert an allowed relayer identity; Funding performs no relayer authentication, signature, nonce, deadline, target, selector, or value check; a funding denial is produced only by a FUNDING-025 condition; C-20 owns relayer authentication and the rejection of an invalid intent before submission. | Planned unit, surface, and access-control test `test_no_intent_validation` (FUNDING-015). |

### Limits and configuration

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| FUNDING-016 | The per-transaction cap must be a positive native-coin amount set in the community config. A charge must be denied with `AmountExceedsCap` if its amount is greater than the cap. There is no universal default. A charge at or below the cap is allowed subject to the other checks. | With cap `C` and all other checks satisfied, a charge of `C` succeeds and a charge of `C + 1` is denied; a zero or invalid cap is prevented by C-11/C-09; no default cap exists; denial changes no budget, usage, key, or event. | Planned unit and boundary test `test_transaction_cap` (FUNDING-016). |
| FUNDING-017 | The per-member rate limit must be a positive native-coin amount set in the community config. It must apply to one member address in one community and must aggregate every successful sponsorship charge for that member across all relayers. It must not be a transaction count. There is no universal default. | Two different allowed relayers charge the same member; both amounts count toward the same limit; a charge that would exceed the aggregate is denied; charges to different members are independent; no default exists. | Planned unit and fuzz test `test_per_member_limit` (FUNDING-017). |
| FUNDING-018 | The rate-limit period must be a positive number of seconds set in the community config. The per-member limit must use fixed windows anchored to the Unix epoch initially: for a charge at timestamp `t`, the window index is `floor((t - anchor) / period)`, and the window is the half-open interval from `anchor + index * period` to `anchor + (index + 1) * period`. The anchor is `0` initially and changes only under FUNDING-022. A charge exactly at a boundary belongs to the new window. | With period `P` and anchor `0`, a charge at `k * P - 1` counts in window `k - 1` and a charge at `k * P` counts in window `k`; a zero period is prevented by C-11/C-09; no per-member anchor exists. | Planned unit and boundary test `test_fixed_window` (FUNDING-018). |
| FUNDING-019 | Usage for a member in the current window must be the sum of that member's successful sponsorship charges in that window. A charge must be denied with `MemberLimitExceeded` if adding its amount to the usage would exceed the per-member rate limit. A charge that makes usage exactly equal to the limit is allowed. No partial charge is allowed. | With limit `L`, usage `U < L`, and all other checks satisfied, a charge of `L - U` succeeds and makes usage `L`; a charge of `L - U + 1` is denied; a denied charge leaves usage unchanged; a charge that would cross the limit is not partially charged. | Planned unit and fuzz test `test_per_member_limit` (FUNDING-019). |
| FUNDING-020 | Usage must be keyed by member address and community. It must persist across a member's removal, a rejoin, and any allowlist change. It must reset only at a fixed-window boundary or when a period change starts a new window under FUNDING-022. A member's usage in one community must not affect another community. | A member is removed and rejoins in the same window; prior usage still counts; an allowlist change leaves usage unchanged; a different community has independent usage; a window boundary resets usage to zero. | Planned unit and integration test `test_usage_persistence` (FUNDING-020). |
| FUNDING-021 | Funding must use the per-transaction cap, per-member rate limit, rate-limit period, and relayer allowlist in force at the charge's execution point. A configuration change executed before the charge in the same block or transaction applies; a change executed after the charge does not. The ceremony sets the initial values under C-11; C-09 owns later changes and their bounds. Funding must not use a universal default or invent a value for a missing configuration. | A charge after a C-09 change uses the new value; a charge executed before the change at the same timestamp uses the old value; no default is applied; a missing or invalid configuration is prevented by C-11/C-09 and is not replaced by Funding. | Planned integration test `test_config_values` (FUNDING-021). |
| FUNDING-022 | A change to the rate-limit period must set the window anchor to the execution timestamp of the change, start a new fixed window at that timestamp, and use the new period for subsequent windows from that anchor; usage recorded under the previous period must not count in the new window. A change to the per-member rate limit must apply immediately to the usage already accumulated in the current window. A change to the per-transaction cap or the relayer allowlist must apply to charges executed after the change. | A period change at `t` makes a charge executed at `t` after the change the first charge of a new window and prior usage zero; a charge executed before the change at `t` uses the old window; subsequent windows are measured from `t`; a limit reduction below current usage denies further charges until the next window; a cap or allowlist change affects the next charge; no retroactive charge is created. | Planned unit and integration test `test_config_transition` (FUNDING-022). |

### Sponsorship charge

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| FUNDING-023 | A charge must be denied with `InsufficientBudget` if its amount exceeds the pool's actual native balance at the charge's execution point. An empty pool denies every positive charge. The budget check must use the actual native balance under FUNDING-010. No partial payment is allowed; the relayer bears the unpaid cost. | With positive actual balance `B` and all other checks satisfied, a charge of `B` succeeds and a charge of `B + 1` is denied; an empty pool denies; a denied charge leaves the balance and accounting unchanged; no partial payment occurs. | Planned unit and boundary test `test_budget_enforcement` (FUNDING-023). |
| FUNDING-024 | The relayer's preflight is advisory. Funding must not reserve budget, create a pending sponsorship, or hold a charge key before the sponsored transaction is submitted. Funding must not expose a pre-submission authorization that can be consumed later. The charge is the settlement of a submitted sponsored transaction; C-20 owns the submission order and validation. No reservation or expiration state exists. | A preflight that would pass creates no funding state; a subsequent charge is evaluated fresh against the state at its execution point; a second transaction can consume the same budget before the first charge; no reservation, pending record, expiration, or pre-submission authorization exists. | Planned unit and invariant test `test_no_reservation` (FUNDING-024). |
| FUNDING-025 | At the charge's execution point, Funding must recheck, in this order: reentrancy; positive amount; the C-20-presented relayer is on the allowlist; member active; charge key not already used by a successful charge; amount within the per-transaction cap; amount within the member's remaining rate limit; amount within the actual native balance. The first failing check determines the error. Any denial must be atomic: it must not change the actual balance, `accountedBalance`, usage, key set, or events. | Each single failure produces its named error; overlapping failures produce the earliest error in the order; a valid charge succeeds; every denial leaves all funding state and events unchanged. | Planned unit, fuzz, and boundary test `test_charge_denial_precedence` (FUNDING-025). |
| FUNDING-026 | The charge amount must be the actual native gas cost of the sponsored transaction, including a transaction whose internal operation reverts. Funding must not estimate gas, set a gas price, or condition the charge on the internal success of the sponsored operation. A zero charge amount is denied with `ZeroAmount`. | A successful sponsored transaction is charged its actual gas cost; a sponsored transaction whose internal operation reverts is charged its actual gas cost; a zero amount is denied; Funding performs no gas estimation or gas-price input; a revert does not make the charge free. | Planned unit and integration test `test_reverted_transaction_charge` (FUNDING-026). |
| FUNDING-027 | A successful charge must settle the charged native amount with the relayer that advanced the gas, making the relayer whole by that amount; C-20 defines the settlement path. Before the settlement, Funding must record the key as used, add the amount to the member's usage, and set `accountedBalance` to the expected resulting native balance, which is the actual native balance before the settlement minus the charge. It must not overwrite `accountedBalance` after the settlement. The settlement must reduce the actual native balance by the charged amount. Funding must emit `SponsorshipCharged` after the settlement with the key, member, relayer, amount, window anchor, window index, and final `accountedBalance`. | A valid charge of `A` reduces actual by `A`, makes the relayer whole by `A`, records the key, increases usage by `A`, and emits one event with the expected fields; a reentrant read during the settlement sees the key recorded, usage including `A`, and `accountedBalance` at the expected resulting value or that value plus an already-executed deposit; a native deposit during the settlement follows FUNDING-035; the member's native balance is not charged; no community token moves. | Planned unit and event test `test_successful_charge` (FUNDING-027). |
| FUNDING-028 | A charge key must identify one sponsored transaction. A second charge with a key already recorded by a successful charge must be denied with `DuplicateSponsorship`. The key is opaque to Funding; C-20 defines and authenticates its value and owns retry behavior. Funding must not reserve or reject a key because it is zero, empty, or a sentinel; the only key denial is a duplicate successful key. A failed charge must not record the key; C-20 owns whether a failed charge is retried. | The first charge with key `K` succeeds and records it; a second charge with `K` is denied and changes no state; a different key succeeds; a zero, empty, or sentinel key accepted by C-20 is treated like any other; a failed charge leaves `K` unrecorded; Funding does not parse `K`. | Planned unit and fuzz test `test_duplicate_key` (FUNDING-028). |
| FUNDING-029 | A charge must be atomic. If the native transfer to the relayer fails, or any step of the charge fails, the entire charge must revert: no native movement, no usage change, no key record, no `accountedBalance` change, and no event. This includes a native deposit that executes during the settlement in the same transaction; it reverts with the charge. A failed charge must not leave a partial sponsorship. | A relayer contract that rejects native coin causes the charge to revert with no state change, including any deposit it made during the settlement; a valid retry under the same key after a failed charge is allowed if C-20 permits it; no partial transfer, deposit, or accounting remains. | Planned unit and invariant test `test_charge_atomicity` (FUNDING-029). |
| FUNDING-030 | A denied sponsorship must not block the member from submitting a self-paid transaction. Funding must not mark the member or relayer as blocked, consume the member's usage, or create a persistent denial state. The wallet's denial notice and self-paid fallback are owned by C-28. | After a denial for each funding error, the member's usage and all funding state are unchanged; the member can submit a transaction without funding; no funding record prevents a later valid charge in a new window. | Planned unit and integration test `test_denial_does_not_block_self_paid` (FUNDING-030). |

### Observability and safety

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| FUNDING-031 | While a charge is in progress, a reentrant charge or reconciliation must be denied with `ReentrantCallDenied`. A reentrant read must be allowed and must observe the charge's already-applied effects: the key recorded, the usage including the charge, and `accountedBalance` at the expected resulting value plus any deposit that has already executed under FUNDING-035. A native deposit or unsolicited inflow during the charge is not a reentrant charge; it follows FUNDING-035. The outer charge must remain atomic, and a reentrant denial must not leave a partial charge. | A relayer contract that calls back into Funding during the native settlement receives `ReentrantCallDenied` for a charge and for reconciliation; a read during the callback reports the key as used, the usage including the charge, and `accountedBalance` at the expected resulting value or that value plus an already-executed deposit; a native deposit during the settlement follows FUNDING-035; the outer charge completes with exactly one native settlement. | Planned reentrancy and invariant test `test_reentrancy` (FUNDING-031). |
| FUNDING-032 | Any address is allowed to read the pool's actual native balance, `accountedBalance`, per-transaction cap, per-member rate limit, rate-limit period, current window anchor and index, current-window usage for a member, whether an address is on the relayer allowlist, and whether a charge key has been used. A read must not require membership or governance, must not change state, and must emit no event. Reads assume the C-11/C-09 configuration is valid; Funding must not repair or substitute an invalid configuration. | An outsider reads every query; values match the current state; the current window anchor and index match the fixed-window rule; a member's usage is scoped to the current window; an unused key reads as unused; no state or event changes. | Planned unit and access-control test `test_reads` (FUNDING-032). |
| FUNDING-033 | Funding must emit `NativeDeposit` for a positive deposit, `SponsorshipCharged` for a successful charge, and `FundingReconciled` for a reconciliation that changes `accountedBalance`. A zero-value deposit, a zero-value unsolicited inflow, a no-op reconciliation, a read, and a denied charge must emit no event. `SponsorshipCharged` must include the window anchor and index so usage can be attributed to a window. The events must be sufficient for an indexer to reconstruct recorded inflows, successful charges, reconciliations, `accountedBalance`, per-member usage in each window, and used charge keys from genesis; the actual native balance remains chain state. | Each event is emitted once with the expected fields, including the window anchor and index on `SponsorshipCharged`; no-op and denied paths emit nothing; replaying the events from creation reconstructs the same recorded inflows, charges, reconciliations, `accountedBalance`, per-window usage, and used keys; no token, rust, membership, or governance event is emitted by Funding. | Planned event and golden-vector test `test_events` (FUNDING-033). |
| FUNDING-034 | Native amounts must use the chain's native-coin base unit and the EVM 256-bit unsigned domain. The per-transaction cap, per-member rate limit, deposit, charge, `accountedBalance`, and usage must be representable in that domain. Funding must not wrap, truncate, or use a narrower token domain. An out-of-domain input is rejected at the ABI boundary; an operation whose arithmetic would exceed the domain must revert without changing state. | Fuzzed deposits, charges, caps, and limits at the domain boundaries never wrap or truncate; an out-of-domain input is rejected before Funding; an operation whose arithmetic would exceed a tracked native amount reverts without state change; every value is in native base units, not token units. | Planned fuzz and boundary test `test_numeric_domain` (FUNDING-034). |
| FUNDING-035 | If a native transfer to the funding pool executes during a charge's settlement, its treatment depends on the path it executes. If it executes the deposit path, it is a deposit under FUNDING-005 and its own `NativeDeposit` event and accounting apply before the charge event; the charge must not overwrite that deposit. If it bypasses the deposit path, it is an unsolicited inflow under FUNDING-009, remains unsynchronized, and the charge must not account for it; any deposit that also executes is accounted under FUNDING-005. If the charge fails under FUNDING-029, a deposit or inflow executed within the same transaction reverts with it; no `NativeDeposit` or `SponsorshipCharged` event survives. A zero-value inbound transfer is a no-op. A reentrant charge or reconciliation remains denied under FUNDING-031. | During a charge, a relayer contract sends a positive native deposit to the pool; `NativeDeposit` is emitted before `SponsorshipCharged`, accounted includes the deposit, and the charge event reports the final accounted; a native transfer that bypasses the deposit path during the charge leaves accounted at the value set by the charge plus any deposit, excluding the bypass inflow, until reconciliation; if the charge fails, the deposit and the charge revert together and no event survives; a zero-value inbound transfer changes nothing; reentrant charge or reconciliation is denied. | Planned reentrancy and accounting test `test_inbound_native_during_charge` (FUNDING-035). |

## Errors and events

### Errors

| Error | Raised when | State after denial |
|---|---|---|
| `ReentrantCallDenied` | A charge or reconciliation re-enters Funding while a charge is in progress. | The reentrant call changes nothing and emits nothing; the outer charge remains atomic. |
| `ZeroAmount` | A charge amount is zero. | No native movement, accounting, usage, key, or event change. |
| `RelayerNotAllowed` | The C-20-presented relayer identity is not on the community's allowlist, including when the allowlist is empty. | No native movement, accounting, usage, key, or event change. |
| `NotActiveMember` | The sponsorship subject is an outsider, has no membership record, or is an inactive member. | No native movement, accounting, usage, key, or event change; membership is unchanged. |
| `DuplicateSponsorship` | The charge key was already recorded by a successful charge. | No native movement, accounting, usage, key, or event change; the earlier charge is unchanged. |
| `AmountExceedsCap` | The charge amount is greater than the per-transaction cap. | No native movement, accounting, usage, key, or event change. |
| `MemberLimitExceeded` | Adding the charge amount to the member's current-window usage would exceed the per-member rate limit. | No native movement, accounting, usage, key, or event change. |
| `InsufficientBudget` | The charge amount exceeds the pool's actual native balance. | No native movement, accounting, usage, key, or event change. |

The errors are listed in the FUNDING-025 precedence order; the first failing check determines the error. C-20 must not present an unauthenticated relayer identity; Funding defines no authentication error and does not evaluate C-20 authentication. A native transfer failure during a charge is not a named funding denial: it reverts the whole charge under FUNDING-029 and leaves no state. A native arithmetic operation that would exceed the 256-bit unsigned domain reverts under FUNDING-034 without changing state. A configuration value outside the C-11/C-09 domain is prevented by those specs and does not reach Funding. Funding defines no token, rust, membership, treasury, governance, signature, nonce, or deadline error; those belong to the owning specs.

### Events

| Event | Emitted when | Data |
|---|---|---|
| `NativeDeposit` | A positive native deposit is accepted. | Depositor, amount, and resulting `accountedBalance`, all in native-coin base units. |
| `SponsorshipCharged` | A sponsorship charge succeeds. | Charge key, member, relayer, amount, window anchor, window index, and final `accountedBalance`, with native amounts in native-coin base units. |
| `FundingReconciled` | Reconciliation changes `accountedBalance`. Not emitted when the actual and accounted balances already match. | Previous `accountedBalance`, new `accountedBalance`, and observed actual native balance. |

Configuration and relayer-allowlist change events are owned by C-09 and are not redefined here. A zero-value deposit, a no-op reconciliation, a read, and a denied charge emit no funding event. The events contain public funding data only; no private data is emitted.

## Invariants

1. **Asset isolation.** The pool custodies native coin only; the community token, rust, and other ERC-20 tokens are never accounted, spendable, or recoverable. See FUNDING-002.
2. **Budget isolation.** One community's pool never consumes another community's budget. See FUNDING-001.
3. **Single outflow.** The only native outflow is a successful sponsorship charge; no withdrawal, owner, admin, or emergency path exists. See FUNDING-003.
4. **Membership gate.** Every successful charge has an active member as its subject at the charge's execution point. See FUNDING-012.
5. **Allowlist gate.** Every successful charge has an allowed relayer; an empty allowlist permits none. See FUNDING-013 and FUNDING-014.
6. **Cap bound.** No successful charge exceeds the per-transaction cap. See FUNDING-016.
7. **Rate-limit bound.** No successful charge makes a member's current-window usage exceed the per-member rate limit. See FUNDING-017, FUNDING-018, and FUNDING-019.
8. **Budget bound.** No successful charge exceeds the pool's actual native balance; no partial payment occurs. See FUNDING-023.
9. **Conservation.** The actual native balance equals all native inflows minus successful charges. `accountedBalance` equals recorded deposits plus reconciled inflows minus successful charges. In every reachable state, `accountedBalance` is less than or equal to the actual native balance; after a successful charge or a reconciliation that finds a difference, they are equal. A state with the actual balance below `accountedBalance` is not reachable by defined operations and is corrected by reconciliation under FUNDING-009. See FUNDING-008 and FUNDING-010.
10. **Atomic denial.** A denied or failed charge changes no actual balance, `accountedBalance`, usage, key, or event, including a native deposit that executed during settlement. See FUNDING-025 and FUNDING-029.
11. **Single charge per key.** A charge key is recorded by at most one successful charge. See FUNDING-028.
12. **Usage persistence.** Usage is per member and per community, persists across status and allowlist changes, and resets only at a window boundary or a period change. The current window anchor and index are observable. See FUNDING-020, FUNDING-022, and FUNDING-032.
13. **No reservation.** Funding holds no pre-submission budget reservation, pending sponsorship, or expiry state. See FUNDING-024.
14. **No protocol logic.** Funding never changes supply, rust, membership, votes, treasury, or governance state. See FUNDING-004.
15. **No self-paid block.** A funding denial creates no persistent block and does not prevent a self-paid transaction. See FUNDING-030.
16. **Reentrancy safety.** A reentrant charge or reconciliation during a charge is denied, reads observe applied effects, and no partial charge survives. See FUNDING-031.
17. **Reconstruction.** Funding events are sufficient to rebuild recorded inflows, successful charges, reconciliations, `accountedBalance`, per-member usage in each window, and used charge keys from genesis; the window anchor and index on `SponsorshipCharged` attribute each charge to its window. The actual native balance remains chain state. See FUNDING-033.
18. **Numeric domain.** Every native amount is a 256-bit unsigned native-coin base-unit integer; no operation wraps or truncates. See FUNDING-034.
19. **Inbound native during a charge.** A native deposit during a charge follows FUNDING-005 and is not overwritten by the charge; a native inflow that bypasses the deposit path remains unsynchronized until reconciliation under FUNDING-009. See FUNDING-035.

## Deterministic examples

Native amounts are in wei. Addresses `P1`, `P2`, and `P3` are the funding pools of communities `C1`, `C2`, and `C3`. `M1` is an active member of `C1`; `M2` is an inactive member of `C1`; `M3` is an active member of `C2`; `M4` is an active member of `C3`; `O1` is an outsider. `R1` and `R3` are allowed relayers in `C1`; `R2` is not allowed in `C1`; `R4` is allowed in `C2`; `R5` is an arbitrary relayer.

The `C1` configuration is cap `1,000,000`, per-member limit `2,500,000`, period `86,400` seconds, and allowlist `{R1, R3}`. The `C2` configuration is cap `1,000,000`, limit `2,500,000`, period `86,400`, and allowlist `{R4}`. The `C3` configuration is cap `1,000,000`, limit `2,500,000`, period `86,400`, and an empty allowlist. Timestamp `T0 = 86,400` is the start of window `1`; `T1 = 172,800` is the start of window `2`. Keys `K1`, `K2`, `K3`, and `K4` are distinct opaque values.

### Example 1: deposit and valid sponsorship

Inputs:

- `P1` actual native balance `0`; `accountedBalance` `0`; usage for `M1` `0`.
- `O1` sends `10,000,000` wei through the deposit path at `T0`.
- At `T0`, `M1` is active, `R1` is allowed, key `K1` is unused, and the sponsored transaction's actual gas cost is `300,000` wei.

Result:

- The deposit increases `P1` actual and `accountedBalance` to `10,000,000`; one `NativeDeposit(O1, 10,000,000, 10,000,000)` is emitted.
- The charge succeeds. `P1` actual and `accountedBalance` become `9,700,000`; `M1` usage becomes `300,000`; `K1` is recorded; `R1` receives `300,000`.
- One `SponsorshipCharged(K1, M1, R1, 300,000, anchor 0, window 1, 9,700,000)` is emitted.
- No community token moves.

### Example 2: non-member denied

Inputs:

- `P1` actual and `accountedBalance` are `5,000,000`.
- At `T0`, `O1` is the sponsorship subject, `R1` is allowed, key `K1` is unused, and the actual gas cost is `300,000`.

Result:

- The charge is denied with `NotActiveMember`.
- `P1` actual and `accountedBalance` stay `5,000,000`; `M1` usage is unchanged; `K1` remains unused; no event is emitted.
- `O1` may submit a self-paid transaction outside Funding.

### Example 3: non-allowed relayer denied

Inputs:

- `P1` actual and `accountedBalance` are `5,000,000`.
- At `T0`, `M1` is active, `R2` is not allowed, key `K1` is unused, and the actual gas cost is `300,000`.

Result:

- The charge is denied with `RelayerNotAllowed`.
- `P1` actual and `accountedBalance` stay `5,000,000`; `M1` usage is unchanged; `K1` remains unused; no event is emitted.

### Example 4: per-transaction cap denied

Inputs:

- `P1` actual and `accountedBalance` are `5,000,000`.
- At `T0`, `M1` is active, `R1` is allowed, key `K1` is unused, and the actual gas cost is `1,200,000`.

Result:

- The charge is denied with `AmountExceedsCap` because the cap is `1,000,000`.
- `P1` actual and `accountedBalance` stay `5,000,000`; `M1` usage remains `0`; `K1` remains unused; no event is emitted.
- No partial payment of `1,000,000` occurs.

### Example 5: per-member rate limit denied

Inputs:

- `P1` actual and `accountedBalance` are `5,000,000`; `M1` usage is `0`.
- At `T0`, `M1` and `R1` charge `900,000` with key `K1`.
- Still in window `1`, `M1` and `R3` charge `900,000` with key `K2`.
- Still in window `1`, `M1` and `R1` attempt `800,000` with key `K3`.

Result:

- The first two charges succeed: usage becomes `1,800,000`, and `P1` actual and `accountedBalance` become `3,200,000`.
- The third charge is denied with `MemberLimitExceeded` because `1,800,000 + 800,000 = 2,600,000`, above the `2,500,000` limit.
- The third charge changes no state, records no key, and emits no event.

### Example 6: empty budget denied

Inputs:

- `P2` actual and `accountedBalance` are `0`.
- At `T0`, `M3` is active in `C2`, `R4` is allowed, key `K1` is unused, and the actual gas cost is `100,000`.

Result:

- The charge is denied with `InsufficientBudget`.
- `P2` actual and `accountedBalance` remain `0`; `M3` usage remains `0`; `K1` remains unused; no event is emitted.

### Example 7: cross-community attempts

Inputs:

- `P1` actual and `accountedBalance` are `5,000,000`; `P2` actual and `accountedBalance` are `5,000,000`.
- At `T0`, `R1` is allowed in `C1` but not in `C2`; `R4` is allowed in `C2` but not in `C1`; `M1` is active only in `C1`; `M3` is active only in `C2`.
- Attempt 1: `P1`, member `M3`, relayer `R1`, key `K1`, amount `300,000`.
- Attempt 2: `P1`, member `M1`, relayer `R4`, key `K2`, amount `300,000`.
- Attempt 3: `P2`, member `M1`, relayer `R4`, key `K3`, amount `300,000`.

Result:

- Attempt 1 is denied with `NotActiveMember` because `M3` is not active in `C1`.
- Attempt 2 is denied with `RelayerNotAllowed` because `R4` is not allowed in `C1`.
- Attempt 3 is denied with `NotActiveMember` because `M1` is not active in `C2`.
- Neither pool's actual balance or `accountedBalance` changes; no usage or key is recorded; no event is emitted.

### Example 8: reverted sponsored operation still charged

Inputs:

- `P1` actual and `accountedBalance` are `5,000,000`; `M1` usage is `0`.
- At `T0`, `M1` is active, `R1` is allowed, key `K1` is unused, and the sponsored transaction's internal operation reverts after consuming an actual gas cost of `250,000`.

Result:

- The charge succeeds under FUNDING-026 because the sponsored transaction consumed gas.
- `P1` actual and `accountedBalance` become `4,750,000`; `M1` usage becomes `250,000`; `K1` is recorded; `R1` receives `250,000`.
- One `SponsorshipCharged(K1, M1, R1, 250,000, anchor 0, window 1, 4,750,000)` is emitted.
- The internal revert does not make the sponsorship free.

### Example 9: reconciliation after a forced native transfer

Inputs:

- `P1` actual and `accountedBalance` are `5,000,000`.
- A native transfer of `500,000` wei bypasses the deposit path and credits `P1` without executing the contract's deposit logic. `P1` actual becomes `5,500,000`; `accountedBalance` remains `5,000,000`.
- `O1` reconciles at the same state.

Result:

- Reconciliation sets `accountedBalance` to `5,500,000` and emits `FundingReconciled(5,000,000, 5,500,000, 5,500,000)`.
- `P1` actual remains `5,500,000`.
- An immediate second reconciliation changes nothing and emits nothing.
- A separate zero-value transfer that bypasses the deposit path changes no balance and emits no event.

### Example 10: empty allowlist denies

Inputs:

- `P3` actual and `accountedBalance` are `5,000,000`.
- `C3` has an empty allowlist. At `T0`, `M4` is active, `R5` is an arbitrary relayer, key `K1` is unused, and the actual gas cost is `300,000`.

Result:

- The charge is denied with `RelayerNotAllowed`.
- `P3` actual and `accountedBalance` stay `5,000,000`; `M4` usage remains `0`; `K1` remains unused; no event is emitted.
- C-09 may later add a relayer; until then, every sponsorship is denied.

### Example 11: fixed-window boundary

Inputs:

- `P1` actual and `accountedBalance` are `2,500,000`; `M1` usage in window `1` is `2,500,000`.
- At `T1 - 1` (window `1`), `M1` and `R1` attempt `1` wei with key `K2`.
- At `T1` (window `2`), `M1` and `R1` attempt `1` wei with key `K3`.

Result:

- The attempt at `T1 - 1` is denied with `MemberLimitExceeded`; `M1` usage remains `2,500,000`.
- The attempt at `T1` succeeds because window `2` starts at `T1` and `M1` usage in window `2` is `0`.
- After the second attempt, `M1` usage in window `2` is `1`, and `P1` actual and `accountedBalance` are `2,499,999`.

### Example 12: duplicate charge key

Inputs:

- `P1` actual and `accountedBalance` are `5,000,000`; `M1` usage is `0`.
- At `T0`, `M1` and `R1` charge `300,000` with key `K1`.
- At `T0`, `M1` and `R1` attempt another `300,000` with the same key `K1`.

Result:

- The first charge succeeds: `P1` actual and `accountedBalance` become `4,700,000`; `M1` usage becomes `300,000`; `K1` is recorded.
- The second charge is denied with `DuplicateSponsorship`.
- The second attempt changes no state and emits no event; the first charge remains unchanged.

### Example 13: configuration transition

Inputs:

- `P1` actual and `accountedBalance` are `8,000,000` after deposits; `M1` usage in window `1` is `2,000,000`.
- At `T0 + 10,000`, C-09 changes the period from `86,400` to `43,200`. The new window starts at `T0 + 10,000`; `M1` usage becomes `0`.
- At `T0 + 10,001`, C-09 changes the per-member limit from `2,500,000` to `1,000,000`; the current-window usage remains `0`.
- At `T0 + 10,002`, `M1` and `R1` charge `900,000` with key `K2`, then attempt `200,000` with key `K3`.

Result:

- The period change starts a new window and resets `M1` usage to `0`; the pre-change `2,000,000` does not count.
- The limit change applies to the new window. The `900,000` charge succeeds and makes `M1` usage `900,000`; `P1` actual and `accountedBalance` become `7,100,000`.
- The `200,000` attempt is denied with `MemberLimitExceeded` because `900,000 + 200,000 = 1,100,000`, above the new `1,000,000` limit.
- The denied attempt changes no state and emits no event.

### Example 14: usage persistence across removal, rejoin, and allowlist change

Inputs:

- This example uses a separate `C1` state with the original limit `2,500,000`.
- `P1` actual and `accountedBalance` are `2,600,000`; `M2` is an active member of `C1`.
- In window `1`, `M2` has three successful charges of `900,000`, `900,000`, and `600,000`, so usage is `2,400,000`.
- Governance removes `M2`, then rejoins `M2` in the same window.
- C-09 changes the `C1` allowlist from `{R1, R3}` to `{R3}`.
- `M2` and `R3` attempt `200,000` with key `K4` in the same window.

Result:

- `M2`'s usage remains `2,400,000` across the removal, rejoin, and allowlist change.
- The allowlist change does not reset usage; `R3` is still allowed and `R1` is no longer allowed.
- The `200,000` attempt is denied with `MemberLimitExceeded` because `2,400,000 + 200,000 = 2,600,000`, above the `2,500,000` limit.
- The denied attempt changes no state and emits no event.

### Example 15: inbound native deposit during a charge

Inputs:

- `P1` actual and `accountedBalance` are `5,000,000`; `M1` usage is `0`; `R1` is an allowed relayer contract.
- At `T0` in window `1`, `M1` and `R1` charge `300,000` with key `K1`.
- During the native settlement, `R1` sends `100,000` wei back to `P1` through the deposit path.

Result:

- Before the settlement, `K1` is recorded, `M1` usage becomes `300,000`, and `accountedBalance` is set to `4,700,000`.
- The settlement transfers `300,000` to `R1`; `P1` actual becomes `4,700,000`.
- `R1`'s deposit executes the deposit path: `P1` actual and `accountedBalance` become `4,800,000`, and `NativeDeposit(R1, 100,000, 4,800,000)` is emitted.
- The charge event is emitted after the settlement: `SponsorshipCharged(K1, M1, R1, 300,000, anchor 0, window 1, 4,800,000)`.
- If the same `100,000` inflow bypassed the deposit path instead, `accountedBalance` would remain `4,700,000`, `P1` actual would be `4,800,000`, the charge event would report `4,700,000`, and a later reconciliation would set `accountedBalance` to `4,800,000`.
- If the charge fails under FUNDING-029, the `100,000` deposit reverts with it, no `NativeDeposit` or `SponsorshipCharged` event survives, and no state changes.
- A reentrant charge or reconciliation during the settlement is denied with `ReentrantCallDenied`.

### Example 16: zero-valued charge key

Inputs:

- `P1` actual and `accountedBalance` are `5,000,000`; `M1` usage is `0`.
- At `T0`, `M1` and `R1` charge `300,000` with the opaque key `0`.
- A second charge attempts the same key `0` with `300,000`.

Result:

- The first charge succeeds because Funding reserves no key value. `P1` actual and `accountedBalance` become `4,700,000`; `M1` usage becomes `300,000`; key `0` is recorded.
- The `SponsorshipCharged` event reports key `0`, member `M1`, relayer `R1`, amount `300,000`, anchor `0`, window `1`, and `accountedBalance` `4,700,000`.
- The second charge is denied with `DuplicateSponsorship`; it changes no state and emits no event.

## Open decisions

None for C-07. FUNDING-001–FUNDING-035 close the funding behavior. The paymaster-versus-meta-transaction choice is resolved by C-20 (EIP-712 meta-transaction) and is outside this spec; C-07 is mechanism-agnostic and its requirements do not depend on the selected mechanism. C-09 owns the proposal action, configuration bounds, allowlist changes, and C-09 events; C-07 owns the fixed-window transition semantics. C-10 and C-20 own signed-intent validation, relayer authentication, and submission idempotency; C-11 owns the ceremony and wiring; C-12 owns the genesis gas treasury and allocation.

### Deferred to other specs

- Signed-intent validation, nonce, deadline, target, selector, value, and submission idempotency: C-10 and C-20.
- Relayer-service preflight, typed denial delivery, retry, and fallback: C-20 and C-28.
- Proposal lifecycle, funding configuration actions, bounds, and allowlist changes: C-08 and C-09.
- Three-party ceremony, initial funding configuration, and wiring: C-11.
- Genesis gas treasury, protocol owner, immutable range, and allocation: C-12.
- Community token, rust, supply, and token treasury: C-01, C-02, C-03, and C-06.

## Test map

All tests are planned; none exists yet. The test column in the requirements table is the authoritative mapping from each requirement to at least one test.

| Planned test | Requirement IDs | Type | Status |
|---|---|---|---|
| `test_pool_isolation` | FUNDING-001 | Integration, access control | Planned |
| `test_native_only_custody` | FUNDING-002 | Access control, surface | Planned |
| `test_no_withdrawal_or_admin` | FUNDING-003 | Access control | Planned |
| `test_no_protocol_logic` | FUNDING-004 | Access control | Planned |
| `test_permissionless_deposit` | FUNDING-005, FUNDING-006 | Unit, access control, boundary | Planned |
| `test_genesis_allocation_deposit` | FUNDING-007 | Integration | Planned |
| `test_accounted_balance` | FUNDING-008 | Unit, invariant | Planned |
| `test_reconciliation` | FUNDING-009 | Unit, event, access control | Planned |
| `test_charge_uses_actual_balance` | FUNDING-010 | Unit, boundary | Planned |
| `test_accounted_balance_paths` | FUNDING-011 | Invariant | Planned |
| `test_membership_gate` | FUNDING-012 | Access control, integration | Planned |
| `test_relayer_allowlist` | FUNDING-013, FUNDING-014 | Access control | Planned |
| `test_no_intent_validation` | FUNDING-015 | Unit, access control | Planned |
| `test_transaction_cap` | FUNDING-016 | Unit, boundary | Planned |
| `test_per_member_limit` | FUNDING-017, FUNDING-019 | Unit, fuzz, boundary | Planned |
| `test_fixed_window` | FUNDING-018 | Unit, boundary | Planned |
| `test_usage_persistence` | FUNDING-020 | Unit, integration | Planned |
| `test_config_values` | FUNDING-021 | Integration | Planned |
| `test_config_transition` | FUNDING-022 | Unit, integration | Planned |
| `test_budget_enforcement` | FUNDING-023 | Unit, boundary | Planned |
| `test_no_reservation` | FUNDING-024 | Unit, invariant | Planned |
| `test_charge_denial_precedence` | FUNDING-025 | Unit, fuzz, boundary | Planned |
| `test_reverted_transaction_charge` | FUNDING-026 | Unit, integration | Planned |
| `test_successful_charge` | FUNDING-027 | Unit, event | Planned |
| `test_duplicate_key` | FUNDING-028 | Unit, fuzz | Planned |
| `test_charge_atomicity` | FUNDING-029 | Unit, invariant | Planned |
| `test_denial_does_not_block_self_paid` | FUNDING-030 | Unit, integration | Planned |
| `test_reentrancy` | FUNDING-031 | Reentrancy, invariant | Planned |
| `test_reads` | FUNDING-032 | Unit, access control | Planned |
| `test_events` | FUNDING-033 | Event, golden vector | Planned |
| `test_numeric_domain` | FUNDING-034 | Fuzz, boundary | Planned |
| `test_inbound_native_during_charge` | FUNDING-035 | Reentrancy, accounting | Planned |
| `test_funding_invariants` | FUNDING-001–FUNDING-035 | Invariant | Planned |

## References

- [Docs constitution](../../constitution.md)
- [Spec conventions](../README.md)
- [Funding constitution](../../../contracts/funding/constitution.md)
- [Factory constitution](../../../contracts/factory/constitution.md)
- [Membership constitution](../../../contracts/membership/constitution.md)
- [Governance constitution](../../../contracts/governance/constitution.md)
- [Glossary](../../glossary.md)
- [Capability map](../capability-map.md)
- [Membership registry](../C-04-membership-registry/spec.md) (C-04)
- [Treasury custody and proposal-bound spending](../C-06-treasury-custody-and-spending/spec.md) (C-06)
- [Rust accrual, rate, and settlement](../C-01-token-rust/spec.md) (C-01)
- [Token ERC-20 surface and spendable balance](../C-02-token-erc20/spec.md) (C-02)
- [Supply and burns](../C-03-token-supply/spec.md) (C-03)
- [Governance proposal lifecycle](../C-08-governance-proposals/spec.md) (C-08)
- [Governance actions and configuration](../C-09-governance-actions/spec.md) (C-09)
- [Signed payloads](../C-10-shared-signed-payloads/spec.md) (C-10)
- [Factory community creation](../C-11-factory-community-creation/spec.md) (C-11)
- [Factory genesis gas](../C-12-factory-genesis-gas/spec.md) (C-12)
- [Relayer sponsored submission](../C-20-relayer-sponsored-submission/spec.md) (C-20)
- [Clarification log](../../clarification-log.md)
- [Key flows](../../architecture/flows.md)
- [On-chain architecture](../../architecture/onchain.md)
- [Architecture decisions](../../architecture/decisions.md)
- Planned spec: `C-28-wallet-sponsorship/spec.md` (C-28)
