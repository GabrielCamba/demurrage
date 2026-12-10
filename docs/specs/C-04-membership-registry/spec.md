# Membership registry

**Status:** accepted
**Area:** `MEMBERSHIP`
**Requirement IDs:** MEMBERSHIP-001–MEMBERSHIP-036, MEMBERSHIP-056
**Last updated:** 2026-12-09

## Context

C-04 defines the per-community membership registry: the authoritative record of who is a member, the member's optional alias, the member's active or inactive status, and the member's approved member value. The registry is the source of truth for membership state. It does not hold token balances, move rust, spend treasury funds, or count votes.

The address is the identity. One address has at most one membership record per community. An alias is an optional, unique, human-readable label; it is never the key and never authorizes an action. A member is either active or inactive. Active membership is the condition other modules use for voting and for gas-sponsorship eligibility. An inactive member is not allowed to vote and remains queryable for history.

Every active member has an explicit approved member value. The sum of active approved member values is the registry-side input to the community's target circulating supply; C-05 owns the supply target and the supply effects of a join, a value change, and a removal. C-03 owns the authorized mint and burn. C-04 records only the membership state that those effects consume.

The three ceremony signers are the only initial members. Each has an alias and an approved member value fixed in the community config. Initial registration is part of the atomic community creation defined by C-11. The membership constitution permits the factory to write exactly the three initial members during that creation and requires governance-only mutations after creation; initial registration is not a post-creation mutation. After creation, only governance is allowed to add a member, change an approved member value, or remove a member. There is no owner or admin bypass.

This spec references the accepted token specs and the constitutions. It does not restate their rules. Supply changes are defined by C-03 and C-05; proposal creation, snapshots, voting, thresholds, and execution are defined by C-08 and C-09; treasury custody and spending are defined by C-06; the ceremony and deployment are defined by C-11.

The active member address set read (`MEMBERSHIP-056`) was added after acceptance so a client can build the prospective snapshot that C-15 requires. It is additive and permissionless: it returns addresses only, changes no record, count, total, or event, and does not alter any existing read. It is normative as of 2026-12-09, and the decision is recorded as Q-232.

## Scope and non-goals

**In scope**

- Address identity and the one-membership-per-community rule.
- The optional, unique alias: presence, validity, uniqueness, lookup, retention, and release on rejoin.
- Membership status: active and inactive, and the observable meaning of each.
- The approved member value: existence, domain, read, and the active total.
- Initial members: exactly the three ceremony signers, with their configured aliases and approved member values.
- The authority for initial registration and for post-creation mutations.
- Registry reads by address and by alias, active member count, total active approved member value, and the active member address set.
- Membership errors, events, invariants, deterministic examples, and planned tests.

**Non-goals**

- Mint, burn, supply conservation, burn allocation, and other supply effects of a join, a value change, or a removal. See C-03 and C-05.
- Proposal creation, the proposal snapshot, the member snapshot, voting, abstention, approval thresholds, duration, limits, cooldown, and execution. See C-08.
- The five allowed proposal types, their execution effects, and configuration bounds. See C-08 and C-09.
- Treasury custody, rust exemption, proposal-bound spending, and treasury accounting. See C-06.
- The three-party ceremony, factory wiring, deployment, and the factory registry. See C-11.
- Token balances, rust, allowances, gas, sponsorship accounting, and the funding pool. See C-01, C-02, C-03, C-06, and C-07.
- A candidate state in the registry. A candidate is a proposal subject, not a member, until an add-member action executes. See C-08 and C-09.
- Alias mutation outside a rejoin. V1 defines no alias-change proposal type.
- Cross-community membership, migration, upgrades, and any protocol-level exchange between community tokens.
- Function names, ABI, storage layout, libraries, UI, SDK, API, indexer, wallet, and dashboard implementation.

## Actors and permissions

| Actor | Allowed | Denied |
|---|---|---|
| Factory | Register exactly the three initial members during the atomic creation defined by C-11 | Register any additional member; mutate membership after creation; change an alias, status, or approved member value |
| Governance | After creation, add a member, change an approved member value, and remove a member through the allowed proposal types | Initial registration; mutation outside the allowed proposal types; bypassing the registry rules; an owner or admin path |
| Active member | Read the registry | Directly mutate membership, status, alias, or approved member value |
| Inactive member | Read the registry; remain queryable for history | Directly mutate membership; be counted as active |
| Candidate | Be proposed under C-08 and C-09 | Appear as a member before an add-member action executes; hold registry status before execution |
| Outsider | Read public membership data | Appear as a member without an add-member action; mutate the registry |
| Any address | Read membership records, alias lookups, the active member count, and the total active approved member value | Add, change, or remove a member without authorization |
| Membership | Own members, aliases, status, and approved member values; supply the active total to C-05 | Spend treasury funds; count votes; mint or burn directly; hold token balances |
| Token | Receive authorized supply-change requests through the path defined by C-03 and C-05 | Mutate membership; define aliases, status, or approved member values |
| Indexer and API | Read membership events and expose derived data | Become authoritative; mutate membership |

The factory has no post-creation membership role. Governance has no initial-registration role. No owner, admin, emergency executor, or other address has a bypass.

## State and data

