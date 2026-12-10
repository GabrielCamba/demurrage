# Factory genesis gas

**Status:** accepted
**Area:** `FACTORY`
**Requirement IDs:** FACTORY-048–FACTORY-092
**Last updated:** 2026-12-08

## Context

C-12 defines the protocol-level genesis gas treasury introduced by Q-018–Q-025 and bounded by Q-034. It is one native-gas pool outside the per-community module set. It bootstraps new communities: during the C-11 atomic creation, the factory requests an allocation to the new community's funding pool. C-11 owns the ceremony, creation order, and the creation-time request; C-07 owns the funding pool and treats the allocation as an ordinary native deposit under FUNDING-007. This spec owns the treasury's custody, deposits, protocol owner, immutable range, allocation economics, events, and reads.

The protocol owner is a bounded parameter role. It may set the genesis gas amount within an immutable inclusive range fixed at deployment. It has no custody, no withdrawal, no redirection, no authority over deployed communities, and no pause, upgrade, or admin role. Ownership transfers in two steps; renunciation fixes the amount. ADR-0001 records the rationale. The concrete minimum, initial, and maximum values and the treasury and factory addresses are deployment artifacts owned by C-33; they are not protocol constants.

Q-023 fixes a single owner; Q-126 makes the initial owner a deployment input, so the deployer is the owner only when the deployment sets that address. This refines the descriptive wording of Q-023 without changing its single-owner decision.

The factory deployment transaction deploys the treasury, passes the factory's own non-zero address as the immutable allocation requester, and supplies `owner`, `minimum`, `initial`, and `maximum`. The treasury stores the requester immutably; there is no post-deployment wiring path. The treasury and factory addresses are deployment outputs recorded by C-33 and discovered from the C-33 manifest (Q-127). C-11's factory surface is unchanged.

The treasury's allocation call to the funding deposit is a cross-contract call. The `shared` constitution's interface, no-policy, single-definition, ABI-stability, and no-hidden-state principles apply; this spec does not prescribe the interface name or folder placement.

C-11 FACTORY-035 owns the creation event order and states that module events are defined by C-12 and are not redefined by C-11. C-12 therefore owns `GenesisAllocation` and does not restate the C-11 order; it fixes only the placement of `GenesisAllocation` after the funding `NativeDeposit` and before `CommunityCreated`.

This spec is accepted and normative as of 2026-12-08. No code, function name, storage layout, or library is prescribed.

## Scope and non-goals

**In scope**

- One protocol-level genesis gas treasury and its native-only custody.
- Permissionless native deposits, zero deposits, and forced native entries.
- The single protocol owner, the immutable inclusive range, amount changes, two-step ownership transfer, and renunciation.
- The genesis allocation: factory-only request during C-11 creation, owner-set amount, `min(amount, balance at the start of the allocation operation)`, zero skip, failure rollback, and no factory custody.
- The boundary between the treasury and C-11, C-07, and C-33.
- Events, reads, errors, invariants, deterministic examples, and the planned test map.

**Non-goals**

- The C-11 ceremony, config, signatures, nonce, deadline, creator, initial members, atomic deployment, registry, and initial mint. C-12 consumes FACTORY-047 only.
- The C-07 funding pool, sponsorship, caps, member limit, period, allowlist, accounting, deposits, and reconciliation. C-12 produces one native deposit under FUNDING-007.
- The community treasury (C-06), rust (C-01), ERC-20 behavior (C-02), supply and burns (C-03), membership (C-04 and C-05), governance (C-08 and C-09), and signed payloads (C-10).
- The concrete `minimum`, `initial`, and `maximum` values, the deployment manifest, and the C-33 artifacts.
- INFRA, SDK, wallet, dashboard, indexer, API, and E2E implementation.
- Folder placement, contract or function names, storage layout, proxies, libraries, and code.
- Production deployment, audit, and key management.
- The content of ADR-0001; this spec links to it and does not duplicate it.

## Actors and permissions

| Actor | Allowed | Denied |
|---|---|---|
| Any address | Deposit native gas through the deposit path, including a plain native transfer; read treasury state | Withdraw; set the amount; nominate, accept, or renounce; request an allocation; change the range or a deployed community |
| Protocol owner | Set the amount within the range; nominate or replace a pending owner; renounce; deposit; read | Withdraw; redirect an allocation; change the range, a deployed community, or contract code; pause; upgrade; make the treasury perform an arbitrary call; request an allocation |
| Pending owner | Accept ownership; deposit; read | Change the amount, nominate another pending owner, or renounce before acceptance |
| Factory | Deploy the treasury with its own non-zero address as requester; request the allocation during a C-11 creation through the allocation operation; read | Choose or override the amount; custody the native gas; request an allocation after creation; exercise an owner action |
| Funding pool | Receive the allocation as an ordinary native deposit; read | Control the treasury; return the allocation; change the amount or owner |
| Genesis gas treasury | Hold native gas; accept plain native transfers as deposits; transfer a bounded allocation; emit the defined events | Custody a community token, rust, or ERC-20; mint, burn, vote, or manage a community |
| Community governance or member | Deposit; read | Exercise an owner action; withdraw; redirect an allocation |
| Deployer | Supply the deployment inputs during deployment; read | Retain a post-deployment privilege unless it is the owner or a pending owner |
| Indexer, API, dashboard | Read events and state | Write protocol state |

The owner and the pending owner are the only addresses with an owner-role action. The factory is the only allocation requester. No membership, governance, or funding role grants an owner-role action.

## State and data

