# Authorized mint, burn, and supply conservation

**Status:** accepted
**Area:** `TOKEN`
**Requirement IDs:** TOKEN-066–TOKEN-090
**Last updated:** 2026-12-08

## Context

C-01 defines rust accrual, exact balances, settlement, the rust remainder, the escrow, and the treasury exemption. C-02 defines the ERC-20 surface, the spendable balance, transfers, and decaying allowances. This spec defines the only two operations that change total supply: an authorized mint and an authorized burn. It also defines the burn-account-first amount, the socialized shortfall, the largest-remainder allocation, the tie-break in ascending address order, the burn cap, and supply conservation.

Membership is the source of truth for approved member values and the only module allowed to request a supply change after creation. The factory performs only the initial mint during creation under C-11. Governance never calls the token directly; it changes supply only by mutating membership through C-08 and C-09. C-05 computes the burn target and the mint delta from the approved value in force at execution; this spec consumes those amounts and does not compute them.

There is no supply administrator. The token has no owner, admin, or emergency path that is allowed to mint or burn outside the authorized route. A mint or burn is exactly its authorized amount; C-03 keeps no surplus accumulator and does not compensate a capped burn with future mints. After a capped burn, total supply is allowed to exceed the supply target until a later authorized burn reduces it by its own burned amount. C-05 owns the relationship between total supply and the supply target.

A burn consumes the burn account's spendable balance first. The burn account is settled before the burn when the target is positive and the burn account is not rust-exempt. If the target exceeds the burn account's spendable balance, the shortfall is socialized over every positive spendable balance at the start of the burn, including the treasury, using integer shares and the largest fractional remainders. Ties are broken in ascending address order. If the shortfall exceeds the available balances, every positive balance is burned and the remainder is forgiven; the membership change still executes. A burn preserves every account's rust remainder and never reduces or revokes an allowance.

A zero-amount mint or burn is a strict no-op: no supply change, no settlement, and no events. A denied call changes no state and emits no events.

## Scope and non-goals

**In scope**

- The authorized mint and burn paths at the token level.
- Total supply changes and exact supply conservation for mint and burn.
- The burn-account-first amount and socialized shortfall.
- Largest-remainder allocation and the tie-break in ascending address order.
- The burn cap and forgiveness of the uncovered remainder.
- Treasury participation in socialized burns.
- The absence of an allowance change on mint and burn.
- Zero-amount no-op behavior.
- Errors, events, invariants, acceptance criteria, and the planned tests.

**Non-goals**

- Who triggers a burn or a mint and when; the membership effects of a join, value change, or removal; the supply target and the execution-time approved value. See C-05.
- The membership registry, aliases, and status. See C-04.
- Proposal creation, voting, thresholds, and execution. See C-08 and C-09.
- Treasury custody, proposal-bound spending, sync, and accounting. See C-06.
- The initial mint and the ceremony. See C-11.
- The rust formula, rate changes, settlement, escrow, and the rust remainder. See C-01.
- ERC-20 transfers, approvals, allowance decay, and read queries. See C-02.
- Wallet, dashboard, API, indexer, and SDK implementation.
- Storage layout and the concrete integer width; the deployed token documents its numeric domain.
- Any peg, oracle, price target, exchange, or migration.

## Actors and permissions

| Actor | Allowed | Denied |
|---|---|---|
| Membership | Request an authorized mint or burn and supply the recipient or burn account and the amount | Change the rust rate; spend the treasury; bypass the token rules; compute the supply target in the token |
| Factory | Perform the initial mint at creation under C-11 | Mint or burn after creation |
| Governance | Change supply only by mutating membership through C-08 and C-09 | Call mint or burn directly; bypass membership |
| Treasury | Hold tokens; be debited by a socialized burn; receive rust credits under C-01 | Mint or burn; call the supply path; be settled for rust |
| Any non-zero address | Hold tokens; be a mint recipient; be a burn contributor, including as an outsider | Mint or burn without authorization; avoid a socialized burn while holding a positive spendable balance |
| Tokenomics SDK | Preview supply changes under C-14 | Become authoritative; mutate chain state |

The token performs the caller check in TOKEN-066. It does not consult membership, member status, aliases, approved values, or governance state to execute a supply change. C-05 owns the amount and the eligibility of the membership change.

## State and data

| Item | Meaning |
|---|---|
| Total supply | The ERC-20 supply in base units, defined by C-01 and C-02. C-03 changes it only through mint and burn. |
| Mint amount | The base-unit amount the authorized caller requests to create and credit to the recipient. |
| Burn target | The base-unit amount the authorized caller requests to remove for a burn account. C-05 computes it from the approved value in force at execution. |
| Burn-account-first amount | The smaller of the burn target and the burn account's spendable balance at execution. |
| Shortfall | The burn target minus the burn-account-first amount. |
| Available for socialization | The sum of the positive spendable balances in the positive-balance snapshot, excluding the burn account after the burn-account-first amount. It does not include the burn account's consumed balance. |
| Positive-balance snapshot | The spendable balances of all accounts with a positive spendable balance at the start of the burn, taken before the first settlement or debit of the burn, including the treasury and excluding the burn account after the burn-account-first amount is applied. A non-exempt account's spendable balance is invariant under its own settlement under C-01 TOKEN-016 and TOKEN-017. |
| Socialized shares | The integer base-unit amounts allocated to the snapshot accounts. Their sum is the shortfall when it is covered, or the available balances under the burn cap. |
| Burned amount | The burn-account-first amount plus the socialized shares; it excludes the forgiven amount. |
| Forgiven amount | The burn target minus the burned amount; it is not burned and is not stored. |
| Surplus accumulator | Denied. C-03 keeps no record of total supply above the supply target. |

