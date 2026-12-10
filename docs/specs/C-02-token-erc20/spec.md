# Token ERC-20 surface and spendable balance

**Status:** accepted
**Area:** `TOKEN`
**Requirement IDs:** TOKEN-035–TOKEN-065, TOKEN-091–TOKEN-102
**Last updated:** 2026-12-08

## Context

The community token is an ERC-20 token with demurrage. C-01 defines rust accrual, exact balances, visible balances, settlement, the rust remainder, the escrow, and the treasury exemption. This spec defines the ERC-20 surface that holders, approved spenders, the treasury, the indexer, and clients use: the standard read queries, transfers, allowances, events, and errors.

The token is a demurrage currency, so an allowance is a claim on a decaying balance. A fixed ERC-20 allowance would overstate what an approved spender can move after time passes. This spec therefore makes allowances decay with the same rate history and continuous compounding as exact balances. The deviation is deliberate. It is recorded in ADR-0002, whose Appendix A records the constitutional amendment now applied. The token constitution includes that amendment as of the acceptance of this spec and ADR-0002.

The token also supports one immutable per-community trusted forwarder for C-20 sponsored submissions. The trusted forwarder is the intent consumer defined by [`C-11x-factory-relay-intent-consumer/spec.md`](../C-11x-factory-relay-intent-consumer/spec.md); it appends the member address to the calldata of `transfer` and `approve`. The token resolves the member as the actor only when the caller is that forwarder. This is a second documented deviation from standard ERC-20, recorded in ADR-0003 and the token constitution. Direct calls are unchanged; `transferFrom`, mint, burn, settlement, and rate change are not forwarded.

C-02 owns the ERC-20 read surface and the transfer and allowance behavior. C-11 owns the name and symbol values fixed at creation. C-03 owns authorized mint and burn and every total-supply change. C-06 owns treasury custody and must deny treasury allowance grants by exposing no path to `approve`. C-01 owns the rust formula, settlement, escrow, and the rust remainder. This spec references those rules and does not duplicate them.

The token must not gate the ERC-20 surface by membership. At the token level, any non-zero address may hold and receive tokens, transfer them to a non-zero recipient, approve a non-zero spender, and be an approved spender; this includes the treasury address. The treasury is rust-exempt but is not exempt from the ERC-20 rules or from allowance decay. The deployed treasury module exposes no path to call `approve`, so a treasury-owned allowance cannot be created through the deployed protocol; C-06 owns that denial. A token-level test may set such an allowance to prove uniform decay, but that state is not reachable through the deployed protocol.

The following rules were proposed with the spec and approved with it; they were not separate interview questions:

- zero-address denial (TOKEN-043);
- denial precedence (TOKEN-064);
- event order, including settlement and escrow events (TOKEN-062);
- the visible-balance delta of the recipient (TOKEN-065);
- the self-delegated allowance check (TOKEN-055 and TOKEN-057);
- the owner-as-spender allowance check (TOKEN-045 and TOKEN-055);
- self-approval (TOKEN-053);
- the spendable-balance check on a self-transfer (TOKEN-049);
- the treasury self-transfer event (TOKEN-049 and TOKEN-062);
- the 256-bit unsigned base-unit amount type and the numeric domain for allowances as its full range, with no allowance-domain error (TOKEN-059);
- same-value `approve` refreshing the checkpoint and effective allowance (TOKEN-053);
- the escrow-payout event rule: `RustEscrowPaid`, never without the same party's `RustSettled`, and no `Transfer`, consistent with C-01 TOKEN-030's account-to-treasury `Transfer` and ordered by TOKEN-062.

These rules are normative accepted requirements. The `uint256` ABI boundary is an interface fact, not a token rule; it is stated under Errors.

## Scope and non-goals

**In scope**

- Standard ERC-20 read queries: name, symbol, decimals, total supply, balance, and allowance.
- Direct transfers and delegated transfers, including self and zero transfers.
- Spendable-balance limits and the rust-remainder movement defined by C-01.
- Allowance approval, decay, query, delegated spend, re-base, and revocation.
- The immutable per-community trusted forwarder and the actor resolution for `transfer` and `approve`.
- Standard `Transfer` and `Approval` events and their order.
- Errors for zero addresses, insufficient balance, insufficient allowance, and malformed forwarded calls.
- Membership independence of the ERC-20 surface.
- Treasury transfers under the token rules, including the delegated path.

**Non-goals**

- The rust formula, rate changes, settlement, escrow payouts, and the rust remainder; see C-01.
- Authorized mint and burn, supply targets, and socialized burns; see C-03.
- The effect of authorized burns on live allowances. C-03 and C-05 own it; C-02 defines no automatic allowance change on a burn.
- Who triggers a burn and the membership effects of joins, value changes, and removals; see C-05.
- Treasury custody, proposal-bound spending, sync, accounting, and the denial of treasury allowance grants; see C-06.
- Governance proposal creation, voting, and execution; see C-08 and C-09.
- The consumer contract, its deployment and discovery, its allowed targets, and its nonce registry; see [`C-11x-factory-relay-intent-consumer/spec.md`](../C-11x-factory-relay-intent-consumer/spec.md) and C-20.
- Name and symbol values and their validation; see C-11.
- Wallet display, dashboard charts, API routes, SDK implementation, and QR payloads.
- Storage layout and the internal representation of the rate history; the ERC-20 base-unit amount type is fixed by TOKEN-059.
- Any peg, oracle, price target, or exchange between community tokens.

## Actors and permissions

| Actor | Allowed | Denied |
|---|---|---|
| Any non-zero address | Hold and receive tokens; transfer its own tokens to a non-zero recipient; grant an allowance to a non-zero spender; be an approved spender; call every read query | Transfer to the zero address; transfer more than its spendable balance; transfer more than its allowance as a spender; approve the zero address; mint or burn |
| Allowance owner | Grant, replace, or revoke an allowance to a non-zero spender; approve any value the base-unit amount type can carry without holding a balance | Approve the zero address; exempt an allowance from decay; change the spender's balance |
| Approved spender | Transfer up to the decayed allowance from the allowance owner; cause an `Approval` event on a value-moving spend | Exceed the decayed allowance; extend or re-base the allowance with a self or zero transfer |
| Treasury | Hold tokens; receive rust credits; send tokens directly under the token rules; have any existing allowance decay; be an approved spender at the token level | Call `approve` through the treasury module, which exposes no such path; accrue rust; be exempt from allowance decay; bypass the ERC-20 rules |
| Membership module | Mint or burn through the C-03 paths | Gate transfers, approvals, allowances, or reads by membership |
| Governance | Change the rust rate through C-01; change supply through C-03 | Approve or transfer tokens; bypass allowance decay |
| Factory | Set the name, symbol, initial supply, initial rate, and trusted forwarder at creation | Change metadata, allowances, supply, or the trusted forwarder after creation |
| Intent consumer (trusted forwarder) | Call `transfer` and `approve` as the member when it is the immutable trusted forwarder and appends the member; be the only address whose appended actor is honored | Call `transferFrom`, mint, burn, settlement, rate change, or any other function; change the trusted forwarder; gain balance, allowance, membership, or supply authority |

The first row states token-level permissions; it includes every non-zero address, including the treasury, governance, and factory addresses. The module rows state the deployed modules' paths, not token-level denials: the token itself does not deny any non-zero address. C-06, C-08, C-09, and C-11 own those module paths. The token has no treasury-specific allowance rule. A treasury-owned allowance is not reachable through the deployed protocol because the treasury module exposes no `approve` path; C-06 owns it.

## State and data