| Item | Meaning |
|---|---|
| Genesis gas treasury | The single protocol-level contract that holds native gas and performs the genesis allocation. It is not a funding pool, a community treasury, or a rust sink. |
| Protocol owner | The single address allowed to set the genesis gas amount within the range, nominate a pending owner, and renounce. It has no custody of pool funds. |
| Pending owner | The address nominated by the current owner that is allowed to accept ownership. It is zero when no nomination is pending. |
| Allocation requester | The factory address supplied during treasury deployment and stored immutably. It is the only caller allowed to request an allocation. C-33 records the factory address. |
| Genesis gas amount | The per-community amount requested from the treasury for a new funding pool. It is in native-coin base units and is set by the owner within the range. |
| Minimum | The immutable inclusive lower bound of the genesis gas amount. It is greater than zero. |
| Maximum | The immutable inclusive upper bound of the genesis gas amount. |
| Initial amount | The genesis gas amount fixed at deployment. It must satisfy `minimum <= initial <= maximum`. |
| Native balance | The treasury's actual native-coin balance, read from chain state. It is the only pool balance and the only source of truth for an allocation. |
| Deposit path | The treasury's native deposit operation. It is executed by a plain native transfer with no calldata or by an explicit deposit operation. A positive value increases the native balance and emits `GenesisGasDeposited`; zero is a no-op. |
| Plain native transfer | A native transfer with no calldata. The treasury must accept it as a deposit through the deposit path. |
| Deposit | A positive native transfer that executes the deposit path and succeeds. It increases the native balance and emits `GenesisGasDeposited`. |
| Zero deposit | A zero-value native transfer that executes the deposit path. It is a no-op and emits no event. |
| Forced entry | A native transfer that bypasses the deposit path, such as a selfdestruct or coinbase payment. It increases the native balance only and emits no event. |
| Allocation operation | The factory's call to the treasury that requests an allocation. The treasury computes and transfers the allocation in that call. |
| Genesis allocation | The transfer of `min(genesis gas amount, native balance at the start of the allocation operation)` from the treasury to a new funding pool during a C-11 creation. |
| Renounced state | The state after renunciation: owner is zero, pending owner is zero, and the genesis gas amount is fixed at its value at renunciation. |
| Creation context | The C-11 atomic creation, in which the factory requests the allocation after funding registration and before the registry entry. |
| Deployment inputs | `owner`, `minimum`, `initial`, and `maximum`, fixed at deployment and recorded by C-33. |
| Discovery | The C-33 deployment manifest, which publishes the treasury and factory addresses. The factory exposes no treasury read or event. |
 
The treasury has no per-community state, no total-allocated counter, no double-allocation guard, no accounted balance, and no reconciliation state. The allocation is protected by C-11 atomic creation and one community per config.

## Requirements

### Pool, asset, and authority

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| FACTORY-048 | For a given protocol deployment, the protocol must have exactly one genesis gas treasury. It must be a contract separate from the per-community module set and from the factory, and it must not be a funding pool, a community treasury, or a rust sink. | One address is the protocol-level genesis gas treasury for the deployment; no community deployment creates a second genesis gas treasury; the factory registry and `CommunityCreated` do not identify it as a community module; the funding pool and community treasury remain distinct contracts. | Planned unit, integration, and invariant test `test_protocol_level_pool` (FACTORY-048). |
| FACTORY-049 | The genesis gas treasury must custody native gas only. It must not custody, account for, spend, or recover the community token, rust, or any ERC-20 token, and it must expose no recovery path for another asset. | A direct community-token or ERC-20 transfer leaves the native balance, owner, pending owner, amount, range, and events unchanged; no treasury operation moves or reports a token or rust balance; no recovery path exists. | Planned unit and access-control test `test_native_only_custody` (FACTORY-049). |
| FACTORY-050 | The genesis gas treasury must have no withdrawal, arbitrary native transfer, pause, upgrade, admin, or emergency path. The only native outflow allowed is a genesis allocation under FACTORY-071 through FACTORY-075. | A surface review finds no withdrawal, arbitrary transfer, pause, upgrade, admin, or emergency path; owner, factory, governance, funding pool, and any other caller cannot move native gas outside an allocation; only a valid allocation reduces the native balance. | Planned unit, access-control, and surface test `test_no_withdrawal_or_admin` (FACTORY-050). |
| FACTORY-051 | The genesis gas treasury must contain no protocol logic. It must not mint, burn, vote, manage membership, calculate rust, change supply, or modify community treasury, governance, or registry state. | No treasury operation changes token supply, rust, membership, votes, community treasury, governance, or registry state; a deposit or allocation changes only native balances and the events defined in this spec. | Planned unit and invariant test `test_no_protocol_logic` (FACTORY-051). |

### Deposits

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| FACTORY-052 | Any address must be allowed to deposit native gas into the genesis gas treasury outside an allocation operation. A deposit must not require membership, allowlist status, governance approval, a fee, or a proposal. | An outsider, an active member, an inactive member, a relayer, a non-allowed relayer, and a contract each deposit successfully outside an allocation operation; no authorization check blocks a deposit; no fee is charged. | Planned integration and access-control test `test_permissionless_deposit` (FACTORY-052). |
| FACTORY-053 | A positive native transfer that executes the deposit path, including a plain native transfer with no calldata, must increase the native balance by the amount and must emit `GenesisGasDeposited` with the depositor, the amount, and the resulting native balance. A plain native transfer with no calldata must execute the deposit path. | A positive plain native transfer with no calldata from an externally owned account or a contract is a deposit and emits the event; a positive explicit deposit operation is a deposit and emits the event; the event fields match the deposit. | Planned unit, integration, event, and golden-vector test `test_deposit_event` (FACTORY-053). |
| FACTORY-054 | A zero-value deposit, including a zero-value plain native transfer or a zero-value explicit deposit operation, must be allowed and must be a no-op: it must not change the native balance, must not emit an event, and must not affect a later deposit or allocation. | A zero-value plain native transfer or explicit deposit operation changes no balance and emits no event; a later positive deposit or allocation is unaffected. | Planned unit and boundary test `test_zero_deposit` (FACTORY-054). |
| FACTORY-055 | A native transfer that bypasses the deposit path, such as a selfdestruct or coinbase payment, must change only the native balance. It must not emit an event, must not be treated as a deposit, and must not create an accounting entry. A plain native transfer does not bypass the deposit path; it follows FACTORY-053 or FACTORY-054. | A forced native entry increases the native balance with no event; a zero-value forced entry changes nothing and emits nothing; a plain native transfer is a deposit, not a forced entry; no deposit event is emitted for a forced entry; a later deposit or allocation uses the resulting native balance; no reconciliation state exists. | Planned unit, boundary, and invariant test `test_forced_entry` (FACTORY-055). |

