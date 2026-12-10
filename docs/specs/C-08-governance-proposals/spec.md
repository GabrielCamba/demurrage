# Governance proposal lifecycle

**Status:** accepted
**Area:** GOVERNANCE
**Requirement IDs:** GOVERNANCE-001–GOVERNANCE-041, GOVERNANCE-089–GOVERNANCE-100
**Last updated:** 2026-12-08

## Context

Governance is the community's proposal, voting, and execution system. It is deliberately small: it stores proposals, a member snapshot, votes, and execution records, and it calls other modules only to apply the action of a proposal that has passed. It does not hold community funds, does not calculate rust or supply, and does not keep membership records.

This spec defines the lifecycle of a proposal: who may create one, what creation fixes, how votes are cast and counted, when a proposal passes, how execution works, which reads are exposed, and which invariants hold. The action of a proposal is a separate concern: C-09 owns the allowed proposal types, their payloads, their effects, their configuration bounds, and their validation. C-04 and C-05 own membership state and the effects of joining, changing a value, and removal. C-06 owns treasury custody and proposal-bound spending.

The behavior here follows the [governance constitution](../../../contracts/governance/constitution.md): one member one vote, snapshot voting, approval measured against all active members at the snapshot, no separate quorum, bounded creation, and permissionless idempotent execution. It also applies the decisions recorded as Q-105 to Q-109 in the [clarification log](../../clarification-log.md).

The governance module also supports one immutable per-community trusted forwarder for C-20 sponsored submissions. The trusted forwarder is the intent consumer defined by [`C-11x-factory-relay-intent-consumer/spec.md`](../C-11x-factory-relay-intent-consumer/spec.md); it appends the member address to the calldata of creation, vote, and execution. Governance resolves the member as the actor only when the caller is that forwarder. The proposal lifecycle, snapshot, tally, threshold, duration, execution, and action set are unchanged; direct calls are unchanged. ADR-0003 records the decision, and GOVERNANCE-089–GOVERNANCE-100 define the behavior.

A proposal is a typed decision. In v1 there is no free-text, description, or attachment stored on chain; the proposal is its action.

## Scope and non-goals

In scope:

- Creation of a proposal by an active member with exactly one action of an allowed type.
- The member snapshot, member count, approval threshold, required yes count, duration, and end timestamp fixed at creation.
- The per-address proposal limit and creation cooldown over a rolling window.
- Voting with yes, no, and abstain; one final vote per member per proposal; eligibility from the snapshot and active status.
- The tally, the approval condition, and the derived proposal status.
- Permissionless execution after the voting window, at most one successful execution, atomic retry after a revert, and execution-time state.
- The immutable per-community trusted forwarder and actor resolution for creation, vote, and execution.
- Reads, errors, events, invariants, and reconstruction from events.

Non-goals:

- The list of allowed proposal types, action payloads, action effects, and configuration bounds; see C-09 [governance actions and configuration](../C-09-governance-actions/spec.md).
- Membership records, identity, aliases, approved values, rejoin semantics, and the supply effects of joining, changing a value, and removal; see C-04 and C-05.
- Treasury custody, treasury accounting, and the treasury's own record of a spent proposal identifier; see C-06.
- Rust, token, treasury, and funding formulas; see C-01, C-02, C-03, C-06, and C-07.
- Signed intents, QR payloads, proposal SDK builders, wallet flows, dashboard flows, indexer ingestion, and API routes; see C-10, C-15, C-20, C-26, and C-31.
- The consumer contract, its deployment and discovery, its allowed targets, and its nonce registry; see [`C-11x-factory-relay-intent-consumer/spec.md`](../C-11x-factory-relay-intent-consumer/spec.md) and C-20.
- Free-text proposal content, metadata, descriptions, or attachments.
- Code, stack, function names, signatures, and storage layout.

Ownership inside that split: C-08 defines when a governance parameter is read and when it is fixed, how the fixed values bound creation, voting, and execution, and the lifecycle rules. C-09 defines the allowed type set, the action encoding, the payload validation, the validation errors, the effects, and the permitted configuration ranges. C-08 requires the C-09 validation and propagates its error unchanged; it defines no payload error of its own.

## Actors and permissions

| Actor | Allowed | Denied |
|---|---|---|
| Active member | Create a proposal within the proposal limit and cooldown; cast one vote per proposal while voting; execute an approved proposal | Create as an outsider or inactive member; vote twice; vote outside the window; count token balance as voting power; cancel a proposal |
| Member in the snapshot who was removed before the end | Execute an approved proposal; keep a vote already cast in the final tally | Cast a new vote while inactive |
| Member in the snapshot who rejoined before the end | Vote if the address has not already voted; execute an approved proposal | Vote twice; change the snapshot, `N`, or `requiredYes` |
| Address added after the snapshot | Execute an approved proposal; read state | Vote on that proposal |
| Outsider or any other address | Execute an approved proposal; read state | Create a proposal; vote; cancel a proposal |
| Community governance module | Record creation, votes, and execution; call the allowed module interfaces for a passed action | Hold community funds; vote on behalf of a member; apply an action that has not passed; read token balances to weight votes |
| C-04 and C-05 | Supply the active status and apply the membership effects of a passed action | Vote; count votes |
| C-06 | Apply a passed treasury spend under its own checks and record the proposal identifier | Decide passage; count votes |
| C-09 | Define allowed types, payloads, effects, and configuration bounds | Define the lifecycle, the snapshot, or the tally |
| Intent consumer (trusted forwarder) | Call creation, vote, and execution as the member when it is the immutable trusted forwarder and appends the member; be the only address whose appended actor is honored | Call another governance function; change the trusted forwarder; gain membership, vote, proposal, execution, or configuration authority |

## State and data

| Item | Meaning |
|---|---|
| Proposal record | The stored data of one proposal: identifier, creator, action type, action, creation timestamp, end timestamp, fixed snapshot data, fixed threshold data, tally, and execution record. |
| Proposal identifier | The unique key of a proposal. It is never reused within a community and has no reserved or sentinel value. |
| Creator | The active member address that created the proposal. |
| Action | The single typed operation a proposal carries. C-09 defines its encoding and effect. |
| Member snapshot | The set of addresses with active membership at creation. It is the electorate and the source of the denominator. |
| Member count `N` | The size of the member snapshot. It never changes after creation. |
| Approval threshold | The percentage fixed at creation. The default is 50%; C-09 owns the allowed range and its validation. |
| Required yes count | `requiredYes = ceil(thresholdPercent * N / 100)`, fixed at creation. |
| Creation timestamp | The timestamp at which the proposal was created and voting opened. |
| End timestamp | `createdAt + duration`, fixed at creation. |
| Tally | The recorded counts of yes, no, and abstain votes. |
| Vote record | The single choice recorded for a (proposal, voter) pair. It never changes. |
| Execution record | Whether the proposal has been executed successfully. It is set at most once. |
| Creator activity record | The successful creation timestamps of an address, used to evaluate the proposal limit and cooldown. |
| Passage result | `approved` or `rejected`, computed at the end timestamp from the final tally and the fixed `requiredYes`. It never changes after it is determined, including after a successful execution. |
| Proposal status | The reported state of a proposal: `voting`, `approved`, `rejected`, or `executed`. It reports the passage result after the end and reports `executed` after a successful execution. |
| Trusted forwarder | The immutable per-community intent consumer address set at creation; zero means none. It is the only caller whose appended 20-byte actor is honored by creation, vote, and execution. |