| Item | Meaning |
|---|---|
| Allowance record | The stored base-unit amount and checkpoint for one allowance owner and approved spender pair. |
| Trusted forwarder | The immutable per-community intent consumer address set at creation; zero means none. It is the only caller whose appended 20-byte actor is honored by `transfer` and `approve`. |

The glossary defines allowance, decayed allowance, allowance change, allowance checkpoint, allowance owner, approved spender, principal, value-moving delegated spend, and numeric domain. C-01 defines total supply, exact supply, visible balance, spendable balance, rate history, rust remainder, and escrow. C-02 uses those terms and does not redefine them.

## Requirements

### Read surface

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| TOKEN-035 | The token must expose a read-only `name` query that returns the community name fixed at creation by the factory. The query must be allowed for any caller, must not mutate state, and must emit no events. The name value and its validation are owned by C-11. | A token created with the name `Example` returns `Example`; no caller is denied; the call changes no state and emits no events; no post-creation path changes the name. | Planned unit test `test_name_is_immutable` (TOKEN-035). |
| TOKEN-036 | The token must expose a read-only `symbol` query that returns the community symbol fixed at creation by the factory. The query must be allowed for any caller, must not mutate state, and must emit no events. The symbol value and its validation are owned by C-11. | A token created with the symbol `EX` returns `EX`; no caller is denied; the call changes no state and emits no events; no post-creation path changes the symbol. | Planned unit test `test_symbol_is_immutable` (TOKEN-036). |
| TOKEN-037 | The token must expose a read-only `decimals` query that returns exactly 18. The value must be immutable for the life of the deployment. The query must be allowed for any caller, must not mutate state, and must emit no events. | The query returns 18 before and after transfers, approvals, rate changes, mints, and burns; no caller is denied; no setter exists. | Planned unit test `test_decimals_is_18` (TOKEN-037). |
| TOKEN-038 | The token must expose a read-only `totalSupply` query that returns the total supply in base units at the current state. Transfers, approvals, allowance decay, allowance spending, and reads must not change the returned value. Only the authorized mint and burn paths owned by C-03 may change it. | A transfer, self-transfer, zero transfer, approval, delegated spend, and allowance decay leave `totalSupply` unchanged; an authorized mint increases it and an authorized burn decreases it as C-03 defines; the query emits no events. | Planned unit and invariant test `test_total_supply_query_and_transfer_invariance` (TOKEN-038). |
| TOKEN-039 | The token must expose a read-only `balanceOf` query that returns the spendable balance defined by TOKEN-016 and TOKEN-017 for the queried address at the current timestamp. An address with no recorded balance must return zero. The query must be allowed for any address, including the zero address, must not mutate state, and must emit no events. | An account with exact `10.5` tokens plus `5 * 10^17` rust units returns `10.5 * 10^18` base units; the value follows rust over time without a transaction; an unseen address returns zero; the zero address returns zero; no state or event changes. | Planned unit test `test_balance_of_returns_spendable` (TOKEN-039). |
| TOKEN-040 | The token must expose a read-only `allowance(owner, spender)` query that returns the decayed allowance defined by TOKEN-054 at the current timestamp, in base units. A pair with no recorded allowance must return zero. The query must be allowed for any address pair, including pairs with a zero address, must not advance the allowance checkpoint, must not mutate state, and must emit no events. | After an approval of `100 * 10^18` base units at a 10% rate and one year, the query returns `90483741803595957316` base units; repeating the query does not change the stored checkpoint; an unapproved pair returns zero; no state or event changes. | Planned unit test `test_allowance_query_decays` (TOKEN-040). |
| TOKEN-041 | Every read query in this spec must be allowed for any caller. Membership, allowlist, role, or balance checks must not block a read. | A non-member, an inactive member, the zero address as caller, the treasury, and an arbitrary address can call the name, symbol, decimals, total-supply, balance, and allowance queries; no call is denied. | Planned access-control test `test_reads_are_permissionless` (TOKEN-041). |