C-03 adds no new stored state. It changes total supply and exact balances already defined by C-01 and C-02. The snapshot, the shares, and the forgiven amount are transient values of one operation.

## Requirements

### Authorization and inputs

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| TOKEN-066 | After creation, only the membership module is allowed to mint or burn. During creation, only the factory is allowed the initial mint defined by C-11; after creation the factory is denied. Governance, the treasury, and every other address are denied. A denied call must change no state and emit no events. | Membership mint and burn succeed after creation; the factory succeeds only at creation and is denied after; governance, the treasury, and an arbitrary caller are denied with `UnauthorizedSupplyChange`; supply, balances, allowances, escrow, and rate are unchanged after each denial. | Planned access-control test `test_supply_authorization` (TOKEN-066). |
| TOKEN-067 | The token must not consult membership, member status, aliases, approved values, or governance state to authorize or execute a mint or burn beyond the caller check in TOKEN-066. The authorized caller supplies the mint recipient or burn account and the amount; the token must accept any non-zero address, including an outsider or the treasury, and must not validate the amount against an approved value. Amount correctness is owned by C-05. | A mint to an outsider and to the treasury succeeds; a burn naming an outsider as the burn account succeeds through the authorized path; the token makes no membership call and reads no approved value; a zero address is denied by TOKEN-068. | Planned access-control test `test_supply_is_membership_independent` (TOKEN-067). |
| TOKEN-068 | A mint whose recipient is the zero address, and a burn that names the zero address as the burn account, must be denied with `ZeroAddress`. The denial must change no total supply, balance, allowance, checkpoint, escrow, or rate and must emit no events. A zero-amount call to a non-zero address is governed by TOKEN-069. | A zero-address mint and a zero-address burn revert with `ZeroAddress`; a zero-address mint of zero and a zero-address burn of zero are denied by this rule; all state and events are unchanged. | Planned boundary test `test_supply_zero_address_denied` (TOKEN-068). |
| TOKEN-069 | An authorized mint or burn with an amount of zero must be a strict no-op: no total supply change, no exact or visible balance change, no settlement, no escrow or treasury change, and no events. It must not be denied. A burn with a positive target and an empty pool available for socialization is not a zero-amount call; it follows TOKEN-076. | A zero-amount mint and a zero-amount burn succeed, change nothing, and emit nothing; a positive target with an empty socialized pool follows TOKEN-076 and emits the burn events. | Planned unit test `test_zero_amount_supply_is_noop` (TOKEN-069). |
| TOKEN-070 | When more than one denial condition holds for a mint or burn, the token must apply the checks in this order: zero address; authorization; numeric domain. The first failing check determines the error. A denied call must change no state and emit no events. | An unauthorized mint to the zero address reverts with `ZeroAddress`; an unauthorized mint to a non-zero address reverts with `UnauthorizedSupplyChange`; an authorized mint that would overflow reverts with `SupplyOverflow`; state is unchanged after each denial. | Planned unit and fuzz test `test_supply_denial_precedence` (TOKEN-070). |

### Mint

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| TOKEN-071 | A successful mint must increase total supply by exactly the amount in base units and credit the recipient's exact balance by `amount × 10^18` rust units. The amount must be an integer number of base units and must create no rust remainder. Apart from the recipient's exact balance and the settlement effects required by TOKEN-072, a mint must not change any account's balance, allowance, or checkpoint. A settlement effect is allowed to credit the treasury or change the escrow under C-01. | With total supply `100 × 10^18 bu` and no accrued rust, minting `25 × 10^18 bu` to A makes total supply `125 × 10^18 bu` and increases A's exact balance by `25 × 10^36 ru`; no remainder is created; no other balance, allowance, or checkpoint changes; the total-supply query returns `125 × 10^18 bu`. | Planned unit test `test_mint_increases_supply` (TOKEN-071). |
| TOKEN-072 | A mint must apply C-01 TOKEN-021. C-01 is the sole definition of recipient settlement, rust exemption, and non-inheritance; C-03 adds only that the mint amount is credited to the recipient after that settlement. | A mint to a non-exempt account with accrued rust settles it first; a mint to the treasury does not settle it and credits its exact balance; the minted amount is not decayed for the pre-mint period. | Planned integration test `test_mint_settles_recipient` (TOKEN-072). |
| TOKEN-073 | If a mint would make total supply or the recipient's exact balance exceed the token's documented numeric domain, the mint must be denied atomically with `SupplyOverflow` and must change no state. The token must not wrap or truncate. | A mint that would exceed the maximum representable total supply by one base unit reverts with `SupplyOverflow`; a mint that would exceed the recipient's maximum exact balance reverts with `SupplyOverflow`; total supply, balance, escrow, and rate are unchanged; no events. | Planned fuzz and boundary test `test_mint_overflow_denied` (TOKEN-073). |

