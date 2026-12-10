# Treasury custody and proposal-bound spending

**Status:** accepted
**Area:** `TREASURY`
**Requirement IDs:** TREASURY-001–TREASURY-032
**Last updated:** 2026-12-08

## Context

Each community has one treasury contract. It holds that community's token, receives the rust charge, and makes transfers approved by community governance. In v1 it is the only rust sink, and the treasury address is rust-exempt (C-01 TOKEN-011).

The treasury is deliberately small. It holds the community token, records which proposal IDs it has spent under, and transfers tokens when governance asks it to. It does not calculate rust, mint, burn, vote, or manage membership. All of that belongs to other modules: C-01 owns the rust formula, settlement, and the rust remainder, C-02 owns the ERC-20 surface, C-03 owns supply changes and socialized burns, C-04 and C-05 own membership, and C-08 owns proposal lifecycle and execution.

Spending is proposal-bound. Governance executes a passed spend proposal and calls the treasury with a proposal ID, a recipient, and an amount. The treasury records the proposal ID, denies a repeat of it, and moves the tokens. It does not re-verify that the proposal passed; C-08 guarantees that only passed proposals reach execution. The treasury constitution's requirement that every outflow reference a passed proposal ID is therefore satisfied by the reference itself: the ID is supplied by governance during a C-08 execution, and C-08 owns the passage guarantee.

The treasury also keeps `accountedBalance`: its own base-unit record of the spendable balance it believes it holds. Unsolicited token transfers, rust credits, escrow payouts, and socialized burn debits change the real balance without a treasury operation, so `accountedBalance` can lag. A permissionless `sync` reconciles it. Reconciliation is bookkeeping, not a spending precondition: the spend check always uses the real spendable balance.

This spec defines custody, inbound value, proposal-bound spending, accounting, reads, errors, events, and invariants. The treasury is the per-community token treasury. It is not the protocol-level genesis gas treasury defined by C-12, which holds native gas only and is never a token sink.

The treasury is wired to its community's governance and token during atomic creation. C-11 owns the deployment order and the wiring. Before that wiring the treasury has no authorized spender and no balance; its reads report zero under C-02 TOKEN-039, and no treasury operation is reachable through the deployed protocol.

## Scope and non-goals

**In scope**

- Single-asset custody of the community token and the denial of every other asset.
- Rust exemption and the reception of rust credits, escrow payouts, and socialized burn debits.
- Governance-only, proposal-bound spending with a recorded, single-use proposal ID.
- Recipient and amount validation, including the denial of the zero address, the treasury address, and a zero amount.
- The transfer of the community token under C-02, including the movement of the treasury's rust remainder.
- Atomic spend failure and the absence of partial spends.
- `accountedBalance`, permissionless `sync`, and reconciliation of unsolicited inflows and socialized burn debits.
- Read queries and events sufficient to reconstruct the balance, the spend history, and the used proposal IDs.
- Errors and invariants of the treasury module.

**Non-goals**

- The rust formula, rate changes, settlement, the escrow, and the rust remainder; see C-01.
- The ERC-20 read surface, transfers, allowances, and allowance decay; see C-02.
- Authorized mint and burn, supply targets, socialized burn allocation, largest remainders, and the burn cap; see C-03.
- Membership records, approved values, joins, removals, and value changes; see C-04 and C-05.
- Proposal creation, snapshots, voting, thresholds, passage, execution, and execution idempotency; see C-08.
- Proposal types, action encoding, and configuration bounds; see C-09.
- The protocol-level genesis gas treasury and native gas accounting; see C-07 and C-12.
- Factory wiring and initial registration; see C-11.
- Wallet display, dashboard views, API routes, indexer ingestion, and SDK implementation.
- Storage layout, internal representation, function names, and event parameter names.

## Actors and permissions

| Actor | Allowed | Denied |
|---|---|---|
| Any address | Read every treasury query; call `sync` at any time; transfer community tokens to the treasury address; settle the treasury, which is a no-op | Spend; change `accountedBalance` except through `sync`; grant a treasury allowance; move native coin or another token from the treasury |
| Community governance module | Execute a passed spend by supplying a proposal ID, a non-zero recipient, and a positive amount | Spend without a proposal ID; bypass the treasury's own checks; spend native coin or another token; spend to the treasury itself |
| Treasury address | Hold the community token; receive rust credits, escrow payouts, and unsolicited transfers; be debited by socialized burns; transfer tokens only through a proposal-bound spend | Accrue rust; be settled; mint or burn; vote; manage membership; grant an allowance; receive its own spend |
| Token module | Credit the treasury with rust and escrow payouts; debit it during a socialized burn; execute a treasury spend transfer | Treat the treasury as rust-liable; require treasury settlement; mint or burn on the treasury's behalf |
| Membership module | Request an authorized burn that includes the treasury as a contributor, through C-03 and C-05 | Spend the treasury; change `accountedBalance`; settle the treasury |
| Factory | Wire the treasury to governance and the token during atomic creation, as C-11 defines | Spend after creation; change accounting state; change the custodied asset |
| Indexer and clients | Read balances, `accountedBalance`, spend history, and used proposal IDs from chain events and queries | Write protocol state; treat cached values as authoritative |

## State and data

| Item | Meaning |
|---|---|
| Community token | The single ERC-20 asset the treasury holds. Its behavior is defined by C-01 and C-02. |
| Treasury address | The per-community address that is rust-exempt and is the only v1 rust sink. |
| Spendable balance | The treasury's visible balance in base units, as defined by C-01 TOKEN-016 and TOKEN-017 and read by C-02 TOKEN-039. It is the amount the treasury may spend. |
| Exact balance and rust remainder | The treasury's full-precision balance and its sub-base-unit part, defined by C-01. They change on transfers and burns but never accrue rust. |
| `accountedBalance` | The treasury's recorded spendable balance in base units. It is updated only by a successful spend and by a `sync` that finds a difference. |
| Proposal ID | An opaque value supplied by governance with a spend. The treasury records it and must not parse it. It has no reserved value; zero is registrable like any other. C-08 and C-09 own its origin and encoding. |
| Used proposal ID record | The append-only record that a proposal ID has been spent. It is the basis for the duplicate denial. |
| Spend record | The append-only record of each successful spend: proposal ID, recipient, amount in base units, and resulting `accountedBalance`. |
| Spend index | The zero-based position of a successful spend in success order, used by the spend-record query. |
| `sync` | The permissionless operation that sets `accountedBalance` to the treasury's current spendable balance when the two differ. |

