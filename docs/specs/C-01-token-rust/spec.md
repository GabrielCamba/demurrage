# Rust accrual, rate, and settlement

**Status:** accepted
**Area:** `TOKEN`
**Requirement IDs:** TOKEN-001–TOKEN-034
**Last updated:** 2026-12-08

## Context

Rust is the demurrage charge of a community token. It accrues continuously with continuous compounding at an annual nominal rate. The rate is part of the community configuration, defaults to 10%, may be set to any non-negative value in the ceremony, and may be changed by governance. One year is 365 days = 31,536,000 seconds.

The token keeps an **exact balance** for every account in **rust units**, where one rust unit is `10^-18` of a base unit. A base unit is the smallest indivisible unit for transfers, mint, burn, and visible balances; one whole token is `10^18` base units. One whole token is therefore `10^36` rust units. The standard ERC-20 balance query returns the **visible balance**, which is the exact balance rounded down to a whole base unit.

Rust settlement removes the full accrued rust from the exact balance. Whole base units of the removed rust are credited to the community treasury. The fractional part of the removed rust is added to a protocol-level **uncollected-rust escrow**, which credits whole base units to the treasury whenever it reaches one or more. The escrow is a pending transfer to the treasury, not a second sink. The treasury is rust-exempt.

The sub-base-unit part of an exact balance is its **rust remainder**. It follows the balance on a partial transfer, with the rounding residue staying with the sender. It is distinct from uncollected rust.

A transfer settles the sender and the recipient before value moves. Every operation that increases an exact balance settles the recipient first. Anyone may settle any account at any time; settlement is idempotent. New tokens never inherit rust accrued before they were received.

A rate change is recorded at its execution timestamp. The old rate governs the interval before that timestamp and the new rate governs the interval at and after it. Settlement applies the rate history piecewise, so a rate change has no retroactive effect.

The tokenomics SDK mirrors this behavior for previews only. Chain state is authoritative.

## Scope and non-goals

**In scope**

- Annual nominal rust rate, its `10^-18` representation, and its non-negative bound.
- Continuous accrual and continuous compounding.
- Exact balances, visible balances, and the rust remainder.
- Piecewise rate changes and non-retroactive timing.
- Settlement of an account, including permissionless and idempotent behavior.
- Settlement before transfers, credits, mints, and burns.
- Whole-base-unit treasury credits and the uncollected-rust escrow.
- Treasury rust exemption.
- Proportional movement of a rust remainder on a partial transfer.
- Rate-change authorization and events.
- Deterministic rounding and extreme-value behavior.
- Events and read-only queries needed to reconstruct rust state.

**Non-goals**

- ERC-20 transfers, allowances, zero-value transfer rules, and the `Transfer` event shape; see the token ERC-20 spec (C-02).
- Mint and burn authorization, supply targets, and socialized burns; see the token supply spec (C-03).
- Membership status, approved values, and removal or value-change effects; see the membership specs (C-04 and C-05).
- Governance proposal creation, voting, thresholds, and execution; see the governance specs (C-08 and C-09).
- Treasury custody and proposal-bound spending; see the treasury custody and spending spec (C-06).
- Wallet display, dashboard charts, API routes, and SDK implementation.
- Concrete integer width and storage layout. This spec requires exact arithmetic and atomic denial outside the token's documented numeric domain; the deployed token fixes and documents that domain.
- Any peg, oracle, price target, or exchange between community tokens.

## Actors and permissions

| Actor | Allowed | Denied |
|---|---|---|
| Any address | Read balances, rate, and escrow; settle any account | Change the rate; withdraw or redirect the escrow; mint or burn |
| Account holder | Transfer, mint, or burn through the authorized paths | Bypass settlement; choose a different rust rate for their account |
| Governance module | Set the rust rate through an executed proposal | Set a negative rate; bypass the token's rate rules |
| Treasury | Receive rust credits; spend through proposal-bound treasury outflows | Accrue rust; set the rate; mint or burn |
| Membership module | Request authorized mint or burn | Set the rate; spend the treasury; withdraw the escrow |
| Factory | Initialize the token with the ceremony rate and initial balances | Change the rate after creation; withdraw the escrow; mint arbitrary supply |
| Tokenomics SDK | Compute previews from the same formula and inputs | Become authoritative; mutate chain state |