### Burn

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| TOKEN-074 | A burn must take a burn-account address and a burn target in base units. The burn account is the token-level subject of the burn and need not be an active member; C-05 owns the membership eligibility of the change. It must first burn from the burn account's spendable balance the smaller of the target and that balance. When the target is positive and the burn account is not rust-exempt, the burn account must be settled before the burn, even when the burn-account-first amount is zero; a positive burn-account-first debit then follows C-01 TOKEN-022. The burn account's rust remainder must be preserved, and a burn account balance above the target must remain with the burn account. | A burn account with spendable `30 × 10^18 bu` and target `30 × 10^18 bu` becomes zero and total supply falls by `30 × 10^18 bu`; a burn account with spendable `50 × 10^18 bu` and target `30 × 10^18 bu` keeps `20 × 10^18 bu` and no shortfall is socialized; a burn account with spendable `2 × 10^18 bu` and target `10 × 10^18 bu` becomes zero and a shortfall of `8 × 10^18 bu` is socialized; the burn account's rust remainder is unchanged. | Planned unit test `test_burn_consumes_account_first` (TOKEN-074). |
| TOKEN-075 | When the target exceeds the burn account's spendable balance and the shortfall does not exceed the sum of the positive spendable balances available for socialization, the token must socialize the shortfall over every positive spendable balance at the pre-operation snapshot, excluding the burn account after TOKEN-074 and including the treasury. Each contributor's integer share must be the floor of `shortfall × balance / totalPositiveBalances`. Remaining base units must be assigned to the largest fractional remainders until the shares sum to the shortfall; ties are governed by TOKEN-081. Allocation must be fixed from the pre-operation snapshot, taken before the first settlement or debit of the burn; settlements performed by the burn must not change the shares. | With burn-account spendable `2 × 10^18 bu`, target `10 × 10^18 bu`, and other balances `3 × 10^18`, `5 × 10^18`, and `2 × 10^18 bu`, the shortfall `8 × 10^18 bu` is shared as `2 × 10^18`, `4 × 10^18`, and `2 × 10^18 bu`; the shares sum to the shortfall; the treasury's share excludes rust credits generated by the same burn. | Planned unit and golden-vector test `test_socialized_burn_largest_remainder` (TOKEN-075). |
| TOKEN-076 | If the shortfall exceeds the sum of all positive spendable balances available for socialization, the token must burn every available positive spendable balance and forgive the remainder. It must not revert for insufficient balances. The burned amount must be the target minus the forgiven amount. C-03 must not block the membership change that the authorized caller applies. | With burn-account spendable 0, target `10 × 10^18 bu`, and available balances `3 × 10^18`, `5 × 10^18`, and `1 × 10^18 bu`, the burn debits `9 × 10^18 bu`, forgives `1 × 10^18 bu`, and succeeds; total supply falls by `9 × 10^18 bu`; the caller's membership change is not reverted by the token; no `InsufficientBalance` is raised. With a positive target, an empty socialized pool, and a burn account whose exact balance is only a rust remainder, the burn-account-first amount is zero, the burn succeeds, the full target is forgiven, and the `Burn` event reports it. | Planned unit and fuzz test `test_burn_cap_forgives_remainder` (TOKEN-076). |
| TOKEN-077 | A burn must debit each account with a positive allocated share by `share × 10^18` rust units from its exact balance, settling it first under C-01 TOKEN-022 when it is not rust-exempt. The debit must preserve the account's rust remainder and must not make its exact or spendable balance negative. The treasury must not be settled but must be debited by its share. | A contributor with exact `3.5 × 10^36 ru` and share `2 × 10^18 bu` is settled first, then debited to exact `1.5 × 10^36 ru`, preserving the `0.5 × 10^36 ru` remainder; the treasury with exact `2 × 10^36 ru` and share `2 × 10^18 bu` is debited to zero without a settlement block; no exact or spendable balance becomes negative. | Planned unit and integration test `test_burn_debits_contributors` (TOKEN-077). |
| TOKEN-078 | A burn must not create, change, revoke, or re-base any allowance or allowance checkpoint for the burn account or any contributor. A later delegated spend must still pass the balance check under C-02, even when the burn reduced the owner's balance below a live allowance. | A has `10 × 10^18 bu` and has approved B for `8 × 10^18 bu`; a burn debits A by `5 × 10^18 bu`; the allowance remains `8 × 10^18 bu` with its checkpoint unchanged; a later delegated spend of `6 × 10^18 bu` is denied with `InsufficientBalance`, not `InsufficientAllowance`; no `Approval` is emitted by the burn. | Planned unit and integration test `test_burn_does_not_change_allowances` (TOKEN-078). |
| TOKEN-079 | A successful burn must decrease total supply by exactly the burned amount, which is the burn-account-first amount plus the socialized shares and excludes the forgiven remainder. Exact supply must decrease by `burned × 10^18`. The forgiven amount must not change total supply and must not be stored. | With total supply `12 × 10^18 bu`, target `10 × 10^18 bu`, and full coverage, total supply becomes `2 × 10^18 bu`; with target `10 × 10^18 bu`, burned `9 × 10^18 bu`, and forgiven `1 × 10^18 bu`, total supply falls by `9 × 10^18 bu` and no surplus is stored; the exact-supply delta equals `burned × 10^18`. | Planned unit and invariant test `test_burn_decreases_supply_exactly` (TOKEN-079). |
| TOKEN-080 | A burn must include every positive spendable balance at the snapshot regardless of membership status, including active members, inactive members, outsiders, and the treasury. The token must not consult membership or member status for the allocation. | A socialized burn debits an active member, an inactive member, an outsider, and the treasury; an account with zero spendable balance is excluded; the token makes no membership call. | Planned access-control and integration test `test_burn_is_membership_independent` (TOKEN-080). |
| TOKEN-081 | When two or more contributors have equal fractional remainders, the token must assign the remaining units in ascending address order. The allocation must be deterministic and independent of account iteration order; the same snapshot and target must produce the same shares. | A 0.5/0.5 tie assigns the remaining unit to the lower address; permuting the iteration order produces identical shares; repeated runs on the same state produce identical results. | Planned unit and fuzz test `test_burn_allocation_is_order_independent` (TOKEN-081). |