| Item | Meaning |
|---|---|
| Membership record | The registry entry for one address in one community. It contains the address, the alias presence and value, the membership status, and the current approved member value. |
| Address | The identity and key of a membership record. An address has at most one record per community. |
| Alias | An optional, unique, human-readable label. A record either has no alias or has one valid alias. The alias is never the key. |
| Membership status | `active` or `inactive`. No other membership status exists in the registry. |
| Approved member value | The explicit token value, in base units, approved for an active member. An inactive member has no current approved member value. |
| Active member count | The number of membership records whose status is active. |
| Total active approved member value | The sum of the approved member values of all active membership records. It is the registry-side input to the community's target circulating supply. |
| Initial member set | Exactly the three distinct ceremony signers, each with the alias and approved member value fixed in the community config. |
| Candidate | A proposed address that is not yet a member. A candidate has no membership record and no registry status. |
| History | The sequence of membership events. The registry does not store a separate historical alias or historical value for reads. |

An active member has a positive approved member value. An inactive member has a current approved member value of zero and is excluded from the active member count and the total active approved member value. A member record is never deleted; removal changes status and value, and the record remains queryable. The registry does not impose a minimum active member count; a valid removal is allowed to reduce the active member count to zero. C-08 and C-09 own any governance liveness rule.

The registry stores no token balance, rust, allowance, treasury, funding, proposal, vote, or snapshot state. Those concerns are owned by other modules and specs.

## Requirements

### Authorization and initial registration

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| MEMBERSHIP-001 | During the atomic creation of a community, only the factory is allowed to register membership records, and it must register exactly the three initial members in one atomic initialization. The factory must not register any other member and must not mutate membership after creation. A factory call outside the creation step is denied with `UnauthorizedCaller`. C-04 does not prescribe the internal steps that produce the three records. | A creation with three valid signers produces exactly three active records and three activation events, or produces none on denial; a creation with four signers is denied by MEMBERSHIP-004 with `InvalidInitialMembers`; a factory call after creation is denied with `UnauthorizedCaller`; no partial registry state is observable. | Planned integration test `test_initial_registration` (MEMBERSHIP-001). |
| MEMBERSHIP-002 | After creation, only governance is allowed to add a member, change an approved member value, or remove a member. The factory, an owner, an admin, an active member, an inactive member, an outsider, and every other address are denied. The authorization denial uses `UnauthorizedCaller`, subject to the precedence in MEMBERSHIP-034. | Governance add, change, and remove succeed; the factory after creation, an owner-like address, an active member, an inactive member, and an outsider are denied; no owner or admin path exists; state and events are unchanged after each denial. | Planned access-control test `test_post_creation_authorization` (MEMBERSHIP-002). |
| MEMBERSHIP-003 | A denied membership mutation must change no membership record, alias association, status, approved member value, active member count, or total active approved member value, and must emit no events. | For every error in the error table, the registry state and event log are unchanged; a later valid mutation observes the pre-denial state. | Planned unit test `test_denial_precedence` (MEMBERSHIP-003). |
| MEMBERSHIP-004 | Initial membership must be exactly the three distinct ceremony signers. A creation with fewer than three, more than three, or a repeated signer address is denied with `InvalidInitialMembers` after the zero-address and authorization checks. No initial member is allowed beyond the three configured signers. | Three distinct signers create three records; two signers, four signers, or a duplicate signer are denied; no partial registry is created. | Planned integration test `test_initial_registration` (MEMBERSHIP-004). |
| MEMBERSHIP-005 | Each initial member must be active at creation and must have an alias present in the community config and a positive approved member value from the config. An initial member with no alias, an invalid alias, or a zero value is denied with `InvalidInitialMembers`. | Three valid initial records are active with the configured aliases and values; each invalid initial field is denied; no community is created on denial. | Planned integration test `test_initial_registration` (MEMBERSHIP-005). |
| MEMBERSHIP-006 | The initial aliases must be unique, and the sum of the three initial approved member values must not exceed the maximum representable total supply documented by C-03 TOKEN-073. A duplicate initial alias or a sum above that maximum is denied with `InvalidInitialMembers`, and no community is created. | Distinct aliases and a sum at or below the maximum create the community; a duplicate initial alias is denied; an initial sum above the maximum is denied. | Planned integration and boundary test `test_initial_aggregate_bound` (MEMBERSHIP-006). |
| MEMBERSHIP-007 | Initial registration must emit one activation event for each initial member in ascending address order. It must emit no removal event and no value-change event. Each event must report the configured alias and approved member value. The three records and three events are produced atomically; a denied creation produces none. | Exactly three activation events in ascending address order; each carries the correct address, alias, and approved member value; no other membership event is emitted; a denied creation produces no record and no event. | Planned event and golden-vector test `test_membership_events` (MEMBERSHIP-007). |