### Protocol owner, amount, and range

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| FACTORY-056 | The genesis gas treasury must have exactly one protocol owner address. The protocol must not impose a multisig, timelock, or other wrapper on the owner role. | The owner read returns one address; no second owner, mandatory multisig, or mandatory timelock exists; the owner is allowed to be an externally owned account or a contract. | Planned unit and access-control test `test_single_owner` (FACTORY-056). |
| FACTORY-057 | Only the current protocol owner must be allowed to set the genesis gas amount, and the amount must be within the inclusive range `[minimum, maximum]`. | A non-owner is denied with `NotProtocolOwner` before the range check; the owner sets `minimum`, an interior value, and `maximum` successfully; the amount after a successful set equals the requested value. | Planned unit, access-control, boundary, and error test `test_amount_within_range` (FACTORY-057). |
| FACTORY-058 | An amount outside the inclusive range `[minimum, maximum]` must be denied with `GenesisAmountOutOfRange`; the denial must change no state and emit no event. | For the owner, `minimum - 1` and `maximum + 1` are denied; `minimum` and `maximum` are accepted; no amount, owner, balance, or event changes on denial. | Planned unit, boundary, and error test `test_amount_out_of_range` (FACTORY-058). |
| FACTORY-059 | A change of the genesis gas amount must emit `GenesisGasAmountChanged` with the previous and new amounts and must apply prospectively at execution. No timelock must delay a change. While the owner is non-zero and the amount is mutable, a set to the current amount must be a no-op with no event. | While mutable, a change from `A` to `B` emits one event with `A` and `B`; the new amount is in force immediately; a same-value set is a no-op with no event; after renunciation, FACTORY-065 applies and a same-value set is denied. | Planned unit, boundary, event, and golden-vector test `test_amount_change_event` (FACTORY-059). |
| FACTORY-060 | The minimum and maximum must be immutable after deployment. No owner, factory, governance, or other path must change either bound. | The deployed minimum and maximum never change; a surface review finds no path that changes either bound; an owner amount change does not alter either bound. | Planned unit, boundary, and invariant test `test_immutable_range` (FACTORY-060). |
| FACTORY-061 | Deployment must require `0 < minimum <= initial <= maximum`. A deployment that violates this condition must revert with `InvalidGenesisGasRange` and must not produce a usable genesis gas treasury. | `minimum = 0`, `initial < minimum`, `initial > maximum`, and `minimum > maximum` each revert; a valid range deploys; the initial amount read equals `initial`; no usable treasury exists after a reverted deployment. | Planned unit, integration, boundary, and error test `test_deployment_range` (FACTORY-061). |
| FACTORY-062 | The initial protocol owner must be a non-zero deployment input. It must not be required to be the deployer or the factory. | A non-zero owner distinct from the deployer and the factory is accepted; a zero owner reverts with `InvalidProtocolOwner`; the owner read equals the deployment input. | Planned unit, integration, access-control, boundary, and error test `test_initial_owner` (FACTORY-062). |
| FACTORY-063 | The protocol owner must not withdraw native gas, redirect an allocation, change a deployed community, change the range, pause, upgrade, or make the treasury perform an arbitrary call. The owner must have no custody of pool funds. | Every listed owner attempt is denied; no owner path moves native gas outside an allocation; no owner path changes a community, the range, or contract code; the owner's native balance is unaffected by pool funds. | Planned access-control test `test_owner_powers` (FACTORY-063). |
| FACTORY-064 | The genesis gas amount in force at the start of the allocation operation must be the amount used for that allocation. A change must not be retroactive and must not affect an existing community or a prior allocation. The amount is not snapshotted in the C-11 ceremony; a snapshot requires a C-11 change and explicit approval. | An allocation after a change uses the new amount; an allocation before the change uses the old amount; a later change does not alter a prior allocation or an existing funding pool; the C-11 `CommunityConfig` has no genesis amount field. | Planned unit and integration test `test_amount_in_force` (FACTORY-064). |

### Ownership transfer and renunciation

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| FACTORY-065 | Renunciation must fix the genesis gas amount at its current value and make it immutable. After renunciation, any amount change by any caller, including a set to the current value, must be denied with `GenesisAmountImmutable` before the caller and range checks. | Before renunciation the amount is `A`; after renunciation the amount reads `A`; any caller, including the former owner, is denied with `GenesisAmountImmutable` for any amount change, including a same-value set; no state or event changes on the denial. | Planned unit, integration, invariant, and error test `test_renounce_fixes_amount` (FACTORY-065). |
| FACTORY-066 | The current protocol owner must be allowed to nominate a pending owner and to replace an existing pending owner. Each nomination or replacement that changes the pending owner must emit `GenesisGasOwnerNominated` with the previous and new pending owners. A nomination of the current pending owner must be a no-op with no event. | The owner nominates `P1`; the pending owner reads `P1`; the owner replaces `P1` with `P2`; the pending owner reads `P2`; each changing operation emits one event with the expected previous and new values; a same-pending nomination is a no-op with no event. | Planned unit, integration, access-control, and event test `test_nominate_pending` (FACTORY-066). |
| FACTORY-067 | The pending owner must be allowed to accept ownership. Acceptance must set the pending owner as the new owner, clear the pending owner, and emit `GenesisGasOwnershipTransferred` with the previous and new owners. | The pending owner accepts; the owner read is the new owner; the pending owner read is zero; the event has the previous and new owners; the previous owner is denied further owner actions. | Planned unit, integration, access-control, and event test `test_accept_pending` (FACTORY-067). |
| FACTORY-068 | A nomination to the zero address or to the current owner must be denied with `InvalidProtocolOwner`. An acceptance by an address other than the pending owner, including when the pending owner is zero, must be denied with `NotPendingProtocolOwner`. A denial must change no state and emit no event. | Zero and self nominations are denied; a non-pending acceptance is denied; an acceptance when the pending owner is zero is denied with `NotPendingProtocolOwner`; owner, pending owner, amount, balance, and events are unchanged. | Planned unit, access-control, boundary, and error test `test_invalid_transfer` (FACTORY-068). |
| FACTORY-069 | The current protocol owner must be allowed to renounce at any time, including while a pending owner exists. Renunciation must clear the pending owner, set the owner to the zero address, and emit `GenesisGasOwnershipRenounced` with the previous owner and the fixed amount. | The owner renounces with a pending owner; the owner reads zero; the pending owner reads zero; the amount is fixed; one event has the previous owner and fixed amount; a subsequent amount change is denied. | Planned unit, integration, access-control, and event test `test_renounce` (FACTORY-069). |
| FACTORY-070 | After renunciation, the owner read must return the zero address, the pending owner must remain zero, the amount must remain readable and immutable, and every owner-only operation must be denied. | After renunciation, owner and pending owner read zero; amount, minimum, maximum, and native balance remain readable; amount change, nomination, and acceptance are denied; reads do not revert. | Planned unit, integration, access-control, and invariant test `test_post_renounce` (FACTORY-070). |