The glossary defines treasury, treasury spend, accounted balance, sync, rust sink, rust-exempt, spendable balance, proposal, and execution. C-01 defines exact balance, visible balance, rust remainder, and escrow. C-02 defines the transfer surface. C-03 defines the socialized burn. This spec uses those terms and does not redefine them.

## Requirements

### Custody and asset scope

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| TREASURY-001 | The treasury must hold exactly one asset as custody: the community token. It must expose no path to accept, account for, spend, or recover native coin or any ERC-20 token other than the community token. A native-coin payment offered to the treasury through a call must be denied and must not create a usable native balance. Native coin forced onto the address by an EVM mechanism outside the contract's control is not custody: it must never be accepted, accounted, spent, or recovered, and the treasury must expose no path to use it. | A direct native-coin send does not succeed and leaves no usable native balance; a forced native balance, when present, is never accepted, accounted, spendable, recoverable, or reported by any query or event; a review of the treasury's external surface finds no operation that accepts or moves native coin or another token; no treasury state field, query, or event refers to another asset. | Planned access-control and surface test `test_single_asset_custody` (TREASURY-001). |
| TREASURY-002 | A non-community ERC-20 token sent directly to the treasury address must not be treated as custody: it must not change `accountedBalance`, must not be spendable, must not appear in any treasury query as a community-token balance, and must not be recoverable. The treasury must not credit, spend, record, or attempt to recover it. | A direct other-token send leaves the treasury's spendable balance, `accountedBalance`, spend history, and used-ID set unchanged; the treasury emits no event and exposes no recovery path; the only asset the treasury moves remains the community token. | Planned access-control test `test_unsolicited_foreign_token_not_custody` (TREASURY-002). |
| TREASURY-003 | The treasury must contain no protocol logic. It must not mint, burn, vote, manage membership, calculate rust, settle rust, or change supply. It must only hold the community token and transfer it through a proposal-bound spend. | No treasury operation changes total supply, exact supply, membership state, votes, the rust rate, the rate history, or the uncollected-rust escrow; an authorized burn still originates in membership under C-03 and C-05, and the treasury appears only as a contributor. | Planned access-control test `test_treasury_has_no_protocol_logic` (TREASURY-003). |
| TREASURY-004 | The treasury must not grant allowances and must not spend from another account's balance. It must expose no allowance-granting path, and every spend must move the treasury's own principal with a C-02 transfer from the treasury's own spendable balance, without creating, consuming, or re-basing any allowance and without using a delegated path. The token's uniform allowance rules gain no treasury exception. | No treasury operation creates or changes an allowance with the treasury as owner; a spend moves tokens only from the treasury's own balance and leaves every allowance and checkpoint unchanged; no `Approval` is emitted; C-02 allowance behavior for every address, including the treasury, is unchanged. | Planned access-control and event test `test_treasury_cannot_grant_allowance` (TREASURY-004). |

### Rust exemption and inbound value

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| TREASURY-005 | The treasury must be rust-exempt. Its exact balance must not change with time alone, it must never be settled, and a settlement attempt directed at it must be a no-op. Transfers, rust credits, escrow payouts, and authorized burns are the only allowed changes to its exact balance. | With no movements, the treasury's exact and visible balances are unchanged after one year at any non-negative rate; no `RustSettled` is emitted for the treasury; a settlement call targeting the treasury changes no state and emits nothing. | Planned unit and invariant test `test_treasury_rust_exempt` (TREASURY-005). |
| TREASURY-006 | The treasury must accept rust credits and escrow payouts. A whole-base-unit rust credit or escrow payout must increase its spendable balance by that amount without any treasury operation. The treasury must not block or alter the credit, and the token events that record it are the only events for it. | A settlement that credits the treasury with `95162581964040426` base units increases its spendable balance by that amount, emits only the token settlement events, and leaves `accountedBalance` unchanged until the next spend or `sync`. | Planned integration test `test_treasury_receives_rust_credits` (TREASURY-006). |
| TREASURY-007 | The treasury must participate in every socialized burn under C-03 as a contributor. Its allocated share must be debited from its spendable balance without settlement, and the treasury must not block, revert, or influence the burn. C-03 owns the shares, the largest-remainder rounding, and the burn cap. | A socialized burn debits the treasury by its computed share with no treasury settlement block; the burn completes; the treasury's spendable balance falls by exactly the share; `accountedBalance` is unchanged until the next spend or `sync`. | Planned integration test `test_treasury_contributes_to_socialized_burn` (TREASURY-007). |