A proposal has a passage result and a derived status.

- The passage result is `approved` when the yes count is at least `requiredYes`, otherwise `rejected`. It is computed at `now >= endTimestamp` and never changes.
- The status is `voting` while `now < endTimestamp`; at or after the end it reports the passage result; after a successful execution it reports `executed`.

`rejected` and `executed` are terminal. `approved` remains terminal until execution and never expires. A proposal that has not reached `endTimestamp` is never approved, even when its yes count already meets `requiredYes`. A successful execution does not change the passage result: an executed proposal keeps passage result `approved`.

The snapshot and the vote-eligibility check are separate rules and do not conflict. The snapshot fixes the electorate and the denominator for the life of the proposal; a later join, removal, or value change never alters either, as required by governance constitution principle 3. Eligibility to cast a vote is evaluated at the vote timestamp and requires active membership, as required by membership constitution principle 7. A removal therefore changes neither the snapshot, nor `N`, nor a vote already cast; it only prevents a new vote from that address. A rejoin can restore eligibility for an address already in the snapshot and never adds an address to it.

Governance stores no token balance, allowance, rust, treasury, or funding state. Membership status is read from C-04; it is never copied into governance as a second source of truth.

## Requirements

### Creation

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| GOVERNANCE-001 | Only an active member is allowed to create a proposal. An inactive member, a removed member, an outsider, and any address without active membership at the creation timestamp must be denied with `NotActiveMember`. When the community has no active members, every creation is denied for that reason, and C-08 defines no recovery path and no administrative override. | An active member creates successfully; an inactive member, a removed member, and an outsider are denied; creation in a community with zero active members is denied; no state or event changes on denial. | Planned access-control test `test_creation_requires_active_member` (GOVERNANCE-001). |
| GOVERNANCE-002 | The creator must be an active member at creation and must be included in the member snapshot. A creation whose snapshot would exclude the creator is denied. | The creator appears in the snapshot and in `N`; no successful creation has a creator outside its snapshot. | Planned unit test `test_creator_in_snapshot` (GOVERNANCE-002). |
| GOVERNANCE-003 | A proposal must carry exactly one action whose type is in the allowed set defined by C-09. A type outside that set must be denied with `ProposalTypeDenied`; zero actions or more than one action must be denied with `InvalidActionCount`. Creation must submit the single action to the C-09 payload validation, including malformed calldata and a payload outside the allowed action encoding, and an action that C-09 rejects must be denied with the C-09 error, propagated unchanged. C-08 defines no payload error, does not wrap or normalize the C-09 error, and performs no type-specific effect. C-09 owns the types, encoding, payload validation, effects, and bounds. | Each allowed type with a valid payload creates one proposal; an unlisted type is denied; zero actions and two actions are denied; an allowed type with an invalid payload is denied with the C-09 error and records no proposal; C-08 surfaces no error of its own for a payload. | Planned unit and fuzz test `test_one_allowed_action` (GOVERNANCE-003). |
| GOVERNANCE-004 | Creation must fix the member snapshot as the set of addresses with active membership at the creation timestamp, and `N` must equal the size of that set. A join, rejoin, add, removal, or value change after creation must not add an address to the snapshot and must not reduce `N`. | `N` equals the active member count at creation; a later add is absent from the snapshot; a later removal leaves `N` unchanged; a later rejoin does not duplicate an address in the snapshot. | Planned unit and invariant test `test_snapshot_is_fixed` (GOVERNANCE-004). |
| GOVERNANCE-005 | Creation must fix the approval threshold percentage and the required yes count. `requiredYes` must equal `ceil(thresholdPercent * N / 100)`, which is equivalent to requiring `yes * 100 >= thresholdPercent * N`. A later threshold change must not alter either value for an existing proposal. | `N = 3` with 50% fixes `requiredYes = 2`; `N = 5` with 50% fixes 3; `N = 3` with 1% fixes 1; `N = 3` with 100% fixes 3; a threshold change after creation leaves both values unchanged. | Planned unit and boundary test `test_threshold_fixed_at_creation` (GOVERNANCE-005). |
| GOVERNANCE-006 | Creation must fix the duration, the creation timestamp, and `endTimestamp = createdAt + duration`. A later duration change must not alter `endTimestamp` for an existing proposal and must apply only to proposals created after the change. Every created proposal must have `endTimestamp > createdAt`; C-09 denies a duration outside its permitted range, including zero, with its configuration error, and C-08 propagates that error unchanged and adds no window-specific error. | A proposal keeps its original `endTimestamp` after a duration change; a proposal created after the change uses the new duration; voting closes exactly at the fixed end timestamp; no proposal has an end timestamp at or before its creation timestamp; a zero duration is denied with the C-09 configuration error. | Planned unit test `test_duration_fixed_at_creation` (GOVERNANCE-006). |
| GOVERNANCE-007 | A creation must be denied with `ProposalLimitReached` when the creator's successful creations with a creation timestamp in the half-open window `(now - window, now]` are at least the configured proposal limit. The limit and window in force at the creation timestamp must be used. | With limit 2 and a 7-day window, two creations inside the window allow no third; a creation exactly `window` ago is outside the window; a denied creation does not consume the limit. | Planned unit and boundary test `test_proposal_limit` (GOVERNANCE-007). |
| GOVERNANCE-008 | A creation must be denied with `CooldownActive` when the creator has a previous successful creation and `now - lastCreatedAt < cooldown`. The cooldown evaluated must be the one in force at the creation timestamp; a later cooldown change must apply only to creations made after it. An address with no previous creation satisfies the cooldown, and a cooldown of zero is always satisfied. | A creation before the cooldown elapses is denied; a creation at exactly the cooldown boundary succeeds; a first creation succeeds with a positive cooldown; after a cooldown change, each creation is evaluated with the value in force at its own timestamp. | Planned unit and boundary test `test_creation_cooldown` (GOVERNANCE-008). |
| GOVERNANCE-009 | Every successful creation must count toward the creator's proposal limit and must set the creator's last creation timestamp, regardless of the proposal's later outcome. A denied creation must change neither. Both values must be tracked per address and per community and must not be reset by removal, rejoin, or any other membership change. | A proposal that is later rejected or executed still counts; a denied creation changes no count or timestamp; removal and rejoin leave the count and cooldown intact; a different address has independent values. | Planned unit and invariant test `test_creation_accounting_persists` (GOVERNANCE-009). |
| GOVERNANCE-010 | Each proposal must have an identifier that is unique within the community and is never reused. No identifier value is allowed to be reserved or to carry sentinel meaning. | Two proposals never share an identifier; a rejected or executed identifier is never issued again; no value is rejected or treated specially because of its numeric value. | Planned unit and invariant test `test_unique_proposal_id` (GOVERNANCE-010). |
| GOVERNANCE-011 | A successful creation must record the creator, the action type and action, the member snapshot and `N`, the threshold percentage, `requiredYes`, `createdAt`, `endTimestamp`, the tally, and the execution record. Voting must open at `createdAt`. | The recorded fields match the creation inputs and the snapshot at that timestamp; a vote at `createdAt` is allowed; a proposal with any missing field is not observable. | Planned unit test `test_proposal_record` (GOVERNANCE-011). |
| GOVERNANCE-012 | A successful creation must emit exactly one `ProposalCreated` event carrying the identifier, creator, action type, encoded action, `N`, threshold percentage, `requiredYes`, `createdAt`, and `endTimestamp`. It must emit no vote or execution event. | One event per successful creation with the expected fields; a denied creation emits nothing. | Planned event and golden-vector test `test_creation_event` (GOVERNANCE-012). |
| GOVERNANCE-013 | When more than one creation denial condition holds, the first failing check must determine the error, in this order: caller is not an active member; the action count is not exactly one; the action type is not allowed by C-09; the action payload fails the C-09 validation; the cooldown is not satisfied; the proposal limit is reached. A denied creation must change no state and emit no event. | An inactive caller with a disallowed type is denied with `NotActiveMember`; an active caller with an invalid action count and a disallowed type is denied with `InvalidActionCount`; an active caller with one disallowed action and an active cooldown is denied with `ProposalTypeDenied`; an active caller with a valid type, an invalid payload, an active cooldown, and a full limit is denied with the C-09 error; a cooldown failure with a full limit is denied with `CooldownActive`; a full limit alone is denied with `ProposalLimitReached`. | Planned unit and fuzz test `test_creation_denial_precedence` (GOVERNANCE-013). |