### Genesis allocation

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| FACTORY-071 | The factory must be the only allocation requester, fixed immutably at treasury deployment. The factory deployment transaction must deploy the treasury, supply the factory's own non-zero address as the allocation requester, and supply `owner`, `minimum`, `initial`, and `maximum`. The treasury must store the requester immutably, and a zero requester must be denied at deployment. No post-deployment path may change the requester. The factory must request an allocation only during a C-11 creation, through the allocation operation, and must name the new community's non-zero funding pool. The treasury must accept an allocation call only from the immutable factory address and must not evaluate creation progress; C-11 FACTORY-044 and the factory's fixed creation code enforce the timing. | The treasury is deployed by the factory; the requester equals the factory address; a zero requester reverts with `InvalidAllocationRequester`; the factory has code at the requester address after deployment; the owner, minimum, initial, and maximum equal the deployment inputs; the factory requests during creation and succeeds; a non-factory caller is denied with `UnauthorizedAllocationRequester` before the funding pool check; a zero funding pool is denied with `InvalidFundingPool`; no post-creation factory request path exists under C-11 FACTORY-044; no post-deployment path changes the requester. | Planned unit, integration, access-control, and error test `test_factory_only_requester` (FACTORY-071). |
| FACTORY-072 | The factory must not choose, supply, or impose the allocation amount. The genesis gas treasury must use the owner-set amount in force at the start of the allocation operation. | The factory request carries no amount; the transferred amount is derived from the owner-set amount; changing the owner-set amount changes the next allocation; the factory cannot override the amount. | Planned unit and integration test `test_factory_cannot_choose_amount` (FACTORY-072). |
| FACTORY-073 | The allocation amount must be `min(owner-set amount, native balance at the start of the allocation operation)`. The factory must request the allocation by calling the treasury's allocation operation; the treasury must transfer that amount directly from the genesis gas treasury to the new funding pool in that call, as an ordinary native deposit under FUNDING-007. A positive allocation must emit the funding `NativeDeposit` under FUNDING-033 and `GenesisAllocation` with the funding pool, the transferred amount, and the remaining native balance. A deposit or forced entry that occurs after the allocation operation starts must not change that allocation's amount. | With amount `A` and native balance `B` at the start, the transfer is `min(A, B)`; a deposit or forced entry before the operation is included, one after the operation starts does not change the amount; the funding pool's actual and accounted balances increase by the transfer; `NativeDeposit` is emitted under FUNDING-007; `GenesisAllocation` reports the remaining treasury balance at emission, including any forced entry already applied; the factory holds no native gas; no reentrant deposit is allowed under FACTORY-092. | Planned integration, boundary, event, golden-vector, and invariant test `test_allocation_transfer` (FACTORY-073). |
| FACTORY-074 | If `min(owner-set amount, native balance at the start of the allocation operation)` is zero, the allocation must be a successful skip. No native transfer, no funding `NativeDeposit`, and no `GenesisAllocation` must occur, and the creation must continue. | With a zero native balance at the start, no transfer and no allocation event occur; the funding pool remains at zero; `CommunityCreated` is still emitted; the creation succeeds. | Planned unit, integration, and boundary test `test_zero_allocation` (FACTORY-074). |
| FACTORY-075 | A failure of the allocation transfer or of the funding deposit must revert the whole C-11 creation. A funding deposit denial that raises a C-07 error must propagate that error unchanged; a `ReentrantCallDenied` must propagate unchanged; any other failure of the native transfer, including a recipient that reverts without a C-07 error or rejects native gas, must revert with `AllocationTransferFailed`. The factory must never custody the native gas. A reverted creation must leave no partial allocation, no funding deposit, and no registry entry, and must leave the nonce unused under C-11 and C-10 SHARED-029. | A C-07 funding deposit denial propagates the funding error; a `ReentrantCallDenied` propagates unchanged; a recipient that rejects native gas or reverts without a C-07 error reverts the creation with `AllocationTransferFailed`; no native movement, funding deposit, or registry entry remains; the nonce is unused; the factory's native balance is unchanged. | Planned integration, invariant, and error test `test_allocation_failure` (FACTORY-075). |
| FACTORY-076 | The allocation must not change the community config, token supply, membership, governance, community treasury, or registry. Only native gas moves to the funding pool. | Before and after a positive allocation, the config hash, total supply, member set, governance state, community treasury state, and registry entry are unchanged; only the treasury and funding native balances and the defined events change. | Planned integration and invariant test `test_allocation_no_side_effects` (FACTORY-076). |
| FACTORY-077 | A genesis allocation must be a grant, not a loan. There must be no repayment, fee, vesting, clawback, or return path from the funding pool to the genesis gas treasury. | The funding pool has no path that returns the allocation; the genesis treasury has no claim on the funding pool; no repayment or fee is recorded; the allocation is not reversible. | Planned unit, access-control, and invariant test `test_grant_not_loan` (FACTORY-077). |
| FACTORY-078 | The genesis gas treasury must not maintain per-community state, a total-allocated counter, a double-allocation guard, an accounted balance, or a reconciliation state. The protection against a duplicate allocation must be the C-11 atomic creation and one community per config. | The treasury stores no per-community record, no total-allocated counter, no allocation flag, no accounted balance, and no reconciliation state; a second allocation to the same funding pool is not denied by treasury state; C-11 denies a duplicate community before the allocation; a review of treasury state finds no per-community mapping, no total counter, and no derived accounting balance. | Planned unit and invariant test `test_no_derived_pool_state` (FACTORY-078). |