### Transfers

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| TOKEN-042 | A successful `transfer(to, amount)` with a non-zero `to` distinct from the caller must move `amount` base units of principal from the caller to `to`, settle the parties under TOKEN-014, move the rust remainder under TOKEN-018, and emit `Transfer(caller, to, amount)`. A self-transfer follows TOKEN-049. The amount must be an integer number of base units. The caller's spendable balance must be at least `amount`. The recipient's visible-balance change follows TOKEN-065. | With a 0% rate, A has 100 tokens and B has 10; A transfers 25 tokens to B: A has 75, B has 35, the exact sum is conserved, and `Transfer(A, B, 25 * 10^18)` is emitted; with a positive rate and accrued rust, TOKEN-014 and TOKEN-018 apply before the principal moves. | Planned unit and event test `test_transfer_moves_principal` (TOKEN-042). |
| TOKEN-043 | A `transfer` or `transferFrom` with the zero address as recipient must be denied with `ZeroAddress`. A `transferFrom` with the zero address as sender must be denied with `ZeroAddress`. An `approve` with the zero address as spender must be denied with `ZeroAddress`. A zero-value transfer to the zero address is denied by this rule; TOKEN-048 applies only to a non-zero recipient. A denied call must change no balance, allowance, checkpoint, supply, or escrow and must emit no events. | Each of `transfer(0, amount)`, `transfer(0, 0)`, `transferFrom(0, recipient, amount)`, `transferFrom(sender, 0, amount)`, and `approve(0, value)` reverts with `ZeroAddress`; all state and events are unchanged. | Planned unit and boundary test `test_zero_address_denied` (TOKEN-043). |
| TOKEN-044 | A `transfer` with a non-zero recipient and an amount greater than the caller's spendable balance must be denied with `InsufficientBalance` after the zero-address check passes. The denial must change no state and must emit no events. | An account with a spendable balance of `10.5` tokens transfers `10.5` tokens plus one base unit to a non-zero recipient; the call reverts with `InsufficientBalance`; balances, allowances, supply, and escrow are unchanged. | Planned unit and fuzz test `test_transfer_insufficient_balance` (TOKEN-044). |
| TOKEN-045 | A successful `transferFrom(from, to, amount)` with non-zero `from` and `to` distinct from each other must move `amount` base units of principal from `from` to `to` when the caller is an approved spender with a decayed allowance of at least `amount`. The caller must hold an allowance from `from`, including when the caller is `from`; the token does not treat an owner as an implicit spender. It must settle the parties under TOKEN-014, move the rust remainder under TOKEN-018, and emit `Transfer(from, to, amount)` before any `Approval`. The recipient's visible-balance change follows TOKEN-065. When `amount > 0` and `from != to`, it must reduce and re-base the allowance under TOKEN-056 and emit `Approval(from, caller, newAllowance)`. When `from == to` or `amount == 0`, it must follow TOKEN-057, must not reduce or re-base the allowance, and must emit no `Approval`; a self-transfer with a positive amount still requires the allowance check under TOKEN-055. | At a 10% rate, A approves B for 100 tokens at `t0`; after one year B transfers 40 tokens from A to C. A and C settle as required, the principal moves, the allowance becomes `50483741803595957316` base units and is re-based at the transfer timestamp, `Transfer(A, C, 40 * 10^18)` precedes `Approval(A, B, 50483741803595957316)`. With 10% for half a year and 20% for half a year, the decayed allowance at one year is `86070797642505780722`; a 40-token spend leaves `46070797642505780722` and emits `Approval` after `Transfer`. | Planned integration and event test `test_transfer_from_moves_principal_and_allowance` (TOKEN-045). |
| TOKEN-046 | A `transferFrom` with non-zero `from` and `to`, including `from == to`, a passing decayed-allowance check, and an amount greater than `from`'s spendable balance must be denied with `InsufficientBalance`. The denial must change no state and must emit no events. | A approves B for 100 tokens; A has 10 tokens; at the approval timestamp, B transfers 11 tokens from A to C and also attempts `transferFrom(A, A, 11)`; each call reverts with `InsufficientBalance`; the allowance, balances, supply, and escrow are unchanged. | Planned integration and fuzz test `test_transfer_from_insufficient_balance` (TOKEN-046). |
| TOKEN-047 | A `transferFrom` with non-zero `from` and `to`, including `from == to`, and an amount greater than the decayed allowance must be denied with `InsufficientAllowance` after the zero-address check passes, even when `from`'s spendable balance is sufficient. The denial must change no allowance, checkpoint, balance, supply, or escrow and must emit no events. | A has 200 tokens and approves B for 100 at a 10% rate; after one year the decayed allowance is `90483741803595957316` base units; B transfers `91 * 10^18` base units from A to C, and `transferFrom(A, A, 91 * 10^18)` is also attempted; each call reverts with `InsufficientAllowance`; the allowance and checkpoint are unchanged. | Planned integration and fuzz test `test_transfer_from_insufficient_allowance` (TOKEN-047). |
| TOKEN-048 | A zero-value `transfer` or `transferFrom` with a non-zero recipient, and with a non-zero sender for `transferFrom`, must follow TOKEN-020 for settlement and value movement, must emit `Transfer(from, to, 0)` as its principal event, and must not emit `Approval`. A zero-value delegated transfer must not consume or re-base the allowance; its allowance check passes because zero is not greater than any decayed allowance, including a zero allowance. This is intentional and consistent with permissionless settlement: any address may trigger the settlement of both parties with a zero delegated transfer. | A zero transfer from A to B follows TOKEN-020, emits `Transfer(A, B, 0)`, and changes no allowance; a zero delegated transfer with no recorded allowance succeeds, settles both non-exempt parties, and emits no `Approval`; a zero transfer to the zero address is denied by TOKEN-043. | Planned unit and event test `test_zero_transfer_events_and_allowance` (TOKEN-048). |
| TOKEN-049 | A successful self-transfer, whether `transfer(account, account, amount)` or `transferFrom(account, account, amount)`, must follow TOKEN-019 for settlement and balance movement, must emit exactly one `Transfer(account, account, amount)`, and, for the delegated form, must not consume or re-base the allowance and must emit no `Approval`. The spendable-balance check still applies: once any allowance check passes, an amount greater than the spendable balance is denied under TOKEN-044 or TOKEN-046. A successful non-exempt self-transfer of zero follows both this rule and TOKEN-048 and settles the account once. A treasury self-transfer settles nothing and changes no state, but still emits the single `Transfer` required by this rule. | At a 0% rate, a self-transfer of 30 tokens from A follows TOKEN-019 and emits one `Transfer(A, A, 30 * 10^18)`; a delegated self-transfer leaves the allowance checkpoint unchanged and emits no `Approval`; `transfer(A, A, 0)` and `transferFrom(A, A, 0)` settle once and emit one `Transfer(A, A, 0)`; a plain self-transfer `transfer(A, A, 101 * 10^18)` from an account with 100 tokens is denied with `InsufficientBalance` and changes no state; a treasury self-transfer settles nothing, changes no state, and emits `Transfer(treasury, treasury, amount)`. | Planned unit and event test `test_self_transfer_events_and_allowance` (TOKEN-049). |
| TOKEN-050 | A transfer from the rust-exempt treasury to a recipient distinct from the treasury, whether `transfer` or `transferFrom`, must not settle the treasury. It must move the principal and the proportional rust remainder under TOKEN-018, using the treasury's current visible balance and remainder, and must emit `Transfer(treasury, to, amount)`. A treasury self-transfer follows TOKEN-049. On a delegated path it must check the allowance under TOKEN-045, TOKEN-047, and TOKEN-055, apply the spendable-balance check under TOKEN-046, and, when the transfer moves a positive amount between distinct accounts, reduce and re-base it under TOKEN-056; a self or zero delegated transfer follows TOKEN-057. A delegated treasury path is not reachable through the deployed protocol; the rule is stated for token uniformity and tested with a mock. A transfer to the treasury must settle the sender under TOKEN-023 and credit the treasury with the principal plus the moved rust remainder. The visible deltas follow TOKEN-065. A treasury-granted allowance is not reachable through the deployed protocol because the treasury module exposes no `approve` path; the token applies the same allowance rule to every address. | A treasury with the exact balance and remainder of C-01 Example 4 sends 4 tokens; it is not settled; the moved remainder is `190476190476190476` rust units and the treasury's exact balance decreases by `4 * 10^36 ru + 190476190476190476 ru`; a transfer to the treasury credits the principal plus the sender's moved remainder and emits the sender settlement events before the principal `Transfer`; a delegated treasury transfer with a mock allowance follows the same principal, remainder, and allowance rules; a delegated treasury self-transfer follows TOKEN-049, checks the allowance, and changes no allowance, balance, remainder, or escrow. | Planned integration test `test_treasury_transfer_moves_remainder` (TOKEN-050). |
| TOKEN-051 | Membership status must not gate the ERC-20 surface. Any non-zero address must be allowed to hold and receive tokens, transfer them to a non-zero recipient, approve a non-zero spender, and be an approved spender, whether it is a member, an inactive member, or an outsider. The token must not consult the membership contract for these operations. | A non-member holds and transfers tokens; an inactive member holds and transfers; a non-member approves a non-zero spender and the spender spends; no call reverts for lack of membership; the token makes no membership call. | Planned access-control test `test_erc20_surface_is_membership_independent` (TOKEN-051). |
| TOKEN-052 | Transfers, self-transfers, zero transfers, approvals, allowance queries, and delegated spends must not change the total supply or the exact supply. The sum of all exact balances plus uncollected rust must remain equal to total supply times `10^18` under TOKEN-033. | After each C-02 operation, `totalSupply` is unchanged and the TOKEN-033 invariant holds. | Planned invariant test `invariant_erc20_supply_conservation` (TOKEN-052). |
| TOKEN-065 | For a successful `transfer` or `transferFrom` of `A > 0` base units, measured against each party's post-settlement visible balance, the sender's visible balance must decrease by exactly `A`, and the recipient's visible balance must increase by `A` or by `A + 1` base unit. The extra base unit, when present, comes from the moved rust remainder under TOKEN-018 and is not part of the `Transfer` value. The `Transfer` event must always report `A`. For `A = 0` or a self-transfer, there is no visible delta beyond settlement. | Sender post-settlement visible balance `10.5 * 10^18 bu`, rust remainder `5 * 10^17 ru`, transfer `A = 4 * 10^18 bu`; moved remainder `190476190476190476 ru`; recipient exact balance before `10 * 10^36 ru + 9 * 10^17 ru` and no accrued rust; sender visible decreases by `4 * 10^18 bu`; recipient visible increases by `(4 * 10^18 + 1) bu` (4 tokens plus one base unit); `Transfer(A, B, 4 * 10^18 bu)` reports 4 tokens; with a recipient remainder of zero, the recipient visible increase is exactly `4 * 10^18 bu`; a recipient with accrued rust is measured from its post-settlement visible balance, and its post-settlement increase is still `A` or `A + 1`. | Planned unit, event, and golden-vector test `test_recipient_visible_delta` (TOKEN-065). |