### Identity and status

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| MEMBERSHIP-008 | An address must have at most one membership record per community. The address is the key. A rejoin must use the existing inactive record under MEMBERSHIP-023 and must not create a second record. | A rejoin does not increase the record count; duplicate records are absent; an active address add is denied under MEMBERSHIP-023. | Planned unit and invariant test `test_unique_address` (MEMBERSHIP-008). |
| MEMBERSHIP-009 | The zero address must never be a member. An initial member, an add target, or any other membership subject that is the zero address is denied with `ZeroAddress`. | A zero-address initial member and a zero-address add are denied with `ZeroAddress`; no record is created; no events are emitted. | Planned unit and fuzz test `test_unique_address` (MEMBERSHIP-009). |
| MEMBERSHIP-010 | The registry must have exactly two membership statuses: active and inactive. A candidate or pending status must not exist in the registry. A candidate becomes a member only when an add-member action executes. | A candidate proposal creates no record; before execution the address reads as having no membership record; after execution the address has exactly one active record; no candidate or pending status is readable. | Planned unit test `test_status_semantics` (MEMBERSHIP-010). |
| MEMBERSHIP-011 | An address with no membership record is an outsider, not an inactive member. A read by address must distinguish an outsider from an inactive member by reporting no membership record for the outsider. A read by an absent alias must return a result that reports no membership record. A read must not revert for absence. | An outsider read reports no membership record; an inactive member read returns the record with inactive status; an absent alias read reports no membership record; none of these reads reverts. | Planned unit test `test_registry_queries` (MEMBERSHIP-011). |
| MEMBERSHIP-012 | Active membership status is the condition C-08 uses for voting power and C-07 uses for sponsorship eligibility. C-04 must not define voting, vote counting, proposal snapshots, or sponsorship rules. | The registry exposes active status to C-08 and C-07; the registry stores no vote, proposal, or sponsorship state. | Planned unit test `test_status_semantics` (MEMBERSHIP-012). |
| MEMBERSHIP-013 | An inactive member must not be counted as active, must not be included in the active member count or the total active approved member value, and must remain queryable for history. The registry must not delete an inactive record. C-04 does not define voting or sponsorship eligibility; C-08 and C-07 consume the inactive status under their own rules. | An inactive member is excluded from the active count and total; the inactive record remains readable by address and alias; C-08 and C-07 observe inactive status; no record is deleted. | Planned unit and integration test `test_remove_member` (MEMBERSHIP-013). |

### Alias

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| MEMBERSHIP-014 | An alias is optional for a post-creation add and mandatory for an initial member. A membership record must either have no alias or one valid alias. An empty alias input is treated as no alias; the registry must not store an empty alias as a present alias. | An add without an alias succeeds with no alias; an add with an empty alias has no alias; an initial member without an alias is denied; no record reports an empty present alias. | Planned unit and fuzz test `test_alias_optional_and_valid` (MEMBERSHIP-014). |
| MEMBERSHIP-015 | A present alias must be 1 to 32 bytes long, must contain only ASCII letters, digits, space, hyphen, apostrophe, and period, must contain at least one letter or digit, and must not start or end with a space. The registry must compare aliases by exact byte sequence, must be case-sensitive, and must not normalize Unicode. | Valid aliases are accepted; a non-empty alias longer than 32 bytes, non-ASCII, punctuation-only, space-only, or with a leading or trailing space is denied with `InvalidAlias`; an empty input follows MEMBERSHIP-014; case variants are distinct; no normalization occurs. | Planned unit and fuzz test `test_alias_optional_and_valid` (MEMBERSHIP-015). |
| MEMBERSHIP-016 | Two membership records must not have the same current alias. Uniqueness must include inactive records. The same record's alias is not a collision. A duplicate alias is denied with `AliasTaken`. | Two active records with the same alias are denied; an active add using an inactive record's alias is denied; a rejoin using the record's own alias is allowed; a denial changes no state. | Planned unit and invariant test `test_alias_uniqueness` (MEMBERSHIP-016). |
| MEMBERSHIP-017 | An alias is never the identity and must not authorize any action. The address is the key for membership, status, and approved member value. An alias lookup must resolve to at most one address; an alias alone must not authorize a membership mutation. | An alias lookup returns the address; the address remains authoritative for every mutation and read; no permission derives from an alias. | Planned unit test `test_alias_not_identity` (MEMBERSHIP-017). |
| MEMBERSHIP-018 | In v1, an alias must not be changed by a value change or a removal. The only operation allowed to set a different alias for an existing address is a rejoin through an approved add-member action, which is a new activation and not an alias mutation. | A value change and a removal leave the alias unchanged; a rejoin is allowed to set a new alias or no alias; no other mutation changes an alias. | Planned unit test `test_alias_immutable` (MEMBERSHIP-018). |
| MEMBERSHIP-019 | An inactive member's current alias remains reserved and unique. A rejoin must apply the activation and value rules in MEMBERSHIP-023 and must either set a unique alias, where the record's current alias is allowed, or leave the record with no alias. If the new alias differs from the previous alias, the previous alias is released at activation; if the new alias is the same, it remains; if no alias is supplied, the previous alias is released. | No other address is allowed to take an inactive alias; a rejoin with a new alias frees the previous alias; a rejoin with no alias leaves no alias; a rejoin with the same alias succeeds; the record count does not increase. | Planned unit and invariant test `test_alias_uniqueness` (MEMBERSHIP-019). |