### Voting

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| GOVERNANCE-014 | A vote must be allowed only when the proposal identifier exists, the voter is in the proposal's member snapshot, and the voter has active membership at the vote timestamp. A vote on an unknown identifier must be denied with `UnknownProposal`. An address outside the snapshot must be denied with `NotInSnapshot`; an address in the snapshot without active membership must be denied with `NotActiveMember`. | An active member in the snapshot votes successfully; a vote on an identifier that no proposal uses is denied with `UnknownProposal`; an outsider and an address added after creation are denied with `NotInSnapshot`; a removed member in the snapshot is denied with `NotActiveMember`. | Planned access-control test `test_voter_eligibility` (GOVERNANCE-014). |
| GOVERNANCE-015 | The vote choice must be exactly yes, no, or abstain. Any other choice in the encoded domain must be denied with `InvalidVoteChoice`. A value outside the chosen value type is an interface boundary, not a governance rule. | Each of the three choices is recorded; a fourth encoded value is denied; no other choice value is stored. | Planned unit and fuzz test `test_vote_choices` (GOVERNANCE-015). |
| GOVERNANCE-016 | A member must be allowed at most one vote per proposal, and a recorded vote must not be changed, replaced, or removed. A second vote from the same address, whatever both choices are, must be denied with `AlreadyVoted`. | A first vote is recorded; a second vote for the same choice, for a different choice, and after a removal and rejoin is denied; the tally is unchanged by the denial. | Planned unit and invariant test `test_vote_is_final` (GOVERNANCE-016). |
| GOVERNANCE-017 | A vote must be allowed only at a timestamp `createdAt <= now < endTimestamp`. A vote at `now >= endTimestamp` must be denied with `VotingClosed`. | A vote at `createdAt` and at `endTimestamp - 1` succeeds; a vote at `endTimestamp` and after it is denied; the tally is unchanged by the denial. | Planned unit and boundary test `test_voting_window` (GOVERNANCE-017). |
| GOVERNANCE-018 | A member who is removed after the snapshot and before the end must not cast a new vote and must be denied with `NotActiveMember`. A vote the member cast before removal must be retained and must count in the final tally. | A removed member with no prior vote is denied; a member who voted before removal keeps that vote and it counts toward the outcome; the removal does not change the tally. | Planned unit test `test_removed_member_vote` (GOVERNANCE-018). |
| GOVERNANCE-019 | A member in the snapshot who is removed and then rejoined before `endTimestamp` must be allowed to vote if the address has not already voted. Eligibility must be evaluated at the vote timestamp, and the rejoin must not change the snapshot, `N`, or `requiredYes`. | A removed and rejoined member votes successfully; after rejoining and voting, a second vote is denied with `AlreadyVoted`; `N` and `requiredYes` are unchanged by the rejoin. | Planned unit test `test_rejoin_before_end` (GOVERNANCE-019). |
| GOVERNANCE-020 | An address that was not in the snapshot must never vote on that proposal, including after a join or rejoin that occurs after creation. Such a vote must be denied with `NotInSnapshot`. | A member added after creation is denied; a rejoined address that was never in the snapshot is denied; `N` and the tally are unchanged. | Planned unit test `test_added_after_snapshot_cannot_vote` (GOVERNANCE-020). |
| GOVERNANCE-021 | When more than one vote denial condition holds, the first failing check must determine the error, in this order: unknown proposal identifier; voter is not an active member; voter is not in the snapshot; voting is closed; the voter has already voted; the choice is invalid. A denied vote must change no state and emit no event. | A vote on an unknown identifier by an active snapshot member is denied with `UnknownProposal`; an inactive non-snapshot voter is denied with `NotActiveMember`; an active non-snapshot voter at a closed window is denied with `NotInSnapshot`; a snapshot voter after the end who has voted is denied with `VotingClosed`; a snapshot voter who has voted with an invalid choice is denied with `AlreadyVoted`; the tally is unchanged in every case. | Planned unit and fuzz test `test_vote_denial_precedence` (GOVERNANCE-021). |
| GOVERNANCE-022 | A successful vote must emit exactly one `VoteCast` event carrying the identifier, the voter address, and the choice. A denied vote must emit no event. | One event per successful vote with the expected fields; a denial emits nothing. | Planned event test `test_vote_event` (GOVERNANCE-022). |