## State and data

| Item | Meaning |
|---|---|
| Base unit | The smallest indivisible token unit. The token has 18 decimals; one whole token is `10^18` base units. |
| Rust unit | `10^-18` of a base unit. Exact balances and uncollected rust are integers in rust units. One whole token is `10^36` rust units. |
| Rust rate | The current annual nominal rate, an integer in units of `10^-18` per year. 10% is `10^17`. The rate is non-negative. |
| Rate history | The rate values and effective timestamps needed to compute the exact integral of the rate since any account's settlement timestamp. The token may retain explicit checkpoints or an equivalent cumulative measure. |
| Exact balance | An account's balance in rust units. It is the basis for accrual and transfers. It is never negative. |
| Visible balance | `floor(exact balance / 10^18)`, in base units. This is what the standard ERC-20 balance query returns. |
| Rust remainder | `exact balance mod 10^18`, in rust units. It is less than one base unit and follows the balance on a partial transfer. |
| Settlement timestamp | The timestamp at which an account's exact balance was last brought current. It starts the next accrual interval for that account. |
| Uncollected rust | A protocol-level integer in rust units, always less than `10^18` after a payout. It holds fractional rust removed from exact balances but not yet paid to the treasury. |
| Treasury | The per-community treasury address. It is rust-exempt and receives whole-base-unit rust credits. |
| Total supply | The authorized integer supply in base units. The exact supply is the total supply times `10^18` rust units. |
| Numeric domain | The immutable range of integers the deployed token can represent. Rust arithmetic must be exact and must not wrap or truncate. A result outside this domain is denied atomically. |

## Requirements

### Rate and accrual

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| TOKEN-001 | The rust rate must be a non-negative integer in units of `10^-18` per year. `10%` must be represented as `10^17`. A negative rate is denied. | Setting `10^17` stores and returns `10^17`; `0` is allowed; a negative rate is denied with `NegativeRustRate`. | Planned unit test `test_rate_representation` (TOKEN-001). |
| TOKEN-002 | The token must be initialized with the ceremony-configured rust rate. The initial rate must be non-negative; the ceremony default is `10%`. | Creation with `10^17` starts at `10^17`; creation with a negative value is denied; the default config uses `10^17`. | Planned factory-token integration test `test_initial_rate` (TOKEN-002). |
| TOKEN-003 | After creation, only the governance module is allowed to change the rust rate. The factory is allowed to set the initial rate only during creation. Calls from any other address must be denied. | The governance module succeeds after creation; the factory is allowed to set only the ceremony rate during creation and is denied after creation; an account holder and the treasury are denied; the rate is unchanged after a denied call. | Planned access-control test `test_rate_change_only_governance` (TOKEN-003). |
| TOKEN-004 | A rate change must take effect at its execution timestamp. The old rate must govern the interval before that timestamp; the new rate must govern the interval at and after it. Retroactive application is denied. | With a rate change at `t`, a settlement after `t` uses the old rate for `[last, t)` and the new rate for `[t, now]`; changing the rate does not alter rust accrued before `t`. | Planned unit test `test_rate_change_is_piecewise` (TOKEN-004). |
| TOKEN-005 | The token must preserve enough rate information to compute the exact integral of the rate over any interval since an account's settlement timestamp. Missing or ambiguous history is denied. | After several rate changes, a settlement of an account last settled before all changes produces the same result as applying each rate to its interval in order; no interval needed by an unsettled account is missing or ambiguous. | Planned unit and fuzz test `test_rate_history_covers_accrual` (TOKEN-005). |
| TOKEN-006 | For each interval with constant stored rate `R` and duration `d` seconds, the exact balance must be multiplied by `exp(-(R / 10^18) * d / YEAR)`, where `YEAR = 31,536,000`. Intervals must compose multiplicatively. The final result must be rounded down to one rust unit and must match exact arithmetic; intermediate rounding that changes the final result is denied. | A one-year interval at `10%` on `1` token yields `floor(10^36 * exp(-0.1)) = 904837418035959573164249059446436621` rust units; two consecutive intervals compose to the product of their factors. | Planned golden-vector test `test_accrual_formula` (TOKEN-006). |
| TOKEN-007 | At settlement, the token must compute the exact decayed balance from the account's settlement timestamp to the current timestamp using the rate history, round it down to one rust unit, and set the exact balance to that value. If the new exact balance differs from the old, the token must also set the settlement timestamp to the current timestamp. The decay is the difference between the old and new exact balances. If the new exact balance equals the old, TOKEN-013 applies. | Settlement of `1` token at `10%` for one year sets the exact balance to `904837418035959573164249059446436621` rust units; repeating the settlement at the same timestamp changes nothing. | Planned unit test `test_settlement_rounds_down` (TOKEN-007). |