### Spend authorization

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| TREASURY-008 | Only the community governance module is allowed to spend. Unless an earlier check in TREASURY-017 applies, the treasury must deny every other caller with `UnauthorizedSpend`. No owner, admin, relayer, member, outsider, or emergency path is allowed to spend or move treasury tokens. | A call from the governance module succeeds; calls from a member, an outsider, the factory, the funding module, the token module, the treasury address, and an arbitrary address are denied; after each denial the balances, `accountedBalance`, and used-ID set are unchanged and no event is emitted. | Planned access-control test `test_spend_only_governance` (TREASURY-008). |
| TREASURY-009 | Every spend must carry a proposal ID supplied by governance and must record that ID as used when the spend succeeds. The treasury must not parse the proposal ID, and uniqueness is scoped to one community treasury. The proposal ID has no reserved value: zero is a valid, registrable ID like any other. | A successful spend makes the used-ID query return true for its proposal ID, including when the ID is zero; a second community treasury may use the same numeric ID independently; the treasury performs no parsing of the ID's content and applies no sentinel behavior. | Planned unit and boundary test `test_proposal_id_recorded` (TREASURY-009). |
| TREASURY-010 | Unless an earlier check in TREASURY-017 applies, a spend whose proposal ID is already recorded as used must be denied with `DuplicateProposalId`. Each proposal ID must be usable by at most one successful spend for the life of the deployment. | Replaying a proposal ID used by an earlier successful spend is denied; the balances, `accountedBalance`, and used-ID set are unchanged; the earlier spend record is unchanged; no event is emitted. | Planned unit and fuzz test `test_duplicate_proposal_id_denied` (TREASURY-010). |
| TREASURY-011 | Unless an earlier check in TREASURY-017 applies, a spend whose recipient is the zero address must be denied with `ZeroAddress`, for a zero amount and for a positive amount. | A spend to the zero address with a positive amount and a spend to the zero address with a zero amount are both denied; the balances, `accountedBalance`, and used-ID set are unchanged; no event is emitted. | Planned boundary test `test_zero_recipient_denied` (TREASURY-011). |
| TREASURY-012 | Unless an earlier check in TREASURY-017 applies, a spend whose recipient is the treasury address must be denied with `TreasuryRecipientDenied`. The allowed recipient set is any non-zero address other than the treasury. | A self-spend of a positive amount and a self-spend of zero are denied; the proposal ID remains unused; the treasury's balance and `accountedBalance` are unchanged; no `Transfer` and no spend event are emitted. | Planned unit test `test_self_spend_denied` (TREASURY-012). |
| TREASURY-013 | Unless an earlier check in TREASURY-017 applies, a spend whose amount is zero must be denied with `ZeroAmount`. Every spend must carry a positive base-unit amount. | A zero-amount spend to a valid non-zero recipient is denied; the balances, `accountedBalance`, and used-ID set are unchanged; no event is emitted. | Planned boundary test `test_zero_amount_denied` (TREASURY-013). |
| TREASURY-014 | Subject to the other checks in TREASURY-017, any non-zero recipient other than the treasury must be allowed, including an active member, an inactive member, an outsider, and an arbitrary address. The treasury must not consult membership or member status to accept or deny a recipient. Eligibility of the recipient does not by itself authorize a spend, which must also satisfy caller authorization, a positive amount, a fresh proposal ID, and a sufficient spendable balance. | Spends to an active member and to an outsider both succeed with the same recipient validation; the treasury makes no membership call; no recipient is denied for lack of membership; a spend to an eligible recipient is still denied when another TREASURY-017 condition fails. | Planned access-control test `test_any_non_zero_recipient_allowed` (TREASURY-014). |
| TREASURY-015 | The treasury must not verify that the referenced proposal passed. It must accept a spend from the governance module and apply only its own checks. Proposal passage and execution are owned by C-08; the treasury must not consult governance state, member sets, votes, or thresholds. | The treasury performs no governance read during a spend; a call from governance with a non-zero recipient other than the treasury, a positive amount, a fresh unused proposal ID, and a sufficient spendable balance succeeds regardless of any governance state the treasury could read, subject to the order in TREASURY-017; a non-governance caller is denied even when it names a passed proposal. | Planned access-control test `test_no_passed_reverification` (TREASURY-015). |
| TREASURY-016 | Unless an earlier check in TREASURY-017 applies, a spend whose amount exceeds the treasury's spendable balance at the execution timestamp must be denied with `InsufficientBalance`. The check must use the token's spendable balance, not `accountedBalance`. | With a spendable balance of `50 * 10^18` base units, a spend of `80 * 10^18` base units is denied; the balances, `accountedBalance`, and used-ID set are unchanged; no event is emitted. | Planned unit and fuzz test `test_spend_requires_spendable_balance` (TREASURY-016). |
| TREASURY-017 | This requirement is the single precedence rule for treasury state-changing call denials. For a spend, when more than one denial condition holds, the first failing check must determine the error, in this order: spend already in progress (reentrancy); zero recipient; caller authorization; treasury recipient; zero amount; duplicate proposal ID; insufficient spendable balance. For a `sync`, the only denial is the reentrancy check, applied first. A denied call must change no state and must emit no events. | A reentrant call during a spend is denied with `ReentrantCallDenied` before any other check, for a spend and for a `sync`; a non-governance call with a zero recipient reverts with `ZeroAddress`; a non-governance call with the treasury as recipient reverts with `UnauthorizedSpend`; a non-governance call with a zero amount reverts with `UnauthorizedSpend`; a governance call to the zero address with a zero amount reverts with `ZeroAddress`; a governance call to the treasury with a zero amount reverts with `TreasuryRecipientDenied`; a governance call to a valid recipient with a zero amount reverts with `ZeroAmount`; a duplicate proposal ID with a zero amount reverts with `ZeroAmount`; a duplicate proposal ID with an excessive amount reverts with `DuplicateProposalId`; state and events are unchanged in every case. | Planned unit and fuzz test `test_spend_denial_precedence` (TREASURY-017). |

### Spend execution

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| TREASURY-018 | A successful spend must transfer exactly the spend amount in base units of the community token from the treasury's own spendable balance to the recipient under C-02, without settling the treasury and without any allowance. The token must emit `Transfer(treasury, recipient, amount)`. The spend amount is the principal; the moved rust remainder follows C-02 TOKEN-018 and TOKEN-050. | At a zero rate, a spend of `120 * 10^18` base units decreases the treasury's spendable balance by exactly that amount, increases the recipient's by the same amount, and emits `Transfer(treasury, recipient, 120 * 10^18)`; at a positive rate with a treasury rust remainder, the principal and the moved remainder follow C-02; no allowance is read, created, or consumed. | Planned unit and event test `test_spend_transfers_token` (TREASURY-018). |
| TREASURY-019 | The treasury's spendable balance must decrease by exactly the spend amount, and its rust remainder must move proportionally under C-02 TOKEN-018 and TOKEN-050. The treasury must not be settled by its own spend, and no rust may be charged to it. | With treasury exact balance `10.5 * 10^36 + 5 * 10^17` rust units, remainder `5 * 10^17` rust units, and a spend of `4 * 10^18` base units, the moved remainder is `190476190476190476` rust units, the exact balance becomes `6500000000000000000309523809523809524` rust units, the spendable balance falls by exactly `4 * 10^18` base units, and no settlement block is emitted for the treasury. | Planned integration and golden-vector test `test_spend_moves_rust_remainder` (TREASURY-019). |
| TREASURY-020 | A spend must be atomic. If any step fails, the entire spend must revert: no token movement, no proposal ID recorded, no `accountedBalance` change, and no event. A partial spend is denied, and the proposal ID of a failed spend must remain unused. A denial raised by the token must propagate unchanged: the treasury defines no wrapper error, adds no state, and does not normalize or replace the token's error. | A spend denied for insufficient balance records no proposal ID and emits nothing; a retry under the same proposal ID with a valid amount succeeds and records it; a token-level failure during the transfer propagates the token's own error, reverts the proposal-ID record as well, and leaves `accountedBalance` unchanged. | Planned unit, fuzz, and invariant test `test_spend_is_atomic` (TREASURY-020). |
| TREASURY-021 | A spend must not change total supply, any allowance or allowance checkpoint, the rust rate, or the rate history. It must not create an allowance and must not emit `Approval`, `Mint`, `Burn`, or `RustRateChanged`. The only escrow change allowed during a spend is the one caused by the recipient's settlement under C-01 TOKEN-014. | After spends to several recipients, total supply is unchanged, every allowance and checkpoint is unchanged, the rate and rate history are unchanged, and no allowance or supply event is emitted; an escrow change occurs only through a recipient settlement. | Planned invariant test `test_spend_has_no_side_effects` (TREASURY-021). |