### Approved member value and mutations

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| MEMBERSHIP-020 | Every active member must have a positive approved member value. An add that creates an active member, a rejoin, or a value change that leaves an active member with zero is denied with `InvalidApprovedValue`. | A zero-value add, rejoin, or value change is denied; a positive value succeeds; no active record has a zero approved member value. | Planned unit and fuzz test `test_approved_value` (MEMBERSHIP-020). |
| MEMBERSHIP-021 | An approved member value must be an integer number of base units in the token's base-unit amount type, with the same maximum as C-02 TOKEN-059 (`2^256 - 1`). The sum of all active approved member values must not exceed the maximum representable total supply documented by C-03 TOKEN-073. A value outside the amount type is denied at the interface boundary, not by this rule. A membership mutation that makes the active sum exceed that maximum is denied with `ActiveValueOverflow`. | A value of 1 is accepted; the maximum is accepted when the active sum remains at or below the maximum representable total supply; zero is denied; a mutation that keeps the active sum at the maximum succeeds; a mutation that exceeds it is denied; no value wraps or truncates. | Planned boundary and fuzz test `test_approved_value` (MEMBERSHIP-021). |
| MEMBERSHIP-022 | An inactive member must have no current approved member value. A read of an inactive member's approved member value must return zero. A rejoin must set a new positive approved member value. The value in force before removal is reported under MEMBERSHIP-032. | A removed member reads zero and is excluded from the total; a rejoin with a zero value is denied; a rejoin with a positive value succeeds; the removal event is verified by MEMBERSHIP-032. | Planned unit and integration test `test_remove_member` (MEMBERSHIP-022). |
| MEMBERSHIP-023 | An add-member action is allowed only for an address with no membership record or an inactive membership record. It must create an active record for a non-member or reactivate the existing inactive record; it must set a positive approved member value and apply the alias rules. An add for an active member is denied with `AlreadyActiveMember`. The mint effect is owned by C-05. | A non-member add creates one active record; an inactive add reactivates the same record; an active add is denied; the record count increases only for a non-member; C-04 defines no token effect. | Planned unit and integration test `test_add_member` (MEMBERSHIP-023). |
| MEMBERSHIP-024 | A change-member-value action is allowed only for an active member. It must set the new positive approved member value, must leave the alias and status unchanged, and must keep the active sum at or below the maximum representable total supply documented by C-03 TOKEN-073. A change for an inactive member is denied with `NotActiveMember`; a change for an address with no record is denied with `NotMember`. The mint or burn effect is owned by C-05. | An active value change succeeds and preserves alias and status; an inactive change is denied; a non-member change is denied; the active total changes by the value delta; C-04 defines no token effect. | Planned unit and integration test `test_change_member_value` (MEMBERSHIP-024). |
| MEMBERSHIP-025 | A remove-member action is allowed only for an active member. It must set the status to inactive, must set the current approved member value to zero, and must keep the alias and the record for history. A remove for an inactive member is denied with `NotActiveMember`; a remove for an address with no record is denied with `NotMember`. The removal burn and the execution-time value are owned by C-05; C-04 must not define the burn. | An active removal makes the record inactive with value zero and the alias retained; the active count and total decrease by the member's value; an inactive or non-member removal is denied; the removal event reports the prior value. | Planned unit and integration test `test_remove_member` (MEMBERSHIP-025). |

### Reads

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| MEMBERSHIP-026 | A read by address must return the membership record for a member, including the address, alias presence and value, status, and current approved member value, or must return a result that reports no membership record for an outsider. The read must not revert for absence and must change no state or emit no events. | Active and inactive records return the expected fields; an outsider returns a result that reports no membership record, not an error; no state or events change. | Planned unit test `test_registry_queries` (MEMBERSHIP-026). |
| MEMBERSHIP-027 | A read by alias must return at most one membership record. An absent alias must return a result that reports no membership record; the read must not revert and must not return a membership record. An alias belonging to an inactive member must resolve to that inactive record. A read must change no state and emit no events. | An active alias resolves; an inactive alias resolves; an absent alias reports no membership record, not an error; no duplicate result is returned; no state or events change. | Planned unit test `test_registry_queries` (MEMBERSHIP-027). |
| MEMBERSHIP-028 | The registry must expose the active member count and the total active approved member value. Both must equal the number and sum of the records whose status is active. A read must change no state and emit no events. | After each add, rejoin, value change, and removal, the count and total match the active records; inactive values are excluded; no state or events change. | Planned unit and invariant test `test_registry_queries` (MEMBERSHIP-028). |
| MEMBERSHIP-029 | Any address is allowed to read membership records, alias lookups, the active member count, and the total active approved member value. A read must not require membership or governance authorization. | An outsider and an inactive member read the same values as governance; reads succeed without membership; no events are emitted. | Planned access-control test `test_registry_queries` (MEMBERSHIP-029). |
| MEMBERSHIP-056 | The registry must expose a permissionless read of the active member address set: every address whose status is active, each returned exactly once in ascending address order, in one call at the block the call executes against, with no alias and no approved member value in the result. The read must not page, filter, truncate, or add an address, and a call that cannot return the complete set must fail rather than return a subset. It must change no state, emit no event, and require no membership or governance authorization. It extends the read surface of MEMBERSHIP-026 through MEMBERSHIP-029 and changes no record, count, or total. | Each active address appears exactly once in ascending order; an inactive address never appears; a community with zero active members returns an empty set; no alias or approved value is returned; an incomplete call fails and returns no subset; an outsider reads the same set as governance; no state or event changes. | Planned unit, boundary, and access-control test `test_membership_056_active_member_set` (MEMBERSHIP-056). |

