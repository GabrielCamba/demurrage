# Wallet membership and invitation flow

**Status:** accepted
**Area:** `WALLETFLOW`
**Requirement IDs:** WALLETFLOW-376–WALLETFLOW-439
**Last updated:** 2026-12-09

## Context

A community's membership is authoritative on chain, and a wallet holder needs two things around it: to see who belongs to the selected community, and to bring another wallet holder into contact with that community. `wallet/flows/` owns the state machine that provides both inside the community the holder already selected or, for an incoming invitation, the community the invitation names. It reads the member list, produces an invitation presentation, validates a received presentation as untrusted input, obtains consent, adds the community as a local record through C-21, and shows that a known member became inactive. It defines no protocol rule, no membership mutation, no proposal, no payload type, no signature, and no screen.

C-04 owns the membership registry: the address is the identity, one address has at most one record per community, the alias is optional and unique but never the identity, the status is `active` or `inactive`, every active member has an approved member value, and the record is never deleted. C-04 exposes the per-address record, the per-alias record, the active member count, the total active approved member value, and the active member address set (`MEMBERSHIP-056`). C-05 owns the supply effect of a join, a value change, and a removal, including the removal burn. C-08 and C-09 own proposals, allowed actions, thresholds, voting, and execution; C-26 owns the wallet governance flow that creates, previews, votes, and executes. C-27 consumes those owners and restates none of their rules.

Only community governance mutates membership after creation. An invitation therefore cannot add, activate, remove, or revalue a member. It shares the identity of a community and names the inviter. The wallet has no control that changes membership; it can only propose a change through C-26, which is outside this flow.

C-16 v1 defines exactly two QR payload types, the three-party ceremony and the proposal handoff; a membership invitation is not one of them (`SDKQR-001`, `SDKQR-006`, Q-146). C-22 scans only C-16 payloads and adds no invitation path (`WALLETQR-061`). C-27 therefore reuses the `Q-198` and `Q-207` pattern instead of reopening an accepted spec: a **membership invitation presentation** is a QR that carries only a chain ID, a canonical community address, and the inviter's canonical address, rendered and scanned by C-29, treated by C-27 as untrusted input, and confirmed visually. It is not a C-16 payload, C-22 does not scan it, and no third payload type and no new signed artifact are created. Because a `CommunityId` carries no chain ID, the chain is an explicit component of the presentation.