### Accounting and sync

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| TREASURY-022 | `accountedBalance` must be the treasury's recorded spendable balance in base units on the visible-balance basis. It must never be expressed in rust units, and it must never include a sub-base-unit component. At creation it must equal the treasury's spendable balance at the creation timestamp; C-11 owns the creation inputs and the wiring order, and before that wiring the treasury has no spender and no balance. | At creation with no treasury balance, `accountedBalance` is zero; before the C-11 wiring, the query reports zero and no spend path is reachable; every reported value is an integer number of base units; an exact balance with a sub-base-unit part never contributes that part to `accountedBalance`. | Planned unit and integration test `test_accounted_balance_definition` (TREASURY-022). |
| TREASURY-023 | A successful spend must set `accountedBalance` to the treasury's resulting spendable balance, in either direction, reconciling any unsynchronized difference. The spend event must report the resulting `accountedBalance`. | With `accountedBalance` of `100 * 10^18` base units, a real balance of `195162581964040426` base units, and a spend of `150 * 10^18` base units, `accountedBalance` becomes `45162581964040426` base units and the spend event reports it; when a burn debit leaves the real balance below `accountedBalance`, the next spend sets `accountedBalance` to the lower resulting balance. | Planned unit test `test_spend_reconciles_accounted_balance` (TREASURY-023). |
| TREASURY-024 | The spend balance check must use the real spendable balance, never `accountedBalance`. An unsynchronized inflow must be spendable immediately, and `accountedBalance` must never be a spending limit or a spending precondition. | With `accountedBalance` of `100 * 10^18` base units and a spendable balance of `195162581964040426` base units, a spend of `150 * 10^18` base units is allowed; with `accountedBalance` of `100 * 10^18` base units and a spendable balance of `75 * 10^18` base units, a spend of `90 * 10^18` base units is denied with `InsufficientBalance`. | Planned unit test `test_accounted_balance_is_not_spend_limit` (TREASURY-024). |
| TREASURY-025 | `sync` must be permissionless. Any caller, whether an active member, an inactive member, an outsider, a relayer, a service, or a module, must be allowed to call it at any time, and `sync` must not require a proposal, a vote, or a role. The only exception is a call that re-enters the treasury while a spend is in progress, which TREASURY-032 denies. | A non-member, an outsider, the zero balance holder, and an arbitrary address each call `sync` successfully; no role or allowlist denies the call; no proposal is required; the reentrancy exception applies only during an in-flight spend. | Planned access-control test `test_sync_is_permissionless` (TREASURY-025). |
| TREASURY-026 | If the treasury's spendable balance equals `accountedBalance`, `sync` must change no state, must emit no event, and must not be denied. | After a spend that reconciled the two values, a `sync` call changes nothing, emits nothing, and succeeds; repeating it produces the same result. | Planned unit test `test_sync_noop_when_equal` (TREASURY-026). |
| TREASURY-027 | If the two values differ, `sync` must set `accountedBalance` to the treasury's spendable balance at the execution timestamp and emit `TreasurySynced` with the previous value, the new value, and the observed spendable balance. `sync` must be idempotent: a second call on the same state must be a no-op. | With `accountedBalance` of `100 * 10^18` base units and a spendable balance of `340 * 10^18` base units, `sync` sets `accountedBalance` to `340 * 10^18` base units and emits `TreasurySynced(100 * 10^18, 340 * 10^18, 340 * 10^18)`; an immediate second call emits nothing. | Planned unit and event test `test_sync_reconciles_difference` (TREASURY-027). |
| TREASURY-028 | `accountedBalance` must change only through a successful spend under TREASURY-023 and a `sync` that finds a difference under TREASURY-027. No other operation may change it, including an unsolicited transfer, a rust credit, an escrow payout, a socialized burn debit, a burn initiated by membership, and a factory action. | Each inbound and outbound movement changes the real balance; none of them changes `accountedBalance` except the two allowed paths; after each type of movement, `accountedBalance` equals its pre-movement value. | Planned invariant test `test_accounted_balance_change_paths` (TREASURY-028). |

### Observability

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| TREASURY-029 | The treasury must expose read-only queries for the treasury's community-token spendable balance, `accountedBalance`, whether a given proposal ID has been used, the number of successful spends, and the spend record at a zero-based index in success order. The spend record must report a boolean found indicator followed by the same fields and units as `TreasurySpend`: proposal ID, recipient, amount, and resulting `accountedBalance`. An index greater than or equal to the spend count must return a false found indicator with zeroed fields and must not be denied. Every query must be allowed for any caller, must not mutate state, and must emit no events. | Each query returns the expected value after spends and syncs; spend records are ordered by success and match the `TreasurySpend` fields; the record at index `count - 1` is the latest spend; an index equal to or above the count returns a false found indicator and zeroed fields without a denial; with no successful spend, the count is zero and the record at index zero reports a false found indicator with zeroed fields; a non-member and an arbitrary address are allowed; a call changes no storage and emits no log; an unused proposal ID reads as unused. | Planned unit and access-control test `test_treasury_reads` (TREASURY-029). |
| TREASURY-030 | A successful spend must emit `TreasurySpend` carrying the proposal ID, the recipient, the amount in base units, and the resulting `accountedBalance`, after the token `Transfer` caused by the spend. A `sync` that changes `accountedBalance` must emit `TreasurySynced` carrying the previous value, the new value, and the observed spendable balance. A denied spend, a no-op `sync`, and every read must emit no events. | A spend emits the token `Transfer` first and then `TreasurySpend` with the four fields; a reconciling `sync` emits `TreasurySynced`; a denied spend, a no-op `sync`, and a read emit nothing. | Planned event test `test_treasury_events` (TREASURY-030). |
| TREASURY-031 | Treasury state and events must be sufficient to reconstruct, from chain data alone, the treasury's spendable balance, `accountedBalance`, every successful spend, and the set of used proposal IDs. A spend must be reconstructible from `TreasurySpend` plus the token `Transfer`; a reconciliation from `TreasurySynced`; rust credits, escrow payouts, and socialized burn debits from the corresponding token events under C-01 and C-03. | Replaying the treasury and token events from creation reproduces the same spendable balance, `accountedBalance`, spend list, and used-ID set as the live state; no spend, reconciliation, rust credit, escrow payout, or burn debit is missing from the reconstruction. | Planned invariant test `invariant_treasury_reconstruction` (TREASURY-031). |
| TREASURY-032 | The treasury must not be re-enterable while a spend is in progress. During the external token transfer, a reentrant spend, whether it names the same proposal ID or a different one, and a reentrant `sync` must be denied with `ReentrantCallDenied`. A reentrant read must be allowed and must report the spend's already-applied effects: the proposal ID recorded as used and `accountedBalance` equal to the resulting balance. A denied reentrant call must not alter the outer spend: the outer spend completes atomically or reverts as a unit, and a reentrant denial never leaves a partial spend. The treasury constitution's checks-effects-interactions and reentrancy-guard mandate is a means to this behavior; this requirement fixes the observable outcome. | A recipient contract that calls back into the treasury during the transfer obtains `ReentrantCallDenied` for a spend with the same proposal ID, for a spend with a fresh proposal ID, and for `sync`; a read during the callback reports the proposal ID as used and `accountedBalance` equal to the resulting balance; the outer spend still completes with exactly one token movement; when the outer spend fails for another reason, the whole spend reverts, including the recorded proposal ID, and the reentrant denial leaves no trace. | Planned reentrancy and invariant test `test_reentrant_recipient_cannot_double_spend` (TREASURY-032). |