### Observability and boundaries

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| FACTORY-079 | The genesis gas treasury must emit the events in the [Events](#events) table. The events must allow an indexer to reconstruct deposits, allocations, changes of amount, changes of ownership, and the remaining native balance. | Replaying `GenesisGasDeposited`, `GenesisAllocation`, `GenesisGasAmountChanged`, `GenesisGasOwnerNominated`, `GenesisGasOwnershipTransferred`, and `GenesisGasOwnershipRenounced` reconstructs the event history and the remaining balance when combined with the on-chain balance; each event has the defined data. | Planned unit, event, and golden-vector test `test_events` (FACTORY-079). |
| FACTORY-080 | A denial, a zero-value deposit, a zero allocation, a same-value amount set, a same-pending nomination, a read, and a forced entry must emit no event. Events must contain no free text or arbitrary metadata. | Each listed path emits no event; every event contains only addresses and native amounts; no string, bytes, or arbitrary metadata field appears in an event. | Planned unit and event test `test_no_event_on_denial` (FACTORY-080). |
| FACTORY-081 | Any address must be allowed to read the protocol owner, the pending owner, the genesis gas amount, the minimum, the maximum, and the native balance. A read must not require membership, governance, or ownership, must not change state, and must emit no event. | An outsider, a non-owner, the zero address as caller, and a contract read every value; each read matches chain state; no state or event changes. | Planned unit and access-control test `test_reads` (FACTORY-081). |
| FACTORY-082 | The genesis gas treasury must not expose a total-allocated read or any per-community read. The permissionless reads must be limited to the values in FACTORY-081. | No total-allocated value and no per-community allocation record are readable; the only reads are owner, pending owner, amount, minimum, maximum, and native balance. | Planned unit test `test_no_total_allocated_read` (FACTORY-082). |
| FACTORY-083 | The factory must not expose a new read or event for the genesis gas treasury. The treasury and factory addresses must be published by the C-33 deployment manifest. C-11 FACTORY-035 and FACTORY-044 must remain unchanged. | The factory surface has only the C-11 registry and factory salt reads after creation; `CommunityCreated` is the only factory event; the treasury and factory addresses are present in the C-33 manifest; no factory read or event returns the treasury address. | Planned integration, access-control, and invariant test `test_no_factory_surface` (FACTORY-083). |
| FACTORY-084 | The deployment inputs `owner`, `minimum`, `initial`, and `maximum` must be recorded in the C-33 deployment manifest. They must not be protocol constants, and C-12 must not define the manifest schema. | The manifest records the four inputs for the chain and release; a different deployment is allowed to use different values; C-12 defines no protocol-constant minimum, initial, or maximum, and the deterministic examples are test inputs; the C-33 schema owns the field names. | Planned unit and integration test `test_deployment_inputs` (FACTORY-084). |

### Safety, events, and errors

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| FACTORY-085 | Every denial in this spec must be atomic. A failed deposit, a denied deposit, a denied allocation, amount change, nomination, acceptance, or renunciation must change no native balance, owner, pending owner, amount, range, or event. | Each denial or failed deposit leaves all state and events unchanged; a later valid operation succeeds; no partial transfer or deposit remains. | Planned integration, invariant, and error test `test_atomic_denial` (FACTORY-085). |
| FACTORY-086 | An error raised by C-07 or C-11 must be propagated unchanged. A C-07 funding error or a `ReentrantCallDenied` must not be replaced by `AllocationTransferFailed`; `AllocationTransferFailed` applies only to a native transfer failure that is neither. The genesis gas treasury must not wrap, rename, or replace a funding deposit error, a reentrant denial, or a C-11 creation error. | A C-07 funding deposit denial propagates the funding error; a `ReentrantCallDenied` propagates unchanged; any other native transfer failure is `AllocationTransferFailed`; a C-11 creation error propagates unchanged; no C-12 wrapper error replaces the module error; the whole creation reverts. | Planned integration, invariant, and error test `test_error_propagation` (FACTORY-086). |
| FACTORY-087 | Native amounts in the genesis gas treasury must use the chain's native-coin base unit and the EVM 256-bit unsigned domain. The actual native balance is an EVM `uint256` value, so the domain is closed. The amount, minimum, maximum, balance, deposit, and allocation must not wrap, truncate, or use a narrower token domain. | Fuzzed values at the domain boundaries never wrap or truncate; an out-of-domain input is rejected at the ABI boundary; a value above the `uint256` domain is not representable and is not a valid input; a deposit that would exceed the EVM native-balance domain is not representable and reverts without C-12 state change; arithmetic that exceeds the domain reverts without state change; every value is in native-coin base units. | Planned unit, boundary, and fuzz test `test_numeric_domain` (FACTORY-087). |
| FACTORY-088 | The genesis gas treasury must emit `GenesisAllocation` during a positive allocation, after the funding `NativeDeposit` and before the C-11 `CommunityCreated`. C-11 FACTORY-035 owns the creation event order and delegates module events to C-12; this spec must not restate that order. A zero allocation must emit no `GenesisAllocation`, and `CommunityCreated` must remain the last event under C-11. | A positive allocation emits `GenesisAllocation` after the funding `NativeDeposit` and before `CommunityCreated`; a zero allocation emits no `GenesisAllocation`; the C-11 order is unchanged; no C-12 factory event is emitted. | Planned integration, event, golden-vector, and invariant test `test_event_order` (FACTORY-088). |
| FACTORY-089 | A change of the genesis gas amount or of the protocol owner must not affect a deployed community, an existing funding pool, a prior allocation, or the C-11 registry. The change must apply only to allocations executed after it. | After an amount or ownership change, existing communities and funding balances are unchanged; a prior allocation is unchanged; the next allocation uses the new amount; the registry is unchanged. | Planned integration and invariant test `test_no_retroactive_effect` (FACTORY-089). |
| FACTORY-090 | The genesis gas treasury must have no proxy upgrade, migration function, or migration admin. A new version must be a separate deployment and must require a migration spec and an ADR. | A surface review finds no upgrade, migration, or migration admin path; a new version requires a separate deployment; no accepted operation changes the treasury code. | Planned unit and surface test `test_no_migration` (FACTORY-090). |
| FACTORY-091 | The genesis gas treasury must have no state-changing external entry point other than the deposit path, the owner amount change, the owner nomination, the pending-owner acceptance, the owner renunciation, and the factory allocation operation. A plain native transfer with no calldata is the deposit path; a native transfer with calldata that does not execute the deposit path must revert and change no state. A forced native entry under FACTORY-055 is not an entry point. Arbitrary calldata and arbitrary calls must be denied. | A surface review finds only the defined state-changing entry points; a plain native transfer is a deposit; a native transfer with calldata to a non-deposit path reverts and changes no state; an arbitrary call or calldata is denied; no hidden admin or additional entry point exists. | Planned unit, access-control, and surface test `test_no_other_entry_point` (FACTORY-091). |
| FACTORY-092 | While an allocation operation is in progress, a reentrant state-changing call to the genesis gas treasury must be denied with `ReentrantCallDenied`. This denial takes precedence over the deposit path for a positive reentrant transfer: a positive plain native transfer or positive explicit deposit that re-enters during the allocation is denied and does not execute FACTORY-053. A zero-value reentrant deposit remains a no-op under FACTORY-054. A reentrant read must be allowed and must observe the allocation's already-applied effects. The outer allocation must remain atomic; a reentrant denial must not leave partial state. | A funding pool that calls back into the treasury during the native transfer receives `ReentrantCallDenied` for a deposit, amount change, nomination, acceptance, renunciation, or another allocation; a positive reentrant plain native transfer is denied even though it would otherwise be a deposit under FACTORY-053; a zero-value reentrant deposit is a no-op under FACTORY-054; a reentrant read reports the post-transfer native balance and current owner and amount; the outer allocation completes with exactly one native transfer; no partial state remains. | Planned unit, integration, access-control, invariant, and error test `test_reentrancy` (FACTORY-092). |

## Errors and events

### Deployment validation classification

Deployment validation is ordered. The first failing condition determines the revert.

| Condition | Error |
|---|---|
| `0 < minimum <= initial <= maximum` is false. | `InvalidGenesisGasRange` |
| The initial owner is zero. | `InvalidProtocolOwner` |
| The allocation requester is zero. | `InvalidAllocationRequester` |

### Amount-change classification

This table is the single classification for an amount-change attempt. The requirements own the rules; the table resolves overlapping conditions.

| Condition | Outcome |
|---|---|
| The owner is zero because of renunciation. | `GenesisAmountImmutable`; no state change and no event. |
| The caller is not the current owner. | `NotProtocolOwner`; no state change and no event. |
| The caller is the owner and the new amount equals the current amount. | No-op; no state change and no event. |
| The caller is the owner and the new amount is outside `[minimum, maximum]`. | `GenesisAmountOutOfRange`; no state change and no event. |
| The caller is the owner, the new amount is in range, and it differs from the current amount. | The amount changes and `GenesisGasAmountChanged` is emitted. |

This classification is exhaustive. The renunciation row takes precedence over the caller and value rows; the non-owner row takes precedence over the same-value and range rows.

### Errors

| Error | Raised when | State after denial |
|---|---|---|
| `InvalidGenesisGasRange` | Deployment inputs violate `0 < minimum <= initial <= maximum`. | The deployment reverts; no usable genesis gas treasury exists. |
| `InvalidProtocolOwner` | The initial owner is zero, or the current owner nominates the zero address or the current owner. | No owner, pending owner, amount, balance, or event changes. |
| `NotProtocolOwner` | A caller other than the current owner attempts an amount change, nomination, or renunciation. | No owner, pending owner, amount, balance, or event changes. |
| `NotPendingProtocolOwner` | An address other than the pending owner, including when the pending owner is zero, attempts to accept ownership. | No owner, pending owner, amount, balance, or event changes. |
| `GenesisAmountOutOfRange` | The owner sets an amount below `minimum` or above `maximum`. | No amount, owner, pending owner, balance, or event changes. |
| `GenesisAmountImmutable` | Any caller attempts an amount change after renunciation, including a same-value set. | No amount, owner, pending owner, balance, or event changes. |
| `UnauthorizedAllocationRequester` | An address other than the factory requests an allocation. | No native transfer, owner, amount, funding deposit, or event changes. |
| `InvalidAllocationRequester` | The treasury deployment receives the zero address as the allocation requester. | The deployment reverts; no usable genesis gas treasury exists. |
| `InvalidFundingPool` | The factory names the zero address as the funding pool. | No native transfer, owner, amount, funding deposit, or event changes. |
| `AllocationTransferFailed` | The native transfer to the funding pool fails for a reason other than a C-07 funding error or a `ReentrantCallDenied`, including a recipient that rejects native gas or reverts without a C-07 error. | The whole C-11 creation reverts; no native movement, funding deposit, registry entry, or event remains. |
| `ReentrantCallDenied` | A state-changing call re-enters the genesis gas treasury during an allocation operation. | The reentrant call changes nothing and emits nothing; the outer allocation remains atomic. |

The amount-change classification is exhaustive. A non-factory allocation request is `UnauthorizedAllocationRequester` before the funding pool check. A zero requester is denied at deployment with `InvalidAllocationRequester`. A funding deposit denial propagates under FACTORY-086; a `ReentrantCallDenied` propagates unchanged; a native transfer failure that is neither is `AllocationTransferFailed`. A reentrant state-changing call is `ReentrantCallDenied`.

### Events

| Event | Emitted when | Data |
|---|---|---|
| `GenesisGasDeposited` | A positive native deposit executes the deposit path and succeeds. | Depositor, amount, and resulting native balance, in native-coin base units. |
| `GenesisAllocation` | A positive genesis allocation transfers native gas to a funding pool. | Funding pool, transferred amount, and remaining native balance, in native-coin base units. |
| `GenesisGasAmountChanged` | The genesis gas amount changes to a different value. | Previous amount and new amount, in native-coin base units. |
| `GenesisGasOwnerNominated` | The owner changes the pending owner by nomination or replacement. A same-pending nomination emits no event. | Previous pending owner and new pending owner. |
| `GenesisGasOwnershipTransferred` | The pending owner accepts ownership. | Previous owner and new owner. |
| `GenesisGasOwnershipRenounced` | The owner renounces. | Previous owner and the fixed genesis gas amount. |

A zero-value deposit, a zero allocation, a same-value amount set, a same-pending nomination, a denial including a reentrant denial, a read, and a forced entry emit no event. The events contain public addresses and native amounts only; no free text or arbitrary metadata is emitted.

`GenesisAllocation` is the C-12 treasury event emitted after the funding `NativeDeposit` and before the C-11 `CommunityCreated`, which remains the last event of the creation. C-11 FACTORY-035 owns the creation event order and states that module events are defined by C-12 and are not redefined by C-11. C-11's list is therefore not exhaustive of C-12 module events; this spec does not restate the C-11 order. C-11 FACTORY-047 specifies the funding `NativeDeposit` for a positive allocation; it does not enumerate C-12 treasury events. `GenesisAllocation` is additional and does not replace or alter the funding `NativeDeposit`.

## Invariants

1. **Single pool and asset isolation.** One protocol-level genesis gas treasury holds native gas only; it is not a funding pool, a community treasury, or a rust sink. See FACTORY-048, FACTORY-049, and FACTORY-051.
2. **Single outflow.** The only native outflow is a genesis allocation; no withdrawal, arbitrary transfer, pause, upgrade, admin, or emergency path exists. See FACTORY-050.
3. **Permissionless deposits.** Any address deposits native gas; no membership, allowlist, governance, fee, or proposal gates a deposit. See FACTORY-052.
4. **Deposit observability.** Every positive deposit through the deposit path, including a plain native transfer, emits `GenesisGasDeposited`; a zero deposit and a forced entry emit nothing. See FACTORY-053, FACTORY-054, and FACTORY-055.
5. **Single owner.** One owner address controls the amount; the protocol imposes no multisig or timelock. See FACTORY-056.
6. **Bounded amount.** Every accepted amount is within the inclusive immutable range `[minimum, maximum]`. See FACTORY-057, FACTORY-058, and FACTORY-060.
7. **Immutable range.** The minimum and maximum never change after deployment. See FACTORY-060.
8. **Two-step ownership.** A transfer requires a nomination and an acceptance; the pending owner can be replaced; zero and self transfers are denied; acceptance when the pending owner is zero is denied. See FACTORY-066, FACTORY-067, and FACTORY-068.
9. **Renunciation finality.** Renunciation clears the pending owner, sets the owner to zero, and fixes the amount; no later amount change is allowed. See FACTORY-065, FACTORY-069, and FACTORY-070.
10. **Prospective control.** The amount in force at an allocation applies; no change is retroactive. See FACTORY-064 and FACTORY-089.
11. **Factory-only request.** The treasury deployment transaction deploys the treasury with the factory's own non-zero address as the immutable requester; only that factory requests an allocation, only during a C-11 creation, and only for a non-zero new funding pool. See FACTORY-071.
12. **Owner-set amount.** The factory cannot choose or override the amount; the treasury uses the owner-set amount. See FACTORY-072.
13. **Bounded allocation.** The transfer is `min(amount, native balance at the start of the allocation operation)`; a deposit or forced entry after the operation starts does not change the amount; a zero result is a successful skip. See FACTORY-073 and FACTORY-074.
14. **No factory custody.** The native gas moves directly from the treasury to the funding pool; the factory never holds it. See FACTORY-073 and FACTORY-075.
15. **Atomicity.** An allocation failure reverts the whole C-11 creation with no partial state and no consumed nonce; every denial in this spec changes no state and emits no event. See FACTORY-075 and FACTORY-085.
16. **No community side effects.** The allocation changes no config, supply, membership, governance, community treasury, or registry state. See FACTORY-076.
17. **Grant, not loan.** No repayment, fee, vesting, clawback, or return path exists. See FACTORY-077.
18. **No derived pool state.** The treasury has no per-community record, total-allocated counter, double-allocation guard, accounted balance, or reconciliation state. See FACTORY-078.
19. **Event reconstruction.** The events plus the on-chain balance reconstruct deposits, allocations, amount changes, ownership changes, and the remaining balance. See FACTORY-079 and FACTORY-080.
20. **Read-only observability.** Permissionless reads expose only owner, pending owner, amount, minimum, maximum, and native balance; no total-allocated or per-community read exists. The allocation requester is a deployment input recorded in C-33, not an additional treasury read. See FACTORY-081 and FACTORY-082.
21. **C-11 boundary.** No new factory read or event is added; the treasury and factory addresses are discovered from C-33. See FACTORY-083.
22. **Numeric domain.** Native amounts use native-coin base units and the 256-bit unsigned domain without wrap or truncation; the actual native balance is an EVM `uint256` and the domain is closed. See FACTORY-087.
23. **Reentrancy safety.** A reentrant state-changing call during an allocation is denied with `ReentrantCallDenied`; a reentrant read observes applied effects; no partial allocation survives. See FACTORY-092.

## Deterministic examples

Native amounts are in wei. `O` is the protocol owner, `P1` and `P2` are candidate owners, `D` is a depositor, `T` is the genesis gas treasury, `F` and `F2` are funding pools, and `Z` is the zero address. The deployment inputs are `minimum = 100`, `initial = 500`, and `maximum = 1000` unless an example states otherwise. These values are test inputs, not protocol constants.

### Example 1: deployment and reads

Inputs: `T` is deployed with owner `O`, `minimum = 100`, `initial = 500`, `maximum = 1000`, and native balance `0`. An outsider `X` reads every value.

Expected result: owner `O`, pending owner `Z`, amount `500`, minimum `100`, maximum `1000`, native balance `0`; no event is emitted; no community is created. A deployment with `minimum = 0`, `initial = 99`, `initial = 1001`, or `minimum > maximum` reverts with `InvalidGenesisGasRange` and produces no usable `T`; a zero owner reverts with `InvalidProtocolOwner`; a zero allocation requester reverts with `InvalidAllocationRequester`.

### Example 2: deposits, zero deposit, and forced entry

Inputs: `T` has native balance `0`; `D` makes a plain native transfer with no calldata of `2000` to `T`; `D` makes a zero-value plain native transfer with no calldata; a forced entry of `300` bypasses the deposit path.

Expected result: the first deposit sets the native balance to `2000` and emits `GenesisGasDeposited(D, 2000, 2000)`; the zero deposit changes nothing and emits nothing; the forced entry sets the native balance to `2300` and emits nothing.

### Example 3: amount changes and denials

Inputs: `T` has amount `500` and owner `O`; `O` sets `800`; `O` sets `800` again; `O` sets `1200`; `D` sets `900`.

Expected result: the first set succeeds and emits `GenesisGasAmountChanged(500, 800)`; the same-value set is a no-op with no event; `1200` is denied with `GenesisAmountOutOfRange`; `D` is denied with `NotProtocolOwner`; the amount remains `800`, and only one event is emitted.

### Example 4: two-step ownership transfer

Inputs: `T` has owner `O` and pending owner `Z`; `O` nominates `P1`; `O` replaces `P1` with `P2`; `P1` accepts; `P2` accepts; `P2` nominates `Z`; `P2` nominates `P2`.

Expected result: the nomination of `P1` emits `GenesisGasOwnerNominated(Z, P1)`; the replacement emits `GenesisGasOwnerNominated(P1, P2)`; `P1` is denied with `NotPendingProtocolOwner`; `P2` accepts, becomes owner, clears the pending owner, and emits `GenesisGasOwnershipTransferred(O, P2)`; the zero and self nominations are denied with `InvalidProtocolOwner`; `O` is no longer owner.

### Example 5: renunciation

Inputs: `T` has owner `O`, pending owner `P1`, and amount `800`; `O` renounces; `O` sets `900`; `P1` accepts; `D` sets `700`.

Expected result: renunciation emits `GenesisGasOwnershipRenounced(O, 800)`, sets owner to `Z`, clears the pending owner, and fixes the amount at `800`; `O` is denied with `GenesisAmountImmutable`; `P1` is denied with `NotPendingProtocolOwner`; `D` is denied with `GenesisAmountImmutable`; the amount, minimum, maximum, and native balance remain readable.

### Example 6: positive allocation

Inputs: `T` has native balance `1000` and amount `500`; `F` has native balance `0`; the factory requests the allocation during a C-11 creation.

Expected result: `T` transfers `500` to `F`; `T` has native balance `500`; `F` has actual and accounted balance `500`; the funding module emits `NativeDeposit(T, 500, 500)` under FUNDING-007; `T` emits `GenesisAllocation(F, 500, 500)`; the community config, token supply, membership, governance, community treasury, and registry entry are unchanged; the factory holds no native gas.

### Example 7: allocation capped by the native balance

Inputs: `T` has native balance `300` and amount `500`; `F` has native balance `0`; the factory requests the allocation during a C-11 creation.

Expected result: `T` transfers `300` to `F`; `T` has native balance `0`; `F` has actual and accounted balance `300`; the funding module emits `NativeDeposit(T, 300, 300)`; `T` emits `GenesisAllocation(F, 300, 0)`; the creation succeeds.

### Example 8: zero allocation skip

Inputs: `T` has native balance `0` and amount `500`; `F` has native balance `0`; the factory requests the allocation during a C-11 creation.

Expected result: no native transfer occurs; no `NativeDeposit` and no `GenesisAllocation` are emitted; `F` remains at `0`; the creation succeeds and `CommunityCreated` is the last event.

### Example 9: allocation failure and rollback

Inputs: `T` has native balance `1000` and amount `500`; `F` cannot receive native gas and rejects the transfer; the factory requests the allocation during a C-11 creation.

Expected result: the native transfer fails and the whole creation reverts with `AllocationTransferFailed`; `T` keeps native balance `1000`; no funding deposit, no registry entry, and no event survives; the nonce is unused under C-11 and C-10 SHARED-029. If `F` can receive native gas but its deposit path denies with a funding error, that error propagates unchanged under FACTORY-086.

### Example 10: event order

Inputs: a valid C-11 creation with a positive allocation, `T` native balance `1000`, amount `500`, and funding pool `F`.

Expected result: the C-11 events keep their C-11 order; the funding `NativeDeposit(T, 500, 500)`, `GenesisAllocation(F, 500, 500)`, and `CommunityCreated` are emitted in that relative order; `CommunityCreated` is last; no C-12 factory event is emitted.

### Example 11: amount and ownership changes are not retroactive

Inputs: `T` has native balance `2000` and amount `500`; community `C` is created with funding pool `F`; `O` changes the amount to `800`; `O` transfers ownership to `P2`; a second community is created with funding pool `F2`.

Expected result: the first allocation transfers `500` to `F`, leaving `T` at `1500`; `C`, `F`, and the C-11 registry entry are unchanged; the prior allocation of `500` is unchanged; the second allocation uses the new amount `800`, transfers `800` to `F2`, and leaves `T` at `700`; the change applies only to allocations executed after it.

### Example 12: reentrant call during allocation

Inputs: `T` has native balance `1000` and amount `500`; funding pool `F` receives `500` and, during its deposit path, calls back into `T` with a deposit of `100` and a read; `F` catches the reentrant denial.

Expected result: the reentrant deposit is denied with `ReentrantCallDenied`; the reentrant read returns `T`'s post-transfer native balance `500` and the current owner and amount; the outer allocation completes with exactly one transfer of `500`; `F` has native balance `500`; `T` has native balance `500`; `NativeDeposit(T, 500, 500)` and `GenesisAllocation(F, 500, 500)` are emitted; no deposit event for the denied `100` is emitted; no partial state remains. If `F` does not catch the denial, the outer allocation reverts with `ReentrantCallDenied` and the whole C-11 creation reverts.

## Open decisions

Accepted jointly with ADR-0001 on 2026-12-08. Q-124–Q-127 close the factory deployment and wiring, the state and events, the owner mechanics, and the discovery boundary. The concrete `minimum`, `initial`, and `maximum` values, the treasury and factory addresses, and the manifest schema are C-33 deployment artifacts; C-12 does not define them. Folder placement, contract and function names, storage layout, libraries, and code are implementation choices and do not change the behavior in this spec. No open item remains in this spec.

## Test map

All tests are planned; none exists yet. The Test column in the requirements table is the authoritative mapping from each requirement to at least one test. The following suites summarize the coverage.

| Suite | Requirements |
|---|---|
| Unit | FACTORY-048, FACTORY-049, FACTORY-050, FACTORY-051, FACTORY-053, FACTORY-054, FACTORY-055, FACTORY-056, FACTORY-057, FACTORY-058, FACTORY-059, FACTORY-060, FACTORY-061, FACTORY-062, FACTORY-064, FACTORY-065, FACTORY-066, FACTORY-067, FACTORY-068, FACTORY-069, FACTORY-070, FACTORY-071, FACTORY-072, FACTORY-074, FACTORY-077, FACTORY-078, FACTORY-079, FACTORY-080, FACTORY-081, FACTORY-082, FACTORY-084, FACTORY-087, FACTORY-090, FACTORY-091, FACTORY-092 |
| Integration | FACTORY-048, FACTORY-052, FACTORY-053, FACTORY-061, FACTORY-062, FACTORY-064, FACTORY-065, FACTORY-066, FACTORY-067, FACTORY-069, FACTORY-070, FACTORY-071, FACTORY-072, FACTORY-073, FACTORY-074, FACTORY-075, FACTORY-076, FACTORY-083, FACTORY-084, FACTORY-085, FACTORY-086, FACTORY-088, FACTORY-089, FACTORY-092 |
| Access control | FACTORY-049, FACTORY-050, FACTORY-052, FACTORY-056, FACTORY-057, FACTORY-062, FACTORY-063, FACTORY-066, FACTORY-067, FACTORY-068, FACTORY-069, FACTORY-070, FACTORY-071, FACTORY-077, FACTORY-081, FACTORY-083, FACTORY-091, FACTORY-092 |
| Boundary and fuzz | FACTORY-054, FACTORY-055, FACTORY-057, FACTORY-058, FACTORY-059, FACTORY-060, FACTORY-061, FACTORY-062, FACTORY-068, FACTORY-073, FACTORY-074, FACTORY-087 |
| Event | FACTORY-053, FACTORY-059, FACTORY-066, FACTORY-067, FACTORY-069, FACTORY-073, FACTORY-079, FACTORY-080, FACTORY-088 |
| Golden vector | FACTORY-053, FACTORY-059, FACTORY-073, FACTORY-079, FACTORY-088 |
| Invariant | FACTORY-048, FACTORY-049, FACTORY-050, FACTORY-051, FACTORY-055, FACTORY-060, FACTORY-065, FACTORY-070, FACTORY-073, FACTORY-075, FACTORY-076, FACTORY-077, FACTORY-078, FACTORY-083, FACTORY-085, FACTORY-086, FACTORY-088, FACTORY-089, FACTORY-092 |
| Error and error propagation | FACTORY-057, FACTORY-058, FACTORY-061, FACTORY-062, FACTORY-065, FACTORY-068, FACTORY-071, FACTORY-075, FACTORY-085, FACTORY-086, FACTORY-092 |

## References

- [Docs constitution](../../constitution.md)
- [Factory constitution](../../../contracts/factory/constitution.md), principles 6, 9, and 11
- [Funding constitution](../../../contracts/funding/constitution.md), principles 6 and 7
- [Shared constitution](../../../contracts/shared/constitution.md), principles 3, 4, 6, 8, and 9
- [Glossary](../../glossary.md), genesis gas treasury, genesis gas amount, protocol owner, native coin, funding pool, community treasury, factory
- [Capability map](../capability-map.md), C-12
- [C-07 funding and sponsorship](../C-07-funding-sponsorship/spec.md), FUNDING-005–FUNDING-009 and FUNDING-033
- [C-10 shared signed payloads](../C-10-shared-signed-payloads/spec.md), SHARED-029
- [C-11 factory community creation](../C-11-factory-community-creation/spec.md), FACTORY-001, FACTORY-023, FACTORY-034, FACTORY-035, FACTORY-041, FACTORY-043, FACTORY-044, and FACTORY-047
- [ADR-0001: Bounded protocol owner for genesis gas](../../adr/0001-protocol-owner.md)
- [Key flows](../../architecture/flows.md), section 9.1
- [On-chain architecture](../../architecture/onchain.md), sections 6.1–6.4 and 6.7
- [Architecture decisions](../../architecture/decisions.md), section 13.2
- [Deployment and runtime](../../architecture/deployment.md), sections 10.2 and 10.4
- [Product overview](../../overview.md)
- [Clarification log](../../clarification-log.md), Q-018–Q-025, Q-034, and Q-124–Q-127
- [Spec convention](../README.md)