### Events and denial

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| MEMBERSHIP-030 | A successful add of a non-member, a rejoin of an inactive member, or an initial registration must emit an activation event with the member address, the alias presence and value, and the approved member value. The event must imply active status. A rejoin must emit one activation event and no removal event. | An add, a rejoin, and an initial activation emit the event with the correct fields; a rejoin emits no removal event; a denied add emits no event. | Planned event and golden-vector test `test_membership_events` (MEMBERSHIP-030). |
| MEMBERSHIP-031 | A successful change of an approved member value, including a change to the same value, must emit a value-change event with the member address, the previous approved member value, and the new approved member value. It must not emit an activation event. | A value change, including a same-value change, emits one event with the previous and new values; no activation event is emitted; a denied change emits nothing. | Planned event test `test_membership_events` (MEMBERSHIP-031). |
| MEMBERSHIP-032 | A successful removal must emit a removal event with the member address and the approved member value in force immediately before removal. It must imply inactive status and must not emit a value-change event. | A removal emits one event with the prior value; no value-change event is emitted; a denied removal emits nothing. | Planned event test `test_membership_events` (MEMBERSHIP-032). |
| MEMBERSHIP-033 | Every successful membership mutation must emit exactly one membership event, except initial registration, which must emit exactly three activation events in ascending address order. A read and a denied mutation must emit no membership event. The events must be sufficient for an indexer to reconstruct current members, aliases, statuses, approved member values, active member count, and total active approved member value from genesis. | Event counts and order match; reads and denials emit none; replaying the events reconstructs the registry state; alias release on rejoin is inferable from the activation event. | Planned event and golden-vector test `test_membership_events` (MEMBERSHIP-033). |
| MEMBERSHIP-034 | When more than one denial condition holds, the registry must apply checks in this order: zero address; caller authorization; operation-specific record and status; alias validity; alias uniqueness; approved-member-value validity; maximum representable total supply. The first failing check determines the error. Initial registration must apply the zero-address and authorization checks first, then MEMBERSHIP-004–MEMBERSHIP-006; an initial-config violation after those checks is reported as `InvalidInitialMembers`. The interface boundary is outside this precedence: a value that does not decode as the token's base-unit amount type is rejected before it reaches the registry, so C-04 defines no registry error for it. The denial is atomic under MEMBERSHIP-003. | An unauthorized zero-address add reports `ZeroAddress`; an authorized add of an active member with an invalid alias reports `AlreadyActiveMember`; a value change for an inactive member with a zero value reports `NotActiveMember`; a removal of a non-member reports `NotMember`; an invalid alias that also duplicates an existing alias reports `InvalidAlias`; a duplicate alias with a zero value reports `AliasTaken`; an out-of-type value is rejected before any C-04 check and produces no registry error; state and events are unchanged under MEMBERSHIP-003. | Planned unit test `test_denial_precedence` (MEMBERSHIP-034). |

### Confirmed review edge cases

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| MEMBERSHIP-035 | An active member's approved member value is allowed to change to the same value. The change must emit `MemberValueChanged` with the previous and new values equal, must leave the active member count and the total active approved member value unchanged, and must leave the alias and status unchanged. C-05 observes a zero delta. | A change from `100 bu` to `100 bu` succeeds; one `MemberValueChanged` event reports `100 bu` and `100 bu`; the active count and total are unchanged; the alias and status are unchanged; no other membership event is emitted. | Planned unit and event test `test_same_value_change` (MEMBERSHIP-035). |
| MEMBERSHIP-036 | A removal is allowed to reduce the active member count to zero. C-04 must not impose a minimum active member count. A removal that leaves zero active members must set the removed record inactive with value zero and retain its alias. Any governance liveness rule for a community with zero active members is owned by C-08 and C-09. | In a community where the member being removed is the only active member, the removal succeeds; the active member count becomes `0`; the total active approved member value becomes `0 bu`; the record is inactive with value zero and its alias retained; no C-04 error is raised; C-08/C-09 own any liveness rule. | Planned unit and integration test `test_zero_active_members` (MEMBERSHIP-036). |

## Errors and events

### Errors

| Error | Raised when | State after denial |
|---|---|---|
| `UnauthorizedCaller` | A membership mutation is attempted by an address other than the factory during atomic creation or governance after creation. | No membership record, alias association, status, approved member value, active count, or total changes; no events. |
| `ZeroAddress` | A membership subject is the zero address. | No record is created or changed; no events. |
| `InvalidInitialMembers` | An initial registration is not exactly three distinct signers, or an initial alias is missing, invalid, or duplicated, or an initial approved member value is zero, or the initial active sum exceeds the maximum representable total supply documented by C-03 TOKEN-073, after the zero-address and authorization checks. | No community is created; no registry state or membership event is produced. |
| `AlreadyActiveMember` | An add targets an address whose record is already active. | No record, alias, status, value, count, or total changes; no events. |
| `NotMember` | A value change or removal targets an address with no membership record. | No record, alias, status, value, count, or total changes; no events. |
| `NotActiveMember` | A value change or removal targets an inactive member. | No record, alias, status, value, count, or total changes; no events. |
| `InvalidAlias` | A present alias in a post-creation add or rejoin is longer than 32 bytes, contains a character outside the allowed set, contains no letter or digit, or starts or ends with a space. An empty alias input is not present and follows MEMBERSHIP-014. | No record, alias association, status, value, count, or total changes; no events. |
| `AliasTaken` | A present alias in a post-creation add or rejoin equals the current alias of another membership record. | No record, alias association, status, value, count, or total changes; no events. |
| `InvalidApprovedValue` | An add, rejoin, or value change leaves an active member with a zero approved member value. | No record, alias, status, value, count, or total changes; no events. |
| `ActiveValueOverflow` | A membership mutation makes the sum of active approved member values exceed the maximum representable total supply documented by C-03 TOKEN-073. | No record, alias, status, value, count, or total changes; no events. |

The interface boundary rejects a value that does not decode as the token's base-unit amount type before the registry is reached. C-04 defines no registry error for out-of-type calldata, and the boundary is outside the denial precedence in MEMBERSHIP-034. Errors for token mint and burn are defined by C-03; proposal errors are defined by C-08 and C-09; ceremony errors are defined by C-11.

### Events