### Settlement and escrow

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| TOKEN-008 | From the decay, the token must credit the treasury with `floor(decay / 10^18)` base units and increase the treasury's exact balance by that amount times `10^18` rust units. | A decay of `1.5` base units credits `1` base unit to the treasury and leaves `0.5` base unit for the escrow. | Planned unit test `test_settlement_credits_treasury` (TOKEN-008). |
| TOKEN-009 | The token must add `decay mod 10^18` rust units to the uncollected-rust escrow. | A decay of `1.5` base units adds `0.5 * 10^18` rust units to the escrow. | Planned unit test `test_settlement_escrows_fraction` (TOKEN-009). |
| TOKEN-010 | Whenever the uncollected-rust escrow reaches at least `10^18` rust units, the token must credit `floor(escrow / 10^18)` base units to the treasury, reduce the escrow by that amount times `10^18`, and increase the treasury's exact balance by the same amount. The escrow must remain below `10^18` after the payout. | An escrow of `1.7` base units pays `1` base unit to the treasury and leaves `0.7` base unit; the treasury's exact balance increases by `10^18` rust units. | Planned unit test `test_escrow_payout` (TOKEN-010). |
| TOKEN-011 | The treasury address must be rust-exempt. Its exact balance must not change with time alone; settling the treasury must be a no-op. Transfers, rust credits, escrow payouts, and authorized burns are allowed to change its exact balance. | With no transfers, rust credits, or authorized burns, the treasury's exact balance is unchanged after one year at any rate; settling the treasury changes nothing. | Planned unit and invariant test `test_treasury_is_rust_exempt` (TOKEN-011). |
| TOKEN-012 | Any address must be allowed to settle any account at any time. No authorization check is allowed to block settlement. | An arbitrary caller settles an account and the exact balance becomes current; no role or allowlist blocks the call. | Planned unit test `test_settlement_is_permissionless` (TOKEN-012). |
| TOKEN-013 | Settlement must be idempotent. If no rust is due at the current timestamp and the escrow pays nothing, settlement must change no state, must not advance the settlement timestamp, and must emit no events; repeating a settlement at the same timestamp is a no-op. | A second settlement at the same timestamp changes no state and emits nothing; a settlement where the computed decay rounds to zero does not advance the settlement timestamp or emit events. | Planned unit test `test_settlement_is_idempotent` (TOKEN-013). |