### Tally and outcome

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| GOVERNANCE-023 | The tally must count yes, no, and abstain separately. Abstain must be recorded and must not count toward approval; it must have the same effect on the outcome as not voting. No separate quorum, minimum participation, or majority-of-votes-cast rule exists. | A yes, a no, and an abstain each increment their own count; a proposal meeting `requiredYes` with abstains present is approved; a proposal below `requiredYes` is rejected regardless of how many votes were cast. | Planned unit test `test_tally_and_abstain` (GOVERNANCE-023). |
| GOVERNANCE-024 | The approval denominator must be `N` fixed at creation. A member removed after the snapshot must remain in the denominator, and an abstain must not reduce it. The denominator must never change after creation. | A removal after the snapshot leaves the denominator unchanged; abstain leaves it unchanged; the same tally has the same outcome before and after a removal. | Planned unit and invariant test `test_denominator_is_n` (GOVERNANCE-024). |
| GOVERNANCE-025 | At `now >= endTimestamp`, a proposal must have passage result `approved` if and only if the recorded yes count is at least the `requiredYes` fixed at creation. No vote after the end, no abstain, and no separate participation rule is allowed to affect this condition. | Approving at exactly `requiredYes` succeeds; one yes below is rejected; later votes and abstains do not change an already determined outcome. | Planned unit and fuzz test `test_approval_condition` (GOVERNANCE-025). |
| GOVERNANCE-026 | A proposal must have a passage result and a derived status. The passage result must be `approved` when the yes count is at least the fixed `requiredYes`, otherwise `rejected`; it must be determined at `now >= endTimestamp` and must never change afterwards, including after a successful execution. The derived status must be `voting` while `now < endTimestamp`, must report the passage result at or after the end, and must report `executed` after a successful execution. Status derivation must require no transaction and must emit no event. | A proposal reads as `voting` at the end minus one second; the same stored data reads as `approved` or `rejected` at the end; an approved proposal never becomes rejected; after execution the status reads `executed` while the passage result still reads `approved`; no event is emitted at the boundary. | Planned unit and boundary test `test_status_derivation` (GOVERNANCE-026). |
| GOVERNANCE-027 | A rejected proposal must never execute. No operation is allowed to cancel a proposal, change its action, extend its end timestamp, shorten its duration, or reverse a recorded vote. After creation, the only allowed state changes are a vote while voting and one successful execution. | A rejected proposal is denied at execution; no cancellation path exists; an approved proposal keeps its action and end timestamp; a recorded vote is never removed or changed. | Planned unit and invariant test `test_no_cancellation` (GOVERNANCE-027). |

### Execution

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| GOVERNANCE-028 | Execution must be permissionless. Any address, including an outsider, an inactive member, a removed member, a relayer, or a service, must be allowed to execute an approved proposal after its end timestamp. | Each listed caller type executes an approved proposal successfully; execution requires no membership, role, or proposal authorship. | Planned access-control test `test_execution_permissionless` (GOVERNANCE-028). |
| GOVERNANCE-029 | Execution must be denied with `VotingNotEnded` when `now < endTimestamp`, even when the yes count already meets `requiredYes`. | Execution before the end is denied; the same proposal executes at `endTimestamp`; no early execution changes state. | Planned unit and boundary test `test_no_early_execution` (GOVERNANCE-029). |
| GOVERNANCE-030 | Execution must be denied with `UnknownProposal` for an identifier that does not exist and with `ProposalNotApproved` for a proposal whose passage result is `rejected`. An executed proposal keeps passage result `approved`, so it is never denied by this requirement; it is denied under GOVERNANCE-032. | An unknown identifier is denied and emits nothing; a rejected proposal is denied and emits nothing; an approved proposal executes. | Planned unit test `test_execution_requires_approval` (GOVERNANCE-030). |
| GOVERNANCE-031 | When more than one execution denial condition holds, the first failing check must determine the error, in this order: unknown identifier; voting not ended; passage result `rejected`; already executed. The passage result check must not treat an executed proposal as rejected, because a successful execution preserves passage result `approved`. A denied execution must change no state and emit no event. | An unknown identifier is denied with `UnknownProposal`; a proposal before its end is denied with `VotingNotEnded`; a proposal with passage result `rejected` after the end is denied with `ProposalNotApproved`; a second execution of an executed proposal is denied with `AlreadyExecuted`, not `ProposalNotApproved`. | Planned unit and fuzz test `test_execution_denial_precedence` (GOVERNANCE-031). |
| GOVERNANCE-032 | A proposal must execute successfully at most once. A second execution attempt must be denied with `AlreadyExecuted`, and the successful execution record must be permanent. Idempotency means that a repeated call after a successful execution is denied and applies no second effect; it does not make a repeated call a silent success, and a reverted attempt is not an execution. This is the idempotent execution required by governance constitution principle 7: at most one successful application, a denied repeat, and no effect from a reverted attempt. | One successful execution sets the record; every later attempt is denied with `AlreadyExecuted`; a reverted attempt leaves the proposal executable. | Planned unit and invariant test `test_execute_at_most_once` (GOVERNANCE-032). |
| GOVERNANCE-033 | Execution must be atomic. If the action reverts, the proposal must remain `approved`, no execution is allowed to be recorded, and no action effect is allowed to persist. The same proposal must remain retryable indefinitely, and no deadline is allowed to expire an approved proposal. | A reverting action leaves status, tally, and external state unchanged; a retry under the same identifier succeeds after the cause is removed; an approved proposal is still executable arbitrarily later. | Planned unit and invariant test `test_execution_is_atomic_and_retryable` (GOVERNANCE-033). |
| GOVERNANCE-034 | The action must apply the state in force at the execution timestamp for every value it reads, including membership status and value, treasury balance, and configuration. The action content, including its payload, is the one fixed at creation and is not re-chosen at execution. C-05, C-06, and C-09 define the effects. C-08 must not substitute a snapshot value for execution-time state, and the member snapshot, `N`, threshold, `requiredYes`, and tally must be used only for the tally and the approval condition, never as an execution-time input. | A membership removal executes against the value in force at execution, not at creation; a treasury spend uses the treasury's spendable balance at execution; a retry after a configuration change does not re-evaluate the snapshot or the threshold; no snapshot value overrides an execution-time value read by the action. | Planned integration test `test_execution_time_state` (GOVERNANCE-034). |
| GOVERNANCE-035 | A successful execution must emit exactly one `ProposalExecuted` event carrying the identifier and the executing address, after the events emitted by the action. A denied or reverted execution must emit no `ProposalExecuted` event. | One event per successful execution with the expected fields; a denial or revert emits none; the event follows the action events. | Planned event and invariant test `test_execution_event` (GOVERNANCE-035). |

### Reads

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| GOVERNANCE-036 | A proposal read by identifier must return a found indicator and, when found, the creator, action type and action, `N`, threshold percentage, `requiredYes`, `createdAt`, `endTimestamp`, the tally, the passage result, and the status. An unknown identifier must return a false found indicator with zeroed fields, must not revert, and must not be denied. | A created proposal reads back every field; the passage result and status match the derived values; an unknown identifier returns a false indicator without reverting. | Planned unit test `test_proposal_read` (GOVERNANCE-036). |
| GOVERNANCE-037 | A vote read by identifier and voter address must return a found indicator and, when found, the choice. An address that did not vote must return a false found indicator without reverting. | A voter's choice reads back exactly; a non-voter reads as not found; a removed voter's retained vote still reads back. | Planned unit test `test_vote_read` (GOVERNANCE-037). |
| GOVERNANCE-038 | Every read must be allowed for any caller, must require no membership or role, must change no state, and must emit no events. | An outsider, an inactive member, and an arbitrary address read the same values; no state or event changes. | Planned access-control test `test_reads_are_permissionless` (GOVERNANCE-038). |