### Allowances

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| TOKEN-053 | `approve(spender, value)` with a non-zero `spender` must set the caller's allowance for `spender` to `value` base units and set the allowance checkpoint to the current timestamp, replacing any previous allowance and checkpoint. A zero value is allowed. Replacing a nonzero allowance with another nonzero value is allowed in one call; a zero-first step is not required. Re-approving the same value is allowed and sets a new checkpoint at the current timestamp, refreshing the effective allowance to `value`. The caller's balance is not a precondition. Self-approval, where the caller and `spender` are the same non-zero address, is allowed; it creates or replaces the caller's allowance to itself and follows the same rules. Every value the base-unit amount type can carry is allowed. The call must not settle the caller, change any balance, or change total supply. It must emit `Approval(caller, spender, value)`. | A approves B for 100 tokens, then approves B for 50 without first approving zero; the allowance is 50 at the new checkpoint; approving the same 50 again sets a newer checkpoint and refreshes the effective allowance; A may approve 100 with a zero balance; approving zero sets zero; no balance, supply, or settlement changes; each call emits one `Approval`. A approves itself for 10 while holding at least 4 base units; the self-allowance is 10; at that timestamp A spends 4 from itself to C; the self-allowance becomes 6; approving itself for 6 again refreshes the checkpoint and the effective allowance is 6; a maximum-value self-approval succeeds. | Planned unit and event test `test_approve_replaces_and_sets_checkpoint` (TOKEN-053). |
| TOKEN-054 | An allowance must decay with the same rate history and continuous compounding as an exact balance under TOKEN-006. From a stored amount `A` at checkpoint `t0`, the decayed allowance at timestamp `t` must be `floor(A × factor(t0, t))` in base units, where `factor` is the same factor TOKEN-006 defines for the interval. At `t = t0` the factor is 1. A 0% rate leaves the allowance unchanged. Piecewise rate changes apply the same intervals and compounding as C-01. The allowance has no rust remainder; the final result must be rounded down to one base unit. The rule must apply to every allowance owner and spender without exception. | An allowance of `100 * 10^18` base units at a 10% rate for one year returns `90483741803595957316` base units; an allowance of 2 base units at 10% for one year returns 1 base unit; a 0% rate leaves any value unchanged; a query at the checkpoint returns the stored value; 10% for half a year followed by 20% for half a year returns `86070797642505780722` base units for a 100-token allowance; the same rule applies in a token-level uniformity test with the treasury address as the allowance owner, not as a production path; no address is exempt; no rust remainder is created. | Planned unit, fuzz, and golden-vector test `test_allowance_decay_formula` (TOKEN-054). |
| TOKEN-055 | A `transferFrom` must check `amount` against the decayed allowance at the current timestamp, not the stored pre-decay allowance. An amount greater than the decayed allowance must be denied with `InsufficientAllowance` under TOKEN-047. The check applies to every delegated transfer, including a self-transfer with a positive amount and a zero-value transfer; a zero amount always passes, including when the allowance is zero. | With a stored 100-token allowance and one year of decay, a 91-token delegated transfer is denied and a 90-token one succeeds; a self-transfer of 91 tokens is denied under the same allowance; a zero delegated transfer succeeds with a zero allowance. Case 1: A has at least 1 base unit and no self-allowance; `transferFrom(A, C, 1)` is denied with `InsufficientAllowance`. Case 2: after A approves itself for 2, at that timestamp `transferFrom(A, C, 1)` succeeds and reduces the self-allowance to 1. Case 3: at that timestamp, `transferFrom(A, A, 1)` with a self-allowance of 1 passes the check but changes no allowance. Case 4: `transferFrom(A, C, 0)` and `transferFrom(A, A, 0)` succeed even when no allowance is recorded. | Planned unit and fuzz test `test_transfer_from_checks_decayed_allowance` (TOKEN-055). |
| TOKEN-056 | On a successful `transferFrom` that moves a positive amount between distinct accounts, the token must set the allowance to `decayedAllowance - amount` and set the checkpoint to the current timestamp. The remaining allowance must decay from that checkpoint under TOKEN-054. The allowance must be reduced by the principal `amount` only; the rust remainder moved under TOKEN-018 must not be deducted from the allowance. The token must emit `Approval(owner, spender, newAllowance)` after the `Transfer` event. | A approves B for 100 tokens at 10%; after one year B transfers 40 tokens to C; the new allowance is `50483741803595957316` base units at the spend timestamp; after another year it is `45679578586359802940` base units; the event value is `50483741803595957316`; the `Transfer` event precedes the `Approval` event. A approves B for 100 at `t0`; at `t0`, B transfers 40 to C; the new allowance is 60 at `t0` and the event value is 60. | Planned unit and event test `test_transfer_from_rebases_allowance` (TOKEN-056). |
| TOKEN-057 | A delegated transfer with `from == to` or `amount == 0` must not change the allowance or its checkpoint and must not emit `Approval`. The allowance check still applies to a self-transfer with a positive amount. The balance and event behavior must follow TOKEN-048 and TOKEN-049. | A exact balance is `2 * 10^18 ru` (2 base units, zero remainder) at `t0`; A approves B for 2 base units at a 10% rate; after one year the decayed allowance is 1 base unit; B calls `transferFrom(A, A, 1)`; the checkpoint remains at the original approval time; after another year the allowance is 1 base unit, not 0; no `Approval` is emitted; a zero delegated transfer behaves the same. | Planned unit, event, and golden-vector test `test_self_and_zero_transfer_do_not_rebase` (TOKEN-057). |
| TOKEN-058 | The allowance checkpoint must change only on a successful `approve`, including a same-value approval, and on a successful `transferFrom` that moves a positive amount between distinct accounts. It must not change on a query, a plain transfer, a self-transfer, a zero-value transfer, a denied call, or a balance settlement. The checkpoint must never exceed the current timestamp and must never move backwards. The passage of time alone does not change the checkpoint and emits no event; continuous decay is not an allowance change. | After an approval at `t0`, queries at `t1`, a plain transfer, a zero delegated transfer, a self delegated transfer, and a denied delegated spend leave the checkpoint at `t0`; a same-value approval at `t2` sets the checkpoint to `t2`; the next value-moving delegated spend sets it to the current timestamp; no operation sets it to a future timestamp. A same-value approval at `t0` leaves the checkpoint at `t0` and refreshes the effective allowance; a value-moving delegated spend at `t0` re-bases at `t0`. | Planned unit test `test_allowance_checkpoint_updates` (TOKEN-058). |
| TOKEN-059 | The token must not treat any allowance value as infinite. The base-unit amount type is a 256-bit unsigned integer, matching the ERC-20 `uint256` interface; the maximum representable allowance is `2^256 - 1`. It decays and decrements like any other allowance; it is never a sentinel. `approve` must accept every value the 256-bit amount type can carry. There must be no narrower numeric domain for allowances and no allowance-domain error. A maximum-value decay must not wrap or truncate. | Approving `2^256 - 1` succeeds; after one year at 10% the query returns `104773015054482609621417914216961082729841444872905976366942668485158449023081`; with the owner's spendable balance at least 1 base unit at the spend timestamp, a delegated spend of 1 base unit leaves `104773015054482609621417914216961082729841444872905976366942668485158449023080`; the maximum value has no infinite behavior and its decay does not overflow. | Planned unit, fuzz, boundary, and golden-vector test `test_max_allowance_is_finite` (TOKEN-059). |
| TOKEN-060 | A plain `transfer`, including a self-transfer and a zero-value transfer, must not consume, re-base, or otherwise change any allowance, even when the caller is also an approved spender for the same account. It must emit no `Approval`. | A approves B for 100 tokens; A calls `transfer(C, 10)`; the allowance and checkpoint are unchanged; A calls `transfer(A, 10)`; the allowance and checkpoint are unchanged; no `Approval` is emitted. | Planned unit test `test_plain_transfer_does_not_touch_allowance` (TOKEN-060). |