### Balance operations

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| TOKEN-014 | A transfer must settle each non-exempt party among the sender and the recipient before value moves. If the sender and recipient are the same address, the account must be settled once. | A transfer from an account with accrued rust settles it first; the recipient's prior rust is settled before crediting; a self-transfer settles once; a rust-exempt party is not settled. | Planned integration test `test_transfer_settles_both_sides` (TOKEN-014). |
| TOKEN-015 | Every operation that increases a non-exempt account's exact balance must settle that account first. For operations with a sender, the sender must also be settled if it is not rust-exempt. Rust-exempt accounts must not be settled. New tokens must not inherit rust accrued before they were received. | A mint to an account with accrued rust settles the account before increasing its balance; a transfer to a rust-exempt account does not settle the exempt account; the minted amount is not decayed for the pre-mint period. | Planned integration and fuzz test `test_credit_settles_recipient` (TOKEN-015). |
| TOKEN-016 | The standard ERC-20 balance query must return the visible balance: `floor(exact balance / 10^18)` base units at the current timestamp. It must be read-only and must not mutate state. | An exact balance of `10.5` tokens plus a rust remainder of `5 * 10^17` units returns `10.5` tokens; the return value changes with time according to rust without a transaction; the call emits no events and changes no storage. | Planned unit test `test_visible_balance_rounds_down` (TOKEN-016). |
| TOKEN-017 | The spendable balance must be the visible balance. Transfers and burns must not exceed it. | An account with exact `10.5` tokens plus a rust remainder of `5 * 10^17` units can transfer at most `10.5` tokens; a transfer of `10.5` tokens plus one base unit is denied and changes no state. | Planned unit test `test_spendable_balance_limit` (TOKEN-017). |
| TOKEN-018 | On a transfer of `A` base units from a sender with post-settlement visible balance `B` and rust remainder `F` rust units, the token must move `floor(F * A / B)` rust units of remainder with the principal. The sender must keep the residue. If `A = 0` or `B = 0`, no remainder moves. If `A = B`, the entire `F` moves. The sum of sender and recipient exact balances must be conserved. | With `B = 10.5 * 10^18`, `F = 5 * 10^17`, and `A = 4 * 10^18`, the moved remainder is `190476190476190476` rust units; sender exact becomes `6500000000000000000309523809523809524` rust units and recipient exact becomes `4000000000000000000190476190476190476` rust units; the sum is conserved. With `A = B`, the entire `F` moves. | Planned unit and fuzz test `test_rust_remainder_split` (TOKEN-018). |
| TOKEN-019 | A self-transfer of a non-exempt account must settle the account once and must not change the exact balance, visible balance, or rust remainder beyond the rust settlement. The principal and remainder movements must cancel. A self-transfer of a rust-exempt account must not settle it and must not change its exact balance. | A self-transfer of `A` from a non-exempt account with exact `E` leaves the exact balance at the post-settlement value; only the rust charge and escrow change; a treasury self-transfer changes nothing. | Planned unit test `test_self_transfer_settles_once` (TOKEN-019). |
| TOKEN-020 | A zero-value transfer must settle each affected non-exempt account but must not move principal or rust remainder. | A zero-value transfer from a non-exempt account with accrued rust settles it and emits settlement events; no principal or remainder moves; the recipient's exact balance is unchanged except for its own settlement; a rust-exempt party is not settled. | Planned unit test `test_zero_transfer_settles_without_moving_value` (TOKEN-020). |
| TOKEN-021 | A mint must settle the recipient before increasing its exact balance if the recipient is not rust-exempt. The minted amount must be an integer number of base units and must carry no rust remainder. | Minting `5` tokens to a non-exempt account with accrued rust settles it first, then adds `5 * 10^18` base units; the new tokens are not decayed for the pre-mint period and add no rust remainder. | Planned integration test `test_mint_settles_recipient` (TOKEN-021). |
| TOKEN-022 | A burn must settle the account before decreasing its exact balance if the account is not rust-exempt. The burn amount must be an integer number of base units. The rust remainder must not be burned. | Burning `5` tokens from a non-exempt account with exact `10.5` tokens plus a rust remainder of `5 * 10^17` units settles it, subtracts `5 * 10^18` base units, and leaves the rust remainder intact; burning more than the visible balance is denied. | Planned integration test `test_burn_settles_and_preserves_remainder` (TOKEN-022). |
| TOKEN-023 | A transfer from the treasury must not settle the treasury. A transfer to the treasury must settle the sender and credit the treasury with the principal plus the moved rust remainder. The treasury's exact balance must never accrue rust. | A treasury send does not settle the treasury; a transfer to the treasury credits the principal and the sender's moved remainder; the treasury's exact balance is unchanged by time. | Planned integration test `test_treasury_transfer_rust_exemption` (TOKEN-023). |