### Boundary and observability

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| GOVERNANCE-039 | Voting power must derive only from active membership at the vote timestamp and presence in the snapshot. Governance must not read token balances, allowances, rust, or treasury state to grant, weight, or deny a vote, and holding more tokens must never add votes. Governance must not hold community funds or execute token, treasury, or funding logic beyond calling the allowed module interfaces for a passed action. | A member with a very large balance and a member with the minimum balance have the same voting power; a vote succeeds with no token balance change; a treasury read is never consulted during a vote; the governance module holds no community token balance. | Planned access-control and invariant test `test_one_member_one_vote` (GOVERNANCE-039). |
| GOVERNANCE-040 | Proposal creation, votes, and executions must be reconstructible from chain events alone. Replaying `ProposalCreated`, `VoteCast`, and `ProposalExecuted` must reproduce the creator, the action type and action, the snapshot, `N`, threshold, `requiredYes`, `endTimestamp`, the tally, the executed set, every passage result, and every derived status. | An event replay reproduces the same creator, action, snapshot data, tally, executed set, passage results, and statuses as live state; no creation, vote, or execution is missing from the reconstruction. | Planned invariant test `invariant_governance_reconstruction` (GOVERNANCE-040). |
| GOVERNANCE-041 | A denied creation, vote, or execution must change no proposal, snapshot, tally, count, cooldown, or execution record and must emit no event. | For each error in the error table, state and events are unchanged and a later valid call observes the pre-denial state. | Planned unit test `test_denials_are_inert` (GOVERNANCE-041). |

### Trusted forwarder meta-transactions

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| GOVERNANCE-089 | Governance must have exactly one immutable non-zero trusted forwarder address, set once during creation by the factory to the community's intent consumer. No caller may change it after creation. | Creation sets the non-zero consumer; the read returns the stored value; no post-creation setter exists; a zero address is denied. | Planned unit and access-control test `test_governance_trusted_forwarder_address` (GOVERNANCE-089). |
| GOVERNANCE-090 | The trusted forwarder address must be readable by any caller. The read must not change state, emit an event, or require membership. | Any caller reads the address; no state or event changes; the read returns the non-zero consumer. | Planned unit and access-control test `test_governance_trusted_forwarder_read` (GOVERNANCE-090). |
| GOVERNANCE-091 | When the caller is the non-zero trusted forwarder, the call data must be exactly the canonical calldata for creation, vote, or execution plus the 20-byte member, and governance must resolve the actor as that appended member. For every other caller, the actor is the caller. A forwarded call with a missing or extra append or a zero appended actor must be denied with `InvalidForwardedCall`. Calldata that does not decode as the declared function is rejected at the ABI boundary and is not a governance rule. | A direct call uses the caller; a forwarded create, vote, or execute uses the appended member; missing, extra, and zero-actor calls are denied; malformed calldata is rejected at the ABI boundary; no state or event changes on denial. | Planned unit and boundary test `test_governance_forwarded_actor_resolution` (GOVERNANCE-091). |
| GOVERNANCE-092 | A forwarded creation must use the resolved member as the creator and for active-membership eligibility, the member snapshot, `N`, the proposal limit, the cooldown, and `ProposalCreated.creator`. It must not use the forwarder as the creator. | A forwarded creation by an active member succeeds with the member as creator and snapshot member; an outsider or inactive member is denied with `NotActiveMember`; the forwarder is not recorded as creator. | Planned integration and event test `test_governance_forwarded_create` (GOVERNANCE-092). |
| GOVERNANCE-093 | A forwarded vote must use the resolved member for snapshot membership, active status, the one-vote record, and `VoteCast.voter`. It must not use the forwarder as the voter. | A forwarded vote by an eligible member is recorded for the member; a removed member is denied; a second forwarded vote is denied with `AlreadyVoted`; the event reports the member. | Planned integration and event test `test_governance_forwarded_vote` (GOVERNANCE-093). |
| GOVERNANCE-094 | A forwarded execution must use the resolved member as the executing address in `ProposalExecuted`, while execution remains permissionless. It must not use the forwarder as the executing address. | A forwarded execution of an approved proposal succeeds and records the member; an outsider can still execute directly under C-08; the event reports the member for a forwarded execution. | Planned integration and event test `test_governance_forwarded_execute` (GOVERNANCE-094). |
| GOVERNANCE-095 | A call from an address other than the trusted forwarder must never treat appended bytes as the actor, even when the call data ends with a 20-byte address. No caller may impersonate a member by appending an address. | A non-forwarder call with an appended address uses its own address; the appended member's vote, proposal, or execution state is unchanged; no impersonation occurs. | Planned unit and negative test `test_governance_no_forwarder_spoof` (GOVERNANCE-095). |
| GOVERNANCE-096 | Only creation, vote, and execution may be forwarded. No other governance function, configuration change, treasury spend, membership mutation, funding administration, or action type may be forwarded. | The three forwarded entries work; every other selector is denied by the consumer before governance; no other governance state changes. | Planned unit and access-control test `test_governance_forwarded_function_set` (GOVERNANCE-096). |
| GOVERNANCE-097 | A forwarded call must preserve the C-08 lifecycle, snapshot, threshold, duration, tally, execution, idempotency, error precedence, and action rules. It must change only the actor resolution. | The same call direct and forwarded produces the same proposal, vote, or execution result except for the recorded actor; no snapshot, threshold, duration, tally, or action rule changes. | Planned integration and invariant test `test_governance_forwarded_equivalence` (GOVERNANCE-097). |
| GOVERNANCE-098 | A forwarded call must use the resolved member in every event field that C-08 defines as the caller, including `ProposalCreated.creator`, `VoteCast.voter`, and `ProposalExecuted.executingAddress`. Event shapes and order are unchanged. | Each event reports the member for a forwarded call; the event shapes and order match C-08; a direct call still reports the direct caller. | Planned event and golden-vector test `test_governance_forwarded_events` (GOVERNANCE-098). |
| GOVERNANCE-099 | The trusted forwarder must not gain membership, vote, proposal, execution, or configuration authority by forwarding. It must not be treated as a member, voter, creator, executor, or governance admin. | The forwarder has no membership or vote; forwarding does not create a proposal or execution for the forwarder; no configuration or admin right is created. | Planned unit and invariant test `test_governance_forwarder_no_privilege` (GOVERNANCE-099). |
| GOVERNANCE-100 | Governance must be wired to the community's per-community intent consumer at creation. A missing, zero, or different trusted forwarder must deny creation. No post-creation change is allowed, and direct calls remain unchanged. | Creation sets the consumer; a mismatch is denied; no post-creation change exists; direct calls still use the caller as actor. | Planned integration, boundary, and access-control test `test_governance_forwarder_wiring` (GOVERNANCE-100). |

## Errors and events

### Errors