| Event | Emitted when | Data |
|---|---|---|
| `MemberActivated` | A non-member is added, an inactive member rejoins, or an initial member is registered. | The member address, the alias presence and value, and the approved member value. Active status is implied. A rejoin emits no removal event. |
| `MemberValueChanged` | An active member's approved member value changes. | The member address, the previous approved member value, and the new approved member value. |
| `MemberRemoved` | An active member is removed. | The member address and the approved member value in force immediately before removal. Inactive status is implied; the alias is retained. |

Event names are observable labels. Their ABI and encoding are out of scope. The events contain public membership data only; no private data is emitted.

## Invariants

1. **Unique address.** No community has two membership records for the same address. See MEMBERSHIP-008.
2. **Unique current alias.** No two membership records share a current alias, including inactive records. See MEMBERSHIP-016 and MEMBERSHIP-019.
3. **Initial membership.** At creation, exactly three distinct signers are active members. See MEMBERSHIP-004, MEMBERSHIP-005, and MEMBERSHIP-006.
4. **Active value.** Every active member has a positive approved member value within the token's base-unit amount type. See MEMBERSHIP-020 and MEMBERSHIP-021.
5. **Inactive value.** Every inactive member has a current approved member value of zero and is excluded from the active count and total. See MEMBERSHIP-022 and MEMBERSHIP-028.
6. **Active total.** The active member count equals the number of active records, the total active approved member value equals the sum of their values, and the total does not exceed the maximum representable total supply documented by C-03 TOKEN-073. See MEMBERSHIP-021 and MEMBERSHIP-028.
7. **Authority.** Only the factory during atomic creation and governance after creation mutate membership. No owner, admin, member, outsider, or other address has a bypass. See MEMBERSHIP-001 and MEMBERSHIP-002.
8. **Atomic denial.** A denied mutation changes no state and emits no events. See MEMBERSHIP-003 and MEMBERSHIP-034.
9. **Address identity.** An alias never authorizes an action, and every mutation and read is keyed by address or resolves an alias to an address. See MEMBERSHIP-017.
10. **No candidate state.** A candidate has no membership record and no registry status before execution. See MEMBERSHIP-010.
11. **Event completeness.** Every successful mutation emits exactly one membership event, except initial registration, which emits three activation events. See MEMBERSHIP-033.
12. **No foreign state.** The registry stores no token, rust, allowance, treasury, funding, proposal, vote, or snapshot state.
13. **No minimum active count.** The registry does not enforce a lower bound on the active member count; zero is a valid state. See MEMBERSHIP-036.

## Deterministic examples

Addresses `A1`, `B2`, `C3`, `D4`, `E5`, `F6`, and `X9` are distinct non-zero addresses, with `A1 < B2 < C3 < D4 < E5 < F6` in ascending address order. Values are in base units (`bu`). The examples use the 256-bit unsigned base-unit amount type fixed by C-02 TOKEN-059; the bound on the total active approved member value uses the maximum representable total supply documented by C-03 TOKEN-073. Supply changes are out of scope; the examples state only registry state.

### Example 1: Initial registration

**Input.** Create a community with signers `A1`, `B2`, and `C3`; aliases `alice`, `bob`, and `carol`; approved member values `100`, `200`, and `300 bu`.

**Expected.** Three active records. Active member count `3`. Total active approved member value `600 bu`. Alias `alice` resolves to `A1`, `bob` to `B2`, and `carol` to `C3`. Three `MemberActivated` events in the order `A1`, `B2`, `C3`, with the configured aliases and values. No `MemberRemoved` or `MemberValueChanged` event.

### Example 2: Add a member with an alias

**Input.** From the state of Example 1, governance adds `D4` with alias `dave` and approved member value `50 bu`.

**Expected.** `D4` is active with alias `dave` and value `50 bu`. Active member count `4`. Total active approved member value `650 bu`. Alias `dave` resolves to `D4`. One `MemberActivated` event for `D4`.

### Example 3: Add a member without an alias

**Input.** From the state of Example 2, governance adds `E5` with no alias and approved member value `25 bu`.

**Expected.** `E5` is active with no alias and value `25 bu`. Active member count `5`. Total active approved member value `675 bu`. A lookup by any absent alias reports no membership record; `E5` is readable by address. One `MemberActivated` event for `E5` with no alias.

### Example 4: Duplicate alias and case sensitivity

**Input.** From the state of Example 3, governance attempts to add `F6` with alias `dave` and value `10 bu`. In a separate attempt, governance adds `F6` with alias `Dave` and value `10 bu`.

**Expected.** The `dave` attempt is denied with `AliasTaken`; active count remains `5`, total remains `675 bu`, and no event is emitted. The `Dave` attempt succeeds because aliases are case-sensitive and `Dave` differs from `dave` by exact bytes; `Dave` resolves to `F6`.

### Example 5: Invalid aliases

**Input.** From the state of Example 4, governance attempts to add `X9` with each of these aliases and value `1 bu`: `josé` (non-ASCII), an alias of three space characters, `abcdefghijklmnopqrstuvwxyzabcdefg` (33 ASCII bytes), and an alias consisting of a leading space, `dave`, and a trailing space.

**Expected.** Each attempt is denied with `InvalidAlias`. No record is created for `X9`, the active count remains unchanged, the total remains unchanged, and no event is emitted.

### Example 6: Remove a member

**Input.** From the state of Example 4, governance removes `B2`, whose alias is `bob` and whose approved member value is `200 bu`.