### Rate changes and edge cases

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| TOKEN-024 | A rate change must not settle any account. It must preserve the rate change for piecewise accrual. | Changing the rate does not change any account's exact balance or emit `RustSettled`; a later settlement uses the old and new rates over their intervals. | Planned unit test `test_rate_change_does_not_settle` (TOKEN-024). |
| TOKEN-025 | A rate change to a negative value must be denied and must not change the stored rate or rate history. | A negative rate call reverts with `NegativeRustRate`; the rate and rate history are unchanged. | Planned unit test `test_negative_rate_denied` (TOKEN-025). |
| TOKEN-026 | A rate change to the current rate must be allowed and must preserve the rate change. It must not change accrued rust. | Setting the same rate succeeds and emits `RustRateChanged` with equal old and new values; settlement results are unchanged. | Planned unit test `test_same_rate_change` (TOKEN-026). |
| TOKEN-027 | If the exact decayed balance is below one rust unit, it must be set to zero. The entire decay must follow the normal treasury-and-escrow split. | A huge rate or long duration that makes the exact decayed balance below one rust unit sets the exact balance to zero, credits `floor(E / 10^18)` base units to the treasury, and escrows `E mod 10^18` rust units; no state wraps. | Planned fuzz and extreme-value test `test_extreme_decay` (TOKEN-027). |
| TOKEN-028 | Rust arithmetic must be exact and must not wrap or truncate. If an operation produces a value outside the token's documented numeric domain, it must be denied with `RustComputationOverflow` and must change no state. | A settlement with an unrepresentable result reverts with `RustComputationOverflow`; the account, treasury, escrow, and rate are unchanged. | Planned fuzz and boundary test `test_rust_overflow_denied` (TOKEN-028). |
| TOKEN-029 | Only settlement is allowed to add to the uncollected-rust escrow. Only the payout rule is allowed to remove from it. No external caller is allowed to withdraw, redirect, burn, or otherwise decrease the escrow. | An arbitrary caller cannot change the escrow except through a settlement that follows the rules; a direct escrow withdrawal has no allowed path; the escrow only decreases by a `RustEscrowPaid` payout. | Planned access-control test `test_escrow_isolation` (TOKEN-029). |

### Observability and invariants

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| TOKEN-030 | The token must emit `RustRateChanged` on every accepted rate change, `RustSettled` on every settlement that changes an account's exact balance, `RustEscrowPaid` on every escrow payout, and a standard `Transfer` from the account to the treasury for every positive treasury rust credit. Events must carry enough data to reconstruct exact balances, treasury credits, and the escrow. | A settlement with a positive treasury credit emits `Transfer` and `RustSettled`; a settlement with only an escrow addition emits `RustSettled` and no `Transfer`; an escrow payout emits `RustEscrowPaid`; a rate change emits `RustRateChanged`; a no-op settlement emits nothing. | Planned event test `test_rust_events` (TOKEN-030). |
| TOKEN-031 | The token must expose read-only queries for the current rust rate, the uncollected-rust escrow, and an account's exact balance at the current timestamp. | The rust-rate query returns the current rate; the escrow query returns the stored escrow; the exact-balance query returns the same value a settlement would write at the same timestamp, without mutating state. | Planned unit test `test_rust_queries` (TOKEN-031). |
| TOKEN-032 | At creation, the token must initialize each initial account's exact balance from the initial mint, set its settlement timestamp to the creation timestamp, set the uncollected-rust escrow to zero, and set the rate to the ceremony rate. | After creation, each initial member's exact balance equals the minted amount times `10^18`, the escrow is zero, the rate equals the config, and no rust has accrued before the creation timestamp. | Planned factory-token integration test `test_initial_rust_state` (TOKEN-032). |
| TOKEN-033 | Exact supply must be conserved: the total supply times `10^18` must equal the sum of all exact balances plus the uncollected-rust escrow after every operation. | The invariant holds after transfers, settlements, mints, burns, rate changes, escrow payouts, and treasury transfers; fuzzing random sequences does not break it; the visible-supply equation also holds. | Planned invariant tests `invariant_exact_supply_conservation` and `invariant_visible_supply_bound` (TOKEN-033). |
| TOKEN-034 | The uncollected-rust escrow must remain in `[0, 10^18)` rust units after every settlement and payout. | After each settlement and payout, the escrow is below one base unit; a payout of one or more base units reduces it to the remainder. | Planned invariant test `invariant_escrow_bound` (TOKEN-034). |

## Errors and events

### Errors

| Error | Raised when | State after denial |
|---|---|---|
| `NegativeRustRate` | A rate change has a negative value. | The rate and rate history are unchanged. |
| `UnauthorizedRateChange` | A caller other than the governance module attempts a rate change. | The rate and rate history are unchanged. |
| `RustComputationOverflow` | Rust arithmetic would produce a value outside the token's documented numeric domain. | The account, treasury, escrow, and rate are unchanged. |

Transfer and burn errors, including insufficient visible balance, are defined by the token ERC-20 and token supply specs (C-02 and C-03).