## Errors and events

### Errors

| Error | Raised when | State after denial |
|---|---|---|
| `ReentrantCallDenied` | A spend or `sync` call re-enters the treasury while a spend is in progress. | The reentrant call changes nothing and emits nothing; the outer spend is unaffected and remains atomic. |
| `ZeroAddress` | A spend recipient is the zero address. | No balance, `accountedBalance`, used-ID, or spend-record change; no events. |
| `UnauthorizedSpend` | The caller is not the community governance module. | No balance, `accountedBalance`, used-ID, or spend-record change; no events. |
| `TreasuryRecipientDenied` | A spend recipient is the treasury address. | No balance, `accountedBalance`, used-ID, or spend-record change; no events. |
| `ZeroAmount` | A spend amount is zero. | No balance, `accountedBalance`, used-ID, or spend-record change; no events. |
| `DuplicateProposalId` | The proposal ID is already recorded as used. | No balance, `accountedBalance`, used-ID, or spend-record change; the existing spend record is unchanged; no events. |
| `InsufficientBalance` | The spend amount exceeds the treasury's spendable balance at the execution timestamp. | No balance, `accountedBalance`, used-ID, or spend-record change; no events. |

The errors are listed in the TREASURY-017 precedence order; the first failing check determines the error. `ReentrantCallDenied` applies only while a spend is in progress, so it is unreachable from an ordinary external call. The treasury defines no asset-domain error: it has no path for native coin, and native-coin payments are denied by TREASURY-001. A non-community token can be sent to the address but is never custody and has no recovery path under TREASURY-002. An amount outside the token's base-unit type is an ABI boundary, as in C-02, and never reaches a treasury check. `InsufficientBalance` is the treasury's own denial. A token-level denial during the transfer propagates the token's own error unchanged, reverts the whole spend under TREASURY-020, and is owned by C-01 and C-02; the treasury defines no wrapper error. The treasury defines no rust, supply, membership, or governance error; those belong to C-01, C-03, C-04, C-05, and C-08.

### Events

| Event | Emitted when | Data |
|---|---|---|
| `TreasurySpend` | A spend succeeds. Emitted after the token `Transfer` caused by the spend. | Proposal ID, recipient, amount in base units, and resulting `accountedBalance` in base units. |
| `TreasurySynced` | A `sync` changes `accountedBalance`. Not emitted when the values already match. | Previous `accountedBalance`, new `accountedBalance`, and observed spendable balance, all in base units. |

Token events are owned by C-01, C-02, and C-03 and are referenced here, not redefined: a spend emits the token `Transfer`; a rust credit emits `RustSettled` and a token `Transfer` from the account to the treasury; an escrow payout emits `RustEscrowPaid`; a socialized burn debit emits `Transfer` and `BurnAllocated` with the treasury as the account. The treasury emits events only for movements it initiates: a spend and a reconciliation. An inbound movement that the treasury does not initiate is recorded by the token event alone, and the treasury emits nothing for it; this split satisfies the treasury constitution's rule that every treasury-initiated inflow or outflow is accounted. Together, the treasury and token events must satisfy TREASURY-031.

## Invariants

1. **Single asset.** The treasury's custody and any asset movement are limited to the community token. Native coin — whether denied at a call boundary or forced onto the address outside the contract's control — and other tokens are never accepted, accounted, spendable, or recoverable.
2. **Governance-only spending.** Every token movement out of the treasury is a successful spend requested by the governance module; no other caller and no emergency path exists.
3. **Single use per proposal ID.** A proposal ID is recorded by at most one successful spend for the life of the deployment.
4. **Atomic spend.** A denied or failed spend changes no balance, records no proposal ID, changes no `accountedBalance`, and emits no event.
5. **Non-negative balance and spend bound.** A spend never exceeds the treasury's spendable balance, and no treasury balance becomes negative.
6. **Treasury rust exemption.** The treasury never accrues rust, is never settled, and its exact balance is unchanged by time alone.
7. **Accounting equality after reconciliation.** After every successful spend and after every `sync` that finds a difference, `accountedBalance` equals the treasury's spendable balance. During an in-flight spend, the applied effects already reflect the resulting balance, so a reentrant read observes the post-spend value. Between those operations, `accountedBalance` differs from the spendable balance only by inbound movements and socialized burn debits that the treasury does not initiate.
8. **No spending precondition.** `accountedBalance` is never a spending limit; the spend check always uses the real spendable balance.
9. **No protocol logic.** A treasury operation never changes supply, allowances, the rust rate, rate history, membership, or votes.
10. **Recipient rule.** A spend recipient is eligible if and only if it is non-zero and distinct from the treasury; eligibility does not by itself authorize a spend, which must also satisfy every check in TREASURY-017.
11. **No self-spend.** The treasury's own spend never names the treasury as recipient, so a spend never increases the treasury's balance.
12. **Reconstruction.** Treasury and token events are sufficient to rebuild the spendable balance, `accountedBalance`, the spend history, and the used proposal IDs.
13. **Reentrancy safety.** While a spend is in progress, a reentrant spend or `sync` is denied with `ReentrantCallDenied`, a reentrant read observes the spend's applied effects, and no reentrant call can produce a second spend, a partial spend, or an inconsistent state.