### Events and observability

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| TOKEN-082 | A successful mint with a positive amount must emit a standard `Transfer` event with the zero address as sender, the recipient, and the amount, then a `Mint` event with the recipient, the amount, and the new total supply, after the recipient's settlement block when one occurs. The zero address is an event counterparty only; the C-02 denial of calls to or from the zero address does not apply to events. A zero-amount mint emits nothing. | A mint emits the recipient settlement block when any, then the `Transfer` event, then the `Mint` event; the fields and order match; a zero-amount mint emits nothing. | Planned event test `test_mint_events` (TOKEN-082). |
| TOKEN-083 | A successful burn with a positive target must emit, in order: the burn account's settlement block when the target is positive and the burn account is non-exempt; a `Transfer` event with the burn account as sender, the zero address as recipient, and the burn-account-first amount, then a `BurnAllocated` event with the burn account and the burn-account-first amount, when that amount is positive; for each contributor with a positive share in ascending address order, its settlement block when non-exempt, then a `Transfer` event with the account as sender, the zero address as recipient, and the share, then a `BurnAllocated` event with the account and the share; finally a `Burn` event with the burn account, target, burn-account-first amount, socialized amount, forgiven amount, and new total supply. The token must apply the settlements and debits in the same order as the events: the burn account first when settled or debited, then each contributor with a positive share in ascending address order. A settlement block follows C-02 TOKEN-062. The treasury has no settlement block. A zero-share account emits nothing. A zero-amount burn emits nothing. | A fully covered burn emits the burn account settlement block when any, the burn account `Transfer` and `BurnAllocated`, and then `Burn`; a socialized burn emits contributor events in ascending address order and a `Burn` whose burn-account-first, socialized, and forgiven amounts sum to the target; the treasury emits `Transfer` and `BurnAllocated` with no settlement block; a zero-share account emits nothing; the mutation order matches the event order. | Planned event and golden-vector test `test_burn_events` (TOKEN-083). |
| TOKEN-084 | Denied calls, zero-amount operations, and reads must emit no events and must change no state. | Each error in the error table reverts with no logs; a zero-amount mint or burn emits no logs; a total-supply, balance, or allowance read emits no logs; state is unchanged. | Planned event test `test_supply_denied_and_zero_emit_nothing` (TOKEN-084). |

### Invariants and no compensation

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| TOKEN-085 | Mint and burn must preserve exact supply conservation under C-01 TOKEN-033. The change in exact supply must equal the change in total supply times `10^18`, using the mint amount from TOKEN-071 and the burned amount from TOKEN-079. The forgiven amount must not change either. | The invariant holds after a fully covered burn, a socialized burn, a capped burn, a mint to a non-exempt account, and a mint to the treasury; fuzzing random mint and burn sequences does not break it. | Planned invariant test `invariant_supply_conservation` (TOKEN-085). |
| TOKEN-086 | C-03 must not keep a surplus accumulator. After a capped burn, total supply is allowed to exceed the supply target by the forgiven amount. A later mint must apply its full authorized delta and must not reduce or offset the excess; only a later authorized burn reduces total supply, by its own burned amount. The supply-target relationship is owned by C-05. | After a cap that forgives `4 × 10^18 bu`, a later mint of `10 × 10^18 bu` increases total supply by `10 × 10^18 bu`, not `6 × 10^18 bu`; no state records the excess; C-05 owns the target comparison. | Planned unit test `test_no_supply_surplus_accumulator` (TOKEN-086). |
| TOKEN-087 | Mint and burn must not change the rust rate, rate history, or uncollected-rust escrow except through the C-01 settlement they trigger. No direct escrow credit or withdrawal is allowed; a settlement is allowed to pay the escrow under C-01 TOKEN-010. | A mint with no accrued rust leaves the rate, rate history, and escrow unchanged; a mint or burn that settles an account changes the escrow only under C-01; no direct escrow change occurs; no `RustRateChanged` event is emitted. | Planned unit test `test_supply_does_not_change_rate_or_escrow` (TOKEN-087). |