### Trusted forwarder meta-transactions

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| TOKEN-091 | The token must have exactly one immutable non-zero trusted forwarder address, set once during creation by the factory to the community's intent consumer. No caller, including governance, the factory, the treasury, or an owner, may change it after creation. | Creation sets the non-zero consumer; the read returns the stored value; no post-creation setter exists; a factory call after creation is denied; a zero address is denied. | Planned unit and access-control test `test_trusted_forwarder_address` (TOKEN-091). |
| TOKEN-092 | The trusted forwarder address must be readable by any caller. The read must not change state, emit an event, or require membership. | Any caller, including an outsider and the zero address as caller, reads the address; no state or event changes; the read returns the non-zero consumer. | Planned unit and access-control test `test_trusted_forwarder_read` (TOKEN-092). |
| TOKEN-093 | When the caller is the non-zero trusted forwarder, the call data must be exactly the canonical calldata for `transfer` or `approve` plus the 20-byte member, and the token must resolve the actor as that appended member. For every other caller, the actor is the caller. The resolved actor is used only by `transfer` and `approve` in v1. The function selector and ABI-encoded arguments must be decoded from the leading bytes and must not be altered by the appended 20 bytes. | A direct call uses the caller as actor; a forwarded call uses the appended address; a missing append, an extra append, or a wrong-length call is denied; the selector and arguments decode as the declared function; a zero appended address is denied; the forwarder balance is not used as the actor. | Planned unit and integration test `test_forwarded_actor_resolution` (TOKEN-093). |
| TOKEN-094 | A call from an address other than the trusted forwarder must never treat appended bytes as the actor, even when the call data ends with a 20-byte address. The token must not accept a caller-supplied actor from a non-forwarder. | A non-forwarder call with an appended address uses its own address as actor; the appended address's balance and allowance are unchanged; no impersonation occurs. | Planned unit and negative test `test_no_forwarder_spoof` (TOKEN-094). |
| TOKEN-095 | A call from the trusted forwarder whose call data is not the canonical calldata for the declared function plus 20 bytes, or whose appended actor is the zero address, must be denied with `InvalidForwardedCall` before any balance, allowance, settlement, supply, or event change. Calldata that does not decode as the declared function is rejected at the ABI boundary and is not a token rule. | A missing append, an extra append, a wrong-length call, and a zero appended actor are denied with `InvalidForwardedCall`; malformed leading calldata is rejected at the ABI boundary; no state or event changes; direct calls from other addresses are unaffected. | Planned unit and boundary test `test_invalid_forwarded_call` (TOKEN-095). |
| TOKEN-096 | `transfer` must use the resolved actor as the source account for the spendable balance, settlement, rust remainder, principal movement, and `Transfer` event. A forwarded `transfer` must behave exactly as a direct call by the member, except that the immediate caller is the trusted forwarder. | A forwarded transfer moves the member's tokens and emits `Transfer(member, to, amount)`; the member settles; the forwarder balance is unchanged; a direct call is unchanged. | Planned integration and event test `test_forwarded_transfer` (TOKEN-096). |
| TOKEN-097 | `approve` must use the resolved actor as the allowance owner. A forwarded `approve` must set the member's allowance and checkpoint and emit `Approval(member, spender, value)`; it must not set the forwarder's allowance. | A forwarded approve sets the member's allowance; the forwarder allowance is unchanged; the event owner is the member; a direct call is unchanged. | Planned unit and event test `test_forwarded_approve` (TOKEN-097). |
| TOKEN-098 | `transferFrom` must not use the trusted forwarder actor resolution in v1. It must continue to use the immediate caller as the spender, must not treat appended bytes as the spender or owner, and must not be part of the forwarded surface. The consumer must deny a `transferFrom` intent. | A direct `transferFrom` is unchanged; a call from the trusted forwarder uses the forwarder as spender and ignores appended bytes; no forwarded `transferFrom` path exists; the consumer denies it. | Planned unit and negative test `test_transfer_from_not_forwarded` (TOKEN-098). |
| TOKEN-099 | The trusted forwarder must not be treated as a member, allowance owner, approved spender, treasury, minter, burner, or rust-exempt account by virtue of its role. It must not gain a balance, allowance, supply authority, or governance right from forwarding. | The forwarder has no special balance or allowance; forwarding does not mint, burn, or change the rate; no membership or treasury exemption is created. | Planned unit and invariant test `test_forwarder_has_no_privilege` (TOKEN-099). |
| TOKEN-100 | The trusted forwarder may forward only `transfer` and `approve`. It must not forward `transferFrom`, mint, burn, settlement, rate change, allowance checkpoint change, or any other state-changing token function. A forwarded call to any other selector must be denied by the consumer and must not reach the token. | Only `transfer` and `approve` are forwarded; every other selector is denied by the consumer before the token; no token state changes for a denied selector. | Planned unit and access-control test `test_forwarded_function_set` (TOKEN-100). |
| TOKEN-101 | A forwarded `transfer` or `approve` must preserve the direct-call denial precedence, allowance decay, rust settlement, event order, and error behavior for the resolved member. A denied forwarded call must change no balance, allowance, checkpoint, supply, or escrow and must emit no event. | Forwarded zero-address, insufficient-balance, and insufficient-allowance cases produce the same errors as direct calls; no state or event changes; settlement and event order match TOKEN-062. | Planned unit and integration test `test_forwarded_denial_and_effects` (TOKEN-101). |
| TOKEN-102 | The trusted forwarder must be set to the community's per-community intent consumer at creation, and the token must expose its address. A creation that sets a different address, or a post-creation change, is denied. The token must not consult membership for a forwarded call beyond the direct-call rules. | Creation sets the consumer; a mismatch is denied; no post-creation change exists; no membership gate exists; direct and forwarded calls use the same C-02 rules. | Planned integration, boundary, and access-control test `test_forwarder_wiring_and_membership_independence` (TOKEN-102). |