| Error | Condition | State and events |
|---|---|---|
| `NotActiveMember` | The caller has no active membership at the creation or vote timestamp, including a removed member. | No change; no events. |
| `NotInSnapshot` | The voter is not in the proposal's member snapshot. | No change; no events. |
| `AlreadyVoted` | The voter already has a recorded vote on the proposal. | No change; no events. |
| `VotingClosed` | The vote timestamp is at or after `endTimestamp`. | No change; no events. |
| `InvalidVoteChoice` | The vote choice is inside the encoded domain but is not yes, no, or abstain. | No change; no events. |
| `ProposalTypeDenied` | The action type is not in the allowed set defined by C-09. | No change; no events. |
| `InvalidActionCount` | The proposal does not carry exactly one action. | No change; no events. |
| `CooldownActive` | `now - lastCreatedAt < cooldown`, evaluated with the cooldown in force at the creation timestamp. | No change; no events. |
| `ProposalLimitReached` | The creator already has the configured number of proposals in the rolling window. | No change; no events. |
| `UnknownProposal` | The identifier does not exist. | No change; no events. |
| `VotingNotEnded` | Execution is attempted before `endTimestamp`. | No change; no events. |
| `ProposalNotApproved` | Execution is attempted on a proposal whose passage result is `rejected`. | No change; no events. |
| `AlreadyExecuted` | Execution is attempted on a proposal that already executed successfully. | No change; no events. |
| `InvalidForwardedCall` | The caller is the trusted forwarder and the call data is not the canonical calldata plus 20 bytes, or the appended actor is the zero address. | No change; no events. |

An action that C-09 rejects is denied with the C-09 error, propagated unchanged. `InvalidForwardedCall` is declared once in `shared` and reused by the token and governance; C-08 defines its behavior, not a second declaration. This includes malformed calldata, a payload outside the allowed action encoding, and a semantically invalid field set such as a disallowed recipient, amount, or configuration value; C-08 defines no payload error and does not wrap or normalize the C-09 error.

An out-of-type calldata value is rejected at the interface boundary before any governance rule, mirroring the C-02 boundary decision in Q-071. C-08 defines no error for it.

### Events

| Event | When emitted | Fields |
|---|---|---|
| `ProposalCreated` | A creation succeeds. | Identifier, creator, action type, encoded action, `N`, threshold percentage, `requiredYes`, `createdAt`, `endTimestamp`. For a forwarded creation, the creator is the resolved member. |
| `VoteCast` | A vote succeeds. | Identifier, voter address, choice. For a forwarded vote, the voter is the resolved member. |
| `ProposalExecuted` | An execution succeeds, after the action events. | Identifier, executing address. For a forwarded execution, the executing address is the resolved member. |

A status change caused only by the passage of time emits no event. A denial, a revert, and a read emit no event.

## Invariants

1. **Snapshot immutability.** The member snapshot, `N`, threshold percentage, `requiredYes`, `createdAt`, and `endTimestamp` never change after creation.
2. **Creator inclusion.** Every successful proposal has its creator in its own snapshot and counted in `N`.
3. **One vote per member per proposal.** A (proposal, voter) pair has at most one vote, and no vote is changed or removed.
4. **Snapshot-only electorate.** Only snapshot addresses contribute to a tally; yes plus no plus abstain never exceeds `N`.
5. **Fixed denominator.** The approval denominator equals `N` at creation and never changes; abstain and later removals never reduce it.
6. **Threshold arithmetic.** `requiredYes = ceil(thresholdPercent * N / 100)` and approval is equivalent to `yes * 100 >= thresholdPercent * N` for every allowed `N` and threshold.
7. **No balance-based power.** Voting power is independent of token balance, allowance, rust, and treasury state.
8. **Single successful execution.** A proposal is executed successfully at most once, and an executed proposal has passage result `approved` and was past its end timestamp.
9. **Rejected never executes.** A proposal with passage result `rejected` has no successful execution and no execution record.
10. **Positive voting window.** Every proposal has `endTimestamp > createdAt`; no proposal with a non-positive duration is created.
11. **Unique identifiers.** No two proposals share an identifier, and no identifier is reused.
12. **Bounded creation.** Every successful creation is counted against its creator, and no creation bypasses the proposal limit or cooldown; removal and rejoin do not reset either.
13. **Inert denials.** A denied creation, vote, or execution changes no state and emits no event.
14. **Reconstruction.** Chain events are sufficient to rebuild the creator, the action, the snapshot data, the tally, the executed set, the passage results, and every derived status.
15. **Trusted-forwarder actor.** A forwarded creation, vote, or execution uses the appended member only when the caller is the immutable trusted forwarder; every other caller acts as itself. See GOVERNANCE-089 through GOVERNANCE-091.
16. **Direct-call compatibility.** Direct calls, the proposal lifecycle, snapshot, threshold, duration, tally, execution, and event shapes are unchanged by the trusted forwarder. See GOVERNANCE-095 through GOVERNANCE-100.

## Deterministic examples

Notation: members `A`, `B`, `C`, `D`, `E` are distinct addresses. Times are seconds from creation at `t0`. Base units are abbreviated `bu`. The default configuration is a 50% threshold, a 7-day duration, a proposal limit of 2 per rolling 7-day window, and a 24-hour cooldown; C-09 owns bounds and validation.

### Example 1: three members at 50%

- Input: `A`, `B`, `C` active at `t0`; `N = 3`; threshold 50%; `requiredYes = ceil(50 * 3 / 100) = 2`.
- Votes: `A` yes at `t0 + 1d`; `B` yes at `t0 + 2d`; `C` abstain at `t0 + 3d`.
- Expected: yes 2, no 0, abstain 1; `2 * 100 = 200 >= 50 * 3 = 150`; status `approved` at `t0 + 7d`.

### Example 2: five members at 50%

- Input: `A` to `E` active; `N = 5`; threshold 50%; `requiredYes = ceil(50 * 5 / 100) = 3`.
- Votes: `A` yes, `B` yes, `C` no, `D` no, `E` no.
- Expected at `t0 + 7d`: yes 3, `300 >= 250`, status `approved`.
- Counter-case: only `A` and `B` vote yes and `C` votes no; yes 2, `200 < 250`, status `rejected`.

### Example 3: abstain is neutral

- Input: `N = 3`; threshold 50%; `requiredYes = 2`.
- Case A: `A` yes, `B` yes, `C` abstain. Expected: approved; abstain neither adds approval nor reduces the denominator.
- Case B: `A` yes, `B` no, `C` abstain. Expected: rejected with yes 1; the abstain has the same effect as not voting.

### Example 4: removal after the snapshot

- Input: `N = 3`; threshold 50%; `requiredYes = 2`; `A`, `B`, `C` in the snapshot.
- Case A: `A` votes yes at `t0 + 1d`; `A` is removed at `t0 + 2d`; `B` votes yes at `t0 + 3d`. Expected: yes 2, `N` remains 3, status `approved` at `t0 + 7d`; `A`'s vote is retained.
- Case B: `A` is removed at `t0 + 1d` without voting and attempts a yes vote at `t0 + 2d`. Expected: denied with `NotActiveMember`; only `B` votes yes, yes 1 against `requiredYes = 2`, status `rejected`.

### Example 5: rejoin before the end

- Input: `N = 3`; threshold 50%; `requiredYes = 2`; `A` is in the snapshot.
- Sequence: `A` is removed at `t0 + 1d` without voting; `A` rejoins at `t0 + 3d` through an add-member action; `A` votes yes at `t0 + 4d`; `B` votes yes at `t0 + 5d`.
- Expected: `A`'s vote is allowed; yes 2; `N` remains 3; status `approved` at `t0 + 7d`. The rejoin value defined by C-05 has no effect on voting power.