## Deterministic examples

All examples use base units abbreviated `bu` and rust units abbreviated `ru`, where `1 bu = 10^18 ru`. Addresses `A`, `B`, `M`, `O`, and `X` are distinct from the treasury `T`; `A` and `B` are members, `M` is a removed member, `O` and `X` are outsiders. Proposal IDs are opaque values shown as small integers for readability. C-03 owns the burn shares used in Examples 6 and 15, and C-01 owns the rust values used in Examples 4, 13, and 14.

### Example 1: normal spend

Inputs:

- Rust rate: `0`.
- Treasury `T` spendable balance: `500 * 10^18 bu`; `accountedBalance`: `500 * 10^18 bu`.
- Governance executes a passed spend with proposal ID `7`, recipient `A`, amount `120 * 10^18 bu`; proposal ID `7` is unused.

Result:

- `T` spendable balance: `380 * 10^18 bu`; `A` balance: `+120 * 10^18 bu`.
- Proposal ID `7` is recorded as used; the spend record is `(7, A, 120 * 10^18, 380 * 10^18)`.
- `accountedBalance`: `380 * 10^18 bu`.
- Events: token `Transfer(T, A, 120 * 10^18)`, then `TreasurySpend(7, A, 120 * 10^18, 380 * 10^18)`.

### Example 2: spend to a non-member

Inputs:

- Rust rate: `0`.
- `T` spendable balance: `500 * 10^18 bu`; `accountedBalance`: `500 * 10^18 bu`.
- Proposal ID `8`, recipient `O` (an outsider), amount `75 * 10^18 bu`; ID `8` is unused.

Result:

- `T` spendable balance: `425 * 10^18 bu`; `O` balance: `+75 * 10^18 bu`.
- Proposal ID `8` is recorded as used.
- `accountedBalance`: `425 * 10^18 bu`.
- Events: `Transfer(T, O, 75 * 10^18)`, then `TreasurySpend(8, O, 75 * 10^18, 425 * 10^18)`.
- `O`'s lack of membership is not consulted and does not deny the spend.

### Example 3: self-spend denied

Inputs:

- Rust rate: `0`.
- `T` spendable balance: `100 * 10^18 bu`; `accountedBalance`: `100 * 10^18 bu`.
- Proposal ID `10`, recipient `T`, amount `10 * 10^18 bu`; ID `10` is unused.

Result:

- The spend is denied with `TreasuryRecipientDenied`.
- Balances and `accountedBalance` are unchanged; ID `10` remains unused; no spend record is added.
- No token `Transfer` and no `TreasurySpend` are emitted.
- A second attempt with recipient `T` and amount `0` is denied with `TreasuryRecipientDenied`, because the treasury-recipient check precedes the zero-amount check.

### Example 4: spend with unsynchronized rust credits

Inputs:

- Rust rate: `10%`.
- `T` exact balance: `100 * 10^36 ru` (`100 * 10^18 bu`), no rust remainder; `accountedBalance`: `100 * 10^18 bu`.
- `X` had exactly `1` token and was unsettled for `31,536,000` seconds. A settlement by any caller credits `T` with `95162581964040426 bu`, per C-01 Example 1. No `sync` has run.
- `T` spendable balance is now `100 * 10^18 + 95162581964040426 = 195162581964040426 bu`; `accountedBalance` is still `100 * 10^18 bu`.
- Proposal ID `11`, recipient `A`, amount `150 * 10^18 bu`; ID `11` is unused.

Result:

- The spend is allowed because the real spendable balance is sufficient; `accountedBalance` is not consulted as a limit.
- `T` spendable balance: `45162581964040426 bu`; `A` balance: `+150 * 10^18 bu`.
- `accountedBalance`: `45162581964040426 bu`, reconciling the unsynchronized credit.
- Events: the token settlement events for `X` (emitted by the earlier settlement), then `Transfer(T, A, 150 * 10^18)`, then `TreasurySpend(11, A, 150 * 10^18, 45162581964040426)`.

### Example 5: sync after an unsolicited transfer

Inputs:

- Rust rate: `0`.
- `T` spendable balance: `300 * 10^18 bu`; `accountedBalance`: `300 * 10^18 bu`.
- `O` transfers `40 * 10^18 bu` directly to `T` under C-02 TOKEN-023. `T` now holds `340 * 10^18 bu`; `accountedBalance` is still `300 * 10^18 bu`.

Result:

- An arbitrary caller `X` calls `sync`: `accountedBalance` becomes `340 * 10^18 bu`.
- Event: `TreasurySynced(300 * 10^18, 340 * 10^18, 340 * 10^18)`.
- `T` spendable balance remains `340 * 10^18 bu`.
- An immediate second `sync` changes nothing and emits nothing.

### Example 6: sync after a socialized burn

Inputs:

- Rust rate: `0`; total supply `800 * 10^18 bu`.
- Balances: `T = 100 * 10^18 bu`, `A = 400 * 10^18 bu`, `B = 300 * 10^18 bu`, `M = 0 bu`; `accountedBalance` of `T`: `100 * 10^18 bu`.
- A removal of `M` executes with burn target `200 * 10^18 bu` (the value in force at execution). Because `M` holds nothing, the whole target is socialized over the positive balances `T`, `A`, and `B`, whose sum is `800 * 10^18 bu`.
- Shares under C-03: `T = 25 * 10^18 bu`, `A = 100 * 10^18 bu`, `B = 75 * 10^18 bu`; the shares sum to `200 * 10^18 bu`.

Result:

- `T` spendable balance: `75 * 10^18 bu`; `accountedBalance` is still `100 * 10^18 bu`.
- `sync` by any caller sets `accountedBalance` to `75 * 10^18 bu` and emits `TreasurySynced(100 * 10^18, 75 * 10^18, 75 * 10^18)`.
- The burn emits no treasury settlement block; the token emits `Transfer` and `BurnAllocated` with `T` as the account, under C-03.
- If no `sync` runs, the next spend reconciles `accountedBalance` to the resulting balance under TREASURY-023.