### Edge cases and arithmetic

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| TOKEN-088 | The token must compute the burn-account-first amount and the socialized shares from the spendable balances at the operation timestamp before the first settlement or debit of the burn. Under C-01 TOKEN-016 and TOKEN-017, a non-exempt account's spendable balance is invariant under its own settlement, so the settlement required by TOKEN-074 or TOKEN-077 must not change that account's spendable balance or the shares. The treasury is not settled; its share is fixed before any rust credit generated by the burn, and later credits are allowed to increase its balance without changing its share. The intermediate state and execution order follow TOKEN-083. | A contributor with accrued rust has the same spendable balance before and after its settlement; a burn with accrued rust on the burn account and on contributors produces the same shares as the same burn at the same timestamp without settlement; a treasury share computed before the burn is debited in full even when settlements credit the treasury during the burn. | Planned unit and invariant test `test_burn_shares_are_settlement_invariant` (TOKEN-088). |
| TOKEN-089 | When the burn account is the treasury, as allowed by TOKEN-067, the token must not settle it, must debit the burn-account-first amount from its spendable balance, and must exclude it from the socialized pool. If the target exceeds the treasury's spendable balance, the burn-account-first amount consumes that balance to zero and the shortfall is socialized over the other positive spendable balances. The `Burn` event reports the treasury as the burn account. | A burn whose burn account is the treasury succeeds; the treasury is not settled; its burn-account-first amount is debited; when the target exceeds its spendable balance, its spendable balance becomes zero, it is excluded from the socialized pool, and the shortfall is socialized over the other positive balances; the events show no treasury settlement block. | Planned integration test `test_treasury_as_burn_account` (TOKEN-089). |
| TOKEN-090 | The burn allocation arithmetic must be exact and must not wrap or truncate. If the intermediate `shortfall × balance` product or any other allocation value would exceed the token's documented numeric domain, the burn must be denied atomically with `BurnAllocationOverflow` and must change no state. A deployment must choose a numeric domain that represents the required allocation arithmetic; an unrepresentable result is denied rather than wrapped. This rule is distinct from the burn cap in TOKEN-076, which governs insufficient balances and never reverts for insufficiency. | A burn whose allocation arithmetic would exceed the documented domain reverts with `BurnAllocationOverflow`; total supply, balances, allowances, escrow, and rate are unchanged; no events. | Planned fuzz and boundary test `test_burn_allocation_overflow_denied` (TOKEN-090). |

## Errors and events

### Errors

| Error | Raised when | State after denial |
|---|---|---|
| `UnauthorizedSupplyChange` | A caller other than the authorized path attempts a mint or burn: after creation, any caller other than membership; at creation, any caller other than the factory for the initial mint. | No supply, balance, allowance, checkpoint, escrow, or rate change; no events. |
| `ZeroAddress` | The mint recipient or the burn account is the zero address. | No supply, balance, allowance, checkpoint, escrow, or rate change; no events. |
| `SupplyOverflow` | A mint would make total supply or the recipient's exact balance exceed the token's documented numeric domain. | No supply, balance, allowance, checkpoint, escrow, or rate change; no events. |
| `BurnAllocationOverflow` | The burn allocation arithmetic would produce a value outside the token's documented numeric domain. | No supply, balance, allowance, checkpoint, escrow, or rate change; no events. |

The burn defines no `InsufficientBalance` error: under TOKEN-076 the uncovered remainder is forgiven and the burn succeeds. A zero amount is a no-op under TOKEN-069, not an error. C-01 TOKEN-028 governs rust arithmetic overflow; TOKEN-073 governs mint overflow; TOKEN-090 governs burn allocation overflow. The concrete numeric domain is documented by the deployed token. A burn cap due to insufficient balances never reverts; an unrepresentable allocation result is denied atomically.

### Events

| Event | Emitted when | Data |
|---|---|---|
| `Transfer` | A successful mint credits the recipient, or a successful burn debits an account. C-01 also uses this event for a rust credit to the treasury; C-03 does not change that shape. | Standard ERC-20 fields. A mint uses the zero address as sender; a burn uses the zero address as recipient. The value is in base units. The zero address is an event counterparty only. |
| `Mint` | A successful mint with a positive amount. | Recipient, amount in base units, and new total supply in base units. |
| `Burn` | A successful burn with a positive target. | Burn account; target, burn-account-first amount, socialized amount, forgiven amount, and new total supply in base units. |
| `BurnAllocated` | A successful burn debits a positive share from an account, including the burn-account-first part. | Account; share in base units. |

Event order is TOKEN-082 and TOKEN-083. Rust events and settlement blocks are defined by C-01 and C-02; C-03 references them and does not redefine them. Every positive supply change is observable, and indexers can reconstruct total supply and per-account burns from the events alone.

**Event classification.** A mint `Transfer` has the zero address as sender; a burn `Transfer` has the zero address as recipient; a C-01 settlement rust credit has a non-zero account as sender and the treasury as recipient. These counterparties make the three cases distinguishable. A mint or burn `Transfer` is not a spendable-balance transfer. C-17 owns ingestion and classification.

## Invariants