**Expected.** `B2` is inactive. Its current approved member value is `0 bu`. Its alias `bob` is retained and resolves to the inactive record `B2`. Active member count decreases by one. Total active approved member value decreases by `200 bu`. One `MemberRemoved` event reports `B2` and `200 bu`. The removal burn is owned by C-05 and is not defined here.

### Example 7: Rejoin with a new alias

**Input.** From the state of Example 6, governance adds `B2` with alias `robert` and approved member value `150 bu`.

**Expected.** `B2` is active with alias `robert` and value `150 bu`. The previous alias `bob` is released and no longer resolves. Alias `robert` resolves to `B2`. Active member count increases by one. Total active approved member value increases by `150 bu`. One `MemberActivated` event for `B2` with `robert` and `150 bu`; no `MemberRemoved` event. The rejoin does not create a second record for `B2`.

### Example 8: Change an approved member value

**Input.** From the state of Example 7, governance changes the approved member value of `A1` from `100 bu` to `120 bu`.

**Expected.** `A1` remains active with alias `alice` and value `120 bu`. Active member count is unchanged. Total active approved member value increases by `20 bu`. One `MemberValueChanged` event reports `A1`, `100 bu`, and `120 bu`. No `MemberActivated` event. The mint effect is owned by C-05 and is not defined here.

### Example 9: Denied authorization and status transitions

**Input.** In a valid community where `A1` is active and `B2` is inactive, with all other members unchanged, an outsider `X9` attempts to add `X9`; governance attempts to change the approved member value of `B2`; governance attempts to add `A1`.

**Expected.** The outsider attempt is denied with `UnauthorizedCaller`. The `B2` value change is denied with `NotActiveMember`. The `A1` add is denied with `AlreadyActiveMember`. No state changes and no events are emitted in any of the three attempts.

### Example 10: Zero address and maximum representable total supply

**Input.** A creation attempt includes the zero address as a signer and two other distinct non-zero signers. A second creation attempt uses two zero-address signers and one non-zero signer. Separately, a community is created with `A1 = 2^256 - 3 bu`, `B2 = 1 bu`, and `C3 = 1 bu`; then governance attempts to add `D4` with `1 bu`.

**Expected.** Both zero-address creations are denied with `ZeroAddress`; the repeated zero does not change the error to `InvalidInitialMembers`. The community with `A1`, `B2`, and `C3` has total active approved member value `2^256 - 1 bu`. The `D4` add is denied with `ActiveValueOverflow`; no record is created for `D4`; the count and total are unchanged; no event is emitted.

### Example 11: Rejoin without an alias

**Input.** In a valid community where `B2` is inactive with no alias and value `0 bu`, with all other members unchanged, governance adds `B2` with no alias and approved member value `30 bu`.

**Expected.** `B2` is active with no alias and value `30 bu`. Active member count increases by one. Total active approved member value increases by `30 bu`. One `MemberActivated` event for `B2` with no alias and `30 bu`; no `MemberRemoved` event. The record count does not increase.

### Example 12: Alias boundaries

**Input.** In a valid community, governance adds `D4` with alias `12345` and value `1 bu`; then adds `E5` with alias `a-b.c'd` and value `1 bu`; then attempts to add `F6` with alias `---` and value `1 bu`; then attempts to add `X9` with alias `'` and value `1 bu`.

**Expected.** `12345` is accepted because it contains digits and no forbidden character. `a-b.c'd` is accepted because it contains letters, a hyphen, a period, and an apostrophe. `---` is denied with `InvalidAlias` because it contains no letter or digit. `'` is denied with `InvalidAlias` for the same reason. The denied attempts change no state and emit no events.

### Example 13: Single member at the maximum and an exact-bound change

**Input.** In a valid community with `A1 = 100 bu`, `B2 = 200 bu`, and `C3 = 300 bu`, governance removes `B2` and `C3`; then changes `A1` to `2^256 - 1 bu`; then attempts to add `D4` with `1 bu`.

**Expected.** After the removals, only `A1` is active with value `100 bu`; active member count is `1` and total active approved member value is `100 bu`. The change sets `A1` to `2^256 - 1 bu`; active member count remains `1` and total becomes `2^256 - 1 bu`; one `MemberValueChanged` event reports `A1`, `100 bu`, and `2^256 - 1 bu`. The `D4` add is denied with `ActiveValueOverflow`; the count and total are unchanged; no event is emitted. Removal burns are owned by C-05 and are not defined here.

### Example 14: Same-value change

**Input.** In a valid community where `A1` is active with alias `alice` and approved member value `120 bu`, governance changes the approved member value of `A1` to `120 bu`.

**Expected.** `A1` remains active with alias `alice` and value `120 bu`. Active member count and total active approved member value are unchanged. One `MemberValueChanged` event reports `A1`, `120 bu`, and `120 bu`; no `MemberActivated` event is emitted. C-05 observes a zero delta.

### Example 15: Remove the last active member

**Input.** In a valid community where `A1` is the only active member, with alias `alice` and approved member value `100 bu`, governance removes `A1`.

**Expected.** `A1` becomes inactive with current value `0 bu` and its alias `alice` retained. Active member count becomes `0`; total active approved member value becomes `0 bu`. One `MemberRemoved` event reports `A1` and `100 bu`. No C-04 error is raised. Any governance liveness rule for the zero-active-member state is owned by C-08 and C-09.

## Open decisions

None for v1. The alias domain, the inactive-value convention, the rejoin behavior, the initialization authority, the same-value change, and the zero-active-member state are fixed by MEMBERSHIP-001–MEMBERSHIP-036. A different domain, initialization authority, or same-value rule requires a new spec or ADR and explicit user approval. C-08 and C-09 own any liveness rule for the zero-active-member state.