### Example 7: duplicate proposal ID

Inputs:

- State after Example 1: proposal ID `7` is used, `T` spendable balance `380 * 10^18 bu`, `accountedBalance` `380 * 10^18 bu`.
- A second spend names proposal ID `7`, recipient `A`, amount `10 * 10^18 bu`.

Result:

- The spend is denied with `DuplicateProposalId`.
- Balances, `accountedBalance`, and the used-ID set are unchanged; the existing `(7, A, 120 * 10^18, 380 * 10^18)` record is unchanged.
- No `Transfer` and no `TreasurySpend` are emitted.

### Example 8: atomic failed spend and retry

Inputs:

- Rust rate: `0`.
- `T` spendable balance: `50 * 10^18 bu`; `accountedBalance`: `50 * 10^18 bu`.
- Proposal ID `9`, recipient `A`, amount `80 * 10^18 bu`; ID `9` is unused.

Result:

- The spend is denied with `InsufficientBalance`.
- `T` spendable balance stays `50 * 10^18 bu`; `accountedBalance` stays `50 * 10^18 bu`; ID `9` remains unused; no spend record is added; no events.
- A retry under the same proposal ID `9` with amount `50 * 10^18 bu` succeeds: `T` spendable balance becomes `0 bu`, `accountedBalance` becomes `0 bu`, ID `9` is recorded, and the token `Transfer` and `TreasurySpend(9, A, 50 * 10^18, 0)` are emitted.

### Example 9: zero-recipient and zero-amount denials with precedence

Inputs:

- Rust rate: `0`.
- `T` spendable balance: `100 * 10^18 bu`; `accountedBalance`: `100 * 10^18 bu`.
- Proposal ID `12` is unused; `O` is a non-zero outsider.

Result:

- A call from `B`, who is not governance, with recipient zero and amount `0` is denied with `ZeroAddress`; the zero-recipient check precedes authorization.
- A governance call with recipient zero and amount `0` is denied with `ZeroAddress`.
- A governance call with recipient `O` and amount `0` is denied with `ZeroAmount`.
- In every case: balances and `accountedBalance` are unchanged; ID `12` remains unused; no events are emitted.

### Example 10: sync with no difference

Inputs:

- State after Example 1: `T` spendable balance `380 * 10^18 bu`, `accountedBalance` `380 * 10^18 bu`.

Result:

- `sync` succeeds, changes no state, and emits no event.
- A second and third `sync` at the same state behave identically.

### Example 11: treasury rust exemption

Inputs:

- Rust rate: `10%`.
- `T` exact balance: `100 * 10^36 ru` (`100 * 10^18 bu`), no rust remainder.
- No transfers, credits, or burns occur for `31,536,000` seconds.

Result:

- `T` exact balance remains `100 * 10^36 ru`; spendable balance remains `100 * 10^18 bu`.
- No `RustSettled` is emitted for `T`.
- A settlement call targeting `T` changes nothing and emits nothing.
- `accountedBalance` remains equal to the spendable balance.

### Example 12: sync idempotence after a burn debit

Inputs:

- State after Example 6 before any reconciliation: `T` spendable balance `75 * 10^18 bu`, `accountedBalance` `100 * 10^18 bu`.

Result:

- The first `sync` sets `accountedBalance` to `75 * 10^18 bu` and emits `TreasurySynced(100 * 10^18, 75 * 10^18, 75 * 10^18)`.
- The second `sync` finds equal values, changes nothing, and emits nothing, even though the burn debit happened before it.

### Example 13: spend with a treasury rust remainder

Inputs:

- Rust rate: `0`; no rust accrues, but `T` holds a remainder received with an inbound transfer under C-02 TOKEN-023.
- `T` exact balance: `10.5 * 10^36 + 5 * 10^17 ru`; spendable balance `10.5 * 10^18 bu`; rust remainder `5 * 10^17 ru`.
- `accountedBalance`: `10.5 * 10^18 bu`.
- Proposal ID `13`, recipient `A`, amount `4 * 10^18 bu`; ID `13` is unused.

Result:

- `T` is not settled. The moved remainder is `floor(5 * 10^17 * 4 / 10.5) = 190476190476190476 ru`.
- `T` exact balance becomes `6500000000000000000309523809523809524 ru`; spendable balance becomes `6.5 * 10^18 bu`; rust remainder becomes `309523809523809524 ru`.
- `accountedBalance`: `6.5 * 10^18 bu`.
- Events: `Transfer(T, A, 4 * 10^18)`, then `TreasurySpend(13, A, 4 * 10^18, 6.5 * 10^18)`.
- The values match C-01 Example 4 and C-02 TOKEN-050 for a treasury outflow.

### Example 14: spend of the entire spendable balance with a rust remainder

Inputs:

- Rust rate: `0`; the remainder was received with an inbound transfer under C-02 TOKEN-023.
- `T` exact balance: `10.5 * 10^36 + 5 * 10^17 ru`; spendable balance `10.5 * 10^18 bu`; rust remainder `5 * 10^17 ru`.
- `accountedBalance`: `10.5 * 10^18 bu`.
- Proposal ID `14`, recipient `A`, amount `10.5 * 10^18 bu`; ID `14` is unused.

Result:

- Because the spend amount equals the spendable balance, the entire rust remainder moves under C-02 TOKEN-018; the moved remainder is `5 * 10^17 ru`.
- `T` exact balance becomes `0 ru`; spendable balance becomes `0 bu`; rust remainder becomes `0 ru`.
- `accountedBalance`: `0 bu`.
- Events: `Transfer(T, A, 10.5 * 10^18)`, then `TreasurySpend(14, A, 10.5 * 10^18, 0)`.
- No settlement block is emitted for `T`, and no rust is charged to it.

### Example 15: sync to zero after a total socialized burn share

Inputs:

- Rust rate: `0`; total supply `300 * 10^18 bu`.
- Balances: `T = 100 * 10^18 bu`, `A = 200 * 10^18 bu`, `M = 0 bu`; `accountedBalance` of `T`: `100 * 10^18 bu`.
- A removal of `M` executes with burn target `300 * 10^18 bu`. The whole target is socialized over the positive balances `T` and `A`, whose sum is `300 * 10^18 bu`.
- Shares under C-03: `T = 100 * 10^18 bu`, `A = 200 * 10^18 bu`; the shares sum to the target, so nothing is forgiven.