### Events and denial

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| TOKEN-061 | `Transfer` must use the standard ERC-20 fields `(from, to, value)` with `from` and `to` indexed addresses and `value` in base units. `Approval` must use the standard ERC-20 fields `(owner, spender, value)` with `owner` and `spender` indexed addresses and `value` in base units. The token must not add non-standard fields to these events. | A transfer emits `Transfer` with the sender, recipient, and amount; an approval emits `Approval` with the allowance owner, approved spender, and new allowance; the event signatures match the standard ERC-20 signatures; no extra field is present. | Planned event test `test_erc20_event_shapes` (TOKEN-061). |
| TOKEN-062 | Within one successful C-02 operation, events must be emitted in this order: the recipient's settlement block, when the recipient is distinct, non-exempt, and its settlement changes its exact balance; the sender's settlement block, when the sender is non-exempt and its settlement changes its exact balance; the principal `Transfer`; the `Approval` for a value-moving delegated spend. This order follows C-01's rule that a credit settles the recipient first. A settlement block contains the party's `RustSettled`, then any direct treasury-credit `Transfer` caused by that settlement, then any `RustEscrowPaid` caused by that settlement. An escrow payout emits `RustEscrowPaid` and never a `Transfer`; C-01 TOKEN-030's `Transfer` requirement applies to the settlement credit from the account, not to the escrow, which is not an account. An escrow payout can occur only in a settlement block that also emits `RustSettled`: the escrow is below one base unit after every settlement and payout under C-01 TOKEN-034, only settlement adds to it under C-01 TOKEN-029, so a payout requires a settlement whose decay changes the exact balance. A no-op settlement emits no block. A self-transfer emits at most one settlement block, then one `Transfer`. A transfer that is both self and zero settles its affected non-exempt account at most once, emits at most one settlement block, then one `Transfer(account, account, 0)`. A zero transfer to a distinct recipient emits each affected party's settlement block, when any, then `Transfer(from, to, 0)`. A treasury sender has no settlement block; a treasury self-transfer emits no settlement block and one `Transfer`. A plain transfer emits no `Approval`; an `approve` emits only `Approval`. Multiple treasury credits and escrow payouts keep their party-block order. | A transfer with rust on both sides emits recipient `RustSettled`, any recipient treasury `Transfer`, any recipient `RustEscrowPaid`, sender `RustSettled`, any sender treasury `Transfer`, any sender `RustEscrowPaid`, then the principal `Transfer`; a delegated value-moving spend appends `Approval` after the principal `Transfer`; a self+zero transfer emits at most one settlement block and one `Transfer(account, account, 0)`; an escrow payout during a zero transfer emits `RustSettled`, `RustEscrowPaid`, then `Transfer(..., 0)`, with no `Transfer` for the payout; a transfer to the treasury emits any sender settlement credit `Transfer` before the principal `Transfer`; a positive transfer with an escrow payout emits the party's `RustSettled`, any treasury-credit `Transfer`, `RustEscrowPaid`, then the principal `Transfer`; a treasury sender emits no settlement block; a treasury self+zero transfer emits no settlement block and one `Transfer(treasury, treasury, 0)`; no `RustEscrowPaid` occurs without the same party's `RustSettled`; a no-op settlement emits no block. | Planned event and golden-vector test `test_event_order` (TOKEN-062). |
| TOKEN-063 | A denied call and every read query must emit no events. A denied call must change no balance, allowance, checkpoint, total supply, exact supply, or uncollected rust. | Each error in the error table reverts with no logs; the name, symbol, decimals, total-supply, balance, and allowance queries emit no logs; state is unchanged after each denial. | Planned event test `test_denied_calls_and_reads_emit_nothing` (TOKEN-063). |
| TOKEN-064 | When more than one denial condition holds, the token must apply the checks in this order: zero address; decayed allowance for `transferFrom`; spendable balance for `transfer` and `transferFrom`. The first failing check determines the error. `approve` has only the zero-address check. A zero-value transfer to the zero address is denied by the zero-address check before any zero-transfer behavior. A denied call must change no state and must emit no events. | A `transferFrom` with a zero recipient and insufficient allowance reverts with `ZeroAddress`; a `transferFrom` with a zero sender and insufficient balance reverts with `ZeroAddress`; a `transferFrom` with insufficient allowance and insufficient balance reverts with `InsufficientAllowance`; a `transfer` with a zero recipient and insufficient balance reverts with `ZeroAddress`; `transfer(0, 0)` reverts with `ZeroAddress`; all state is unchanged. | Planned unit and fuzz test `test_denial_precedence` (TOKEN-064). |

## Errors and events

### Errors

| Error | Raised when | State after denial |
|---|---|---|
| `ZeroAddress` | A required address argument is the zero address: the `transfer` recipient; the `transferFrom` sender or recipient; the `approve` spender. | No balance, allowance, checkpoint, supply, or escrow change; no events. |
| `InsufficientBalance` | The amount exceeds the sender's spendable balance under TOKEN-017 after the earlier checks in TOKEN-064 pass; for a delegated transfer, the sender is `from`. | No balance, allowance, checkpoint, supply, or escrow change; no events. |
| `InsufficientAllowance` | A `transferFrom` amount exceeds the decayed allowance at the current timestamp after the zero-address check passes. | No allowance, checkpoint, balance, supply, or escrow change; no events. |
| `InvalidForwardedCall` | The caller is the trusted forwarder and the call data is not the canonical calldata plus 20 bytes, or the appended actor is the zero address. | No balance, allowance, checkpoint, supply, or escrow change; no events. |

The token defines no allowance-domain error. Every value the 256-bit unsigned base-unit amount type can carry is a valid allowance. `InvalidForwardedCall` is declared once in `shared` and reused by the token and governance; C-02 defines its behavior, not a second declaration. It is a token error for the trusted-forwarder surface, not a C-20 service error; the consumer must never produce it for a valid intent. Rust errors are defined by C-01. Mint and burn errors are defined by C-03. This spec defines only the errors of the ERC-20 transfer and allowance surface.

**Interface boundary (not a token rule).** C-02 has two `uint256` inputs: `amount` on `transfer` and `transferFrom`, and `value` on `approve`. Calldata that does not decode as `uint256` cannot reach the token; the ABI decoder rejects it before any token check. This is an interface fact, not a token error: C-02 defines no allowance-domain error and no contract test for out-of-type calldata. The boundary applies to both inputs and to no other C-02 argument; addresses are `address` and the read queries have no amount input.

### Events

| Event | Emitted when | Data |
|---|---|---|
| `Transfer` | A successful transfer, including a zero or self transfer. C-01 also emits this event for a positive treasury rust credit from an account; the shape is the same. For a forwarded `transfer`, `from` is the resolved member. | `from`, `to`, and `value` in base units; `from` and `to` are indexed. |
| `Approval` | A successful `approve`, or a value-moving delegated transfer that changes the allowance under TOKEN-056. Not emitted on a self or zero delegated transfer, a plain transfer, a read, or a denied call. For a forwarded `approve`, `owner` is the resolved member. | `owner`, `spender`, and `value` in base units; `owner` and `spender` are indexed. The block timestamp is the allowance checkpoint. |

Rust event shapes are defined by C-01. Mint and burn `Transfer` events are defined by C-03 and are out of scope here. This table defines event shapes only; TOKEN-062 defines which events a C-02 operation emits and in what order, including escrow payouts and treasury credits.

## Invariants

1. **Allowance bound.** The stored and decayed allowances are non-negative integers in base units. Between checkpoints, the decayed allowance is less than or equal to the stored amount.
2. **Checkpoint monotonicity.** An allowance checkpoint never exceeds the current timestamp and never moves backwards.
3. **Delegated spend conservation.** A successful value-moving delegated spend sets the allowance to `decayedAllowance - amount`; the result is non-negative, and no allowance is created.
4. **No allowance remainder.** An allowance has no sub-base-unit component; decay floors to one base unit.
5. **No infinite allowance.** No allowance value is treated as infinite; the maximum is `2^256 - 1` and decays and decrements.
6. **Supply conservation.** C-02 operations preserve total supply and exact supply under TOKEN-033 and TOKEN-052.
7. **Membership independence.** No C-02 operation consults membership.
8. **Atomic denial.** A denied call changes no state and emits no events.
9. **Event completeness.** Every principal movement emits `Transfer`; a settlement rust credit to the treasury also emits `Transfer` under C-01; every stored allowance change emits `Approval`; continuous decay emits nothing; an escrow payout emits `RustEscrowPaid` and no `Transfer`; reads and denied calls emit nothing.
10. **Treasury rule.** The treasury is not settled, its outgoing remainder moves under TOKEN-018, and it is not exempt from allowance decay. The token has no treasury-specific allowance denial; C-06 denies treasury grants by exposing no `approve` path.
11. **Visible-delta rule.** The `Transfer` value is the principal `A`; measured from post-settlement visible balances, the sender's visible decrease is exactly `A` and the recipient's visible increase is `A` or `A + 1`; the extra unit comes from the moved rust remainder.
12. **Trusted-forwarder actor.** A forwarded `transfer` or `approve` acts on the appended member only when the caller is the immutable trusted forwarder; every other caller acts as itself. See TOKEN-091 through TOKEN-095.
13. **Direct-call compatibility.** Direct calls, `transferFrom`, allowance decay, rust settlement, event shapes, and error precedence are unchanged by the trusted forwarder. See TOKEN-098 through TOKEN-102.