1. **Authorized supply only.** Total supply changes only through the mint and burn defined by this spec, by exactly the amounts in TOKEN-071 and TOKEN-079.
2. **Exact supply conservation.** C-01 TOKEN-033 holds after every mint and burn. The change in exact supply equals the change in total supply times `10^18`.
3. **Non-negative balances.** Every exact and spendable balance is non-negative. A burn never debits more than an account's spendable balance.
4. **Burn bound.** The burn-account-first amount plus the socialized shares is less than or equal to the target; the forgiven amount is the non-negative difference.
5. **Remainder preservation.** A mint creates no rust remainder. A burn preserves every account's rust remainder.
6. **Allowance independence.** No mint or burn changes an allowance or allowance checkpoint; a later delegated spend is governed by the C-02 balance and allowance checks.
7. **Treasury participation.** The treasury is included in the positive-balance snapshot and is debited by its share; it is never settled for rust.
8. **Determinism.** The allocation is determined only by the pre-operation snapshot and the target; equal fractional remainders are resolved in ascending address order.
9. **Atomic denial.** A denied call or a zero-amount operation changes no state and emits no events.
10. **No surplus accumulator.** No state records a forgiven amount or a total supply above the supply target; a later mint uses its full authorized delta.
11. **Event completeness.** Every positive supply change emits the events in TOKEN-082 and TOKEN-083; indexers can reconstruct total supply and per-account burns from the events alone.
12. **Membership independence.** No supply operation consults membership or member status; every positive spendable balance participates in a socialized burn.
13. **Settlement invariance.** A non-exempt account's spendable balance is unchanged by its own settlement; the burn-account-first amount and the socialized shares are fixed before the first settlement or debit of the burn.
14. **Execution order.** Settlements and debits follow the event order: the burn account first, then the contributors with a positive share in ascending address order.

## Deterministic examples

All examples use whole base units unless stated. `bu` abbreviates base units and `ru` abbreviates rust units; `1 bu = 10^18 ru`.

### Example 1: mint at a zero rate

Inputs:

- Total supply: `100 bu` (`100` tokens).
- A exact balance: `100` tokens (`100 × 10^36 ru`).
- Rust rate: `0`.
- Mint `25 × 10^18 bu` to A.

Result:

- Total supply: `125 × 10^18 bu`.
- A exact balance: `125 × 10^36 ru`; no rust remainder is created.
- Events: `Transfer` with the zero address as sender, A, and `25 × 10^18 bu`; then `Mint` with A, `25 × 10^18 bu`, and `125 × 10^18 bu`.
- No settlement block is emitted because no rust is due.

### Example 2: fully covered removal burn

Inputs:

- Total supply: `100 × 10^18 bu`.
- Burn account M exact balance: `30` tokens (`30 × 10^36 ru`, no remainder).
- Other accounts hold the remaining `70 × 10^18 bu` and are not affected.
- Rust rate: `0`.
- Burn target: `30 × 10^18 bu`.

Result:

- M exact balance: `0`.
- Total supply: `70 × 10^18 bu`.
- Events: `Transfer` from M to the zero address for `30 × 10^18 bu`; `BurnAllocated` for M and `30 × 10^18 bu`; `Burn` with M, target `30 × 10^18 bu`, burn-account-first `30 × 10^18 bu`, socialized `0`, forgiven `0`, and new total supply `70 × 10^18 bu`.
- No settlement block is emitted because the rate is zero and no rust is due.

### Example 3: socialized shortfall with largest remainders

Inputs:

- Total supply: `12 × 10^18 bu`.
- M spendable: `2 × 10^18 bu`; A: `3 × 10^18 bu`; B: `5 × 10^18 bu`; treasury T: `2 × 10^18 bu`. All exact balances are whole base units, with no remainder. Address order: A < B < T.
- Rust rate: `0`.
- Burn target: `10 × 10^18 bu`.

Result:

- Burn-account-first amount: `2 × 10^18 bu`; shortfall: `8 × 10^18 bu`; positive balances after the burn-account-first amount: A `3`, B `5`, T `2`; total `10`.
- Quotas: A `8 × 3 / 10 = 2.4`, B `8 × 5 / 10 = 4.0`, T `8 × 2 / 10 = 1.6`. Integer shares: A `2`, B `4`, T `1`; one unit remains and goes to T, whose fractional remainder `0.6` is the largest. Final shares: A `2`, B `4`, T `2`.
- Burned amount: `2 + 2 + 4 + 2 = 10 × 10^18 bu`; forgiven amount: `0`.
- Balances after the burn: M `0`, A `1 × 10^18 bu`, B `1 × 10^18 bu`, T `0`; total supply `2 × 10^18 bu`.
- Events: M `Transfer` and `BurnAllocated` for `2 × 10^18 bu`; then A `Transfer` and `BurnAllocated` for `2 × 10^18 bu`; B for `4 × 10^18 bu`; T for `2 × 10^18 bu`; then `Burn` with M, target `10 × 10^18 bu`, burn-account-first `2 × 10^18 bu`, socialized `8 × 10^18 bu`, forgiven `0`, and new total supply `2 × 10^18 bu`.

### Example 4: tie-break in ascending address order

Inputs:

- Total supply: `2 × 10^18 bu`.
- M spendable: `0`; A: `1 × 10^18 bu`; B: `1 × 10^18 bu`. Address order: A < B.
- Rust rate: `0`.
- Burn target: `1 × 10^18 bu`.

Result:

- Burn-account-first amount: `0`; shortfall: `1 × 10^18 bu`; positive balances: A `1`, B `1`; total `2`.
- Quotas: A `0.5`, B `0.5`; integer shares: A `0`, B `0`; one unit remains and the tie is resolved in ascending address order, so A receives it.
- Final shares: A `1 × 10^18 bu`, B `0`; burned amount `1 × 10^18 bu`; forgiven amount `0`.
- Balances after the burn: M `0`, A `0`, B `1 × 10^18 bu`; total supply `1 × 10^18 bu`.
- Events: A `Transfer` and `BurnAllocated` for `1 × 10^18 bu`; B emits nothing; then `Burn` with M, target `1 × 10^18 bu`, burn-account-first `0`, socialized `1 × 10^18 bu`, forgiven `0`, and new total supply `1 × 10^18 bu`. The burn account's settlement at a zero rate is a no-op and emits nothing.