### Deferred to other specs

- Supply effects of a join, a value change, and a removal: `C-05-membership-supply-changes/spec.md` (C-05) and `C-03-token-supply/spec.md` (C-03).
- Proposal lifecycle, snapshot, voting, thresholds, and execution: `C-08-governance-proposals/spec.md` (C-08).
- Allowed proposal types, action effects, and configuration bounds: `C-09-governance-actions/spec.md` (C-09).
- Treasury custody and proposal-bound spending: `C-06-treasury-custody-and-spending/spec.md` (C-06).
- Ceremony, factory authorization, and deployment: `C-11-factory-community-creation/spec.md` (C-11).
- Gas sponsorship and membership eligibility consumption: `C-07-funding-sponsorship/spec.md` (C-07).
- Token balances, rust, allowances, and supply: `C-01-token-rust/spec.md` (C-01), `C-02-token-erc20/spec.md` (C-02), and `C-03-token-supply/spec.md` (C-03).

## Test map

| Planned test | Requirement IDs | Type | Status |
|---|---|---|---|
| `test_initial_registration` | MEMBERSHIP-001, MEMBERSHIP-004, MEMBERSHIP-005, MEMBERSHIP-007 | Integration, event | Planned |
| `test_initial_aggregate_bound` | MEMBERSHIP-006, MEMBERSHIP-021 | Boundary, integration | Planned |
| `test_post_creation_authorization` | MEMBERSHIP-001, MEMBERSHIP-002, MEMBERSHIP-003 | Access control | Planned |
| `test_unique_address` | MEMBERSHIP-008, MEMBERSHIP-009 | Unit, fuzz, invariant | Planned |
| `test_initial_zero_repeated` | MEMBERSHIP-009, MEMBERSHIP-034 | Boundary | Planned |
| `test_status_semantics` | MEMBERSHIP-010, MEMBERSHIP-012, MEMBERSHIP-013 | Unit | Planned |
| `test_alias_optional_and_valid` | MEMBERSHIP-014, MEMBERSHIP-015 | Unit, fuzz | Planned |
| `test_alias_boundaries` | MEMBERSHIP-015 | Unit, boundary | Planned |
| `test_alias_uniqueness` | MEMBERSHIP-016, MEMBERSHIP-019 | Unit, invariant | Planned |
| `test_rejoin_without_alias` | MEMBERSHIP-014, MEMBERSHIP-019, MEMBERSHIP-023 | Unit, integration | Planned |
| `test_alias_not_identity` | MEMBERSHIP-017 | Unit | Planned |
| `test_alias_immutable` | MEMBERSHIP-018, MEMBERSHIP-019 | Unit | Planned |
| `test_approved_value` | MEMBERSHIP-020, MEMBERSHIP-021, MEMBERSHIP-022 | Unit, fuzz, boundary | Planned |
| `test_single_member_max_value` | MEMBERSHIP-006, MEMBERSHIP-021, MEMBERSHIP-024 | Boundary, integration | Planned |
| `test_add_member` | MEMBERSHIP-023 | Unit, integration | Planned |
| `test_change_member_value` | MEMBERSHIP-024 | Unit, integration | Planned |
| `test_remove_member` | MEMBERSHIP-013, MEMBERSHIP-022, MEMBERSHIP-025 | Unit, integration | Planned |
| `test_registry_queries` | MEMBERSHIP-011, MEMBERSHIP-026, MEMBERSHIP-027, MEMBERSHIP-028, MEMBERSHIP-029 | Unit, access control | Planned |
| `test_membership_056_active_member_set` | MEMBERSHIP-056 | Unit, boundary, access control | Planned |
| `test_absent_reads` | MEMBERSHIP-011, MEMBERSHIP-026, MEMBERSHIP-027 | Unit | Planned |
| `test_membership_events` | MEMBERSHIP-007, MEMBERSHIP-030, MEMBERSHIP-031, MEMBERSHIP-032, MEMBERSHIP-033 | Event, golden vector | Planned |
| `test_denial_precedence` | MEMBERSHIP-003, MEMBERSHIP-034 | Unit | Planned |
| `test_same_value_change` | MEMBERSHIP-035 | Unit, event | Planned |
| `test_zero_active_members` | MEMBERSHIP-036 | Unit, integration | Planned |
| `test_registry_invariants` | MEMBERSHIP-001–MEMBERSHIP-036 | Invariant | Planned |

## References

- [Docs constitution](../../constitution.md)
- [Spec conventions](../README.md)
- [Glossary](../../glossary.md)
- [Capability map](../capability-map.md)
- [Membership constitution](../../../contracts/membership/constitution.md)
- [Governance constitution](../../../contracts/governance/constitution.md)
- [Token constitution](../../../contracts/token/constitution.md)
- [Rust accrual, rate, and settlement](../C-01-token-rust/spec.md)
- [Token ERC-20 surface and spendable balance](../C-02-token-erc20/spec.md)
- [Authorized mint, burn, and supply conservation](../C-03-token-supply/spec.md)
- [Community creation flow](../../architecture/flows.md)
- [Member join and removal flow](../../architecture/flows.md)
- [Authority matrix](../../architecture/onchain.md)
- [Clarification log](../../clarification-log.md)
- [Product overview](../../overview.md)
- [Root `AGENTS.md`](../../../AGENTS.md)