## Deterministic examples

Base units are abbreviated as `bu`; rust units as `ru`. `1 bu = 10^18 ru`; one whole token is `10^18 bu`.

### Example 1: plain transfer at 0%

Inputs:

- Rust rate: `0`.
- A balance: 100 tokens (`100 * 10^18 bu`, no rust remainder).
- B balance: 10 tokens (`10 * 10^18 bu`, no rust remainder).
- A transfers `25 * 10^18 bu` to B.

Result:

- A balance: 75 tokens.
- B balance: 35 tokens.
- No settlement events.
- `Transfer(A, B, 25 * 10^18)` is emitted.
- No allowance or `Approval` change.

### Example 2: self-transfer

Inputs:

- Rust rate: `0`.
- A balance: 100 tokens.
- A transfers `30 * 10^18 bu` to A.

Result:

- A balance: 100 tokens.
- One `Transfer(A, A, 30 * 10^18)` is emitted.
- No `Approval` is emitted.
- A self-transfer of zero follows both the self and zero rules: A settles once and one `Transfer(A, A, 0)` is emitted; no `Approval` is emitted.

### Example 3: zero transfer

Inputs:

- Rust rate: `0`.
- A balance: 100 tokens.
- B balance: 10 tokens, non-zero.
- A transfers `0 bu` to B.

Result:

- Balances are unchanged.
- `Transfer(A, B, 0)` is emitted.
- No `Approval` is emitted.

### Example 4: allowance decay and delegated spend

Inputs:

- Rust rate: `10%` (`10^17`).
- A balance: 100 tokens at `t0`.
- At `t0`, A approves B for `100 * 10^18 bu`.
- At `t1`, one year after `t0`, B transfers `40 * 10^18 bu` from A to C.

Result at `t1` before the spend:

- Decayed allowance: `floor(100 * 10^18 × exp(-0.1)) = 90483741803595957316 bu`.

Result after the spend:

- New allowance: `90483741803595957316 - 40000000000000000000 = 50483741803595957316 bu`.
- New checkpoint: `t1`.
- `Transfer(A, C, 40 * 10^18)` is emitted, then `Approval(A, B, 50483741803595957316)`.
- A and C settle under C-01 before the principal moves; the example focuses on the allowance values.

Result at `t2`, one year after `t1`:

- Decayed allowance: `floor(50483741803595957316 × exp(-0.1)) = 45679578586359802940 bu`.

### Example 5: approval replacement and same-value refresh

Inputs:

- At `t0`, A approves B for `100 * 10^18 bu`.
- At `t1`, one year later, A approves B for `50 * 10^18 bu`.
- At `t2`, one year after `t1`, A approves B for `50 * 10^18 bu` again.

Result:

- At `t1`, the allowance is exactly `50 * 10^18 bu`, not the decayed old value; the checkpoint is `t1`; one `Approval(A, B, 50 * 10^18)` is emitted.
- At `t2`, the effective allowance is exactly `50 * 10^18 bu` again, not `floor(50 * 10^18 × exp(-0.1))`; the checkpoint is `t2`; one `Approval(A, B, 50 * 10^18)` is emitted.
- No zero-first call is required.
- If the second approval were omitted, the allowance at `t2` would be `floor(50 * 10^18 × exp(-0.1)) = 45241870901797978658 bu`.

### Example 6: self delegated transfer does not re-base

Inputs:

- Rust rate: `10%`.
- A exact balance at `t0`: `2 * 10^18 ru` (2 base units, zero remainder); visible balance 2 bu.
- At `t0`, A approves B for `2 bu`.
- At `t1`, one year later, the decayed allowance is `1 bu`; A's visible balance is `floor(2 × exp(-0.1)) = 1 bu`.
- B calls `transferFrom(A, A, 1)`.

Result at `t1`:

- The allowance check passes because `1 <= 1`.
- The allowance remains `1 bu` and the checkpoint remains `t0`.
- One `Transfer(A, A, 1 bu)` is emitted.
- No `Approval` is emitted.

Result at `t2`, one year after `t1`:

- The decayed allowance is `floor(2 × exp(-0.2)) = 1 bu`.
- If the checkpoint had been re-based at `t1`, the value would be `floor(1 × exp(-0.1)) = 0 bu`. The observed `1 bu` proves the checkpoint did not move.

### Example 7: delegated spend denied by the allowance

Inputs:

- Rust rate: `10%`.
- A balance: 200 tokens (`200 * 10^18 bu`, no rust remainder).
- At `t0`, A approves B for `100 * 10^18 bu`.
- At `t1`, one year later, B tries to transfer `91 * 10^18 bu` from A to C.

Result:

- A's spendable balance at `t1` is `floor(200 * 10^18 × exp(-0.1)) = 180967483607191914632 bu`, so the balance is sufficient.
- The decayed allowance is `90483741803595957316 bu`, so `91 * 10^18 = 91000000000000000000 bu` exceeds it.
- The call reverts with `InsufficientAllowance`.
- The allowance, checkpoint, balances, supply, and escrow are unchanged; no events are emitted.

### Example 8: settlement events before a zero transfer

Inputs:

- Use the exact state of account A in C-01 Example 1 after one year at 10%: exact balance `904837418035959573164249059446436621 ru`, visible balance `904837418035959573 bu`, escrow before settlement `0`, treasury credit `95162581964040426 bu`, escrow addition `835750940553563379 ru`.
- A transfers `0 bu` to B, a non-exempt account with zero balance and no accrued rust.

Result:

- A settles: `RustSettled(A, ...)` and `Transfer(A, treasury, 95162581964040426)` are emitted; no escrow payout occurs because the escrow stays below one base unit.
- B's settlement is a no-op and emits nothing.
- The principal `Transfer(A, B, 0)` is emitted after the settlement events.
- No `Approval` is emitted.

### Example 9: recipient visible delta of `A + 1`

Inputs:

- Sender post-settlement visible balance: `10.5 * 10^18 bu` (10.5 tokens); sender rust remainder: `5 * 10^17 ru`.
- No time passes between settlement and the transfer.
- Transfer amount: `A = 4 * 10^18 bu` (4 tokens).
- Recipient exact balance before: `10 * 10^36 ru + 9 * 10^17 ru` (visible `10 * 10^18 bu`, remainder `9 * 10^17 ru`).
- Moved remainder: `floor(5 * 10^17 × 4 / 10.5) = 190476190476190476 ru`.

Result:

- Sender visible balance decreases by `4 * 10^18 bu` to `6.5 * 10^18 bu`.
- Recipient exact balance becomes `14 * 10^36 ru + 1090476190476190476 ru` (visible `(14 * 10^18 + 1) bu`), an increase of `(4 * 10^18 + 1) bu` (4 tokens plus one base unit).
- `Transfer(A, B, 4 * 10^18 bu)` reports 4 tokens, not 4 tokens plus one base unit.
- The extra base unit comes from the recipient's remainder crossing one base unit.

### Example 10: zero delegated transfer with no allowance

Inputs:

- Rust rate: `10%`.
- A exact state at `t0`: `10^36 ru` (1 token, zero remainder); escrow `0`.
- One year passes; A has not been settled.
- B is non-exempt with zero balance; C has no allowance over A.
- C calls `transferFrom(A, B, 0)`.