### Example 5: burn cap and forgiveness

Inputs:

- Total supply: `9 × 10^18 bu`.
- M spendable: `0`; A: `3 × 10^18 bu`; B: `5 × 10^18 bu`; treasury T: `1 × 10^18 bu`. Address order: A < B < T.
- Rust rate: `0`.
- Burn target: `10 × 10^18 bu`.

Result:

- Shortfall: `10 × 10^18 bu`; available positive balances: `3 + 5 + 1 = 9 × 10^18 bu`; the shortfall exceeds them.
- Burned amount: `9 × 10^18 bu`; forgiven amount: `1 × 10^18 bu`.
- Balances after the burn: M `0`, A `0`, B `0`, T `0`; total supply `0`.
- Events: A `Transfer` and `BurnAllocated` for `3 × 10^18 bu`; B for `5 × 10^18 bu`; T for `1 × 10^18 bu`; then `Burn` with M, target `10 × 10^18 bu`, burn-account-first `0`, socialized `9 × 10^18 bu`, forgiven `1 × 10^18 bu`, and new total supply `0`.
- The burn account's settlement at a zero rate is a no-op and emits nothing. The burn succeeds and does not revert; the caller applies the membership change.

### Example 6: rust remainder preserved

Inputs:

- Total supply: `10 × 10^18 bu`.
- Burn account M exact balance: `5.5 × 10^36 ru` (`5.5` tokens); visible `5.5 × 10^18 bu`; remainder `0.5 × 10^36 ru`.
- Other accounts hold the remaining `4.5 × 10^18 bu` and are not affected.
- Current rust rate: `0`; the remainder was carried from an earlier positive rate.
- Burn target: `3 × 10^18 bu`.

Result:

- Burn-account-first amount: `3 × 10^18 bu`; no shortfall.
- M exact balance after the burn: `2.5 × 10^36 ru`; visible `2.5 × 10^18 bu`; remainder `0.5 × 10^36 ru`, unchanged.
- Total supply: `7 × 10^18 bu`.
- Events: M `Transfer` and `BurnAllocated` for `3 × 10^18 bu`; `Burn` with M, target `3 × 10^18 bu`, burn-account-first `3 × 10^18 bu`, socialized `0`, forgiven `0`, and new total supply `7 × 10^18 bu`.
- No settlement block is emitted because the current rate is zero.

### Example 7: a burn leaves an allowance unchanged

Inputs:

- Total supply: `10 × 10^18 bu`.
- A exact balance: `10` tokens; A has approved B for `8 × 10^18 bu` at checkpoint `t0`.
- Rust rate: `0`.
- Burn target for A: `5 × 10^18 bu`.

Result:

- A exact balance after the burn: `5 × 10^18 bu`.
- The allowance to B remains `8 × 10^18 bu` at checkpoint `t0`; the burn emits no `Approval`.
- A later delegated spend of `6 × 10^18 bu` by B is denied with `InsufficientBalance` because A's spendable balance is `5 × 10^18 bu`; the allowance itself is not the failing check.

### Example 8: socialized contributors with rust remainders

Inputs:

- Total supply: `6 × 10^18 bu`.
- Burn account M: spendable `0`.
- A exact balance: `3.5 × 10^36 ru`; visible `3 × 10^18 bu`; remainder `0.5 × 10^36 ru`.
- B exact balance: `2.5 × 10^36 ru`; visible `2 × 10^18 bu`; remainder `0.5 × 10^36 ru`.
- Current rust rate: `0`; the remainders were carried from an earlier positive rate.
- Burn target: `2 × 10^18 bu`.

Result:

- Burn-account-first amount: `0`; shortfall: `2 × 10^18 bu`; positive balances: A `3 × 10^18`, B `2 × 10^18 bu`; total `5 × 10^18 bu`.
- Quotas: A `2 × 3 / 5 = 1.2`, B `2 × 2 / 5 = 0.8`; integer shares: A `1 × 10^18`, B `0`; one unit remains and goes to B, whose fractional remainder `0.8` is the largest. Final shares: A `1 × 10^18 bu`, B `1 × 10^18 bu`.
- Burned amount: `2 × 10^18 bu`; forgiven amount: `0`; total supply: `4 × 10^18 bu`.
- A exact balance after the burn: `2.5 × 10^36 ru` (visible `2 × 10^18 bu`, remainder `0.5 × 10^36 ru`). B exact balance after the burn: `1.5 × 10^36 ru` (visible `1 × 10^18 bu`, remainder `0.5 × 10^36 ru`).
- Events: the burn account's settlement at a zero rate is a no-op and emits nothing; A `Transfer` and `BurnAllocated` for `1 × 10^18 bu`; B `Transfer` and `BurnAllocated` for `1 × 10^18 bu`; `Burn` with M, target `2 × 10^18 bu`, burn-account-first `0`, socialized `2 × 10^18 bu`, forgiven `0`, and new total supply `4 × 10^18 bu`.
- Each share is debited from the post-settlement spendable balance, which equals the snapshot spendable balance under TOKEN-088, and each remainder is preserved.