Result:

- `T` spendable balance becomes `0 bu`; `accountedBalance` is still `100 * 10^18 bu`.
- `sync` by any caller sets `accountedBalance` to `0 bu` and emits `TreasurySynced(100 * 10^18, 0, 0)`.
- A second `sync` finds equal values and emits nothing.
- Total supply becomes `0 bu`; the token events under C-03 record the burn.

### Example 16: token-level denial propagates and reverts the whole spend

Inputs:

- Rust rate: `0`.
- `T` spendable balance: `100 * 10^18 bu`; `accountedBalance`: `100 * 10^18 bu`.
- Proposal ID `15`, recipient `A`, amount `40 * 10^18 bu`; ID `15` is unused.
- The community token denies the transfer with its own error. The scenario is exercised with a token stub, because on the deployed path the treasury's own balance check covers the same condition.

Result:

- The spend reverts with the token's error, unchanged; the treasury adds no wrapper error.
- `T` spendable balance stays `100 * 10^18 bu`; `accountedBalance` stays `100 * 10^18 bu`; ID `15` remains unused; no spend record is added.
- No token `Transfer` and no `TreasurySpend` survive the revert.

### Example 17: zero is a valid proposal ID

Inputs:

- Rust rate: `0`.
- `T` spendable balance: `100 * 10^18 bu`; `accountedBalance`: `100 * 10^18 bu`.
- Proposal ID `0`, recipient `O`, amount `10 * 10^18 bu`; no spend has used ID `0`.

Result:

- The spend succeeds; ID `0` is recorded as used and the record is `(0, O, 10 * 10^18, 90 * 10^18)`.
- `accountedBalance`: `90 * 10^18 bu`.
- Events: `Transfer(T, O, 10 * 10^18)`, then `TreasurySpend(0, O, 10 * 10^18, 90 * 10^18)`.
- A second spend naming ID `0` is denied with `DuplicateProposalId`; the first record is unchanged.

### Example 18: reentrant call during a spend

Inputs:

- Rust rate: `0`.
- `T` spendable balance: `100 * 10^18 bu`; `accountedBalance`: `100 * 10^18 bu`.
- Proposal ID `16`, recipient `R` (a contract that calls back into the treasury when it receives tokens), amount `10 * 10^18 bu`; ID `16` is unused.

Result:

- The treasury records ID `16` and sets `accountedBalance` to `90 * 10^18 bu` before the external transfer.
- During the callback, `R` attempts a spend with ID `16` and gets `ReentrantCallDenied`; a spend with a fresh ID `17` also gets `ReentrantCallDenied`; a `sync` also gets `ReentrantCallDenied`.
- A read made during the callback returns a spend count of `1`, reports ID `16` as used, and returns `accountedBalance` of `90 * 10^18 bu`.
- The outer spend completes: `T` spendable balance becomes `90 * 10^18 bu`; `R` receives `10 * 10^18 bu`; the events are `Transfer(T, R, 10 * 10^18)` and `TreasurySpend(16, R, 10 * 10^18, 90 * 10^18)`.
- No second token movement occurs, and no partial state survives the callback.

### Example 19: spend record with an empty history

Inputs:

- A newly wired treasury with no successful spend; the spend count is `0`.
- A caller reads the spend record at index `0`.

Result:

- The query returns a false found indicator with zeroed fields: proposal ID `0`, recipient zero, amount `0`, and `accountedBalance` `0`.
- The query is not denied and emits no event.
- A zeroed proposal ID in an absent record does not make ID `0` reserved: a later spend may still use proposal ID `0` (Example 17) and then appears at index `0` with a true found indicator.

## Open decisions

None. TREASURY-001–TREASURY-032 are closed behavior. Q-089 through Q-095 record the C-06 interview and its reviews; C-06 was accepted on 2026-12-07 and these rules are normative.

## Test map

All tests are planned; none exists yet. The test column in the requirements table is the authoritative mapping from each requirement to at least one test.

| Suite | Requirements |
|---|---|
| Unit | TREASURY-005, TREASURY-009, TREASURY-010, TREASURY-012, TREASURY-016, TREASURY-017, TREASURY-018, TREASURY-020, TREASURY-022, TREASURY-023, TREASURY-024, TREASURY-026, TREASURY-027, TREASURY-028, TREASURY-029 |
| Integration | TREASURY-006, TREASURY-007, TREASURY-019, TREASURY-022 |
| Access control | TREASURY-001, TREASURY-002, TREASURY-003, TREASURY-004, TREASURY-008, TREASURY-014, TREASURY-015, TREASURY-025, TREASURY-029 |
| Event | TREASURY-004, TREASURY-018, TREASURY-027, TREASURY-030 |
| Fuzz and boundary | TREASURY-009, TREASURY-010, TREASURY-011, TREASURY-013, TREASURY-016, TREASURY-017, TREASURY-020 |
| Invariant | TREASURY-005, TREASURY-020, TREASURY-021, TREASURY-028, TREASURY-031, TREASURY-032 |
| Reentrancy | TREASURY-032 |
| Golden vector | TREASURY-019 |

## References

- [Docs constitution](../../constitution.md)
- [Treasury constitution](../../../contracts/treasury/constitution.md)
- [Token constitution](../../../contracts/token/constitution.md)
- [Governance constitution](../../../contracts/governance/constitution.md)
- [Membership constitution](../../../contracts/membership/constitution.md)
- [Glossary](../../glossary.md)
- [Capability map](../capability-map.md)
- [Rust accrual, rate, and settlement](../C-01-token-rust/spec.md) (C-01)
- [Token ERC-20 surface and spendable balance](../C-02-token-erc20/spec.md) (C-02)
- [Supply and burns](../C-03-token-supply/spec.md) (C-03)
- [Membership registry](../C-04-membership-registry/spec.md) (C-04)
- [Membership supply changes](../C-05-membership-supply-changes/spec.md) (C-05)
- [Governance proposal lifecycle](../C-08-governance-proposals/spec.md) (C-08)
- [Governance actions and configuration](../C-09-governance-actions/spec.md) (C-09)
- [Factory community creation](../C-11-factory-community-creation/spec.md) (C-11)
- [Factory genesis gas](../C-12-factory-genesis-gas/spec.md) (C-12)
- [Clarification log](../../clarification-log.md)
- [On-chain architecture](../../architecture/onchain.md)
- [Key flows](../../architecture/flows.md)