### Events

| Event | Emitted when | Data |
|---|---|---|
| `RustRateChanged` | A rate change is accepted, including a change to the same rate. | Previous rate, new rate, and effective timestamp, all in `10^-18` rate units. |
| `RustSettled` | A settlement changes an account's exact balance. | Account, previous exact balance, new exact balance, decay, treasury credit, escrow addition, and settled timestamp. Exact values, decay, and escrow addition are in rust units; the treasury credit is in base units. |
| `Transfer` | A settlement credits one or more whole base units to the treasury. | Standard ERC-20 transfer data: account as sender, treasury as recipient, and the credited amount in base units. |
| `RustEscrowPaid` | An escrow payout credits one or more whole base units to the treasury. | Treasury, credited amount in base units, remaining escrow in rust units, and payout timestamp. |

The dedicated rust events are authoritative for exact balances, treasury rust credits, and uncollected rust. The `Transfer` event provides ERC-20 observability for the whole-base-unit treasury credit. It is an accounting event against the account's pre-settlement balance, not a call to the ERC-20 transfer operation and not a separate spendable-balance check. Indexers must combine it with the dedicated rust events and the deterministic transfer rule to reconstruct exact balances.

## Invariants

1. **Exact supply conservation.** The total supply times `10^18` equals the sum of all exact balances plus the uncollected-rust escrow after every operation.
2. **Non-negative balances.** Every exact balance is a non-negative integer in rust units; every visible balance is a non-negative integer in base units.
3. **Escrow bound.** `0 <= uncollected rust < 10^18` after every settlement and payout.
4. **Treasury exemption.** The treasury's exact balance is unchanged by time alone. Settlement of the treasury is a no-op.
5. **Transfer conservation.** A transfer conserves the sum of the sender's and recipient's exact balances, including the moved rust remainder.
6. **Rate monotonicity.** Rate values are non-negative; rate timestamps are non-decreasing; a rate change never alters rust accrued before its effective timestamp.
7. **Visible supply bound.** The sum of all visible balances equals the total supply minus `(uncollected rust + the sum of all rust remainders) / 10^18`. The subtrahend is an integer number of base units, so the sum of visible balances is less than or equal to the total supply.
8. **No silent loss.** No operation wraps, truncates, or silently discards a value; an unrepresentable result is denied atomically.

## Deterministic examples

All examples are exact. Base units are abbreviated as `bu`; rust units are abbreviated as `ru`. `1 bu = 10^18 ru`; `1 token = 10^18 bu = 10^36 ru`.

### Example 1: one year at 10%

Inputs:

- Exact balance: `10^36 ru` (`1` token).
- Rust rate: `10^17` (`10%`).
- Elapsed time: `31,536,000` seconds.
- Escrow before settlement: `0`.

Result:

- New exact balance: `904837418035959573164249059446436621 ru`.
- Decay: `95162581964040426835750940553563379 ru`.
- Treasury credit: `95162581964040426 bu`.
- Escrow addition: `835750940553563379 ru`.
- Escrow after settlement: `835750940553563379 ru`; no payout because it is below `10^18 ru`.
- Visible balance: `904837418035959573 bu`.
- Rust remainder: `164249059446436621 ru`.
- Total exact value is conserved: the account decrease equals the treasury credit plus the escrow addition.

### Example 2: piecewise rate change

Inputs:

- Exact balance: `100 * 10^36 ru` (`100` tokens).
- First interval: `10%` for `15,768,000` seconds.
- Second interval: `20%` for `15,768,000` seconds.
- Escrow before settlement: `0`.

Result:

- New exact balance: `86070797642505780722903376454330803352 ru`.
- Visible balance: `86070797642505780722 bu`.
- Decay: `13929202357494219277096623545669196648 ru`.
- Treasury credit: `13929202357494219277 bu`.
- Escrow addition: `96623545669196648 ru`.
- Rust remainder: `903376454330803352 ru`.
- The result equals applying `exp(-0.10 * 15,768,000 / 31,536,000)` and then `exp(-0.20 * 15,768,000 / 31,536,000)`, with a single floor at the end.

### Example 3: zero rate

Inputs:

- Exact balance: `100 * 10^36 ru` (`100` tokens).
- Rust rate: `0`.
- Elapsed time: `31,536,000` seconds.

Result:

- Exact balance is unchanged at `100 * 10^36 ru`.
- Visible balance is `100 * 10^18 bu`.
- No rust is due, no treasury credit or escrow addition occurs, and settlement is a no-op.

### Example 4: partial transfer of a rust remainder

Inputs:

- Sender exact balance after settlement: `10.5 * 10^36 + 5 * 10^17 ru`.
- Sender visible balance `B`: `10.5 * 10^18 bu`.
- Sender rust remainder `F`: `5 * 10^17 ru`.
- Transfer amount `A`: `4 * 10^18 bu`.
- No time passes between settlement and the transfer.

Computation:

- Moved remainder: `floor(F * A / B) = 190476190476190476 ru`.
- Sender exact after transfer: `6500000000000000000309523809523809524 ru`.
- Sender visible after transfer: `6.5 * 10^18 bu`.
- Sender rust remainder after transfer: `309523809523809524 ru`.
- Recipient exact after transfer: `4000000000000000000190476190476190476 ru`.
- Recipient visible after transfer: `4 * 10^18 bu`.
- Recipient rust remainder after transfer: `190476190476190476 ru`.
- The sum of the two exact balances is unchanged at `10.5 * 10^36 + 5 * 10^17 ru`.

### Example 5: escrow payout

Inputs:

- Escrow before settlement: `8 * 10^17 ru` (`0.8` bu).
- Settlement decay: `5 * 10^17 ru` (`0.5` bu).
- Treasury exact balance before payout: `0`.

Result:

- Escrow after addition: `13 * 10^17 ru` (`1.3` bu).
- Escrow payout: `1 bu` (`10^18 ru`) to the treasury.
- Escrow after payout: `3 * 10^17 ru` (`0.3` bu).
- Treasury exact balance after payout: `10^18 ru`.
- The settlement emits `RustSettled` with escrow addition `5 * 10^17 ru`; the payout emits `RustEscrowPaid` with amount `1 bu` and remaining `3 * 10^17 ru`.

### Example 6: treasury exemption

Inputs:

- Treasury exact balance: `100 * 10^36 ru` (`100` tokens).
- Rust rate: `10^17` (`10%`).
- Elapsed time: `31,536,000` seconds.

Result:

- Treasury exact balance remains `100 * 10^36 ru`.
- Treasury visible balance remains `100 * 10^18 bu`.
- No `RustSettled` event is emitted for the treasury.
- A later transfer or rust credit may change the treasury's exact balance.

## Open decisions

None for rust behavior. The concrete integer width and storage layout are implementation choices owned by `SHARED` and the token module; the deployed token must document its numeric domain, and this spec requires atomic denial outside it. No blocking clarification remains.

## Test map

All tests are planned; none exists yet. The test column in the requirements table is the authoritative mapping from each requirement to at least one test.

| Suite | Requirements |
|---|---|
| Unit | TOKEN-001, TOKEN-004, TOKEN-005, TOKEN-007, TOKEN-008, TOKEN-009, TOKEN-010, TOKEN-011, TOKEN-012, TOKEN-013, TOKEN-016, TOKEN-017, TOKEN-018, TOKEN-019, TOKEN-020, TOKEN-022, TOKEN-024, TOKEN-025, TOKEN-026, TOKEN-027, TOKEN-031 |
| Integration | TOKEN-002, TOKEN-014, TOKEN-015, TOKEN-021, TOKEN-023, TOKEN-032 |
| Access control | TOKEN-003, TOKEN-011, TOKEN-029 |
| Golden vector | TOKEN-006 |
| Fuzz and boundary | TOKEN-005, TOKEN-015, TOKEN-018, TOKEN-027, TOKEN-028 |
| Event | TOKEN-030 |
| Invariant | TOKEN-011, TOKEN-033, TOKEN-034 |

## References

- [Docs constitution](../../constitution.md)
- [Token constitution](../../../contracts/token/constitution.md)
- [Glossary](../../glossary.md)
- [Capability map](../capability-map.md)
- [Architecture decisions](../../architecture/decisions.md)
- [On-chain architecture](../../architecture/onchain.md)
- [Clarification log](../../clarification-log.md)