### Example 9: treasury as the burn account

Inputs:

- Total supply: `10 × 10^18 bu`.
- Treasury T exact balance: `4 × 10^36 ru`; visible `4 × 10^18 bu`; no remainder.
- A exact balance: `6 × 10^36 ru`; visible `6 × 10^18 bu`; no remainder.
- Rust rate: `0`.
- Burn account: T; burn target: `6 × 10^18 bu`.

Result:

- T is rust-exempt and is not settled. Burn-account-first amount: `4 × 10^18 bu`; T visible balance becomes `0`; shortfall: `2 × 10^18 bu`.
- T is excluded from the socialized pool after the burn-account-first amount. A is the only positive balance; its share is `2 × 10^18 bu`.
- Burned amount: `6 × 10^18 bu`; forgiven amount: `0`; total supply: `4 × 10^18 bu`; A visible balance after the burn: `4 × 10^18 bu`.
- Events: no T settlement block; T `Transfer` and `BurnAllocated` for `4 × 10^18 bu`; A `Transfer` and `BurnAllocated` for `2 × 10^18 bu`; `Burn` with T, target `6 × 10^18 bu`, burn-account-first `4 × 10^18 bu`, socialized `2 × 10^18 bu`, forgiven `0`, and new total supply `4 × 10^18 bu`.

### Example 10: no positive spendable balance and only a rust remainder

Inputs:

- Total supply: `1 × 10^18 bu`.
- Burn account M exact balance: `0.5 × 10^18 ru`; visible `0`; remainder `0.5 × 10^18 ru`.
- Uncollected rust: `0.5 × 10^18 ru`. No account has a positive spendable balance.
- Rust rate: `0`.
- Burn target: `1 × 10^18 bu`.

Result:

- M is non-exempt and the target is positive, so M is settled first; at a zero rate the settlement is a no-op.
- Burn-account-first amount: `0`; the socialized pool is empty; burned amount: `0`; forgiven amount: `1 × 10^18 bu`.
- Total supply remains `1 × 10^18 bu`; the exact supply remains `1 × 10^18 ru`, split between M's remainder and uncollected rust.
- Events: no `Transfer` and no `BurnAllocated`; `Burn` with M, target `1 × 10^18 bu`, burn-account-first `0`, socialized `0`, forgiven `1 × 10^18 bu`, and new total supply `1 × 10^18 bu`.
- The burn succeeds; the forgiven amount is not burned and is not stored.

## Open decisions

None for C-03. The decisions Q-073 to Q-076 are recorded in the clarification log; C-03 was accepted on 2026-12-07 and is normative. The following are owned by other specs:

- Who triggers a mint or burn, the membership effects, the supply target, and the execution-time approved value: C-05.
- The membership registry and status: C-04.
- Proposal lifecycle and execution: C-08 and C-09.
- Treasury custody, sync, and accounting reconciliation after a socialized burn: C-06.
- The initial mint and the ceremony: C-11.
- Rust accrual, settlement, and escrow: C-01; the ERC-20 surface and allowances: C-02.
- Client previews and supply displays: C-14, C-25, and C-30.

## Test map

All tests are planned; none exists yet. The test column in the requirements table is the authoritative mapping from each requirement to at least one test.

| Suite | Requirements |
|---|---|
| Unit | TOKEN-069, TOKEN-071, TOKEN-074, TOKEN-075, TOKEN-076, TOKEN-077, TOKEN-078, TOKEN-079, TOKEN-081, TOKEN-086, TOKEN-087, TOKEN-088 |
| Integration | TOKEN-072, TOKEN-077, TOKEN-078, TOKEN-080, TOKEN-089 |
| Access control | TOKEN-066, TOKEN-067, TOKEN-080 |
| Event | TOKEN-082, TOKEN-083, TOKEN-084 |
| Fuzz and boundary | TOKEN-068, TOKEN-070, TOKEN-073, TOKEN-075, TOKEN-076, TOKEN-081, TOKEN-090 |
| Invariant | TOKEN-079, TOKEN-085, TOKEN-088 |
| Golden vector | TOKEN-075, TOKEN-083 |

## References

- [Docs constitution](../../constitution.md)
- [Token constitution](../../../contracts/token/constitution.md)
- [Membership constitution](../../../contracts/membership/constitution.md)
- [Treasury constitution](../../../contracts/treasury/constitution.md)
- [Token rust spec](../C-01-token-rust/spec.md)
- [Token ERC-20 spec](../C-02-token-erc20/spec.md)
- [Membership supply changes](../C-05-membership-supply-changes/spec.md)
- [Governance proposal lifecycle](../C-08-governance-proposals/spec.md) (C-08)
- [Governance actions and configuration](../C-09-governance-actions/spec.md) (C-09)
- [Treasury custody and proposal-bound spending](../C-06-treasury-custody-and-spending/spec.md) (C-06)
- [Factory community creation](../C-11-factory-community-creation/spec.md) (C-11)
- [Glossary](../../glossary.md)
- [Capability map](../capability-map.md)
- [Clarification log](../../clarification-log.md)
- [Architecture decisions](../../architecture/decisions.md)
- [On-chain architecture](../../architecture/onchain.md)
- [Key flows](../../architecture/flows.md)
- [ADR-0002: Decaying allowances](../../adr/0002-decaying-allowances.md)