### Example 6: an address added after the snapshot never votes

- Input: `N = 3`; threshold 50%; `requiredYes = 2`; `A`, `B`, `C` in the snapshot; `D` is added at `t0 + 2d`.
- `D` votes yes at `t0 + 3d`. Expected: denied with `NotInSnapshot`; `N` remains 3 and `requiredYes` remains 2; `A` and `B` yes produce approval.

### Example 7: proposal limit and cooldown

- Input: limit 2 per rolling 7-day window; cooldown 24 hours; `A` active throughout.
- `A` creates at `t0`. Expected: allowed, count 1, last creation `t0`.
- `A` creates at `t0 + 12h`. Expected: denied with `CooldownActive`.
- `A` creates at `t0 + 24h`. Expected: allowed, count 2, last creation `t0 + 24h`.
- `A` creates at `t0 + 48h`. Expected: denied with `ProposalLimitReached`; the window `(t0 + 48h - 7d, t0 + 48h]` contains both creations.
- `A` is removed at `t0 + 3d` and rejoins at `t0 + 4d`, then creates. Expected: denied with `ProposalLimitReached`; neither the count nor the cooldown was reset.
- `A` creates at `t0 + 7d + 1s`. Expected: allowed; the creation at `t0` is outside the half-open window, so the count is 1, and the cooldown since `t0 + 24h` is satisfied.

### Example 8: early execution is denied

- Input: `N = 3`; threshold 50%; `requiredYes = 2`; `A` and `B` vote yes at `t0 + 1d`.
- Execution at `t0 + 1d`. Expected: denied with `VotingNotEnded`; no state change and no event.
- Execution at `t0 + 7d`. Expected: allowed; status becomes `executed`.

### Example 9: retry after a revert

- Input: an approved treasury spend of `120 * 10^18 bu`; the treasury spendable balance at `t0 + 8d` is `100 * 10^18 bu`.
- Execution at `t0 + 8d`. Expected: the action reverts under the C-06 checks; the proposal remains `approved`, records no execution, and emits no `ProposalExecuted`.
- The treasury balance later becomes `150 * 10^18 bu`. A retry under the same identifier at a later timestamp. Expected: succeeds and records the execution.
- A further execution attempt. Expected: denied with `AlreadyExecuted`.

### Example 10: a second execution is denied

- Input: an approved proposal executed successfully.
- Second execution attempt by a different caller. Expected: denied with `AlreadyExecuted`; no second action effect and no event.

### Example 11: a configuration change does not affect an active proposal

- Input: a proposal created at `t0` with threshold 50%, `N = 3`, `requiredYes = 2`, `endTimestamp = t0 + 7d`.
- At `t0 + 1d` a passed C-09 configuration action sets the threshold to 100% and the duration to 1 hour.
- Expected: the existing proposal keeps `requiredYes = 2` and `endTimestamp = t0 + 7d`; with `A` and `B` yes it is approved at `t0 + 7d`. A proposal created after `t0 + 1d` uses 100% and a 1-hour duration. A configuration action that sets a zero duration is denied by C-09, so no proposal can have `endTimestamp <= createdAt`.

### Example 12: a vote is final

- Input: `N = 3`; `A` votes yes at `t0 + 1d`, then votes no at `t0 + 2d`.
- Expected: the second vote is denied with `AlreadyVoted`; the tally remains yes 1, no 0, abstain 0.

### Example 13: threshold boundaries

- Input: `N = 3` with threshold 1%. Expected: `requiredYes = ceil(1 * 3 / 100) = 1`; one yes approves.
- Input: `N = 3` with threshold 100%. Expected: `requiredYes = 3`; two yes votes reject.

### Example 14: zero active members

- Input: the last active member was removed, so the active member count is zero.
- Any creation attempt by any address. Expected: denied with `NotActiveMember`; no recovery path exists, and no administrative override can create a proposal.

### Example 15: an allowed type with an invalid payload

- Input: `A` active; the treasury-spend type is allowed by C-09; the payload names the zero address as recipient, which the C-09 validation rejects.
- Expected: creation is denied with the C-09 error; no identifier is consumed; no `ProposalCreated` is emitted; the proposal count and the cooldown are unchanged.

### Example 16: an invalid payload wins over cooldown and limit

- Input: limit 2 per rolling 7-day window; cooldown 24 hours; `A` created at `t0` and at `t0 + 24h`, so the limit is reached; at `t0 + 25h` the cooldown is still active.
- `A` attempts a creation at `t0 + 25h` with a valid type and an invalid payload.
- Expected: denied with the C-09 payload error, not `CooldownActive` and not `ProposalLimitReached`; no state changes and no event.

### Example 17: a vote on an unknown identifier

- Input: `A` is active and is in the snapshot of proposal `5`; `A` votes on identifier `99`, which no proposal uses.
- Expected: denied with `UnknownProposal`; no vote record, no tally change, and no event.

### Example 18: the cooldown in force at each creation

- Input: cooldown 24 hours at `t0`; `A` creates at `t0`; at `t0 + 1h` a passed C-09 action sets the cooldown to 0.
- `A` creates at `t0 + 1h`. Expected: allowed, because the cooldown in force at that timestamp is 0.
- At `t0 + 2h` a passed C-09 action sets the cooldown to 7 days; `A` attempts at `t0 + 2h`. Expected: denied with `CooldownActive`; the last creation was `t0 + 1h`, so 7 days have not elapsed.

### Example 19: retry after a membership revert and a later configuration change

- Input: proposal `P` (add `D`) is approved at `t0 + 7d` with `N = 3`, threshold 50%, and `requiredYes = 2`.
- Another proposal adds `D` at `t0 + 7d + 1h`; `P` executes at `t0 + 7d + 2h`. Expected: the action reverts under the C-05 preconditions because `D` is already active; `P` keeps passage result `approved` and records no execution.
- `D` is removed at `t0 + 9d`, and a C-09 action sets the threshold to 100% at `t0 + 9d + 1h`. `P` retries at `t0 + 9d + 2h`. Expected: the retry succeeds against the execution-time membership state; the snapshot, `N`, threshold, and `requiredYes` are not re-evaluated; the status becomes `executed`; a further attempt is denied with `AlreadyExecuted`.

### Example 20: forwarded creation

Inputs:

- Trusted forwarder `X`; active member `A`; `N = 3`; threshold 50%; `requiredYes = 2`.
- `X` calls creation with `A` appended and a valid C-09 action.

Result:

- The proposal creator is `A`; `A` is in the snapshot and counted in `N`.
- `ProposalCreated` reports `A` as creator.
- `X` is not a member and gains no proposal state.

### Example 21: forwarded vote

Inputs:

- Trusted forwarder `X`; active member `A` in the proposal snapshot.
- `X` calls vote with `A` appended, then the same call again.

Result:

- The first vote is recorded for `A`; `VoteCast` reports `A`.
- The second call is denied with `AlreadyVoted`; the tally is unchanged.

### Example 22: forwarded execution

Inputs:

- An approved proposal; trusted forwarder `X`; member `A`.
- `X` calls execution with `A` appended.

Result:

- The proposal executes once; `ProposalExecuted` reports `A` as the executing address.
- A second execution is denied with `AlreadyExecuted`.
- A direct execution by an outsider remains allowed under GOVERNANCE-028.

### Example 23: spoofed and malformed forwarded calls

Inputs:

- Trusted forwarder `X`; member `A`; caller `O`, which is not `X` and is not a member.
- Case A: `O` calls creation with `A` appended.
- Case B: `X` calls creation with fewer than 20 bytes appended or with the zero address appended.

Result:

- Case A uses `O` as the actor and is denied with `NotActiveMember`; `A` is not impersonated.
- Case B is denied with `InvalidForwardedCall`; no proposal, vote, or execution state changes and no event is emitted.

## Open decisions

No blocking open decisions. The trusted-forwarder amendment is recorded in ADR-0003 and GOVERNANCE-089–GOVERNANCE-100; it does not change the proposal lifecycle, tally, threshold, duration, execution, or action set. The following behaviors are owned elsewhere and are referenced, not defined here:

- Allowed proposal types, action payloads, effects, configuration bounds, and configuration validation: C-09 [governance actions and configuration](../C-09-governance-actions/spec.md).
- Membership status, records, aliases, approved values, and rejoin mechanics: C-04.
- Supply effects of joining, changing a value, and removal: C-05.
- Treasury custody, spend checks, and the used proposal identifier record: C-06.
- The consumer contract, deployment, discovery, allowed targets, and nonce registry: [`C-11x-factory-relay-intent-consumer/spec.md`](../C-11x-factory-relay-intent-consumer/spec.md) and C-20.
- Signed payloads, SDK builders, wallet flows, dashboard flows, indexer ingestion, and API routes: C-10, C-15, C-20, C-26, and C-31.

## Test map

| Planned test | Covers |
|---|---|
| `test_creation_requires_active_member` | GOVERNANCE-001, GOVERNANCE-013 |
| `test_creator_in_snapshot` | GOVERNANCE-002, GOVERNANCE-004 |
| `test_one_allowed_action` | GOVERNANCE-003 |
| `test_threshold_fixed_at_creation` | GOVERNANCE-005, GOVERNANCE-025 |
| `test_duration_fixed_at_creation` | GOVERNANCE-006, GOVERNANCE-011 |
| `test_proposal_limit` | GOVERNANCE-007 |
| `test_creation_cooldown` | GOVERNANCE-008 |
| `test_creation_accounting_persists` | GOVERNANCE-009, GOVERNANCE-010 |
| `test_creation_event` | GOVERNANCE-012 |
| `test_creation_denial_precedence` | GOVERNANCE-013 |
| `test_invalid_action_payload` | GOVERNANCE-003, GOVERNANCE-013 |
| `test_cooldown_uses_creation_value` | GOVERNANCE-008 |
| `test_positive_voting_window` | GOVERNANCE-006 |
| `test_voter_eligibility` | GOVERNANCE-014 |
| `test_vote_choices` | GOVERNANCE-015 |
| `test_vote_is_final` | GOVERNANCE-016 |
| `test_voting_window` | GOVERNANCE-017 |
| `test_removed_member_vote` | GOVERNANCE-018 |
| `test_rejoin_before_end` | GOVERNANCE-019 |
| `test_added_after_snapshot_cannot_vote` | GOVERNANCE-020 |
| `test_vote_denial_precedence` | GOVERNANCE-021 |
| `test_vote_unknown_proposal` | GOVERNANCE-014, GOVERNANCE-021 |
| `test_vote_event` | GOVERNANCE-022 |
| `test_tally_and_abstain` | GOVERNANCE-023, GOVERNANCE-024 |
| `test_status_derivation` | GOVERNANCE-026 |
| `test_passage_result_vs_status` | GOVERNANCE-026, GOVERNANCE-030, GOVERNANCE-031 |
| `test_no_cancellation` | GOVERNANCE-027 |
| `test_execution_permissionless` | GOVERNANCE-028 |
| `test_no_early_execution` | GOVERNANCE-029 |
| `test_execution_requires_approval` | GOVERNANCE-030, GOVERNANCE-031 |
| `test_execute_at_most_once` | GOVERNANCE-032 |
| `test_execution_is_atomic_and_retryable` | GOVERNANCE-033 |
| `test_execution_time_state` | GOVERNANCE-034 |
| `test_retry_ignores_config_change` | GOVERNANCE-033, GOVERNANCE-034 |
| `test_execution_event` | GOVERNANCE-035 |
| `test_proposal_read` | GOVERNANCE-036, GOVERNANCE-037 |
| `test_reads_are_permissionless` | GOVERNANCE-038 |
| `test_one_member_one_vote` | GOVERNANCE-039 |
| `invariant_governance_reconstruction` | GOVERNANCE-040 |
| `test_denials_are_inert` | GOVERNANCE-041 |
| `test_governance_trusted_forwarder_address` | GOVERNANCE-089, GOVERNANCE-090, GOVERNANCE-100 |
| `test_governance_trusted_forwarder_read` | GOVERNANCE-090 |
| `test_governance_forwarded_actor_resolution` | GOVERNANCE-091 |
| `test_governance_forwarded_create` | GOVERNANCE-092 |
| `test_governance_forwarded_vote` | GOVERNANCE-093 |
| `test_governance_forwarded_execute` | GOVERNANCE-094 |
| `test_governance_no_forwarder_spoof` | GOVERNANCE-095 |
| `test_governance_forwarded_function_set` | GOVERNANCE-096 |
| `test_governance_forwarded_equivalence` | GOVERNANCE-097 |
| `test_governance_forwarded_events` | GOVERNANCE-098 |
| `test_governance_forwarder_no_privilege` | GOVERNANCE-099 |
| `test_governance_forwarder_wiring` | GOVERNANCE-090, GOVERNANCE-100 |

All tests are planned; none exist yet. Test names and metadata carry the requirement IDs they verify, per the [spec conventions](../README.md).

## References

- [Spec conventions](../README.md)
- [Glossary](../../glossary.md)
- [Governance constitution](../../../contracts/governance/constitution.md)
- [Membership constitution](../../../contracts/membership/constitution.md)
- [Membership registry](../C-04-membership-registry/spec.md) (C-04, accepted)
- [Membership supply changes](../C-05-membership-supply-changes/spec.md) (C-05, accepted)
- [Treasury custody and proposal-bound spending](../C-06-treasury-custody-and-spending/spec.md) (C-06, accepted)
- [Governance actions and configuration](../C-09-governance-actions/spec.md) (C-09, accepted)
- [ADR-0003: Trusted forwarder intent consumer](../../adr/0003-relay-intent-consumer.md)
- [Intent consumer for sponsored submission](../C-11x-factory-relay-intent-consumer/spec.md)
- [Relayer sponsored submission](../C-20-relayer-sponsored-submission/spec.md) (C-20)
- [Capability map](../capability-map.md)
- [Clarification log](../../clarification-log.md)
- [Architecture decisions](../../architecture/decisions.md)
- [Root `AGENTS.md`](../../../AGENTS.md)