The wallet reads membership through C-21. The chain client exposes the complete active member address set as a complete-or-unavailable value with a block reference (`WALLETCORE-081`, backed by `MEMBERSHIP-056`) and exposes the membership status and approved value for one address (`WALLETCORE-050`). It exposes no alias read and no inactive-member enumeration. The list is composed of an active section taken exactly from that set and a local known section built from previously observed addresses; the known section never changes the active count. The list therefore shows addresses, status, and approved value, never an alias, and a known inactive member is shown only through a fresh per-address read. The alias display gap is reported in [Open decisions](#open-decisions) and does not reopen C-21.

This flow signs nothing. It has no signed artifact, no nonce, no deadline, no sponsored intent, and no pending submission. Adding a community writes only the C-21 local record; the chain remains the source of truth, and the record is a UX cache that reconciles. Offline, the invitation presentation is exchanged and validated, while the member list and the membership statuses require a read and are shown stale or unavailable.

The flow is versioned. A behavioral change creates a new requirement ID and retires the old one, and a breaking change to a state, a transition, the draft layout, the presentation contract, or the consent fields requires a major flow version and a spec update.

The decisions in this spec are recorded as Q-235 through Q-243 in the [clarification log](../../clarification-log.md). This spec is accepted and normative as of 2026-12-09. Requirement IDs are stable; a behavioral change creates a new ID and retires the old one.

## Scope and non-goals

**In scope**

- The closed membership state machine, its nine states, its three operations, and the resume matrix.
- Entry: the C-23 `ready` gate, the selected community for the list and the share, the invitation community for the accept, and the single-draft rule.
- The member list: two-section composition, source, completeness, fields, freshness, empty state, per-row unavailability, ordering, and the no-alias rule.
- The membership invitation presentation: components, canonical text, untrusted validation, chain and community resolution, inviter status, duplicates, and self-invitation.
- Sharing: the active-member condition, the inviter source, the presentation content, and the no-signature and no-notification rules.
- Accepting: the preview, the consent, the C-21 local add, the outcomes `added` and `already_present`, and the membership-status display.
- Removal visibility: the known member roster, the inactive condition, and the prohibition on history reconstruction and burn display.
- Persistence, restart, background, cancellation, and draft integrity.
- Offline behavior for the presentation and for the reads.
- Flow errors, owner-error surfacing, precedence, and recovery.
- Boundaries with C-04, C-05, C-08, C-09, C-13, C-16, C-21, C-22, C-23, C-25, C-26, C-29, and C-35.
- Invariants, deterministic examples, and the planned test map.

**Non-goals**

- The membership registry, address identity, alias domain and uniqueness, status, approved value, record history, and the registry reads. C-04 owns them; this flow consumes them.
- The supply effect of a join, a value change, and a removal, including the removal burn, the burn-account-first amount, the socialized shortfall, the burn cap, and forgiveness. C-05 owns them; this flow displays none of them.
- Creating, previewing, voting on, or executing a proposal, including an add-member, change-member-value, or remove-member proposal. C-08, C-09, and C-26 own them; this flow creates no proposal and offers no membership control.
- Key custody, derivation, secure storage, unlock, signing, gas estimation, broadcast, receipts, finality, pending submissions, and multi-community state. C-21 owns them.
- The QR envelope, the two v1 payload types, the checksum, and strict parsing. C-16 owns them.
- Scanning, scanner input validation, and scanner replay of C-16 payloads. C-22 owns them.
- Onboarding, the community list, the selection, backup, restore, and reset policy. C-23 owns them.
- Token transfers, amounts, balances, allowances, rust, treasury, and sponsorship. C-01, C-02, C-06, C-07, C-20, C-25, and C-28 own them.
- Cross-community membership, migration, exchange, swap, bridge, or conversion between community tokens.
- Screens, navigation, permissions, accessibility, screenshot protection, localization, and the concrete QR rendering and scanning. C-29 owns them.
- A local alias or a holder-defined address label. C-25 owns the local label in its own flow; this flow defines none.
- Ingestion, the read model, the public API, the dashboard, CI gates, and cross-stack scenarios. C-17, C-18, C-19, C-30, C-31, C-34, and C-35 own them.
- A new QR payload type, a new signed payload, a new protocol event, a new protocol error, or a new membership rule.
- Secrets, private keys, mnemonics, signed transactions, and production data.

## Actors and permissions

| Actor | Allowed | Denied |
|---|---|---|
| Wallet holder | Open the member list for the selected community; refresh it; share an invitation when the wallet is an active member; scan an invitation presentation; review it; consent to add the community; cancel before the add; remove a community through C-23 | Sign or authorize anything from this flow; add, activate, remove, or revalue a member; select a community from an invitation; add a community without consent; bypass the validation; export key material |
| Membership flow (C-27) | Own the membership state machine, the invitation draft, the list composition, the presentation validation, the inviter and invitee status labels, the consent, the C-21 add, the known member roster, the idempotent repeat, and the outcome | Read or hold key material; sign; submit a transaction; create a proposal or a vote; mutate membership; read a chain directly; compute a supply, a burn, or a status transition; define a C-16 payload type, a screen, or the QR encoding |
| Wallet core (C-21) | Read the active member address set and the per-address membership status and approved value; read the community labels; resolve the deployment binding and the community deployment; add and keep the local community record; surface its typed failures | Define a membership rule; choose a community for the holder; select a community; mutate membership |
| Wallet QR (C-22) | Scan and validate C-16 payloads | Scan or validate the membership invitation presentation, which is not a C-16 payload |
| SDK core (C-13) | Provide canonical address and chain-ID forms, `Result`, typed errors, the deployment registry, and the community lookup | Be redefined, hand-written, or deep-imported |
| Onboarding and list (C-23) | Report `ready`; own the community list and the selection; own the add or join entry that routes here | Be changed by C-27; be replaced by a membership state |
| Governance flow (C-26) | Own proposal creation, preview, vote, and execution, including an add-member proposal | Be called automatically by C-27; be replaced by an invitation |
| Membership contract (C-04) | Own the registry, the alias, the status, the approved value, the active set read, and the events | Be predicted, duplicated, or mutated by C-27 |
| Membership supply changes (C-05) | Own the supply effect and the removal burn | Be computed or displayed as a flow value |
| Android app (C-29) | Render the flow state and the list; render and scan the invitation presentation; capture consent; protect sensitive surfaces | Hold key material; change a state or a transition; decide membership; restate a protocol rule |
| E2E (C-35) | Drive the flow with fixtures, public test addresses, and a local chain | Treat a draft, a roster, or a cache as a source of truth; use a production key |

Only the wallet holder confirms the add. The flow orchestrates C-21 and never holds key material. Because the flow signs nothing, it requires no unlock session; it does require the C-23 `ready` state. Adding a community is a local state change with explicit consent, not a protocol write.

## State and data

| Item | Meaning |
|---|---|
| Membership operation | Exactly one of `members`, `share`, or `accept`. It is fixed when the operation starts and never changes inside the same run. |
| Invitation draft | The C-27-owned, non-secret, versioned local record of one in-progress `share` or `accept`: the operation, the chain, the community, the inviter, the last own-membership and inviter-membership status with their read reference or `unavailable`, the last outcome, and the flow version. It contains no key material, no mnemonic, no signature, no signed transaction, and no pending submission. |
| Membership invitation presentation | A C-29-rendered or C-29-scanned QR that carries only a chain ID, a canonical C-13 community address, and the inviter's canonical C-13 address. It is not a C-16 payload, it authorizes nothing, and C-27 treats it as untrusted input and confirms it visually. |
| Canonical invitation text | The decoded presentation text `chainId\|community\|inviter`: three components in that fixed order, one `\|` separator, no surrounding or embedded whitespace, and no other character. |
| Invitation intent | The tuple an `accept` operation acts on: chain, community, and inviter. It is the idempotency unit of the accept and is unchanged by a repeat. |
| Known member roster | The C-27-owned, non-authoritative local set of addresses observed in the active section of a successful member-list read for one `(chainId, communityId)` community. It is used only to decide which per-address status reads to perform for removal visibility. |
| Member row | One row of the active or known section: a canonical address, the status the owner read reports or `unverified`, and the approved member value or `unavailable`. |
| Active section | The rows built from the complete active member address set of the selected community, in the order the C-21 binding returns them. |
| Known section | The rows built from roster addresses that are absent from the current active set, in ascending canonical address order, each `inactive_member` when a fresh per-address read confirms inactive or `unverified` when that read is unavailable. |
| Empty list | The list state in which the active section and the known section are both empty. |
| Community scope | The `(chainId, communityId)` pair the operation acts on: the C-23 selection for `members` and `share`, the presentation for `accept`. |
| Read freshness | The flow classification of a value: `fresh` when it was obtained from C-21 in the current step and carries its block number and block timestamp, `stale` when it was carried from an earlier step or served from a cached record. C-21 owns how a read is performed and how finality is labeled; the flow decides only this classification. |
| List reference | The block number and block timestamp of the active-set read that produced the rendered list, or of the cached list when the list is stale. Every displayed row carries the list reference. |
| Read reference | The block number and block timestamp of a successful per-address membership read. A row whose read succeeded shows its read value with its read reference; a row whose read failed shows its placeholder with the list reference and no read reference. |
| Membership status label | The flow label for one address: `active_member`, `inactive_member`, `outsider`, or `unverified`, taken from the C-21 read or set to `unverified` when the read is unavailable. It is a display label, not a protocol state. |
| Membership outcome | The terminal result of a `share` or `accept`: `shared`, `added`, or `already_present`. It is flow state, not a protocol outcome. |
| Invitation draft store | The C-27-owned local persistence for invitation drafts and the known member roster, scoped to the wallet installation. |
| Flow version | The semantic version of the membership state machine, the draft layout, and the presentation contract. |

The glossary defines member, membership record, active member, inactive member, outsider, alias, removal burn, community ID, `CommunityId`, community address, wallet state record, community list entry, onboarding state, pending submission, finality, provisional, cache, source of truth, and private data. This spec uses those terms and does not redefine them. It adds `membership invitation presentation`, `invitation draft`, and `known member roster` to the glossary.

The invitation draft, the invitation intent, the outcome, and the C-21 community record are distinct. A draft exists before the add. An intent is the tuple the accept acts on. The C-21 record exists after the add. An outcome exists only after the operation resolves. The flow must not treat one as another.

The flow exposes exactly nine states: `idle`, `loading`, `reviewing`, `presenting`, `confirming`, `adding`, `resolved`, `cancelled`, and `failed`.

```mermaid
stateDiagram-v2
    [*] --> idle
    idle --> loading: members start
    idle --> reviewing: share with a fresh active status or accept with a validated presentation
    loading --> reviewing: complete set read
    loading --> failed: terminal read or flow denial
    reviewing --> loading: refresh members
    reviewing --> presenting: presentation previewed
    reviewing --> confirming: holder proceeds with an invitation
    reviewing --> resolved: members session ends
    reviewing --> failed: terminal denial
    presenting --> resolved: presentation ends
    confirming --> adding: consent
    adding --> resolved: record added or already present
    adding --> failed: C-21 denial
    loading --> cancelled: cancel
    reviewing --> cancelled: cancel
    presenting --> cancelled: cancel
    confirming --> cancelled: cancel
    resolved --> idle: session ends
    cancelled --> idle: start over
    failed --> idle: start over
```

The diagram is the closed transition set. Any other state, operation, or transition is denied with `MembershipStateDenied`. A restart in `presenting` or `adding` re-enters `reviewing` from the persisted draft, because the flow never persists a live presentation or an add in progress; a restart in `loading` loses the in-progress `members` read and returns to `idle`, so a new read is required.

| State | `members` | `share` | `accept` | Allowed exits |
|---|---|---|---|---|
| `idle` | No operation active. | No draft exists. | No draft exists. | `loading`, `reviewing`. |
| `loading` | The active set and the per-address reads are in progress. | Not reachable. | Not reachable. | `reviewing`, `failed`, `cancelled`. |
| `reviewing` | The list is shown with its list reference. | The presentation is composed and previewed. | The invitation is validated and previewed; consent is pending. | `loading`, `presenting`, `confirming`, `resolved`, `cancelled`, `failed`. |
| `presenting` | Not reachable. | The presentation is displayed for scanning. | Not reachable. | `resolved`, `cancelled`. |
| `confirming` | Not reachable. | Not reachable. | The holder is confirming the add; consent is pending. | `adding`, `cancelled`. |
| `adding` | Not reachable. | Not reachable. | C-21 is adding the local record. | `resolved`, `failed`. |
| `resolved` | The session ended with the list shown. | The presentation was dismissed after being shown. | The community was added or was already present. | `idle`. |
| `cancelled` | The operation was cancelled before completion. | Same. | Same. | `idle`. |
| `failed` | A terminal failure occurred; no list is claimed. | A terminal failure occurred; no presentation is claimed. | A terminal failure occurred; no record is claimed. | `idle`. |

### Resume matrix

A draft is usable only when C-23 reports `ready` and C-21 reports a usable identity (`locked` or `unlocked`). `uninitialized` and `reset` mean no usable identity. The matrix is normative; a cell that is not listed is a spec gap and is denied by review.

| Persisted state | C-23 not `ready` | C-21 no usable identity | C-21 `locked` or `unlocked` |
|---|---|---|---|
| `members` (no draft) | `OnboardingIncomplete`; no read, no rows | `OnboardingIncomplete`; no read, no rows | `idle`; a new list read is required |
| `share` in `reviewing` or `presenting` | `OnboardingIncomplete`; the draft is retained | `MembershipDraftInvalid`; the draft is cleared | Resume `reviewing`; a fresh active status read is required before presenting again |
| `accept` in `reviewing`, `confirming`, or `adding` | `OnboardingIncomplete`; the draft is retained | `MembershipDraftInvalid`; the draft is cleared | Resume `reviewing`; the add is not resumed and a fresh validation and consent are required |
| `resolved`, `cancelled`, `failed` | Terminal; clear on the next start | Terminal; clear on the next start | Terminal; clear on the next start |
| Unreadable or corrupt | `MembershipDraftInvalid`; recovery is start over | `MembershipDraftInvalid`; recovery is start over | `MembershipDraftInvalid`; recovery is start over |
| Flow version newer than the running flow | `MembershipFlowVersionUnsupported`; no membership action | `MembershipFlowVersionUnsupported`; no membership action | `MembershipFlowVersionUnsupported`; no membership action; the draft is not overwritten |

No cell produces an unlocked wallet, a fabricated list, a fabricated membership status, a fabricated community record, or a claimed membership.

## Requirements

### State machine and entry

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| WALLETFLOW-376 | The membership flow must expose exactly the nine states `idle`, `loading`, `reviewing`, `presenting`, `confirming`, `adding`, `resolved`, `cancelled`, and `failed`, and exactly the three operations `members`, `share`, and `accept`. Any other state, operation, or transition must be denied with `MembershipStateDenied`. | Each of the nine states is reachable by its defined transition; a tenth state and a fourth operation are denied; no state is entered outside the diagram. | Planned unit and state-machine test `test_walletflow_376_state_set` (WALLETFLOW-376). |
| WALLETFLOW-377 | The flow must allow only the transitions in the state diagram and the state table. It must not infer a transition from a stored value, a C-21 lifecycle state, a C-23 state, a scan result, or a timeout, and it must not skip a state or reuse a state across operations. | Every listed transition succeeds; a skipped or inferred transition is denied; a `share` run never enters a `members`-only path; no state is entered without its transition. | Planned unit and transition test `test_walletflow_377_transitions` (WALLETFLOW-377). |
| WALLETFLOW-378 | A membership operation must be allowed only when C-23 reports `ready`. A start in any other C-23 state must be denied with the C-23 `OnboardingIncomplete` and must create no draft; the flow reuses the code C-23 already applies to a protected action requested before `ready`, and this mapping changes nothing in C-23. Any other C-23 denial that C-23 raises on its own path must be surfaced unchanged and must not be reclassified. | A `ready` wallet starts; a non-`ready` wallet is denied with `OnboardingIncomplete`; any other C-23 code keeps its identity; no draft exists after the denial; no C-23 state or code is redefined. | Planned unit and boundary test `test_walletflow_378_ready_gate` (WALLETFLOW-378). |
| WALLETFLOW-379 | The `members` and `share` operations must act on the community that C-23 reports as selected when the operation starts; a start with no selected community must be denied with `MembershipCommunityRequired`. The `accept` operation must act on the community carried by the invitation presentation and must not substitute the selected community, a name, a symbol, or a discovered community. | The list and the share carry the selected `(chainId, communityId)`; an accept carries the presentation community even when another community is selected; a start with no selection is denied; no name or symbol resolves a community. | Planned unit and boundary test `test_walletflow_379_community_scope` (WALLETFLOW-379). |
| WALLETFLOW-380 | No membership operation is allowed to change the C-23 community selection. Adding a community through `accept` must not select it, deselect another community, or change the selection pointer, and the flow must not offer a control that selects a community. | The selection before and after an accept is identical; no selection operation exists; the added community appears in the C-23 list only through the C-21 record. | Planned unit and invariant test `test_walletflow_380_selection_unchanged` (WALLETFLOW-380). |
| WALLETFLOW-381 | The flow must sign nothing and must require no unlock session. The list read, the presentation display, and the invitation preview must be allowed while the wallet is locked; the add must require explicit consent but must not require an unlock. Any C-21 denial that C-21 raises on its own path must be surfaced unchanged. | With a locked wallet, the list, the share, and the accept are reachable; no signature is requested anywhere in the flow; no C-21 signing error is produced by a flow action; a C-21 read denial keeps its owner code. | Planned unit and boundary test `test_walletflow_381_no_session` (WALLETFLOW-381). |
| WALLETFLOW-382 | The flow must not read, copy, retain, persist, log, render, or transmit a mnemonic, a private key, a seed, an unlock session, a signature, a signed transaction, or a pending submission. No draft, roster, error, or log is allowed to contain key material. | A flow-state dump, the draft, and the roster contain no key material and no signed artifact; a planted secret is absent from logs; no flow action produces a signature or a pending record. | Planned unit and security test `test_walletflow_382_no_secrets` (WALLETFLOW-382). |
| WALLETFLOW-383 | The flow must not define or emit an on-chain event, a protocol error, an action type, a proposal payload, a QR payload type, a membership record, a status transition, an approved member value, a supply, a burn, a proposal, a vote, a tally, a threshold, or an execution. It must consume the owner types, reads, labels, and errors. | A review finds no protocol event, error, action, payload type, membership rule, supply value, burn, proposal, vote, tally, threshold, or execution in the flow; every value comes from an owner surface; no event is emitted. | Planned review and boundary test `test_walletflow_383_no_protocol_definitions` (WALLETFLOW-383). |
| WALLETFLOW-384 | The flow must carry a semantic version. A breaking change to a state, a transition, the draft layout, the presentation contract, the roster layout, the freshness rule, or the consent fields must require a major version and a spec update to this document. | The version is stored in the draft; a breaking change without a major version and a spec update fails review; a compatible change keeps the major version. | Planned review and compatibility test `test_walletflow_384_flow_version` (WALLETFLOW-384). |
| WALLETFLOW-385 | A wallet installation must have at most one active invitation draft. A second `share` or `accept` start while a draft is active must be denied with `MembershipDraftActive`, and the existing draft must be unchanged. A `members` run creates no draft and is not blocked by an invitation draft. | One invitation draft is active; a second start is denied; the existing draft is unchanged; a list run coexists with an invitation draft and creates none. | Planned unit and invariant test `test_walletflow_385_single_draft` (WALLETFLOW-385). |

### Member list

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| WALLETFLOW-386 | The member list must be read for the selected community only, never for another community, and must be composed of exactly two sections: an active section and a known section. The active section must contain exactly the addresses of a fresh C-21 read of the complete active member address set (`WALLETCORE-081`, backed by `MEMBERSHIP-056`), and the known section must contain only roster addresses that are absent from that set. Each row's status and approved member value must come from the C-21 per-address membership read (`WALLETCORE-050`). The known member roster must never be the source of the active section, and a value keyed by another community must be treated as absent. | The active section equals the active set of the selected community; the known section contains only roster addresses absent from it; no address appears in both sections; a value of another community is never served; no address is resolved by name. | Planned integration and isolation test `test_walletflow_386_list_source` (WALLETFLOW-386). |
| WALLETFLOW-387 | The active set read must be complete or unavailable. The active section must not page, filter, truncate, sort, or complete the set, and an incomplete read must not be presented as a shorter active section. A read that cannot return the complete set must be treated as unavailable under WALLETFLOW-393. | A complete set is shown; a truncated or partial read is not shown; no paging or filtering exists; the active row count equals the read set. | Planned unit and failure test `test_walletflow_387_complete_set` (WALLETFLOW-387). |
| WALLETFLOW-388 | Every row, in either section, must show exactly the canonical address, the membership status label, and the approved member value. It must not show an alias, a token balance, an allowance, a vote, a proposal, a rust value, or any other per-member field. | Each row has the three fields; no alias, balance, allowance, vote, proposal, or rust field appears; a request for another field resolves to its owner spec. | Planned unit and UI-state test `test_walletflow_388_row_fields` (WALLETFLOW-388). |
| WALLETFLOW-389 | The flow must not display an alias as chain membership data, must not infer or fabricate an alias, and must not read the C-04 alias query directly. C-21 exposes no alias read, and this flow defines no local alias or label. | No alias appears in a row; an absent alias read produces no alias; no C-04 alias query is called; a label is not treated as an alias. | Planned boundary and negative test `test_walletflow_389_no_alias` (WALLETFLOW-389). |
| WALLETFLOW-390 | Every displayed row must carry the list reference of the rendered list. A row whose per-address read succeeded must also carry its own read reference. A value obtained in the current step is `fresh`; a value carried from an earlier step or a cache is `stale` and must be labelled as such. A row whose read failed is a placeholder: it must show `unverified` or `unavailable` with the list reference, must carry no read reference, and must never be given a fabricated reference. A row with no list reference must not be displayed. | Every displayed row shows the list reference; a successful read value also shows its read reference; a placeholder shows the list reference and no read reference; no fabricated reference appears; fresh and stale values are labelled correctly. | Planned unit and freshness test `test_walletflow_390_freshness` (WALLETFLOW-390). |
| WALLETFLOW-391 | An active set that is available and empty must be shown as a valid empty active section, not as an error and not as unavailable. The list is in the empty state only when the active section and the known section are both empty. A community with zero active members and no known inactive address must render the empty state; a zero-member community with a known inactive address must render the known section and must not be reported as empty or as a read failure. | A zero-member community with no known inactive address yields the empty state; with a known inactive address it yields the known section; neither is a read failure; empty and unavailable remain distinct. | Planned unit and boundary test `test_walletflow_391_empty_list` (WALLETFLOW-391). |
| WALLETFLOW-392 | When the per-address membership read of one row fails, that row must show `unverified` for the status and `unavailable` for the approved value, must carry the list reference, and must carry no read reference. The value must not be shown as zero, as active, or as inactive, and the other rows must remain unaffected. | One failed per-address read yields `unverified` and `unavailable` on that row; the row carries the list reference and no read reference; the value is not zero; the other rows keep their read values and read references; no retry fabricates a value. | Planned unit and failure test `test_walletflow_392_row_unavailable` (WALLETFLOW-392). |
| WALLETFLOW-393 | When the complete active set read is unavailable and no cached list exists, the flow must deny the list with `MembershipListUnavailable` and must show no row. When a cached list exists, the flow is allowed to show it as `stale` under WALLETFLOW-390 and must not present it as current; the cached list's list reference is its stored block reference. | No set and no cache yields `MembershipListUnavailable` with no rows; a cache yields a stale list with its list reference; no row is invented; a refresh restores a fresh list. | Planned unit and offline test `test_walletflow_393_list_unavailable` (WALLETFLOW-393). |
| WALLETFLOW-394 | The active section must preserve the address order the C-21 binding returns and must not add, deduplicate, filter, or reorder it. The known section must be ordered by ascending canonical address. Each address must appear at most once across the whole list and never in both sections; a roster address that is present in the active set must appear only in the active section. The wallet address must not be injected or removed for display. | The active order equals the binding order; the known rows are in ascending address order; no address appears twice or in both sections; a roster address present in the active set has no known row; the wallet address is neither added nor removed. | Planned unit and invariant test `test_walletflow_394_order_and_identity` (WALLETFLOW-394). |
| WALLETFLOW-395 | Reading the member list must require no membership, no governance authorization, and no unlock session. Any `ready` wallet with a selected community must see the same active section as an active member sees; the known section is local to the reading wallet and is allowed to differ. An outsider must not be denied the list. | An outsider, an inactive member, and an active member read the same active section; the known section is local; the read succeeds while locked; no membership read gates the list. | Planned access-control test `test_walletflow_395_public_list` (WALLETFLOW-395). |

### Invitation presentation

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| WALLETFLOW-396 | A membership invitation presentation must carry exactly three components in the fixed order chain ID, community address, and inviter address, encoded as the canonical invitation text `chainId\|community\|inviter` with one `\|` separator, no whitespace, and no other character. It must not carry a name, a symbol, an alias, an approved member value, a membership claim, an invitee field, an amount, a memo, a nonce, a deadline, or a signature. | The canonical text validates; a fourth component or any listed extra field is denied; a missing component is denied; the presentation authorizes nothing. | Planned unit and boundary test `test_walletflow_396_presentation_fields` (WALLETFLOW-396). |
| WALLETFLOW-397 | The presentation must not be a C-16 payload, must not be encoded or decoded through the C-16 codec, and must not be scanned by C-22. C-29 must render and scan it and deliver the decoded text; the flow must treat that text as untrusted until it passes WALLETFLOW-398 through WALLETFLOW-401. | No C-16 type or codec call exists; C-22 is not invoked; C-29 delivers the text; every value is validated before use; no payload type is added. | Planned review and boundary test `test_walletflow_397_not_c16` (WALLETFLOW-397). |
| WALLETFLOW-398 | The flow must validate the decoded text into exactly three non-empty components, must require a canonical chain ID and two canonical C-13 addresses, and must deny a missing, extra, empty, non-canonical, padded, or whitespace-bearing component with `MembershipInvitationInvalid` and no partial value. | A canonical text validates; each malformed form is denied; no partial component is used; no community or inviter is added after a denial. | Planned unit and fuzz test `test_walletflow_398_invitation_validation` (WALLETFLOW-398). |
| WALLETFLOW-399 | The zero address must be denied as the community and as the inviter with `MembershipInvitationInvalid`. A presentation with a zero component must create no draft, show no community, and add no record. | A zero community and a zero inviter are denied; no draft or record exists; no community detail is displayed after the denial. | Planned unit and negative test `test_walletflow_399_zero_component` (WALLETFLOW-399). |
| WALLETFLOW-400 | The chain ID must be a positive canonical decimal integer with no sign, no leading zero, and no whitespace, and it must resolve a C-21 deployment binding. A chain with no binding must surface the C-21 `ChainNotConfigured` unchanged, and the flow must not fall back to another chain or infer a chain from the community. | A positive canonical chain ID with a binding validates; a zero, negative, leading-zero, or padded chain ID is denied with `MembershipInvitationInvalid`; a chain without a binding surfaces `ChainNotConfigured`; no fallback chain is used. | Planned unit and boundary test `test_walletflow_400_chain_component` (WALLETFLOW-400). |
| WALLETFLOW-401 | The community must resolve through the C-13 `CommunityDeployment` view inside the deployment binding selected by the presentation's chain ID, through C-21. An absent or invalid community must surface the C-13 failure unchanged, and the flow must not derive an address, scan the factory registry, hardcode an address, or substitute the selected community. | A present community resolves; an absent community keeps its C-13 code; no address is derived or scanned; the selected community is never substituted. | Planned integration and negative test `test_walletflow_401_community_resolution` (WALLETFLOW-401). |
| WALLETFLOW-402 | The inviter component must be displayed as a declaration, never as verified authorization. The flow must read the inviter's membership status through C-21 when the read is available and label it `active_member`, `inactive_member`, or `outsider` as the owner reports it; when the read is unavailable or does not distinguish a membership record from no record, it must label the inviter `unverified`. The flow must not deny an invitation solely because the inviter is inactive or an outsider, and must not claim the inviter is a member without the read. | An active inviter is labelled active; an inactive and an outsider inviter are labelled and not denied; an unavailable or non-distinguishing read yields `unverified`; the presentation is never treated as proof of membership. | Planned unit and boundary test `test_walletflow_402_inviter_status` (WALLETFLOW-402). |
| WALLETFLOW-403 | Repeating an accept for an invitation whose `(chainId, communityId)` record already exists must create no second record, must not request a second add from C-21, and must produce the outcome `already_present` without an error. The invitation intent must be unchanged by the repeat. | A first accept yields `added`; a repeat yields `already_present`; one record exists; no second add is requested; no error is raised. | Planned unit and idempotency test `test_walletflow_403_duplicate_accept` (WALLETFLOW-403). |
| WALLETFLOW-404 | A self-invitation, where the inviter component equals the wallet's own address, must be allowed, marked `self`, and must add the community only when it is absent. It must not be displayed as proof that the wallet is a member, and the wallet's membership status must still come from the C-21 read. | A self-invitation validates, is marked `self`, and adds an absent community; no membership claim is shown; the status still comes from the read; an existing record yields `already_present`. | Planned unit and boundary test `test_walletflow_404_self_invitation` (WALLETFLOW-404). |
| WALLETFLOW-405 | The presentation must not carry, reserve, propose, or display an alias. The flow must not derive an alias from the inviter or the community, and the alias of any member is set only by an add-member proposal handled by C-26 under the C-09 payload. | No alias appears in the presentation or the preview; no alias is reserved or proposed; a membership add by proposal remains the only alias path. | Planned boundary and negative test `test_walletflow_405_no_alias_invitation` (WALLETFLOW-405). |

### Sharing an invitation

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| WALLETFLOW-406 | A `share` must require a selected community and a fresh C-21 read of the wallet's own membership status for that community, and it must be allowed only when that read reports `active_member`. A non-active status must deny the share with `MembershipNotActiveMember`, and an unavailable read must deny it with `MembershipStatusUnavailable`. | An active wallet shares; an inactive member and an outsider are denied with the flow code; an unavailable read is denied with `MembershipStatusUnavailable`; no presentation is produced on denial. | Planned unit and negative test `test_walletflow_406_share_gate` (WALLETFLOW-406). |
| WALLETFLOW-407 | The inviter component of a shared presentation must be the wallet's own address as C-21 reports it, in canonical C-13 form. The flow must not accept a typed-in inviter, a per-community address, another member's address, or an address from a cache as the inviter. | The inviter equals the C-21 wallet address; a typed-in or substituted inviter is denied; no per-community address is derived; the canonical form is used. | Planned unit and invariant test `test_walletflow_407_inviter_source` (WALLETFLOW-407). |
| WALLETFLOW-408 | The shared presentation must be built only from the chain ID, the community address, and the inviter address. It must not include the community configuration, name, symbol, alias, approved value, balance, membership count, or a proposal identifier. | The text has exactly the three components; each listed extra field is absent; the same inputs produce the same canonical text. | Planned unit and golden-vector test `test_walletflow_408_presentation_content` (WALLETFLOW-408). |
| WALLETFLOW-409 | A `share` must produce no signature, no transaction, no pending submission, no chain write, and no membership change, and it must not create a proposal or a vote. It writes only the invitation draft, and its outcome is `shared`. | No signature, transaction, pending record, proposal, vote, or membership effect exists after a share; only the draft is written; the outcome is `shared`; the chain is unchanged. | Planned integration and boundary test `test_walletflow_409_share_no_effect` (WALLETFLOW-409). |
| WALLETFLOW-410 | A `share` must not add the invitee to the community, must not contact the invitee, must not notify the protocol, and must not claim or display that the invitee joined. The protocol defines no invitation event and no invitation record. | No member is added; no network call targets the invitee; no event or record exists; no joined claim appears; the invitation grants nothing. | Planned unit and invariant test `test_walletflow_410_no_invitee_effect` (WALLETFLOW-410). |
| WALLETFLOW-411 | Sharing must require the fresh active status read of WALLETFLOW-406, so an offline `share` must be denied with `MembershipStatusUnavailable`. A cached or stale status must not authorize a share, and the flow must not present a stale-status invitation as a current one. | With every network primitive failing, no presentation is produced; a cached status does not authorize a share; the denial is typed; a refresh restores sharing. | Planned unit and offline test `test_walletflow_411_offline_share` (WALLETFLOW-411). |

### Accepting an invitation

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| WALLETFLOW-412 | An `accept` must start only from a decoded presentation text delivered by C-29 and must run WALLETFLOW-398 through WALLETFLOW-401 before showing any chain-derived value or writing any record. A validation failure must leave the flow with no draft and must show no community detail. C-22 must not be invoked. | A valid text enters `reviewing`; each invalid text is denied with no draft; no chain-derived value is shown before validation; C-22 is never called. | Planned unit and failure test `test_walletflow_412_accept_entry` (WALLETFLOW-412). |
| WALLETFLOW-413 | The invitation preview must show the chain, the community address, the community name and symbol when the C-21 read succeeds, the inviter address and status, the invitee's own membership status when the read succeeds, and an explicit statement that adding the community grants no membership, no voting right, and no gas sponsorship, and that membership is decided only by community governance under C-08, C-09, and C-26. A field is present when the preview shows its labeled field; the admitted `unavailable` and `unverified` values are present values, not missing fields. A missing labeled field, or a value other than a read value or an admitted `unavailable` or `unverified` label, must block the transition to `confirming`. | Every listed field is present, including an admitted `unavailable` or `unverified` value; a truly omitted field or an unadmitted value blocks the confirmation; the statement is present; no membership is implied. | Planned unit and UI-state test `test_walletflow_413_accept_preview` (WALLETFLOW-413). |
| WALLETFLOW-414 | When the community name or symbol read is unavailable, the preview must show it as `unavailable` and must not take a label from the presentation, a cache, or a guess. The add must remain allowed without a label, because the label is display data only. | An unavailable label is shown as `unavailable`; no label is taken from the presentation or fabricated; the add proceeds; the community address remains the identity. | Planned unit and failure test `test_walletflow_414_label_unavailable` (WALLETFLOW-414). |
| WALLETFLOW-415 | The add must require an explicit holder consent after the preview, and a missing consent must be denied with `MembershipConsentRequired` without writing a record. The consent must show the chain, the community address, the inviter, and the statement of WALLETFLOW-413, and must offer cancel. | A consented add proceeds; an unconsented add is denied; every listed consent field is shown; cancel is available; no record exists after an unconsented request. | Planned unit and security test `test_walletflow_415_consent` (WALLETFLOW-415). |
| WALLETFLOW-416 | The community record must be added only through C-21 and only after consent. The flow must create or use exactly one local record per `(chainId, communityId)`, must not select it, and must not write any other C-21 state. | The record is created through C-21; one record exists; the selection is unchanged; no other C-21 state is written; a direct write path is absent. | Planned integration test `test_walletflow_416_local_add` (WALLETFLOW-416). |
| WALLETFLOW-417 | Adding a community must have no on-chain effect: no transaction, no signature, no proposal, no vote, no membership mutation, no approved-value change, no supply effect, no removal burn, and no gas cost. The flow must not claim any of them. | The chain is unchanged; no transaction or signature exists; no proposal, vote, membership, supply, or burn effect is claimed; no gas is estimated or displayed. | Planned integration and boundary test `test_walletflow_417_add_no_chain_effect` (WALLETFLOW-417). |
| WALLETFLOW-418 | The accept outcome must be exactly `added` when C-21 creates the record and `already_present` when the record already exists. A C-21 failure must leave the flow in `failed` with the owner error surfaced unchanged, must claim no record, and must not retry automatically. | A new record yields `added`; an existing record yields `already_present`; a C-21 failure keeps its code and yields no record claim; no automatic retry occurs. | Planned unit and integration test `test_walletflow_418_add_outcome` (WALLETFLOW-418). |
| WALLETFLOW-419 | The invitee's membership status must be shown as `active_member`, `inactive_member`, `outsider`, or `unverified`, taken from the C-21 read or set to `unverified` when the read is unavailable or does not distinguish a membership record from no record. The flow must never claim membership from the invitation, the add, the inviter's status, or a cached value, and an active status must be shown as read, not assumed. | Each label comes from its read; an unavailable or non-distinguishing read yields `unverified`; no membership is claimed from the invitation or the add; an active member who accepts sees `active_member`. | Planned unit and boundary test `test_walletflow_419_invitee_status` (WALLETFLOW-419). |
| WALLETFLOW-420 | An accept is allowed to complete offline only when the presentation validates and the community resolves without a network call. Offline, the name, symbol, inviter status, and invitee status must be shown as `unavailable` or `unverified` with no fabricated value, and the add must still require consent. When the C-13 resolution is unavailable, the flow must surface that failure and add no record. | A resolvable invitation is accepted offline with unavailable labels; no label or status is fabricated; consent is still required; an unresolvable community is denied with its owner failure. | Planned unit and offline test `test_walletflow_420_offline_accept` (WALLETFLOW-420). |
| WALLETFLOW-421 | An accept must not open C-26, create a proposal, cast a vote, transfer a token, pay gas, or request sponsorship, and it must not navigate automatically to another flow. Membership remains a separate governance decision that the holder starts under C-26. | No C-26 operation, proposal, vote, transfer, payment, or sponsorship occurs; no automatic navigation exists; the separate C-26 path remains available. | Planned boundary test `test_walletflow_421_no_other_flow` (WALLETFLOW-421). |

### Removal visibility

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| WALLETFLOW-422 | The known member roster must be C-27-owned, non-secret, installation-scoped, and keyed by `(chainId, communityId)`. It must be appended only with addresses observed in the active section of a successful complete active-set read, must never be the source of the active section, and must never be shared, synchronized, or restored onto another installation. | The roster grows only from successful active-set reads; it is never the source; it is installation-scoped; no upload or restore path exists; a roster entry of another community is absent. | Planned unit and security test `test_walletflow_422_roster_source` (WALLETFLOW-422). |
| WALLETFLOW-423 | A known row is allowed to appear in the known section only when its address is in the roster and absent from the current active set, and it must be ordered there by ascending canonical address. Its status must be `inactive_member` only when a fresh per-address C-21 read reports inactive; when that read is unavailable it must be `unverified` and carry the list reference with no read reference. Absence from the active set alone must never be displayed as removal, and a roster address present in the active set must not produce a known row. | An inactive read on a known absent address shows `inactive_member` in the known section with its read reference; an unavailable read shows `unverified` with the list reference and no read reference; a roster address present in the active set has no known row; no removal is inferred from absence. | Planned unit and invariant test `test_walletflow_423_removal_visibility` (WALLETFLOW-423). |
| WALLETFLOW-424 | The flow must not compute or display a removal burn, a burned amount, a forgiven amount, a supply change, an approved-value history, or a status transition. It must show only the current status and the current approved member value that the owner read returns. Removal effects remain C-04 and C-05. | No burn, supply, history, or transition value appears; the row shows the read status and value; an inactive member reads the value the owner returns, which is zero under C-04; no C-05 computation exists. | Planned boundary test `test_walletflow_424_no_removal_effects` (WALLETFLOW-424). |
| WALLETFLOW-425 | The flow must not reconstruct membership history, must not decode membership events, must not depend on C-17, C-18, or C-19, and must not enumerate inactive members. Removal visibility must come only from the roster and the fresh per-address read. | No event decode, indexer, API, or history reconstruction exists; no inactive enumeration exists; only known addresses are queried; no removed list is fabricated. | Planned boundary and review test `test_walletflow_425_no_history` (WALLETFLOW-425). |
| WALLETFLOW-426 | The roster must be cleared for a community when the C-23 removal deletes that community's C-21 record, and on a wallet reset. Removing one community must not clear another community's roster, and the roster must never be included in a key-material backup. | A community removal clears only its roster; another community's roster remains; a reset clears all; no backup contains a roster. | Planned unit and integration test `test_walletflow_426_roster_clear` (WALLETFLOW-426). |

### Persistence, cancellation, and errors

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| WALLETFLOW-427 | The invitation draft must contain only the operation, the chain, the community, the inviter, the last own-membership and inviter-membership status with their block reference or `unavailable`, the last outcome, and the flow version. It must contain no mnemonic, private key, seed, unlock session, signature, signed transaction, pending submission, name, or symbol. | The draft schema has only the listed fields; a secret scan finds no key material or signed artifact; no name, symbol, or pending record is stored. | Planned unit and security test `test_walletflow_427_draft_fields` (WALLETFLOW-427). |
| WALLETFLOW-428 | The draft must persist across an app restart and resume to exactly the state the resume matrix defines. The flow must not fabricate progress from a C-21 lifecycle state or a C-23 marker, must re-verify the flow version, the community scope, and the operation, and must not resume an add in progress. | Each matrix cell produces its defined state or error; no progress is fabricated; an add is never resumed; a version, scope, or operation mismatch is denied. | Planned unit and restart test `test_walletflow_428_resume` (WALLETFLOW-428). |
| WALLETFLOW-429 | An unreadable, corrupt, or inconsistent draft must be denied with `MembershipDraftInvalid` and must not serve a partial draft or fabricate a state; recovery is to start over. A stored flow version newer than the running flow must deny membership actions with `MembershipFlowVersionUnsupported` and must not overwrite, reinterpret, or downgrade the draft. A draft-store failure must deny with `MembershipStorageUnavailable` and must not fall back to an in-memory or plaintext store. | A corrupt draft is denied with `MembershipDraftInvalid`; a newer version is denied and preserved; a store failure yields `MembershipStorageUnavailable`; no partial draft or plaintext fallback exists. | Planned unit and failure test `test_walletflow_429_draft_integrity` (WALLETFLOW-429). |
| WALLETFLOW-430 | Cancellation must be allowed in `loading`, `reviewing`, `presenting`, and `confirming`, must require an explicit holder confirmation, and must clear the draft. An unconfirmed cancel must be denied with `MembershipConsentRequired`. A cancel in `adding` must be denied with `MembershipCancelDenied`, and a cancel must never delete a C-21 community record. | A confirmed cancel clears the draft in the four states; an unconfirmed cancel changes nothing; a cancel in `adding` is denied; no community record is deleted. | Planned unit and state-machine test `test_walletflow_430_cancel` (WALLETFLOW-430). |
| WALLETFLOW-431 | Every flow failure must map to a typed flow error with a recovery action, and silent failure is denied. The flow must not throw an expected denial and must not return a partial list, a partial draft, a partial preview, or a claimed outcome. | Each failure has a category and a recovery action; a swallowed failure fails the test; no expected denial is thrown; no partial value is returned. | Planned unit and error-surface test `test_walletflow_431_typed_errors` (WALLETFLOW-431). |
| WALLETFLOW-432 | A C-13, C-21, or C-23 denial must be surfaced unchanged and must not be renamed, wrapped, translated, or replaced by a flow category, and must not be classified by message text or error-name substring. | Each owner denial keeps its code and fields; no flow wrapper replaces it; no string matching exists; a changed message does not change classification. | Planned unit and boundary test `test_walletflow_432_owner_errors` (WALLETFLOW-432). |
| WALLETFLOW-433 | When more than one condition fails, the flow must report the first failure in this order: (1) state, operation, transition, and draft-active; (2) C-23 readiness; (3) draft validity, flow version, and storage; (4) community scope and the chain binding; (5) invitation or presentation validation and community resolution; (6) list availability and membership status; (7) consent and the add gate; (8) the C-21 add result. | Overlapping failures report the earliest category; the order is independent of input order; no string matching is used; each category is exercised. | Planned unit and fuzz test `test_walletflow_433_error_precedence` (WALLETFLOW-433). |
| WALLETFLOW-434 | The flow must not emit telemetry or analytics containing an address, an alias, a community ID, an inviter, a membership status, a presentation, or key material. A log and a crash report must exclude the same fields, and the flow must not depend on a telemetry sink. | No emitted event carries a listed field; a planted address, inviter, or status is absent from logs and crashes; no telemetry dependency exists. | Planned unit and security test `test_walletflow_434_no_telemetry` (WALLETFLOW-434). |
| WALLETFLOW-435 | Moving to the background must preserve the draft and must not advance an operation. On return the flow must re-verify C-23 readiness, the flow version, the community scope, and the operation, and must require a fresh validation and consent before an add. The flow must not fabricate a session or an unlock. | Background preserves the draft and advances nothing; on return the checks run; a fresh consent is required; no session or unlock is fabricated. | Planned unit and lifecycle test `test_walletflow_435_background` (WALLETFLOW-435). |
| WALLETFLOW-436 | The flow must not claim a membership, an on-chain effect, a proposal, a burn, a receipt, or a finality that no owner reported. A value's final or provisional label must come only from C-21, and the add must be presented as a local record, not as a chain effect or a membership. | No membership, effect, proposal, burn, receipt, or finality claim exists without an owner report; the local add is labelled local; a provisional value is not shown as final. | Planned unit and invariant test `test_walletflow_436_no_false_claim` (WALLETFLOW-436). |

### Boundaries and inventory

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| WALLETFLOW-437 | C-04 must own the registry, the address identity, the alias, the status, the approved member value, the record history, and the reads, including the active member address set of `MEMBERSHIP-056`. C-05 must own the supply effect and the removal burn. The flow must not define, recompute, predict, or display a membership or supply rule, and must surface a C-21 or C-13 read failure unchanged under WALLETFLOW-432 and define no read-error code of its own. | A review finds no C-04 or C-05 rule restated; no membership or supply computation exists; a C-21 or C-13 read failure keeps its owner code under WALLETFLOW-432; a C-04 or C-05 change needs no flow change beyond the read label. | Planned review and boundary test `test_walletflow_437_membership_boundary` (WALLETFLOW-437). |
| WALLETFLOW-438 | C-08 and C-09 must own proposals, allowed actions, thresholds, voting, and execution; C-26 the governance flow; C-25 payments; C-28 sponsorship. The flow must not create a proposal, cast a vote, execute an action, transfer a token, pay gas, or request sponsorship, and must not gate any of them. | No proposal, vote, execution, transfer, payment, or sponsorship exists in the flow; no C-08, C-09, C-25, C-26, or C-28 behavior is defined; the flow offers no membership control. | Planned review and boundary test `test_walletflow_438_governance_and_payment_boundary` (WALLETFLOW-438). |
| WALLETFLOW-439 | C-13 must own the domain types, canonical addresses, `Result`, typed errors, the deployment registry, and the community lookup; C-16 the QR envelope and the two v1 payload types; C-21 the keys, chain client, and multi-community state; C-22 the scanning of C-16 payloads; C-23 the onboarding, list, and selection; C-29 the screens and the rendering and scanning of the invitation presentation; C-35 the cross-stack scenarios. Every requirement in this spec must map to at least one planned test whose name includes its `WALLETFLOW` ID, and no test must be reported as passing before `wallet/flows/` exists. | No owner rule is restated; C-16 and C-22 are unchanged; C-27 adds no payload type and no C-22 path; the requirement and test inventories match; every ID appears in a test name; no row claims a passing test. | Planned review and boundary test `test_walletflow_439_boundaries_and_inventory` (WALLETFLOW-439). |

## Errors and events

### Flow errors

These are flow-owned errors. They are distinct from a C-13, C-21, or C-23 denial. When an owner denies an operation, its error is surfaced unchanged.

| Error | Raised when | State after denial |
|---|---|---|
| `MembershipStateDenied` | A state, an operation, or a transition is requested outside the closed set. | No transition; the state is unchanged; no draft is created. |
| `MembershipDraftActive` | A `share` or `accept` starts while an invitation draft is active. | The active draft is unchanged; no second draft exists. |
| `MembershipCommunityRequired` | `members` or `share` starts with no selected community. | No draft; the selection is unchanged. |
| `MembershipConsentRequired` | A cancel or an add lacks the holder's explicit confirmation. | No state change; no record is written. |
| `MembershipNotActiveMember` | The wallet's own membership read for a share is not `active_member`. | No presentation is produced; the draft is unchanged; the chain remains authoritative. |
| `MembershipStatusUnavailable` | The membership read required for a share is unavailable, including when offline. | No presentation is produced; no stale status authorizes a share. |
| `MembershipInvitationInvalid` | The presentation is missing a component, has an extra component, has an empty or non-canonical component, carries whitespace, or names the zero address. | No draft, no community detail, no record; no partial value. |
| `MembershipListUnavailable` | The complete active set read is unavailable and no cached list exists. | No row is shown; no value is fabricated. |
| `MembershipCancelDenied` | A cancel is requested in `adding`. | The add continues; no record is deleted. |
| `MembershipDraftInvalid` | The persisted draft is missing, corrupt, or inconsistent with its own operation, scope, or version. | No list, presentation, or record; recovery is to start over. |
| `MembershipFlowVersionUnsupported` | The stored flow version is newer than the running flow. | No membership action; the draft is not overwritten or downgraded. |
| `MembershipStorageUnavailable` | The draft store or the roster store cannot be read or written. | No add; the flow fails closed; no plaintext or in-memory fallback. |

### Surfaced owner errors

The flow returns the following failures with their owner identity and code, without wrapping, renaming, translating, or replacing them. Their meanings, order, and conditions are defined once by their owner and are not restated here.

| Owner | Code family | Rule |
|---|---|---|
| C-13 | Canonical-address, canonical-chain-ID, `Result`, typed-error, deployment, and community-lookup failures | Defined by [C-13](../C-13-sdk-core-bindings/spec.md). |
| C-21 | `ChainNotConfigured`, `ChainMismatch`, `RpcChainMismatch`, `RpcResponseInvalid`, `StateVersionUnsupported`, `MigrationFailed`, and the chain-read and local-state failures | Defined by [C-21](../C-21-wallet-core-keys-and-signing/spec.md). |
| C-23 | `OnboardingIncomplete`, `OnboardingStateDenied`, `WalletLocked` | Defined by [C-23](../C-23-wallet-onboarding/spec.md). |

C-04 and C-05 raise no error on this flow because it never mutates membership, never requests a supply change, and never submits a transaction. C-16 and C-22 are not invoked. A successful C-21 add is a local state change, not a protocol result.

### Precedence

When more than one flow condition fails, the flow reports the first failing check in this order. The C-13, C-21, and C-23 orders are the owners' orders and are not restated.

1. `MembershipStateDenied` and `MembershipDraftActive`.
2. The C-23 `OnboardingIncomplete` and `OnboardingStateDenied`.
3. `MembershipDraftInvalid`, `MembershipFlowVersionUnsupported`, and `MembershipStorageUnavailable`.
4. `MembershipCommunityRequired` and the C-13 or C-21 chain-binding and community-resolution failures.
5. `MembershipInvitationInvalid` and `MembershipListUnavailable`.
6. `MembershipNotActiveMember` and `MembershipStatusUnavailable`.
7. `MembershipConsentRequired` and `MembershipCancelDenied`.
8. The C-21 add result and any C-21 local-state failure.

A denial returns no value, mutates no state beyond the documented state, and emits nothing. The flow never classifies a failure by message text or by an error-name substring.

### Events

The flow emits no on-chain event and defines no new event. A list read, a presentation, a consent, an add, a roster update, and an outcome emit nothing on chain. The membership registry events and the supply-change events belong to C-04 and C-05, and the flow does not decode them.

## Invariants

1. **Closed state machine.** Exactly nine states, three operations, and the listed transitions exist; every other state, operation, or transition is denied. See WALLETFLOW-376 and WALLETFLOW-377.
2. **Ready and scoped.** Every operation requires the C-23 `ready` state, and each operates on exactly one community: the selected one for the list and the share, the presentation one for the accept. See WALLETFLOW-378 and WALLETFLOW-379.
3. **No selection change.** No membership operation changes the C-23 selection, and an add never selects the community. See WALLETFLOW-380.
4. **No signing and no secrets.** The flow signs nothing, requests no unlock, and never touches key material or a signed artifact. See WALLETFLOW-381 and WALLETFLOW-382.
5. **Chain is truth.** Every displayed row carries the list reference; a successful read value also carries its read reference; a placeholder carries the list reference and no read reference, never a fabricated value. The local record and the roster never override chain state. See WALLETFLOW-386, WALLETFLOW-390, and WALLETFLOW-422.
6. **Complete or unavailable, in two sections.** The active section is exactly the complete active set or is absent; the known section contains only roster addresses absent from that set, is ordered by ascending address, and never changes the active count. See WALLETFLOW-386, WALLETFLOW-387, WALLETFLOW-391, and WALLETFLOW-423.
7. **Address is the only identity.** The presentation carries addresses and a chain, never an alias or a name, and an alias is never derived, displayed, or reserved by this flow. See WALLETFLOW-396, WALLETFLOW-405, and WALLETFLOW-388.
8. **Untrusted invitation.** The presentation grants nothing and is validated before use; the inviter is a declaration whose status is read when possible and otherwise `unverified`. See WALLETFLOW-397 through WALLETFLOW-402.
9. **Invitation is not membership.** Adding a community grants no membership, no vote, and no sponsorship, and the flow claims none. See WALLETFLOW-413, WALLETFLOW-417, and WALLETFLOW-436.
10. **Idempotent accept.** A repeat accept creates no second record and yields `already_present`; the invitation intent never changes. See WALLETFLOW-403.
11. **No false removal.** An inactive member is shown only from a fresh confirming read on a known address; absence alone is never removal, and no history or burn is reconstructed. See WALLETFLOW-423 through WALLETFLOW-425.
12. **Owner errors unchanged.** A C-13, C-21, or C-23 denial keeps its identity and is never classified by text. See WALLETFLOW-432 and WALLETFLOW-433.
13. **Recoverable partial state.** A restart, a background, a corrupt draft, a newer flow version, a storage failure, and a cancel each have a defined recovery; an add is never resumed. See WALLETFLOW-428 through WALLETFLOW-435.
14. **One owner per rule.** C-04 and C-05 own membership and supply; C-08, C-09, and C-26 own proposals; C-13, C-16, C-21, C-22, and C-23 own their surfaces; C-29 renders and scans; C-27 owns only this flow. See WALLETFLOW-437 through WALLETFLOW-439.

## Deterministic examples

The examples use public, test-only values. `A`, `B`, and `C` are distinct member addresses in ascending order; `X` is an outsider address; `K` is the test community with canonical address `0x1111111111111111111111111111111111111111`; `Q` is an absent test community with canonical address `0x2222222222222222222222222222222222222222`; `Z` is the zero address. The chain is `31337`, the release identity is `1.0.0`, and time is `t0 = 1767225600`. Values are base units (`bu`), so `100 bu` means `100 * 10^18`. The wallet is `A` unless stated otherwise. C-21 reads report a block reference `(block, blockTimestamp)`.

| # | Input | Expected result |
|---|---|---|
| 1 | `A` opens `members` in the selected community `K`; the fresh active set at `(100, t0)` is `{A, B, C}`; the per-address reads return `A = 100 bu`, `B = 200 bu`, `C = 300 bu`, all active; the roster is empty. | The active section shows three rows with address, `active_member`, and the value; each row carries the list reference `(100, t0)` and its read reference `(100, t0)`; the known section is empty; no alias appears; the list is labelled fresh. |
| 2 | `A` opens `members` in a community whose fresh active set at `(100, t0)` is empty and whose roster is empty. | The active section and the known section are both empty, so the list is in the empty state with the list reference `(100, t0)`; no error and no unavailable state. |
| 3 | The active set read fails and no cached list exists. | `MembershipListUnavailable`; no row is shown; nothing is fabricated. |
| 4 | The active set read fails, and a list read at `(90, t0 - 600)` is cached. | The cached list is shown as stale with its list reference `(90, t0 - 600)`; it is not labelled fresh and not replaced by an invented value. |
| 5 | The fresh active set is read at `(100, t0)`; the per-address read for `B` fails while `A` and `C` succeed. | `B` shows `unverified` and `unavailable` with the list reference `(100, t0)` and no read reference; `A` and `C` keep their values and read references; `B` is not shown as zero or active. |
| 6 | `C` is in the roster, absent from the fresh active set at `(100, t0)`, and the per-address read at `(101, t0 + 12)` reports inactive with value `0`. | The known section shows `C` as `inactive_member` with `0 bu` and its read reference `(101, t0 + 12)`; no burn, supply change, or prior value is shown; the record is not deleted or rewritten. |
| 7 | `C` is in the roster, absent from the fresh active set at `(100, t0)`, and the per-address read fails. | The known section shows `C` as `unverified` with the list reference `(100, t0)` and no read reference; the absence is not displayed as removal. |
| 8 | `A` shares in `K` with a fresh active status and wallet address `0xA…`. | The canonical text is `31337\|0x1111…1111\|0xA…`; the flow enters `presenting`; no signature, transaction, pending record, or membership effect exists. |
| 9 | `X`, an outsider in `K`, tries to share. | `MembershipNotActiveMember`; no presentation is produced; the draft is unchanged. |
| 10 | `A` tries to share while the status read is unavailable. | `MembershipStatusUnavailable`; no presentation is produced; a cached status does not authorize the share. |
| 11 | `X` scans `31337\|0x1111…1111\|0xA…`; the community resolves; the inviter read reports `A` active at `(100, t0)`; the own-status read reports `X` as an outsider. | The preview shows the chain, `K`, the name and symbol when readable, inviter `A` as `active_member`, `X` as `outsider`, and the statement that adding grants no membership, vote, or sponsorship. |
| 12 | `X` consents at the preview of example 11. | C-21 creates exactly one record for `(31337, K)`; the outcome is `added`; the C-23 selection is unchanged. |
| 13 | `X` scans the same invitation again and consents. | The outcome is `already_present`; no second record is created; no second add is requested; no error is raised. |
| 14 | `X` scans `31337\|0x1111…1111\|`. | `MembershipInvitationInvalid`; no draft and no community detail. |
| 15 | `X` scans `31337\|0x1111…1111\|0xA…\|extra`. | `MembershipInvitationInvalid`; no draft and no community detail. |
| 16 | `X` scans `031337\|0x1111…1111\|0xA…`. | `MembershipInvitationInvalid`; a leading zero is not a canonical chain ID. |
| 17 | `X` scans `31337\|0x0000000000000000000000000000000000000000\|0xA…`. | `MembershipInvitationInvalid`; no record is added. |
| 18 | `X` scans `999\|0x1111…1111\|0xA…` and the wallet has no deployment binding for chain `999`. | The C-21 `ChainNotConfigured` is surfaced unchanged; no record is added; no fallback chain is used. |
| 19 | `X` scans `31337\|0x2222…2222\|0xA…` and `Q` is absent from the C-13 community lookup. | The C-13 community-not-found failure is surfaced unchanged; no record is added; no address is derived. |
| 20 | `X` accepts a valid invitation while the inviter status read is unavailable. | The inviter is labelled `unverified`; the invitee status is `unverified` if its read is also unavailable; the add is still allowed after consent; no status is fabricated. |
| 21 | `A` scans `31337\|0x1111…1111\|0xA…`, its own address. | The invitation is marked `self`; `K` is added only if absent; no membership claim is shown; the wallet's status still comes from the read. |
| 22 | `X` accepts a resolvable invitation with every network primitive failing. | The record is added after consent; the name, symbol, inviter status, and invitee status are `unavailable` or `unverified`; nothing is fabricated. |
| 23 | `X` accepts an invitation to `Q` offline, and the C-13 lookup cannot resolve it. | The C-13 failure is surfaced unchanged; no record is added. |
| 24 | `A` opens `members` while the wallet is locked. | The list is read and shown; no unlock is requested; no signature is requested. |
| 25 | `X` is in `confirming` and the app restarts. | The flow resumes `reviewing`; no add is resumed; a fresh validation and consent are required. |
| 26 | The draft was written by flow version `2.0.0` and the running flow is `1.0.0`. | `MembershipFlowVersionUnsupported`; no membership action; the draft is not overwritten or downgraded. |
| 27 | The draft store is corrupt. | `MembershipDraftInvalid`; no add; recovery is to start over. |
| 28 | `A` cancels while presenting an invitation. | The cancel is confirmed, the draft is cleared, and no record is created. |
| 29 | `X` tries to cancel while `adding`. | `MembershipCancelDenied`; the add continues; no record is deleted. |
| 30 | The `C` community is removed through C-23. | The C-21 record for `C` is deleted, the `C` roster is cleared, and another community's roster is unchanged. |
| 31 | The fresh active set at `(100, t0)` is empty and the roster is `{C}`; the per-address read at `(101, t0 + 12)` reports `C` inactive with value `0`. | The active section is empty and the known section shows `C` as `inactive_member`; the list is not in the empty state and is not a read failure. |
| 32 | The fresh active set at `(100, t0)` is `{A, B}` and the roster is `{C, D}`; the read for `C` reports inactive and the read for `D` fails. | The list shows the active section `A, B` in binding order and then the known section `C, D` in ascending address order; `C` is `inactive_member` with its read reference and `D` is `unverified` with value `unavailable` and the list reference `(100, t0)` but no read reference; four rows in total. |
| 33 | The fresh active set at `(100, t0)` is `{A, B, C}` and the roster also contains `C`. | `C` appears only in the active section; no known row is produced for `C`; each address appears once. |

## Open decisions

No blocking protocol decision remains for this spec. The behaviors fixed by Q-235 through Q-243 are sufficient to implement and test the flow. The following items are implementation or dependency gaps and are recorded here rather than promoted to requirements.

- **Alias display gap.** C-04 exposes the alias through its own reads, but C-21 exposes no alias read (`WALLETCORE-050`), so this flow cannot display an alias and does not. Showing an alias in the member list, the preview, or the invitation would require an additive C-21 alias read and a C-13 binding decided with explicit approval; C-21 and C-04 are not modified here. This is a read-surface gap for a future owner extension, not a C-27 rule.
- **No-record versus inactive distinction.** The labels `outsider` and `inactive_member` rely on the C-21 per-address read preserving the C-04 distinction between an address with no membership record and an inactive record (`MEMBERSHIP-011`, `MEMBERSHIP-026`). C-21 names the membership status and approved value; if its C-13 binding collapses the no-record result into a generic non-active result, the flow shows `unverified` rather than inventing `outsider`. C-21 and C-13 are not modified here, and a binding that preserves the distinction is the expected implementation.
- **Capability map dependency rows.** The C-27 row lists `C-04`, `C-05`, `C-16`, `C-21`, and `C-22`. This spec consumes C-04 through the active set and the per-address read and C-21 throughout; it consumes no C-05 behavior, no C-16 payload, and no C-22 scan, and it requires C-13, C-23, and C-29. The map is not modified by this spec; the discrepancy is reported in the validation report. Correcting it is a separate change.
- **Presentation serialization.** The canonical invitation text `chainId|community|inviter` is a C-27 flow contract chosen so that validation is deterministic. C-29 owns the QR encoding, the error-correction level, the camera behavior, and the visual presentation, and must render exactly this contract. Changing the separator, the order, or a component is a breaking flow change under WALLETFLOW-384.
- **No invitation expiry.** The presentation carries no nonce, deadline, or expiry, because it authorizes nothing and creates no replay risk. A time-bounded invitation would add a field and a validation rule and is not defined in v1.
- **No local alias or label.** This flow defines no holder-defined alias or label. C-25 owns the local label in its own flow, and an alias is an on-chain membership field owned by C-04.
- **Concrete presentation and input.** The screen layout, navigation, permissions, accessibility, localization, and the concrete list rendering are C-29's. They must not change the presentation contract, the fields of a row, or the consent fields.
- **Implementation choices.** The target chain, the RPC provider, the EVM/KMP client, the secure-storage provider, the QR scanner, the UI framework, the localization library, WalletConnect, and the minimum Android SDK remain open implementation decisions tracked in the root and wallet `AGENTS.md` files and in [`docs/architecture/decisions.md`](../../architecture/decisions.md). They do not change the behavior in this spec.

## Test map

All tests are planned; no `wallet/flows/` module exists yet. The Test column in the requirements table is the authoritative mapping from each requirement to at least one test. The suites below summarize the coverage.

| Suite | Planned tests | Requirements |
|---|---|---|
| State machine and entry | `test_walletflow_376_state_set`, `test_walletflow_377_transitions`, `test_walletflow_378_ready_gate`, `test_walletflow_379_community_scope`, `test_walletflow_380_selection_unchanged`, `test_walletflow_381_no_session`, `test_walletflow_382_no_secrets`, `test_walletflow_383_no_protocol_definitions`, `test_walletflow_384_flow_version`, `test_walletflow_385_single_draft` | WALLETFLOW-376–WALLETFLOW-385 |
| Member list | `test_walletflow_386_list_source`, `test_walletflow_387_complete_set`, `test_walletflow_388_row_fields`, `test_walletflow_389_no_alias`, `test_walletflow_390_freshness`, `test_walletflow_391_empty_list`, `test_walletflow_392_row_unavailable`, `test_walletflow_393_list_unavailable`, `test_walletflow_394_order_and_identity`, `test_walletflow_395_public_list` | WALLETFLOW-386–WALLETFLOW-395 |
| Invitation presentation | `test_walletflow_396_presentation_fields`, `test_walletflow_397_not_c16`, `test_walletflow_398_invitation_validation`, `test_walletflow_399_zero_component`, `test_walletflow_400_chain_component`, `test_walletflow_401_community_resolution`, `test_walletflow_402_inviter_status`, `test_walletflow_403_duplicate_accept`, `test_walletflow_404_self_invitation`, `test_walletflow_405_no_alias_invitation` | WALLETFLOW-396–WALLETFLOW-405 |
| Sharing | `test_walletflow_406_share_gate`, `test_walletflow_407_inviter_source`, `test_walletflow_408_presentation_content`, `test_walletflow_409_share_no_effect`, `test_walletflow_410_no_invitee_effect`, `test_walletflow_411_offline_share` | WALLETFLOW-406–WALLETFLOW-411 |
| Accepting | `test_walletflow_412_accept_entry`, `test_walletflow_413_accept_preview`, `test_walletflow_414_label_unavailable`, `test_walletflow_415_consent`, `test_walletflow_416_local_add`, `test_walletflow_417_add_no_chain_effect`, `test_walletflow_418_add_outcome`, `test_walletflow_419_invitee_status`, `test_walletflow_420_offline_accept`, `test_walletflow_421_no_other_flow` | WALLETFLOW-412–WALLETFLOW-421 |
| Removal visibility | `test_walletflow_422_roster_source`, `test_walletflow_423_removal_visibility`, `test_walletflow_424_no_removal_effects`, `test_walletflow_425_no_history`, `test_walletflow_426_roster_clear` | WALLETFLOW-422–WALLETFLOW-426 |
| Persistence, cancellation, and errors | `test_walletflow_427_draft_fields`, `test_walletflow_428_resume`, `test_walletflow_429_draft_integrity`, `test_walletflow_430_cancel`, `test_walletflow_431_typed_errors`, `test_walletflow_432_owner_errors`, `test_walletflow_433_error_precedence`, `test_walletflow_434_no_telemetry`, `test_walletflow_435_background`, `test_walletflow_436_no_false_claim` | WALLETFLOW-427–WALLETFLOW-436 |
| Boundaries and inventory | `test_walletflow_437_membership_boundary`, `test_walletflow_438_governance_and_payment_boundary`, `test_walletflow_439_boundaries_and_inventory` | WALLETFLOW-437–WALLETFLOW-439 |

No test is claimed as passing. The module and the test workspace do not exist yet; every row is a planned test. Unit tests make no live network call and use fakes for the draft store, the roster store, the C-21 read surface, the C-13 community lookup, and the clock. Anvil integration tests cover the active set read, the per-address read, the community resolution, and the local add against a local chain. Every test name carries its requirement ID.

## References

- [Spec conventions](../README.md)
- [Docs constitution](../../constitution.md)
- [Capability map](../capability-map.md) (C-27)
- [Glossary](../../glossary.md)
- [Clarification log](../../clarification-log.md) (Q-235–Q-243)
- [`wallet/flows/constitution.md`](../../../wallet/flows/constitution.md)
- [`wallet/AGENTS.md`](../../../wallet/AGENTS.md)
- [Membership registry](../C-04-membership-registry/spec.md) (C-04, accepted; `MEMBERSHIP-056` is consumed)
- [Membership supply changes](../C-05-membership-supply-changes/spec.md) (C-05, accepted; boundary only)
- [Governance proposal lifecycle](../C-08-governance-proposals/spec.md) (C-08, accepted; boundary only)
- [Governance actions and configuration](../C-09-governance-actions/spec.md) (C-09, accepted; boundary only)
- [SDK core bindings](../C-13-sdk-core-bindings/spec.md) (C-13, accepted)
- [QR payloads](../C-16-sdk-qr-payloads/spec.md) (C-16, accepted; no membership payload)
- [Wallet core keys and signing](../C-21-wallet-core-keys-and-signing/spec.md) (C-21, accepted)
- [Wallet QR scanning and validation](../C-22-wallet-qr-validation/spec.md) (C-22, accepted; no invitation path)
- [Wallet onboarding and recovery](../C-23-wallet-onboarding/spec.md) (C-23, accepted)
- [Wallet ceremony flow](../C-24-wallet-ceremony/spec.md) (C-24, accepted; address-presentation precedent)
- [Wallet payment flow](../C-25-wallet-payments/spec.md) (C-25, accepted; address-presentation precedent)
- [Wallet governance flow](../C-26-wallet-governance/spec.md) (C-26, accepted)
- [Signed payloads](../C-10-shared-signed-payloads/spec.md) (C-10, accepted; boundary only)
- [Relayer sponsored submission](../C-20-relayer-sponsored-submission/spec.md) (C-20, accepted; boundary only)
- [Client architecture](../../architecture/clients.md) (§8.1)
- [Key flows](../../architecture/flows.md) (§9.4)
- [Security and trust boundaries](../../architecture/security.md)
- [Architecture decisions](../../architecture/decisions.md)
- [Root `AGENTS.md`](../../../AGENTS.md)