Result:

- A settles: `RustSettled(A, ...)` and `Transfer(A, treasury, 95162581964040426)` are emitted; the escrow addition is `835750940553563379 ru`, below one base unit, so no payout.
- B's settlement is a no-op and emits nothing.
- `Transfer(A, B, 0)` is emitted.
- No `Approval` is emitted.
- The zero delegated transfer succeeds with a zero allowance; this is intentional and consistent with permissionless settlement.

### Example 11: escrow payout during a zero transfer

Inputs:

- Escrow before settlement: `8 * 10^17 ru`.
- A's settlement decay: `5 * 10^17 ru`, all fractional; no whole-base-unit treasury credit from A.
- B is non-exempt with zero balance and no accrued rust.
- A transfers `0 bu` to B.

Result:

- Escrow after addition: `13 * 10^17 ru` (`1.3 bu`).
- Payout: `1 bu`; remaining escrow: `3 * 10^17 ru`.
- Events: `RustSettled(A, ...)`, then `RustEscrowPaid(treasury, 1 bu, 3 * 10^17 ru)`, then `Transfer(A, B, 0)`.
- No `Transfer` is emitted for the payout; the escrow is not an account.

### Example 12: piecewise allowance decay

Inputs:

- At `t0`, A approves B for `100 * 10^18 bu`.
- Rate `10%` for `15,768,000` seconds, then `20%` for `15,768,000` seconds.
- No re-base occurs during the decay period.

Result:

- Decayed allowance at the end: `86070797642505780722 bu`, the same factor C-01 Example 2 applies to a 100-token exact balance.
- No `Approval` is emitted by the passage of time.
- At the end, B transfers `40 * 10^18 bu` from A to C. The allowance becomes `46070797642505780722 bu` at the new checkpoint.
- `Transfer(A, C, 40 * 10^18)` is emitted before `Approval(A, B, 46070797642505780722)`.

### Example 13: forwarded transfer

Inputs:

- Rust rate: `0`.
- Trusted forwarder: `X`; member `A`; recipient `B`.
- `A` has `100 * 10^18 bu`; `B` has `0`; `X` has `0`.
- `X` calls `transfer(B, 25 * 10^18 bu)` with the 20-byte address `A` appended.

Result:

- The token resolves the actor as `A`.
- `A` has `75 * 10^18 bu`; `B` has `25 * 10^18 bu`; `X` remains at `0`.
- `Transfer(A, B, 25 * 10^18)` is emitted.
- No allowance is created; no `Approval` is emitted.

### Example 14: forwarded approve

Inputs:

- Rust rate: `0`.
- Trusted forwarder: `X`; member `A`; spender `B`.
- `X` calls `approve(B, 10 * 10^18 bu)` with `A` appended.

Result:

- The token resolves the allowance owner as `A`.
- `allowance(A, B)` is `10 * 10^18 bu`; `allowance(X, B)` remains `0`.
- `Approval(A, B, 10 * 10^18)` is emitted.
- No balance changes.

### Example 15: spoofed appended actor

Inputs:

- Trusted forwarder: `X`; caller `O`, which is not `X`; member `A`.
- `O` has `5 * 10^18 bu`; `A` has `100 * 10^18 bu`.
- `O` calls `transfer(B, 2 * 10^18 bu)` with `A` appended.

Result:

- The token does not honor the appended `A`; it resolves the actor as `O`.
- `O` has `3 * 10^18 bu`; `B` has `2 * 10^18 bu`; `A` remains at `100 * 10^18 bu`.
- `Transfer(O, B, 2 * 10^18)` is emitted.
- No impersonation occurs.

### Example 16: malformed forwarded call

Inputs:

- Trusted forwarder: `X`.
- Case A: `X` calls `transfer(B, 1 * 10^18 bu)` with no appended address.
- Case B: `X` calls `transfer(B, 1 * 10^18 bu)` with the zero address appended.

Result:

- Both cases revert with `InvalidForwardedCall`.
- No balance, allowance, checkpoint, supply, or escrow changes; no events.

## Open decisions

None. C-02 and ADR-0002 were accepted on 2026-12-07; the trusted-forwarder amendment is recorded in ADR-0003 and TOKEN-091–TOKEN-102. The `uint256` ABI boundary is an interface fact, not a token rule, and is not mapped to a contract test.

### Deferred to other specs

- The effect of authorized burns on live allowances: C-03 and C-05.
- The treasury module's denial of allowance grants: C-06.
- The consumer contract, deployment, discovery, allowed targets, nonce registry, and forwarded call construction: [`C-11x-factory-relay-intent-consumer/spec.md`](../C-11x-factory-relay-intent-consumer/spec.md) and C-20.
- Name and symbol values and validation: C-11.
- Storage layout and rate-history representation: implementation choices owned by `SHARED` and the token module. The ERC-20 base-unit amount type is fixed by TOKEN-059.
- Client previews and cached allowance handling: C-14 and C-25.

## Test map

All tests are planned; none exists yet. The test column in the requirements table is the authoritative mapping from each requirement to at least one test.

| Suite | Requirements |
|---|---|
| Unit | TOKEN-035, TOKEN-036, TOKEN-037, TOKEN-038, TOKEN-039, TOKEN-040, TOKEN-042, TOKEN-043, TOKEN-044, TOKEN-048, TOKEN-049, TOKEN-053, TOKEN-054, TOKEN-055, TOKEN-056, TOKEN-057, TOKEN-058, TOKEN-059, TOKEN-060, TOKEN-064, TOKEN-065 |
| Integration | TOKEN-045, TOKEN-046, TOKEN-047, TOKEN-050 |
| Access control | TOKEN-041, TOKEN-051 |
| Event | TOKEN-042, TOKEN-045, TOKEN-048, TOKEN-049, TOKEN-053, TOKEN-056, TOKEN-061, TOKEN-062, TOKEN-063, TOKEN-065 |
| Fuzz and boundary | TOKEN-043, TOKEN-044, TOKEN-046, TOKEN-047, TOKEN-054, TOKEN-055, TOKEN-059, TOKEN-064, TOKEN-065 |
| Invariant | TOKEN-038, TOKEN-052 |
| Golden vector | TOKEN-053, TOKEN-054, TOKEN-056, TOKEN-057, TOKEN-059, TOKEN-062, TOKEN-065 |
| Trusted forwarder | TOKEN-091–TOKEN-102 |

## References

- [Docs constitution](../../constitution.md)
- [Token constitution](../../../contracts/token/constitution.md)
- [Token rust spec](../C-01-token-rust/spec.md)
- [Authorized mint, burn, and supply conservation](../C-03-token-supply/spec.md) (C-03)
- [Treasury custody and proposal-bound spending](../C-06-treasury-custody-and-spending/spec.md) (C-06)
- [Factory community creation](../C-11-factory-community-creation/spec.md) (C-11)
- [Glossary](../../glossary.md)
- [Capability map](../capability-map.md)
- [ADR-0002: Decaying allowances](../../adr/0002-decaying-allowances.md)
- [ADR-0003: Trusted forwarder intent consumer](../../adr/0003-relay-intent-consumer.md)
- [Intent consumer for sponsored submission](../C-11x-factory-relay-intent-consumer/spec.md)
- [Relayer sponsored submission](../C-20-relayer-sponsored-submission/spec.md) (C-20)
- [Clarification log](../../clarification-log.md)
- [Architecture decisions](../../architecture/decisions.md)
- [On-chain architecture](../../architecture/onchain.md)
