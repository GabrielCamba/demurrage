# Wallet governance flow

**Status:** accepted
**Area:** `WALLETFLOW`
**Requirement IDs:** WALLETFLOW-306–WALLETFLOW-375
**Last updated:** 2026-12-09

## Context

A community governs itself by creating typed proposals, voting on them, and executing the ones that passed. The three on-chain operations are self-paid governance calls in the closed operation set of C-21 (`WALLETCORE-032`). None of them is a C-10 signed envelope, none is a sponsored intent, and none is a payment. `wallet/flows/` owns the state machine that drives them inside the community the holder already selected: it collects the action of a new proposal, builds and previews it, obtains consent, requests one C-21 signature, tracks the submission, and reports the outcome; it reads a proposal, previews a vote, obtains consent, and signs it; it reads a passed proposal, previews the action it would apply, obtains consent, and signs the execution. It defines no protocol rule, no action type, no payload, no threshold, no tally, no key handling, and no screen.

C-08 owns the proposal lifecycle: creation eligibility, the on-chain member snapshot, `N`, the threshold fixed at creation, `requiredYes`, the duration, `endTimestamp`, the vote window, one final vote per member, abstain, the tally, passage, the derived status, the proposal limit, the cooldown, execution eligibility, at-most-once execution, atomic retry, and the reads. C-09 owns the five allowed action types, their exact payloads, their effects, the configuration parameter table, the bounds, the static payload validation, and the payload errors. C-15 owns the typed builders, the static preflight, the canonical action payload, the snapshot-aware creation context arithmetic, the structured preview, and the effect category. C-13 owns generated bindings, domain types, canonical addresses, `Result`, and typed errors, including the outer proposal-creation call and the decode of a stored action. C-21 owns key custody, the unlock session, signing, the chain client, the deployment binding, the EVM account nonce, gas estimation, broadcast, the receipt, finality, pending submissions, and multi-community state. C-16 owns the QR envelope and the proposal payload codec; C-22 owns scanning and scanner validation. C-23 owns onboarding, the community list, and the selection. C-28 owns sponsorship. C-29 owns screens. C-31 owns the dashboard proposal form and the production of the proposal handoff. C-35 owns the cross-stack scenarios.

The flow is an overlay. It orchestrates C-21, C-13, C-15, and — for a received proposal — C-16 through C-22. It never reads, copies, retains, persists, logs, or transmits a mnemonic or a private key. It never computes a snapshot, `N`, `requiredYes`, `endTimestamp`, a tally, a passage result, a status, a supply, a rust value, an effect, an event, a payload type, a target, or a selector. The chain is the source of truth; a draft, a preview, a cached value, and a pending submission are flow and UX state, not protocol state.

A wallet holds one identity and many communities. Governance acts on exactly one community: the one C-23 reports as selected when the operation starts. The flow never switches, discovers, or resolves a community by name or symbol, and it never reads another community's proposal, vote, membership, or configuration.

The preview is advisory by construction. C-15 supplies `N`, `thresholdPercent`, `requiredYes`, `endTimestamp`, `creator`, and `createdAt` from a caller-supplied prospective snapshot, and its result never asserts creation, approval, or execution (`SDKPROP-029`). The flow labels that result advisory, and after a confirmed creation it replaces the advisory values with the values the chain reports.

The flow obtains that prospective snapshot from the active member address set that `MEMBERSHIP-056` exposes and `WALLETCORE-081` reads as a complete-or-unavailable chain value; that read is the only source, and the flow never filters, completes, or fabricates the set.

The proposal handoff deserves its own boundary. C-16 transports a one-byte action type tag and the C-15 action payload bytes without decoding, revalidating, or re-encoding them (`SDKQR-078`, `SDKQR-086`). C-22 returns the typed C-16 payload and compares nothing (`WALLETQR-028`). The consistency between the transported tag and the decoded C-15 action therefore belongs to a consumer: C-31 produces the handoff, and this spec defines the wallet-side verification that must pass before anything is signed. The dashboard-to-wallet channel — WalletConnect or a QR handoff — remains an open decision; this spec defines the semantic verification of a received payload and selects no channel.

This spec is accepted and normative as of 2026-12-09. Requirement IDs are stable; a behavioral change creates a new ID and retires the old one. The decisions in this spec are recorded as Q-219 through Q-231 and Q-234 in the [clarification log](../../clarification-log.md).

## Scope and non-goals

**In scope**

- The closed governance state machine, its nine states, the per-operation meaning of each state, and the resume matrix.
- Entry: the C-23 `ready` gate, the selected community, the C-21 lock gate, and the single-draft rule.
- Proposal creation: the five C-09 action types, the per-type fields, the explicit creation context, the read of the community configuration, the builder and the outer C-13 creation call, the preview, the consent, and the signature.
- The semantic verification of a received proposal handoff: decoding the C-15 action, comparing the C-16 tag, and denying a mismatch.
- The structured preview of a proposal: action, parameters, owner module, effect category, `N`, threshold, `requiredYes`, `endTimestamp`, `creator`, and the advisory label.
- Voting: the explicit proposal identifier, the fresh reads, the vote preview, the three choices, the final-vote pre-check, the consent, and the signature.
- Execution: the explicit proposal identifier, the fresh reads, the stored-action preview with a byte-identity check, the permissionless rule, the consent, and the signature.
- Pending, provisional, and final labeling, and the terminal outcomes confirmed, reverted, replaced, dropped, timed out, and abandoned.
- Post-confirmation refresh, the replacement of the advisory values by chain values, and the reconciliation of a reorg.
- Flow errors, recovery, idempotent retry, and duplicate denial.
- Persistence, restart, background, lock, and cancellation.
- Offline and stale behavior.
- Boundaries with C-08, C-09, C-13, C-15, C-16, C-21, C-22, C-23, C-27, C-28, C-29, C-31, and C-35.
- Invariants, deterministic examples, and the planned test map.

**Non-goals**

- Creation eligibility, the snapshot, `N`, the threshold, `requiredYes`, the duration, the vote window, one final vote, abstain, the tally, passage, status, the proposal limit, the cooldown, execution eligibility, at-most-once execution, atomic retry, and the on-chain reads. C-08 owns them; this spec consumes them.
- The five action types, their payloads, their effects, the configuration parameter table, the bounds, the static payload validation, and the payload errors. C-09 owns them.
- The typed builders, the static preflight, the canonical action payload, the creation-context arithmetic, the structured preview, and the effect category. C-15 owns them; this spec calls them and labels their result.
- Generated bindings, domain types, canonical addresses, `Result`, typed errors, the outer creation call, and the decode of a stored action. C-13 owns them.
- The QR envelope, the proposal payload type, the tag, the checksum, the size bound, and strict parsing. C-16 owns them.
- Scanning, scanner validation, and scanner replay. C-22 owns them.
- Key custody, unlock, signing, the chain client, the deployment binding, the nonce, gas, broadcast, the receipt, finality, pending submissions, and multi-community state. C-21 owns them.
- Onboarding, the community list, the selection, backup, restore, and reset policy. C-23 owns them.
- Member invitation, outsider invitation, the member list, and removal visibility. C-27 owns them.
- Sponsorship, the relayer, the relay intent, preflight, and the fallback signal. C-20 and C-28 own them.
- Screens, navigation, permissions, accessibility, screenshot protection, and the concrete rendering of a preview. C-29 owns them.
- The dashboard proposal form, the dashboard preview, and the production of the proposal handoff. C-31 owns them.
- CI gates and E2E scenarios. C-34 and C-35 own them.
- A listing, ordering, search, or pagination surface for proposals.
- Voting on a proposal for another community, delegating a vote, changing a vote, and cancelling a proposal.
- Protocol events, protocol errors, action types, payloads, thresholds, tallies, passage, and protocol math.
- Secrets, private keys, mnemonics, signed transactions, and production data.
- A chosen EVM client, secure-storage provider, QR scanner, UI framework, localization library, WalletConnect, the dashboard-to-wallet channel, the target chain, or a minimum Android SDK.

## Actors and permissions

| Actor | Allowed | Denied |
|---|---|---|
| Wallet holder | Start a creation, a vote, or an execution in the selected community; choose one of the five action types; enter the action fields; scan a proposal handoff; choose a vote option; review; consent; cancel before broadcast; confirm an abandonment through C-21 | Sign without an unlocked session and a fresh consent; operate while C-23 is not `ready`; create, vote, or execute in a community that is not selected; change a vote; cancel after broadcast; export key material |
| Governance flow (C-26) | Own the governance state machine, the governance draft, the governance intent, the handoff verification, the creation context assembly, the preview composition and label, the vote and execution pre-checks, the consent, the idempotent retry, and the outcome display; request C-21 signatures, reads, and the pending submission | Read or hold key material; sign; read a chain directly; estimate gas; compute a snapshot, a tally, a passage result, a status, or a protocol value; define an action type, a payload, a threshold, an event, a protocol error, a target, or a selector; define a screen, a channel, or a QR payload |
| Wallet core (C-21) | Sign a self-paid governance creation, vote, or execution; read chain state; resolve the deployment binding and the community modules; estimate gas; broadcast; track the receipt and finality; keep the pending submission; classify a terminal outcome; abandon a submission on holder confirmation | Define a governance state or transition; choose an action or a vote; decide a proposal outcome; sign for another address |
| Wallet QR (C-22) | Scan and validate a C-16 payload and return it | Decode the C-15 action; compare the action type tag; define a governance state |
| QR codec (C-16) | Transport the tag and the action payload bytes | Decode, revalidate, or compare the C-15 action |
| SDK proposals (C-15) | Build, validate, encode, and preview the five actions from explicit inputs | Read chain state, read membership, sign, submit, or decide a flow outcome |
| SDK core (C-13) | Provide domain types, canonical addresses, `Result`, typed errors, the generated bindings, the outer creation call, and the decode of a stored action | Be redefined, hand-written, or deep-imported |
| Onboarding and list (C-23) | Report `ready`; own the community list and the selection | Be changed by C-26; be replaced by a governance state |
| Governance contract (C-08) | Decide creation, voting, tally, passage, execution, and the reads | Be predicted, duplicated, or wrapped by C-26 |
| Governance actions (C-09) | Define the action set, the payloads, the effects, the bounds, and the static validation | Be extended, renamed, or narrowed by C-26 |
| Dashboard (C-31) | Produce the proposal handoff payload | Sign, submit, or define the wallet-side verification |
| Sponsorship (C-28) | Own the sponsored path, the denial notice, and the self-paid fallback | Be implemented or assumed by C-26; be required for a governance operation |
| Android app (C-29) | Render the flow state and the preview; capture consent and device authentication; protect sensitive surfaces | Hold key material; change a state or transition; decide an outcome; restate a protocol rule |
| E2E (C-35) | Drive the flow with fixtures, public test addresses, and a local chain | Treat a draft, a preview, a pending submission, or a cache as a source of truth; use a production key |

Only the wallet holder authorizes a signature. The flow orchestrates C-21 and never holds key material. Creating, voting, and executing are self-paid; sponsorship does not gate them.

## State and data

| Item | Meaning |
|---|---|
| Governance operation | Exactly one of `create`, `vote`, or `execute`. It is fixed when the draft is created and never changes. |
| Governance draft | The C-26-owned, non-secret, versioned local record of one in-progress governance operation: the operation, the community and chain, the action type and fields for a creation, the proposal identifier and choice for a vote, the proposal identifier for an execution, the creation context, the preview status and its block reference, the last outcome, and the flow version. It contains no key material, no mnemonic, no signed transaction, and no secret. It is distinct from a pending submission. |
| Governance intent | The tuple a governance draft authorizes. For a creation: community, chain, creator, action type and fields, and creation context. For a vote: community, chain, proposal identifier, and choice. For an execution: community, chain, and proposal identifier. It is the idempotency unit before broadcast and is unchanged by a retry of the same draft. |
| Community scope | The `(chainId, communityId)` pair fixed for the draft from the C-23 selection at the moment the operation starts. The flow never changes it inside the draft. |
| Creation context | The explicit C-15 input set: prospective member snapshot, `thresholdPercent`, `durationSeconds`, `creator`, and `createdAt`. Every field is flow-supplied from a fresh read or from the holder's identity; C-15 substitutes no default. |
| Prospective member snapshot | The set of addresses the flow expects to be active at creation, taken complete and unfiltered from a fresh C-21 read of the active member address set (`WALLETCORE-081`). It is advisory and is never the on-chain snapshot. |
| Read freshness | The flow classification of a value: `fresh` when it was obtained from C-21 in the current step and carries its block number and block timestamp, `stale` when it was carried from an earlier step or served from a cached record. C-21 owns how a read is performed and how finality is labeled; the flow decides only this classification. |
| Proposal view | The C-08 read of one proposal by identifier: creator, action type, encoded action, `N`, threshold, `requiredYes`, `createdAt`, `endTimestamp`, tally, passage result, and status, carried by the C-21 read surface with its block reference. |
| Decoded action | The typed action produced by decoding the proposal's encoded action with the C-13 generated binding, rebuilt with the C-15 builder, and compared byte for byte with the stored encoding. |
| Vote view | The C-08 read of the wallet's own recorded choice on a proposal, or the absence of a record, carried with its block reference. |
| Handoff verification | The flow result of a received C-16 proposal payload and its decoded C-15 action: `verified` when the transported tag equals the decoded action type, `mismatch` when they differ, or `undecodable` when the C-15 action cannot be decoded. |
| Governance outcome | The C-21-classified terminal result surfaced by the flow: `confirmed`, `reverted`, `replaced`, `dropped`, `timed_out`, or `abandoned`. C-21 owns the classification; C-26 never reinterprets it. |
| Pending submission | The C-21 record of the broadcast transaction. C-21 owns it; C-26 reads its state and never writes it. |
| Flow version | The semantic version of the governance state machine and the draft layout. |
| Draft store | The C-26-owned local persistence for governance drafts, scoped to the wallet installation. |

The glossary defines governance draft, governance intent, proposal identifier, creation context, prospective member snapshot, canonical action payload, effect category, proposal, proposal preview, proposal status, vote, abstain, execution, allowed proposal type, self-paid transaction, pending submission, wallet state record, community list entry, onboarding state, finality, provisional, cache, source of truth, and private data. This spec uses those terms and does not redefine them.

The draft, the governance intent, the pending submission, and the outcome are distinct. A draft exists before a signature. An intent is the tuple the draft authorizes. A pending submission exists after C-21 broadcasts. An outcome exists only after C-21 classifies a terminal result. The flow must not treat one as another.

The flow exposes exactly nine states: `idle`, `drafting`, `reviewing`, `signing`, `broadcasting`, `pending`, `resolved`, `cancelled`, and `failed`.

```mermaid
stateDiagram-v2
    [*] --> idle
    idle --> drafting: start with a confirmation
    drafting --> reviewing: inputs complete and owner surfaces pass
    drafting --> failed: terminal owner denial
    reviewing --> drafting: edit
    reviewing --> signing: consent
    signing --> reviewing: C-21 denial, no signature
    signing --> broadcasting: C-21 signature produced
    broadcasting --> pending: C-21 pending record
    broadcasting --> failed: no pending record
    pending --> resolved: C-21 terminal outcome
    drafting --> cancelled: cancel
    reviewing --> cancelled: cancel
    signing --> cancelled: cancel
    resolved --> idle: session ends
    cancelled --> idle: start over
    failed --> idle: start over
```

The diagram is the closed transition set. Any other state, and any transition not shown, is denied with `GovernanceStateDenied`. A restart in `pending` re-enters `pending` from the persisted draft without a transition; a restart in `signing` or `broadcasting` re-enters `reviewing`, because the flow never persists a signature.

| State | `create` | `vote` | `execute` | Allowed exits |
|---|---|---|---|---|
| `idle` | No draft exists. | No draft exists. | No draft exists. | `drafting` after a confirmation. |
| `drafting` | The action type and fields, the creation context, and the preview are being assembled. | The proposal identifier and the choice are being captured and read. | The proposal identifier is being captured and read. | `reviewing`, `cancelled`, `failed`. |
| `reviewing` | The preview and the review are complete; consent is pending. | The vote preview and the review are complete; consent is pending. | The action preview and the review are complete; consent is pending. | `drafting`, `signing`, `cancelled`. |
| `signing` | A consent was given and C-21 is producing one signature. | Same. | Same. | `broadcasting`, `reviewing`, `cancelled`. |
| `broadcasting` | The transaction is being prepared or broadcast. | Same. | Same. | `pending`, `failed`. |
| `pending` | The transaction is broadcast and awaits a receipt or a terminal outcome. | Same. | Same. | `resolved`; remains `pending` while unresolved. |
| `resolved` | C-21 classified a terminal outcome and the flow refreshed what it shows. | Same. | Same. | `idle` when the session ends. |
| `cancelled` | The draft was cancelled before broadcast. | Same. | Same. | `idle`. |
| `failed` | A terminal flow failure occurred; the flow claims no broadcast, no proposal, and no vote. | Same. | Same. | `idle`. |

### Resume matrix

A draft is usable only when C-23 reports `ready` and C-21 reports a usable identity (`locked` or `unlocked`). `uninitialized` and `reset` mean no usable identity. The matrix is normative; a cell that is not listed is a spec gap and is denied by review.

| Persisted state | C-23 not `ready` | C-21 no usable identity | C-21 `locked` or `unlocked` |
|---|---|---|---|
| `drafting`, `reviewing` | `OnboardingIncomplete`; protected actions denied; the draft is retained | `GovernanceDraftInvalid`; the draft is cleared | Resume the same state, locked; a protected action requires unlock |
| `signing`, `broadcasting` | `OnboardingIncomplete`; the draft is retained | `GovernanceDraftInvalid`; the draft is cleared | Resume `reviewing`, locked; no signature is reused |
| `pending` | The pending status is a non-protected read and remains readable; an operation start, a consent, and a signature are denied with `OnboardingIncomplete`; the pending record is not deleted | `GovernanceDraftInvalid`; the draft is cleared; the C-21 pending record is left to C-21 reconciliation | Resume `pending`; no second submission |
| `resolved`, `cancelled`, `failed` | Terminal; clear on the next start | Terminal; clear on the next start | Terminal; clear on the next start |
| Unreadable or corrupt | `GovernanceDraftInvalid`; recovery is start over | `GovernanceDraftInvalid`; recovery is start over | `GovernanceDraftInvalid`; recovery is start over |
| Flow version newer than the running flow | `GovernanceFlowVersionUnsupported`; no governance action | `GovernanceFlowVersionUnsupported`; no governance action | `GovernanceFlowVersionUnsupported`; no governance action; the draft is not overwritten |

No cell produces an unlocked wallet, a fabricated signature, a fabricated snapshot, or a claimed outcome.

## Requirements

### State machine and entry

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| WALLETFLOW-306 | The governance flow must expose exactly the nine states `idle`, `drafting`, `reviewing`, `signing`, `broadcasting`, `pending`, `resolved`, `cancelled`, and `failed`, and exactly the operations `create`, `vote`, and `execute`. Any other state, operation, or transition must be denied with `GovernanceStateDenied`. | Each of the nine states is reachable by its defined transition; a tenth state and a fourth operation are denied; no state is entered outside the diagram. | Planned unit and state-machine test `test_walletflow_306_state_set` (WALLETFLOW-306). |
| WALLETFLOW-307 | The flow must allow only the transitions in the state diagram and the state table. It must not infer a transition from a stored value, a C-21 lifecycle state, a C-23 state, or a timeout, and it must not skip a state or reuse a state across operations. | Every listed transition succeeds; a skipped or inferred transition is denied; a `vote` draft never enters a `create`-only path; no state is entered without its transition. | Planned unit and transition test `test_walletflow_307_transitions` (WALLETFLOW-307). |
| WALLETFLOW-308 | A governance operation must be allowed only when C-23 reports `ready`. A start in any other C-23 state must be denied with the C-23 `OnboardingIncomplete` and must create no draft; the flow reuses the code C-23 already applies to a protected action requested before `ready`, and this mapping is a C-26 decision recorded as Q-234 that changes nothing in C-23. Any other C-23 denial that C-23 raises on its own path, including a code for a state this requirement does not enumerate, must be surfaced unchanged and must not be reclassified. Reading the status of an existing pending submission is a non-protected read, is allowed while C-23 is not `ready`, and is not a governance operation. C-23 owns the state set and the codes; this requirement consumes them. | A `ready` wallet starts; a non-`ready` wallet is denied with `OnboardingIncomplete`; any other C-23 code, including one for a state not enumerated here, keeps its identity; no draft exists after the denial; a pending status read succeeds while C-23 is not `ready`; no C-23 state or code is redefined. | Planned unit and boundary test `test_walletflow_308_ready_gate` (WALLETFLOW-308). |
| WALLETFLOW-309 | A governance operation must act on the community that C-23 reports as selected when the draft is created, and must not change the selection, switch the community inside the draft, or resolve a community by name or symbol. A start with no selected community must be denied with `GovernanceCommunityRequired`. | The draft carries the selected `(chainId, communityId)`; a change of selection after the start does not change the draft; a start with no selection is denied; no name or symbol resolves a community. | Planned unit and boundary test `test_walletflow_309_community_scope` (WALLETFLOW-309). |
| WALLETFLOW-310 | The flow must resolve the governance module of the community for the operation's chain through C-21 and the C-13 `CommunityDeployment` view, and must not derive, hardcode, scan, or guess an address. A resolution failure must surface the C-13 or C-21 failure unchanged and must create no draft. | The module address comes from the C-13 view through C-21; a missing or mismatched entry denies with the owner error; no hardcoded or derived address exists. | Planned integration and boundary test `test_walletflow_310_module_resolution` (WALLETFLOW-310). |
| WALLETFLOW-311 | A wallet installation must have at most one active governance draft. A second start while a draft is active must be denied with `GovernanceDraftActive`, and a draft in `pending` must not be replaced until C-21 reaches a terminal outcome. | One draft is active; a second start is denied; a pending draft blocks a new one; the existing draft and pending record are unchanged. | Planned unit and invariant test `test_walletflow_311_single_draft` (WALLETFLOW-311). |
| WALLETFLOW-312 | Every protected governance action must require an unlocked C-21 session, and a signing request while locked must surface the C-21 `SigningDeniedLocked` unchanged. A flow-owned protected action while locked must be denied with the C-23 `WalletLocked` and routed to unlock. The flow must not define, extend, or bypass the session, its timeout, its factors, or its threshold. | A locked signing request yields the C-21 denial; a locked flow action yields `WalletLocked`; after unlock the same request proceeds; no session policy exists in the flow. | Planned unit and security test `test_walletflow_312_lock_gate` (WALLETFLOW-312). |
| WALLETFLOW-313 | The flow must not read, copy, retain, persist, log, render, or transmit a mnemonic, a private key, a seed, an unlock session, or a signed transaction. It must obtain every signature through C-21 and must carry no key material in the draft, in an error, or in a log. | A flow-state dump and the draft contain no key material and no signed transaction; every signature comes from a C-21 call; a planted secret is absent from logs. | Planned unit and security test `test_walletflow_313_no_keys` (WALLETFLOW-313). |
| WALLETFLOW-314 | The flow must not define or emit an on-chain event, a protocol error, an action type, a payload, a threshold, a tally, a passage result, a status, a target, a selector, a QR payload type, or a protocol computation. It must not derive a tally, a passage result, a status, a snapshot, `N`, or `requiredYes` itself, and must consume the owner types, reads, and errors. | A review finds no event, protocol error, action type, payload, threshold, tally, passage, status, target, selector, or protocol math in the flow; every protocol value comes from an owner surface; the status is read, never derived. | Planned review and boundary test `test_walletflow_314_no_protocol_definitions` (WALLETFLOW-314). |
| WALLETFLOW-315 | The flow must carry a semantic version. A breaking change to a state, a transition, the draft layout, the intent, the verification rule, the freshness rule, or the outcome mapping must require a major version and a spec update to this document. | The version is stored in the draft; a breaking change without a major version and a spec update fails review; a compatible change keeps the major version. | Planned review and compatibility test `test_walletflow_315_flow_version` (WALLETFLOW-315). |
| WALLETFLOW-316 | The flow must operate on exactly one community per draft and must not read or display another community's proposal, vote, membership, configuration, or tally. A value keyed by another community must be treated as absent. | A value from another community is never served; two communities with equal labels stay isolated; the draft carries one community scope. | Planned unit and isolation test `test_walletflow_316_record_isolation` (WALLETFLOW-316). |

### Proposal creation

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| WALLETFLOW-317 | A creation must start only from `idle` and only after an explicit holder confirmation; an unconfirmed start must be denied with `GovernanceConsentRequired`. Before the review, the flow must read the wallet address's membership status for the selected community; a non-active status must deny the creation with `GovernanceNotActiveMember` and must not fabricate eligibility. The on-chain `NotActiveMember` remains authoritative and must be surfaced unchanged if it is reached. | A confirmed start enters `drafting`; an unconfirmed start changes nothing; a non-active status denies with the flow code and no draft is signed; a chain `NotActiveMember` keeps its code. | Planned unit and negative test `test_walletflow_317_create_entry` (WALLETFLOW-317). |
| WALLETFLOW-318 | The action type must be exactly one of the five C-09 types: add member, change member value, remove member, spend treasury, or change configuration. The flow must offer no generic action, no free-text proposal, no metadata, and no sixth type, and must surface the C-15 `UnsupportedProposalType` unchanged when a type outside the five is presented. | Each of the five types is selectable; a sixth type and a free-text proposal are denied; the C-15 code keeps its identity; no proposal is built. | Planned unit and boundary test `test_walletflow_318_action_type` (WALLETFLOW-318). |
| WALLETFLOW-319 | The flow must capture exactly the fields of the selected C-09 payload and must not add a description, an attachment, an arbitrary target, a selector, or a proposal identifier. A malformed or invalid field set must surface the C-15 preflight code unchanged, and the flow must not restate a C-09 payload rule. | Each type's exact field set is captured; an extra free-text, target, selector, or identifier field is denied with the C-15 code; no C-09 rule is restated. | Planned unit and boundary test `test_walletflow_319_action_fields` (WALLETFLOW-319). |
| WALLETFLOW-320 | The prospective member snapshot of the creation context must come from a fresh C-21 read of the active member address set (`WALLETCORE-081`, backed by `MEMBERSHIP-056`) for the selected community, must contain the wallet address of the creator, and must never be typed in, estimated, inferred from a local list, filtered, completed, or borrowed from another community. When the read is unavailable, the flow must deny the creation with `GovernanceSnapshotUnavailable` and must not build a preview or a signature. | A fresh read supplies the set; a set without the creator is denied by C-15; a typed-in, filtered, completed, or cached set is denied; an unavailable read yields `GovernanceSnapshotUnavailable`; no partial set is used. | Planned integration and failure test `test_walletflow_320_snapshot_source` (WALLETFLOW-320). |
| WALLETFLOW-321 | The `thresholdPercent` and `durationSeconds` of the creation context must come from a fresh C-21 read of the community governance configuration, must be shown as values fixed by the community, and must not be editable in the creation. When the configuration read is unavailable, the flow must deny the creation with `GovernanceConfigurationUnavailable` and must substitute no default. | The read values are used and shown; an edit attempt is denied; no default is applied; an unavailable read denies without building a preview. | Planned unit and boundary test `test_walletflow_321_creation_parameters` (WALLETFLOW-321). |
| WALLETFLOW-322 | The `createdAt` of the creation context must be the block timestamp of the fresh read used to assemble the context, and the flow must not read the device clock, an ambient time source, or a value supplied by the handoff. The derived `endTimestamp` from C-15 must be labelled advisory. | `createdAt` equals the read block timestamp; a device-clock value is absent; a handoff-supplied timestamp is ignored; the derived end timestamp is labelled advisory. | Planned unit and determinism test `test_walletflow_322_created_at` (WALLETFLOW-322). |
| WALLETFLOW-323 | The flow must obtain the typed action and the canonical action payload from the C-15 builder for the selected type and must compose the outer creation call with the C-13 generated binding. It must not construct calldata, an ABI type, a selector, or a tuple by hand, and must not reuse a payload from another draft. | The payload comes from C-15 and the outer call from C-13; a manual calldata path is absent; a payload from another draft is rejected; equal inputs produce equal payloads. | Planned unit and boundary test `test_walletflow_323_build_and_compose` (WALLETFLOW-323). |
| WALLETFLOW-324 | The creation preview must show the community and chain, the action type, every action parameter with its unit, the owner module, the effect category, `N`, `thresholdPercent`, `requiredYes`, `endTimestamp`, the `creator`, the `createdAt`, the advisory label, and the maximum native gas cost from C-21. A missing field must block the transition to `reviewing`. | Every listed field is present and equals its source; a missing field blocks the review; the gas cost comes from C-21; no value is computed by the flow. | Planned unit and UI-state test `test_walletflow_324_creation_preview` (WALLETFLOW-324). |
| WALLETFLOW-325 | The preview must be labelled advisory, must present a change-member-value action as `mint-or-burn` because C-05 determines the direction at execution, and must not assert creation, approval, execution, a computed amount, or a tokenomics projection. It must not compute C-14 math and must not present an advisory value as chain state. | The advisory label is present; `mint-or-burn` is presented as undetermined; no prediction and no C-14 value appear; an advisory value is never labelled as chain state. | Planned unit and boundary test `test_walletflow_325_preview_advisory` (WALLETFLOW-325). |
| WALLETFLOW-326 | The pre-sign validation must be delegated to the C-15 preflight and the C-13 form surface, and the flow must not restate, reorder, or reimplement a C-09 or C-15 check. A returned code must keep its identity. When the C-15 surface is unavailable, the flow must deny with `GovernanceValidationUnavailable` and must not sign. | A valid action passes; an invalid action surfaces the C-15 code unchanged; an unavailable surface denies; no local payload rule exists; the C-15 precedence is not reordered. | Planned boundary and failure test `test_walletflow_326_validation_owner` (WALLETFLOW-326). |
| WALLETFLOW-327 | The consent for a creation must show the community, the action and its parameters, the recipient and amount when the action has them, the effect category, the advisory label, the maximum native gas cost, that the operation is self-paid, that sponsorship is owned by C-28, and that cancel is available. A missing consent must be denied with `GovernanceConsentRequired`, and no signature must be produced. | A consented signature succeeds; an unconsented request is denied; every listed item is shown; the self-paid and C-28 statements are present; no signature exists without the display. | Planned unit and security test `test_walletflow_327_creation_consent` (WALLETFLOW-327). |
| WALLETFLOW-328 | The creation signature must be exactly one C-21 self-paid governance creation request over the exact calldata that was previewed and consented to. A changed action, creation context, community, or target after consent must be denied with `GovernanceRequestMutated` and must produce no signature. | One signature is produced; a mutated calldata is denied with the flow code; the C-21 display model matches the preview; no second signature is requested. | Planned integration and invariant test `test_walletflow_328_exact_request` (WALLETFLOW-328). |
| WALLETFLOW-329 | On broadcast the flow must record the C-21 pending submission and enter `pending`, and it must not claim that a proposal exists before a terminal confirmation. A failure to obtain a pending record must leave the flow in `failed` with a typed error and must not claim a broadcast. | A broadcast creates a pending record and enters `pending`; no proposal claim exists; a missing pending record yields `failed` and no success claim. | Planned integration test `test_walletflow_329_pending_record` (WALLETFLOW-329). |
| WALLETFLOW-330 | A creation must not pre-check the proposal limit, the rolling window, or the creation cooldown, because C-15 does not validate them and the C-21 read surface exposes no creation history. The flow must surface the C-08 `ProposalLimitReached` or `CooldownActive` unchanged when the chain denies, and must not compute, estimate, or display a remaining quota or a waiting period. | No limit, window, or cooldown input or computation exists; the chain denial keeps its code; no remaining quota is displayed; a denied creation leaves no proposal claim. | Planned unit and boundary test `test_walletflow_330_no_limit_precheck` (WALLETFLOW-330). |
| WALLETFLOW-331 | While a creation for a governance intent is pending, the flow must deny a second creation for the same intent with `GovernanceSubmissionPending` until C-21 reaches a terminal outcome. A different action or a different community is a different intent and is not blocked by this requirement. | A second creation for the same intent is denied while pending; a different intent is not blocked by this rule; a terminal outcome releases the denial; no duplicate submission exists. | Planned unit and idempotency test `test_walletflow_331_pending_blocks_duplicate` (WALLETFLOW-331). |

### Proposal handoff verification

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| WALLETFLOW-332 | When a creation starts from a received C-16 proposal payload, the flow must decode the action with the C-15 surface, compare the transported action type tag with the decoded action type, and deny a difference with `GovernanceActionTypeMismatch` before any preview, consent, or signature. C-16 and C-22 perform no such comparison and must not be asked to. | A matching tag and action proceeds; a mismatch is denied with the flow code; no preview or signature exists after a mismatch; C-16 and C-22 are unchanged. | Planned unit and boundary test `test_walletflow_332_handoff_tag` (WALLETFLOW-332). |
| WALLETFLOW-333 | The authoritative action identity must be the action decoded from the C-15 payload. The flow must not take the action type, a parameter, the community, the creator, or the creation context from the tag or from any other envelope field, and must not treat the tag as a substitute for a missing or unreadable action. | The action type comes from the decoded payload; a payload with no readable action is not rescued by the tag; no envelope field supplies a protocol value. | Planned unit and negative test `test_walletflow_333_action_authority` (WALLETFLOW-333). |
| WALLETFLOW-334 | A received payload that C-16 or C-22 denies, or whose action the C-15 surface cannot decode, must be denied with the owner code unchanged and must leave the flow in `idle` or `drafting` without a partial draft. The flow must not fall back to the tag, to a cached action, or to a partially decoded field set. | A malformed envelope, an expired envelope, a replay, and an undecodable action each keep their owner code; no partial draft exists; no fallback path exists. | Planned unit and failure test `test_walletflow_334_undecodable_handoff` (WALLETFLOW-334). |
| WALLETFLOW-335 | A verified handoff is allowed only to pre-fill the creation fields. It must not sign, submit, skip the review, skip the consent, supply the prospective snapshot, supply the community configuration, or supply `createdAt`. | A verified handoff pre-fills fields; the review and consent still occur; the snapshot, the configuration, and `createdAt` still come from fresh C-21 reads; no signature is produced by a handoff. | Planned integration test `test_walletflow_335_handoff_prefill_only` (WALLETFLOW-335). |
| WALLETFLOW-336 | The flow must define no QR payload, no envelope, no codec, and no dashboard-to-wallet channel, and must not require either WalletConnect or a QR handoff. The `0x02` proposal payload type, its tag, its size bound, and its checksum remain C-16's, and scanning remains C-22's. | No payload, envelope, codec, or channel appears in the spec or the flow API; the verification consumes a received value; the channel remains open. | Planned review and boundary test `test_walletflow_336_no_channel_or_payload` (WALLETFLOW-336). |

### Voting

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| WALLETFLOW-337 | A vote must start from a proposal identifier supplied explicitly to the flow, and must read the proposal for the selected community. An identifier that the read does not find must be denied with `GovernanceProposalNotFound` and must create no vote draft. The flow must not list, order, search, or page proposals. | A known identifier proceeds; an unknown identifier is denied with the flow code; no listing, ordering, search, or pagination surface exists; no draft exists after the denial. | Planned unit and negative test `test_walletflow_337_vote_entry` (WALLETFLOW-337). |
| WALLETFLOW-338 | Before the vote review, the flow must obtain the proposal view, the vote view, and the wallet address's membership status in the same step, and each must be `fresh`. Any `stale` value must deny the signature with `GovernanceReadStale` and must offer a refresh; the flow must not sign a vote from a carried or cached value. A non-active membership status must deny the vote with `GovernanceNotActiveMember`, the flow must not claim that the voter is in the proposal snapshot, and the on-chain `NotActiveMember` or `NotInSnapshot` must be surfaced unchanged if it is reached. | Fresh reads allow the review; a stale proposal, vote, or membership read denies with the flow code; a refresh clears the denial; a non-active status denies with the flow code; no snapshot membership is claimed; no cached value signs. | Planned unit and freshness test `test_walletflow_338_vote_freshness` (WALLETFLOW-338). |
| WALLETFLOW-339 | The vote preview must show the community and chain, the proposal identifier, the action type and its parameters, the `creator`, the `createdAt`, the `endTimestamp`, the read status, the read tally, the wallet's own recorded choice or its absence, the chosen option, the advisory note that the tally and the outcome are read from chain, and the maximum native gas cost from C-21. A missing field must block the transition to `reviewing`. | Every listed field is present and equals its read source; a missing field blocks the review; the gas cost comes from C-21; no tally, passage, or status is computed. | Planned unit and UI-state test `test_walletflow_339_vote_preview` (WALLETFLOW-339). |
| WALLETFLOW-340 | The vote choice must be exactly `yes`, `no`, or `abstain`, and the flow must present no other option, no delegation, and no weighted choice. An out-of-set choice must be denied with `GovernanceVoteChoiceDenied` and must surface the C-08 `InvalidVoteChoice` unchanged when the chain denies. | The three choices are available; a fourth choice is denied locally; the C-08 code keeps its identity; tokens add no weight. | Planned unit and boundary test `test_walletflow_340_vote_choices` (WALLETFLOW-340). |
| WALLETFLOW-341 | When the fresh vote view shows a recorded choice, the flow must show it, must deny a new vote with `GovernanceVoteFinal`, and must never offer a change. The denial is a pre-check of the C-08 final-vote rule, and the on-chain `AlreadyVoted` remains authoritative and must be surfaced unchanged if it is reached. | A recorded choice denies a new vote with the flow code; no change path exists; a chain `AlreadyVoted` keeps its code; the tally is unchanged by the denial. | Planned unit and boundary test `test_walletflow_341_vote_final` (WALLETFLOW-341). |
| WALLETFLOW-342 | The flow must require the read status to be `voting` before the review and must deny any other read status with `GovernanceVoteWindowClosed`, without deriving the status from `endTimestamp`, a block timestamp, or a device clock. The on-chain `VotingClosed` remains authoritative and must be surfaced unchanged if it is reached. | Status `voting` proceeds; `approved`, `rejected`, and `executed` are denied locally; no local status derivation exists; a chain `VotingClosed` keeps its code. | Planned unit and boundary test `test_walletflow_342_vote_window` (WALLETFLOW-342). |
| WALLETFLOW-343 | The vote consent must show the community, the proposal identifier and action, the chosen option, the absence of a recorded choice, the vote-window end from the read, the self-paid statement, the maximum native gas cost, and cancel availability; a missing consent must be denied with `GovernanceConsentRequired`. The signature must be exactly one C-21 self-paid governance vote request over the previewed calldata. | A consented vote signs once; an unconsented request is denied; every listed item is shown; a mutated calldata after consent is denied with `GovernanceRequestMutated`. | Planned integration and security test `test_walletflow_343_vote_consent` (WALLETFLOW-343). |
| WALLETFLOW-344 | A vote draft must record exactly one choice for one proposal, and the flow must deny a second vote intent for the same `(proposal identifier, community)` with `GovernanceVoteFinal` regardless of the choice or the draft. The flow must never submit a replacement or a correction vote. | One intent per proposal per community exists; a second intent is denied for any choice; no replacement or correction path exists. | Planned unit and invariant test `test_walletflow_344_one_vote_intent` (WALLETFLOW-344). |
| WALLETFLOW-345 | After a confirmed vote the flow must read the vote view and the proposal view again and show the recorded choice as final and the refreshed tally and status, without computing them. A read failure must be surfaced with its owner code and must not be replaced by a local value. | The refreshed read shows the recorded choice and the chain tally; no value is computed; a read failure keeps its owner code. | Planned integration test `test_walletflow_345_vote_refresh` (WALLETFLOW-345). |

### Execution

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| WALLETFLOW-346 | An execution must start from a proposal identifier supplied explicitly to the flow, must read the proposal for the selected community, and must require the read status to be `approved` before the review. A status other than `approved` must be denied with `GovernanceExecutionNotAvailable`, and the on-chain `VotingNotEnded`, `ProposalNotApproved`, or `AlreadyExecuted` must be surfaced unchanged if reached. | A read status `approved` proceeds; `voting`, `rejected`, and `executed` are denied locally with the flow code; each C-08 code keeps its identity; no draft exists after a denial. | Planned unit and boundary test `test_walletflow_346_execute_entry` (WALLETFLOW-346). |
| WALLETFLOW-347 | Execution must be allowed for any wallet address, and the flow must not read, require, or display a membership condition for the executor, must not require the creator, and must not require that the wallet voted. An outsider wallet with the community selected is allowed to execute. | A member, an outsider, and the creator each execute; no membership read gates the execution; no vote requirement exists. | Planned access-control test `test_walletflow_347_permissionless` (WALLETFLOW-347). |
| WALLETFLOW-348 | The stored action preview must decode the proposal's encoded action with the C-13 generated binding, rebuild the typed action with the C-15 builder, and require the rebuilt canonical payload to be byte-identical to the stored encoding. A difference must be denied with `GovernanceActionMismatch`, and an unavailable decode surface must be denied with `GovernanceActionDecodeUnavailable`. | A matching action previews; a one-byte difference is denied with the flow code; an unavailable decode surface denies; no hand-written decode exists. | Planned unit and invariant test `test_walletflow_348_action_identity` (WALLETFLOW-348). |
| WALLETFLOW-349 | The execution preview must show the community and chain, the proposal identifier, the decoded action and its parameters, the owner module, the effect category, `N`, `thresholdPercent`, `requiredYes`, `createdAt`, `endTimestamp`, the read status, the read tally, that execution is permissionless, that the effect is applied against execution-time state, the maximum native gas cost, and cancel availability. It must not predict whether the execution succeeds. | Every listed field is present; no success or failure prediction appears; the execution-time statement is present; the gas cost comes from C-21. | Planned unit and UI-state test `test_walletflow_349_execution_preview` (WALLETFLOW-349). |
| WALLETFLOW-350 | The execution consent must follow the execution preview, a missing consent must be denied with `GovernanceConsentRequired`, and the signature must be exactly one C-21 self-paid governance execution request over the previewed calldata. A mutated calldata after consent must be denied with `GovernanceRequestMutated`. | A consented execution signs once; an unconsented request is denied; a mutated calldata is denied; no second signature is requested. | Planned integration and security test `test_walletflow_350_execution_consent` (WALLETFLOW-350). |
| WALLETFLOW-351 | A reverted execution must surface the C-13 decoded owner error with its fields unchanged, must record no success, must state that the proposal remains `approved` and retryable under C-08, and must offer a retry of the same intent. The flow must not wrap, rename, or replace the owner error, and must not invent a cause. | A revert keeps its owner code and fields; no success is claimed; the retryable statement is present; a retry reuses the same intent; no wrapper error exists. | Planned integration and error test `test_walletflow_351_execute_revert` (WALLETFLOW-351). |
| WALLETFLOW-352 | A second execution of an already executed proposal must surface the C-08 `AlreadyExecuted` unchanged, and the flow must not claim a second effect, must not create a replacement intent, and must show the refreshed executed status. | The chain denial keeps its code; no second effect is claimed; no replacement intent exists; the refreshed status reads `executed`. | Planned unit and negative test `test_walletflow_352_already_executed` (WALLETFLOW-352). |

### Pending, provisional, final, and outcomes

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| WALLETFLOW-353 | A broadcast operation must be shown as `pending` until C-21 classifies a terminal outcome, and any value the flow shows must be labelled provisional until C-21's wallet finality depth is reached and final at or beyond it. The flow must not claim finality earlier, must not invent a depth, and must not present a provisional value as final. | A broadcast shows pending; a value below the depth is labelled provisional and one at or beyond it final; no depth is defined; no provisional value is presented as final. | Planned integration and finality test `test_walletflow_353_pending_and_finality` (WALLETFLOW-353). |
| WALLETFLOW-354 | The flow must surface exactly the C-21 terminal outcomes `confirmed`, `reverted`, `replaced`, `dropped`, `timed_out`, and `abandoned`, must not reinterpret, rename, or merge them, and must not add an outcome of its own. | Each of the six outcomes is surfaced with its C-21 classification; no additional outcome exists; no outcome is renamed or merged. | Planned unit and boundary test `test_walletflow_354_outcomes` (WALLETFLOW-354). |
| WALLETFLOW-355 | Abandonment must be reachable only through C-21 with an explicit holder confirmation, must not delete the C-21 pending record locally, and must not apply to a submission for which a receipt was observed. A request to abandon from the flow without C-21 must be denied with `GovernanceCancelDenied`. | Abandonment goes through C-21 with confirmation; no local deletion exists; a receipt-observed submission is not abandonable; a local abandonment is denied. | Planned integration and boundary test `test_walletflow_355_abandon` (WALLETFLOW-355). |
| WALLETFLOW-356 | The flow must not claim a created proposal, a recorded vote, or an executed proposal from a `pending`, `dropped`, `replaced`, `timed_out`, `reverted`, or `abandoned` submission. A claim is allowed only after a `confirmed` outcome and a successful read. | No claim exists for any non-confirmed outcome; a claim appears only after confirmation and a read; a reverted creation adds no proposal. | Planned unit and invariant test `test_walletflow_356_no_false_claim` (WALLETFLOW-356). |
| WALLETFLOW-357 | A `dropped`, `replaced`, or transport-failed submission must offer a retry that reuses the same governance intent and the same draft, and the flow must obtain a fresh C-21 signature and a fresh chain-read EVM account nonce for it. The flow must not create a second draft or a second intent, and must not raise the fee or change the nonce itself. | A retry reuses the intent and the draft; a fresh signature and a fresh nonce are obtained; no second draft exists; no fee or nonce is set by the flow. | Planned integration and idempotency test `test_walletflow_357_retry` (WALLETFLOW-357). |

### Post-confirmation refresh

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| WALLETFLOW-358 | After a confirmed creation the flow must obtain the created proposal identifier from the `ProposalCreated` event carried by the confirmed transaction receipt observed through C-21 (`GOVERNANCE-012`), following the same receipt-and-event pattern C-24 uses for the community creation, and must not derive it from a counter, a local sequence, a timestamp, a creator lookup, or a guess. The receipt must carry exactly one `ProposalCreated` event, because a self-paid transaction is exactly one operation (`WALLETCORE-032`) and a successful creation emits exactly one such event. A receipt with no such event or with more than one must be denied with `GovernanceProposalUnresolved`; a log that the C-13 binding cannot decode must surface the C-13 decode failure unchanged and must yield no identifier. | The identifier equals the identifier carried by the event; a receipt with no event and a receipt with two events are denied with the flow code; an undecodable log keeps its C-13 code and yields no identifier; no identifier is derived or fabricated. | Planned integration and failure test `test_walletflow_358_resolve_proposal` (WALLETFLOW-358). |
| WALLETFLOW-359 | After the identifier is obtained the flow must read the proposal and replace every advisory value with the chain value, marking the advisory preview as superseded. The chain `N`, `thresholdPercent`, `requiredYes`, `createdAt`, `endTimestamp`, `creator`, and status must be what the flow shows, and a difference from the advisory preview must be shown as a difference, not hidden. | The chain values replace the advisory ones; the preview is marked superseded; a difference is visible; no advisory value remains authoritative. | Planned integration and UI-state test `test_walletflow_359_advisory_superseded` (WALLETFLOW-359). |
| WALLETFLOW-360 | A refresh must replace a provisional value with the canonical chain value after a reorg, and must never keep a replaced value as current. A reorg that would change a value already labelled final must be surfaced with the C-21 critical inconsistency, and the flow must re-read and re-render rather than assert the replaced value. | A reorg replaces the provisional value; a replaced value is not shown as current; a final-value reorg is surfaced with the C-21 code; the flow re-renders from the fresh read. | Planned integration and reorg test `test_walletflow_360_reorg_refresh` (WALLETFLOW-360). |

### Errors, recovery, and idempotency

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| WALLETFLOW-361 | Every flow failure must map to a typed flow error with a recovery action, and silent failure is denied. The flow must not throw an expected denial and must not return a partial preview, a partial draft, or a partial outcome. | Each failure has a category and a recovery action; a swallowed failure fails the test; no expected denial is thrown; no partial value is returned. | Planned unit and error-surface test `test_walletflow_361_typed_errors` (WALLETFLOW-361). |
| WALLETFLOW-362 | A C-08, C-09, C-13, C-15, C-16, C-21, C-22, or C-23 denial must be surfaced unchanged and must not be renamed, wrapped, translated, or replaced by a flow category, and must not be classified by message text or error-name substring. | Each owner denial keeps its code and fields; no flow wrapper replaces it; no string matching exists; a changed message does not change classification. | Planned unit and boundary test `test_walletflow_362_owner_errors` (WALLETFLOW-362). |
| WALLETFLOW-363 | When more than one condition fails, the flow must report the first failure in this order: (1) state, operation, and transition; (2) C-23 readiness and C-21 lock; (3) draft validity, flow version, and storage; (4) community scope and module resolution; (5) creation context availability, handoff verification, and owner input validation; (6) freshness and the local pre-checks; (7) consent; (8) submission and duplicate; (9) chain result and refresh. | Overlapping failures report the earliest category; the order is independent of input order; no string matching is used; each category is exercised. | Planned unit and fuzz test `test_walletflow_363_error_precedence` (WALLETFLOW-363). |
| WALLETFLOW-364 | The governance intent must be the idempotency unit. Before broadcast the key must be the local draft identifier; after broadcast it must be `(chainId, communityId, transaction hash)`. A retry of the same draft must reuse the same intent, and the flow must not mutate the intent of an existing draft. | The key changes from the draft identifier to the chain tuple exactly at broadcast; a retry reuses the intent; a mutation of an existing draft's intent is denied; no second intent exists for one draft. | Planned unit and idempotency test `test_walletflow_364_intent_key` (WALLETFLOW-364). |
| WALLETFLOW-365 | A duplicate submission must be denied: the flow must refuse a second submission for a draft that already has a pending submission, and must require a new explicit consent for any new submission after a terminal outcome. C-21 must be allowed to deny the duplicate as well, and its denial must be surfaced unchanged. | A second submission for the same draft is denied; a new submission after a terminal outcome requires a new consent; the C-21 denial keeps its code; no duplicate transaction is broadcast. | Planned unit and negative test `test_walletflow_365_duplicate_submission` (WALLETFLOW-365). |

### Persistence, restart, lock, and cancellation

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| WALLETFLOW-366 | The governance draft must contain only the operation, the community and chain, the action type and fields or the proposal identifier and choice, the creation context, the preview status and its block reference, the last outcome, and the flow version. It must contain no mnemonic, private key, seed, unlock session, signed transaction, signature, or pending record, and the draft must be scoped to the wallet installation and excluded from a backup. | The draft schema has only the listed fields; a secret scan finds no key material and no signed transaction; the draft is installation-scoped; a restore on another installation starts empty. | Planned unit and security test `test_walletflow_366_draft_fields` (WALLETFLOW-366). |
| WALLETFLOW-367 | The draft must persist across an app restart and resume to exactly the state the resume matrix defines. The flow must not fabricate progress from a C-21 lifecycle state or a C-23 marker, must never resume unlocked, and must re-verify the flow version, the community scope, and the operation before resuming. | Each matrix cell produces its defined state or error; no progress is fabricated; no resumed state is unlocked; a version, scope, or operation mismatch is denied. | Planned unit and restart test `test_walletflow_367_resume` (WALLETFLOW-367). |
| WALLETFLOW-368 | An unreadable, corrupt, or inconsistent draft must be denied with `GovernanceDraftInvalid` and must not serve a partial draft, reuse a signature, or fabricate a state; recovery is to start over. A stored flow version newer than the running flow must deny governance actions with `GovernanceFlowVersionUnsupported` and must not overwrite, reinterpret, or downgrade the draft. A draft-store read or write failure must deny with `GovernanceStorageUnavailable` and must not fall back to an in-memory or plaintext store. | A corrupt draft is denied with `GovernanceDraftInvalid`; a newer version is denied and preserved; a store failure yields `GovernanceStorageUnavailable`; no partial draft or plaintext fallback exists. | Planned unit and failure test `test_walletflow_368_draft_integrity` (WALLETFLOW-368). |
| WALLETFLOW-369 | Moving to the background must lock the wallet through C-21 and must preserve the draft; on return a protected action must require unlock, and the flow must not sign while locked. A lock during a signing attempt must surface the C-21 denial unchanged and preserve the draft without a partial signature. | Background locks and preserves the draft; a protected action is denied until unlock; a lock during signing leaves no signature; the draft is unchanged. | Planned unit and lifecycle test `test_walletflow_369_background_lock` (WALLETFLOW-369). |
| WALLETFLOW-370 | Cancellation must be allowed in `drafting`, `reviewing`, and `signing` before a signature is produced, must require an explicit holder confirmation, and must clear the draft. An unconfirmed cancel must be denied with `GovernanceConsentRequired`. After broadcast the flow must deny cancellation with `GovernanceCancelDenied` and must not delete the pending record. | A confirmed pre-signature cancel clears the draft; an unconfirmed cancel changes nothing; a post-broadcast cancel is denied; the pending record is untouched. | Planned unit and state-machine test `test_walletflow_370_cancel` (WALLETFLOW-370). |

### Offline and stale

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| WALLETFLOW-371 | A creation, a vote, and an execution each require their fresh reads before a signature, so the flow must deny signing all three while offline. When only a cached value is available the denial must be `GovernanceReadStale`; when no value is available the C-21 read failure must be surfaced unchanged. Offline the flow must show only cached values marked `stale` and must never present a cached value as current or fabricate a snapshot, a configuration, a proposal, a vote, or an outcome. | With every network primitive failing, no governance signature is produced; a cached value yields `GovernanceReadStale`; a missing value keeps its C-21 code; cached values are labelled `stale`; nothing is fabricated; a refresh restores signing. | Planned unit and offline test `test_walletflow_371_offline` (WALLETFLOW-371). |
| WALLETFLOW-372 | A displayed cached value must carry the block number and block timestamp at which it was read, and a value without them must not be displayed. A stale value must never be shown as fresh, and reading a proposal handoff is allowed to succeed offline while the creation still requires the fresh snapshot and configuration reads. | Every cached value shows its block reference; a value without one is not displayed; a stale value is never labelled fresh; a handoff scan succeeds offline and the creation still waits for fresh reads. | Planned unit and boundary test `test_walletflow_372_stale_labels` (WALLETFLOW-372). |

### Boundaries and inventory

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| WALLETFLOW-373 | C-08 must own the proposal lifecycle and C-09 the action set, the payloads, the effects, the bounds, and the static validation. C-26 must not create an action type, a payload field, a threshold, a tally, a passage rule, a status rule, an event, or a protocol error, and must surface their denials unchanged. | A review finds no C-08 or C-09 rule restated; each owner denial keeps its code; no new action, threshold, tally, passage, status, event, or protocol error exists in C-26. | Planned review and boundary test `test_walletflow_373_c08_c09_boundary` (WALLETFLOW-373). |
| WALLETFLOW-374 | C-15 must own the builders, the static preflight, the canonical action payload, the creation-context arithmetic, the structured preview, and the effect category. C-16 must own the envelope, the tag, the checksum, and strict parsing; C-22 the scanning; C-31 the production of the handoff. C-26 must only call them, label their result, and verify the tag against the decoded action. | No builder, validator, encoding, preview field, envelope, checksum, or scan rule is defined here; the tag comparison is the only C-26-owned handoff rule; the channel stays open. | Planned review and boundary test `test_walletflow_374_c15_c16_c22_c31_boundary` (WALLETFLOW-374). |
| WALLETFLOW-375 | C-13 must own domain types, canonical addresses, `Result`, typed errors, the generated bindings, and the decode; C-21 the keys, signing, chain client, nonce, gas, finality, and pending submissions; C-23 the onboarding and selection; C-27 the invitations and membership changes; C-28 the sponsorship; C-29 the screens; C-35 the scenarios. Every requirement in this spec must map to at least one planned test whose name includes its `WALLETFLOW` ID, and no test must be reported as passing before `wallet/flows/` exists. | No owner rule is restated; the requirement and test inventories match; every ID appears in a test name; no row claims a passing test. | Planned review and boundary test `test_walletflow_375_boundaries_and_inventory` (WALLETFLOW-375). |

## Errors and events

### Flow errors

These are flow-owned errors. They are distinct from a C-08, C-09, C-13, C-15, C-16, C-21, C-22, or C-23 denial. When an owner denies an operation, its error is surfaced unchanged.

| Error | Raised when | State after denial |
|---|---|---|
| `GovernanceStateDenied` | A state, an operation, or a transition is requested outside the closed set. | No transition; the state is unchanged; no draft is created. |
| `GovernanceDraftActive` | A governance operation is started while a draft is active. | The active draft is unchanged; no second draft exists. |
| `GovernanceConsentRequired` | A start, a consent, a cancel, or a submission lacks the holder's explicit confirmation. | The action does not start; no state change; no signature or transaction. |
| `GovernanceCommunityRequired` | A start is requested with no selected community. | No draft; the selection is unchanged. |
| `GovernanceNotActiveMember` | The membership read for the wallet address is not active at the creation or vote review. | No signature; the draft is unchanged; the chain remains authoritative. |
| `GovernanceSnapshotUnavailable` | The `WALLETCORE-081` active member address set read is unavailable, incomplete, or partial. | No preview, no signature, no submission; no fabricated, filtered, or completed set. |
| `GovernanceConfigurationUnavailable` | The community governance configuration read is unavailable. | No preview, no signature; no default is substituted. |
| `GovernanceReadStale` | A value required fresh for the step is `stale`, or only a cached value is available offline. | No signature; the stale value is shown as stale; a refresh clears it. |
| `GovernanceValidationUnavailable` | The C-15 preflight surface is unavailable. | No preview, no signature; no local rule is substituted. |
| `GovernanceActionDecodeUnavailable` | The C-13 decode surface for a stored action is unavailable. | No execution preview, no signature. |
| `GovernanceActionTypeMismatch` | The transported C-16 tag differs from the decoded C-15 action type. | No preview, no signature, no submission after the mismatch. |
| `GovernanceActionMismatch` | The rebuilt canonical payload differs from the stored encoded action. | No execution preview, no signature. |
| `GovernanceProposalNotFound` | The read does not find the supplied proposal identifier. | No vote or execution draft; no fabricated proposal. |
| `GovernanceVoteFinal` | The fresh vote view shows a recorded choice, or a second vote intent names the same proposal. | No signature; the recorded choice is shown; no change path exists. |
| `GovernanceVoteWindowClosed` | The read status is not `voting`. | No vote review or signature. |
| `GovernanceVoteChoiceDenied` | The chosen option is not `yes`, `no`, or `abstain`. | No signature; no choice is recorded. |
| `GovernanceExecutionNotAvailable` | The read status is not `approved`. | No execution review or signature. |
| `GovernanceRequestMutated` | The request differs from the previewed and consented operation. | No signature; the draft is unchanged. |
| `GovernanceSubmissionPending` | A second creation for the same intent is requested while one is pending. | The pending submission is unchanged; no second draft exists. |
| `GovernanceProposalUnresolved` | The confirmed creation receipt carries no `ProposalCreated` event or more than one. | No identifier is produced; no fabricated identifier or claim. |
| `GovernanceCancelDenied` | A cancel is requested after broadcast, or an abandonment is requested outside C-21. | The pending submission is unchanged; only the C-21 path is offered. |
| `GovernanceDraftInvalid` | The persisted draft is missing, corrupt, or inconsistent with its own operation, scope, or version. | No signature or submission; recovery is to start over. |
| `GovernanceFlowVersionUnsupported` | The stored flow version is newer than the running flow. | No governance action; the draft is not overwritten or downgraded. |
| `GovernanceStorageUnavailable` | The draft store cannot be read or written. | No signature or submission; the flow fails closed. |

### Surfaced owner errors

The flow returns the following failures with their owner identity and code, without wrapping, renaming, translating, or replacing them. Their meanings, order, and conditions are defined once by their owner and are not restated here.

| Owner | Code family | Rule |
|---|---|---|
| C-08 | `NotActiveMember`, `NotInSnapshot`, `AlreadyVoted`, `VotingClosed`, `InvalidVoteChoice`, `ProposalTypeDenied`, `InvalidActionCount`, `CooldownActive`, `ProposalLimitReached`, `UnknownProposal`, `VotingNotEnded`, `ProposalNotApproved`, `AlreadyExecuted` | Defined by [C-08](../C-08-governance-proposals/spec.md) and its denial precedence. |
| C-09 | `InvalidActionPayload`, `ActionTargetDenied`, `InvalidActionAddress`, `InvalidActionAmount`, `UnknownConfigurationParameter`, `ConfigurationValueOutOfBounds`, `InvalidConfigurationPayload` | Defined by [C-09](../C-09-governance-actions/spec.md). |
| C-13 | Domain-type, canonical-address, `Result`, typed-error, deployment, and decode failures | Defined by [C-13](../C-13-sdk-core-bindings/spec.md). |
| C-15 | `MalformedInput`, `ValueOutOfDomain`, `UnsupportedProposalType`, `InvalidCreationContext`, and the C-09-mirrored preflight codes | Defined by [C-15](../C-15-sdk-proposals-builders/spec.md). |
| C-16 | `InvalidNow`, `InvalidExpectedCommunity`, `PayloadTooLarge`, `MalformedEnvelope`, `UnsupportedQrVersion`, `UnknownQrPayloadType`, `UnknownFlags`, `InvalidChecksum`, `InvalidExpiry`, `ExpiredQrPayload`, `InvalidCommunity`, `MalformedPayload`, `InvalidUtf8`, `PayloadTypeMismatch`, `PayloadHashMismatch`, `DeadlineOutOfRange`, `DeadlineExpiryMismatch`, `InvalidSignatureSection`, `InvalidActionType` | Defined by [C-16](../C-16-sdk-qr-payloads/spec.md). |
| C-21 | `SigningDeniedLocked`, `UnlockThrottled`, `SecureStorageUnavailable`, `ChainMismatch`, `ChainNotConfigured`, `RpcChainMismatch`, `RpcResponseInvalid`, `InsufficientNativeBalance`, `GasEstimateFailed`, `AbandonDenied`, `StateVersionUnsupported`, `MigrationFailed` | Defined by [C-21](../C-21-wallet-core-keys-and-signing/spec.md). |
| C-22 | Scanner failures and the proposal scan result | Defined by [C-22](../C-22-wallet-qr-validation/spec.md). |
| C-23 | `OnboardingIncomplete`, `OnboardingStateDenied`, `WalletLocked` | Defined by [C-23](../C-23-wallet-onboarding/spec.md). |

### Precedence

When more than one flow condition fails, the flow reports the first failing check in this order. The C-08, C-09, C-13, C-15, C-16, C-21, and C-22 orders are the owners' orders and are not restated.

1. `GovernanceStateDenied` and `GovernanceDraftActive`.
2. The C-23 `OnboardingIncomplete` or `OnboardingStateDenied`, the C-21 `SigningDeniedLocked`, and the C-23 `WalletLocked`.
3. `GovernanceDraftInvalid`, `GovernanceFlowVersionUnsupported`, and `GovernanceStorageUnavailable`.
4. `GovernanceCommunityRequired` and the C-13 or C-21 module-resolution failures.
5. `GovernanceSnapshotUnavailable`, `GovernanceConfigurationUnavailable`, `GovernanceValidationUnavailable`, `GovernanceActionDecodeUnavailable`, `GovernanceActionTypeMismatch`, `GovernanceActionMismatch`, and the C-15 input and preflight codes.
6. `GovernanceReadStale`, `GovernanceProposalNotFound`, `GovernanceNotActiveMember`, `GovernanceVoteFinal`, `GovernanceVoteWindowClosed`, `GovernanceVoteChoiceDenied`, and `GovernanceExecutionNotAvailable`.
7. `GovernanceConsentRequired` and `GovernanceRequestMutated`.
8. `GovernanceSubmissionPending`, `GovernanceCancelDenied`, and the C-21 submission denial.
9. The C-08, C-13, C-21, and C-22 failures from the chain result, including `GovernanceProposalUnresolved`.

A denial returns no value, mutates no state beyond the documented state, and emits nothing. The flow never classifies a failure by message text or by an error-name substring.

### Events

The flow emits no on-chain event and defines no new event. A start, a review, a consent, a signature, a broadcast, a receipt, a vote, and an execution emit nothing on chain. The on-chain effect and its events belong to C-08, C-09, and the deployed contracts. The flow observes `ProposalCreated`, `VoteCast`, and `ProposalExecuted` through C-21 and does not decode raw logs itself.

## Invariants

1. **Closed state machine.** Exactly nine states, three operations, and the listed transitions exist; every other state, operation, or transition is denied. See WALLETFLOW-306 and WALLETFLOW-307.
2. **One community per draft.** Every draft carries the selected `(chainId, communityId)` at the start and never changes it, and no value of another community is served. See WALLETFLOW-309 and WALLETFLOW-316.
3. **One draft, one intent.** A wallet installation has at most one active governance draft, and the draft's intent never changes. See WALLETFLOW-311 and WALLETFLOW-364.
4. **Advisory is never authoritative.** A preview is labelled advisory, is never presented as chain state, and is superseded by the chain values after a confirmed creation. See WALLETFLOW-325 and WALLETFLOW-359.
5. **Action identity is the decoded payload.** The C-15 action, not the C-16 tag, is the action identity, and a stored action must rebuild to the identical canonical payload before it is executed. See WALLETFLOW-332, WALLETFLOW-333, and WALLETFLOW-348.
6. **Fresh reads before a signature.** A creation, a vote, and an execution each require their fresh reads, and a stale or offline value never signs. See WALLETFLOW-320, WALLETFLOW-338, WALLETFLOW-346, and WALLETFLOW-371.
7. **One final vote.** A vote is recorded once per member per proposal and is never changed; a recorded choice denies a new vote locally and on chain. See WALLETFLOW-341 and WALLETFLOW-344.
8. **Permissionless execution.** Execution requires no membership, no authorship, and no prior vote; the flow never gates it on the executor's status. See WALLETFLOW-347.
9. **No local protocol computation.** The flow never computes a snapshot, `N`, `requiredYes`, `endTimestamp`, a tally, a passage result, a status, an effect, or a supply, and reads them from the owner surface. See WALLETFLOW-314 and WALLETFLOW-373.
10. **No key access.** The flow never reads, copies, retains, persists, logs, renders, or transmits a mnemonic, a private key, a seed, an unlock session, or a signed transaction. See WALLETFLOW-313 and WALLETFLOW-366.
11. **Idempotent retry.** A retry of the same draft reuses the same intent with a fresh signature and a fresh chain-read nonce; a duplicate submission is denied. See WALLETFLOW-357, WALLETFLOW-364, and WALLETFLOW-365.
12. **Chain is truth.** A claim of a created proposal, a recorded vote, or an executed proposal appears only after a `confirmed` outcome and a successful read; a reorg replaces a provisional value. See WALLETFLOW-356, WALLETFLOW-353, and WALLETFLOW-360.
13. **Recoverable partial state.** A restart, a background, a lock, an offline period, a reorg, and a cancellation each have a defined recovery; a corrupt or newer-version draft fails closed. See WALLETFLOW-367 through WALLETFLOW-372.
14. **One owner per rule.** C-08 owns the lifecycle, C-09 the actions, C-15 the builders and preview, C-13 the types and bindings, C-21 the keys and chain, C-23 the onboarding and selection, C-31 the handoff production, and C-26 only the flow. See WALLETFLOW-373 through WALLETFLOW-375.
15. **Versioned and testable.** The flow is versioned, every requirement has a planned test, and no test is claimed as passing. See WALLETFLOW-315 and WALLETFLOW-375.

## Deterministic examples

The examples use public, test-only values. `A`, `B`, `C`, and `D` are distinct test addresses in ascending order; `X` is an outsider address; `T` is the treasury address; `R1` is a test relayer address. No example contains a real key, mnemonic, signed transaction, or production address. The chain is `31337`, the release identity is `1.0.0`, and the community is the test community `K`. The wallet is `A` unless stated otherwise. Times are Unix seconds: `t0 = 1767225600`, `t0 + 7d = 1767830400`. Values are base units (`bu`), so `100 bu` means `100 * 10^18`. The default context is snapshot `{A, B, C}`, `N = 3`, `thresholdPercent = 50`, `requiredYes = 2`, `createdAt = t0`, `durationSeconds = 604800`, `endTimestamp = t0 + 7d`, creator `A`.

| # | Input | Expected result |
|---|---|---|
| 1 | `A` starts a creation in the selected community `K`, chooses add member, enters target `D`, alias `dana`, and approved value `100 bu`. | The flow enters `drafting`; the snapshot `{A, B, C}` comes from the fresh C-21 read; the threshold `50` and the duration `604800` come from the configuration read and are not editable; the preview shows `N = 3`, `requiredYes = 2`, `endTimestamp = t0 + 7d`, and is labelled advisory. |
| 2 | `A` consents and signs; the receipt confirms and carries exactly one `ProposalCreated` event for proposal `7`. | One self-paid governance creation signature is produced; a C-21 pending record exists; after confirmation the flow takes identifier `7` from the event and reads that proposal, replacing the advisory values with the chain values and marking the preview superseded. |
| 3 | The creation preview shows `requiredYes = 2`, and the chain later reports `N = 4` and `requiredYes = 2`. | The flow shows the chain `N = 4` and marks the advisory `N = 3` as superseded; the difference is visible; no advisory value is authoritative. |
| 4 | `A` selects the spend-treasury type with recipient `0x0000000000000000000000000000000000000000`. | The C-15 `InvalidActionAddress` is surfaced unchanged; no preview is produced; no signature exists. |
| 5 | `A` selects a sixth action type named "set name". | The C-15 `UnsupportedProposalType` is surfaced unchanged; no action is built; the flow must not offer that type. |
| 6 | The `WALLETCORE-081` active member address set read fails while `A` assembles the creation context. | `GovernanceSnapshotUnavailable`; no preview and no signature; no set is invented, filtered, or completed; the draft remains in `drafting`. |
| 7 | The configuration read fails while `A` assembles the creation context. | `GovernanceConfigurationUnavailable`; no default threshold or duration is substituted; no preview and no signature. |
| 8 | `A` votes `yes` on proposal `7` with fresh reads and a `voting` status. | The vote preview shows the read tally, the absence of an own vote, and `endTimestamp`; the consent shows the self-paid statement and the C-21 maximum gas cost; one self-paid governance vote signature is produced. |
| 9 | `A` votes `yes` on proposal `7`, and the fresh vote view already shows `yes`. | `GovernanceVoteFinal`; no signature; the recorded choice is shown; no change path exists. |
| 10 | `A` votes on proposal `7`, and the read status is `approved`. | `GovernanceVoteWindowClosed`; no signature; no local status derivation is performed. |
| 11 | `A` votes with the choice `maybe`. | `GovernanceVoteChoiceDenied`; no signature; no choice is recorded. |
| 12 | `A`'s proposal view was read before a restart, and the app resumes and votes without a new read. | `GovernanceReadStale`; no signature; the cached value is shown as stale with its block reference; a refresh clears the denial. |
| 13 | With the network down, `A` tries to vote. | `GovernanceReadStale`; no signature; the cached proposal and vote are shown as stale; nothing is fabricated. |
| 14 | `X`, who is not a member, has community `K` selected and executes approved proposal `7` after its end. | The execution is allowed; no membership read gates it; the preview states that execution is permissionless; one self-paid execution signature is produced. |
| 15 | Proposal `7` is read as `voting` and `X` tries to execute it. | `GovernanceExecutionNotAvailable`; no signature; the C-08 `VotingNotEnded` would keep its code if the call were made. |
| 16 | Proposal `7` is approved; its stored action encodes recipient `X` and amount `120 bu`; the C-15 rebuild produces a payload different by one byte. | `GovernanceActionMismatch`; no execution preview and no signature. |
| 17 | Proposal `7` is approved and executes; the treasury spend reverts under C-06 because the spendable balance is `100 bu`. | The C-13 decoded C-06 error is surfaced unchanged; no success is claimed; the flow states that the proposal remains approved and retryable; a retry reuses the same intent. |
| 18 | Proposal `7` was executed successfully, and `A` executes it again. | The C-08 `AlreadyExecuted` is surfaced unchanged; no second effect is claimed; the refreshed status reads `executed`. |
| 19 | `A` broadcasts a creation and the app restarts before a receipt. | The flow resumes `pending`; no second transaction is sent; the proposal identifier is not claimed; C-21 reconciles the receipt. |
| 20 | `A` broadcasts a creation and the transaction is replaced. | The C-21 outcome `replaced` is surfaced unchanged; no claim exists; a retry reuses the same intent with a fresh signature and a fresh chain-read nonce. |
| 21 | `A` broadcasts a vote and the transaction is still unresolved when the holder requests abandonment; no receipt was observed. | Abandonment is offered only through C-21 with an explicit confirmation; the pending record is not deleted locally; the outcome `abandoned` is surfaced unchanged. |
| 22 | `A` tries to cancel after the creation was broadcast. | `GovernanceCancelDenied`; the pending submission remains; only the C-21 abandonment path is offered. |
| 23 | A received C-16 proposal payload carries the tag for "remove member" and the C-15 action for "spend treasury". | `GovernanceActionTypeMismatch`; no preview, no signature, no submission; the flow does not fall back to the tag. |
| 24 | A received C-16 proposal payload carries the tag for "spend treasury" and action bytes that C-15 cannot decode. | The C-15 decode failure is surfaced unchanged; no draft is completed; no tag-based action is substituted. |
| 25 | A received handoff carries a valid action and a `createdAt` inside the envelope. | The verified handoff pre-fills the action fields; `createdAt` still comes from the fresh read block timestamp; the snapshot and the configuration still come from C-21; the review and consent still occur. |
| 26 | The creation is denied on chain with `CooldownActive`. | The C-08 code is surfaced unchanged; no proposal identifier is consumed; no remaining quota or waiting period is displayed; the flow offers a retry only through a new intent. |
| 27 | The draft was written by flow version `2.0.0` and the running flow is `1.0.0`. | `GovernanceFlowVersionUnsupported`; no governance action; the draft is not overwritten or downgraded. |
| 28 | The draft store is corrupt. | `GovernanceDraftInvalid`; no signature and no submission; recovery is to start over. |
| 29 | The wallet is locked and `A` consents to a vote. | The C-21 `SigningDeniedLocked` is surfaced unchanged; no signature; the draft is unchanged; after unlock the same request proceeds. |
| 30 | A confirmed creation receipt carries no `ProposalCreated` event. | `GovernanceProposalUnresolved`; no identifier, no claim, and no preview replacement. |
| 31 | A creation confirms, and a reorg later replaces the block that contained the proposal. | The provisional proposal value is replaced by the canonical chain value; the replaced value is not shown as current; the flow re-reads and re-renders. |
| 32 | A vote confirms, and the proposal status read after the vote is `voting` with tally yes 1, no 0, abstain 0. | The flow shows the recorded choice as final and the read tally; it computes neither the tally nor the passage result. |

## Open decisions

The dashboard-to-wallet channel remains open: WalletConnect and the QR handoff are both candidate channels, and this spec selects neither. It defines the semantic verification of a received C-16 proposal payload and requires no channel, so a channel decision does not change a `WALLETFLOW` requirement. The decision is tracked in [`architecture/decisions.md`](../../architecture/decisions.md) and the root and wallet `AGENTS.md` files.

The concrete freshness policy — how long a value is carried before the flow must re-read it, and whether a background refresh is performed — is an implementation choice that does not change the requirement that a signature needs a value obtained in the current step. The concrete preview presentation, the concrete numeric input representation, the writing style of the draft store, and the concrete UI remain C-29 and implementation choices.

The `C-26` row of the [capability map](../capability-map.md) lists `C-04`, `C-08`, `C-09`, `C-15`, `C-16`, `C-21`, and `C-22`, matching this spec: `C-16` and `C-22` for the handoff verification, and `C-04` through `MEMBERSHIP-056` for the active member set. `C-31` owns the production of the handoff and `C-26` owns its verification, so the split is deliberate and is not a second rule. The correction is recorded as Q-233.

The target chain, the RPC provider, the EVM/KMP client, the secure-storage provider, the QR scanner, the UI framework, the localization library, WalletConnect, and the minimum Android SDK remain open implementation decisions tracked in the root and wallet `AGENTS.md` files and in [`architecture/decisions.md`](../../architecture/decisions.md). They do not change the behavior in this spec.

## Test map

All tests are planned; no `wallet/flows/` module exists yet. The Test column in the requirements table is the authoritative mapping from each requirement to at least one test. The suites below summarize the coverage.

| Suite | Planned tests | Requirements |
|---|---|---|
| State machine, entry, and scope | `test_walletflow_306_state_set`, `test_walletflow_307_transitions`, `test_walletflow_308_ready_gate`, `test_walletflow_309_community_scope`, `test_walletflow_310_module_resolution`, `test_walletflow_311_single_draft`, `test_walletflow_312_lock_gate`, `test_walletflow_313_no_keys`, `test_walletflow_314_no_protocol_definitions`, `test_walletflow_315_flow_version`, `test_walletflow_316_record_isolation` | WALLETFLOW-306–WALLETFLOW-316 |
| Proposal creation | `test_walletflow_317_create_entry`, `test_walletflow_318_action_type`, `test_walletflow_319_action_fields`, `test_walletflow_320_snapshot_source`, `test_walletflow_321_creation_parameters`, `test_walletflow_322_created_at`, `test_walletflow_323_build_and_compose`, `test_walletflow_324_creation_preview`, `test_walletflow_325_preview_advisory`, `test_walletflow_326_validation_owner`, `test_walletflow_327_creation_consent`, `test_walletflow_328_exact_request`, `test_walletflow_329_pending_record`, `test_walletflow_330_no_limit_precheck`, `test_walletflow_331_pending_blocks_duplicate` | WALLETFLOW-317–WALLETFLOW-331 |
| Proposal handoff verification | `test_walletflow_332_handoff_tag`, `test_walletflow_333_action_authority`, `test_walletflow_334_undecodable_handoff`, `test_walletflow_335_handoff_prefill_only`, `test_walletflow_336_no_channel_or_payload` | WALLETFLOW-332–WALLETFLOW-336 |
| Voting | `test_walletflow_337_vote_entry`, `test_walletflow_338_vote_freshness`, `test_walletflow_339_vote_preview`, `test_walletflow_340_vote_choices`, `test_walletflow_341_vote_final`, `test_walletflow_342_vote_window`, `test_walletflow_343_vote_consent`, `test_walletflow_344_one_vote_intent`, `test_walletflow_345_vote_refresh` | WALLETFLOW-337–WALLETFLOW-345 |
| Execution | `test_walletflow_346_execute_entry`, `test_walletflow_347_permissionless`, `test_walletflow_348_action_identity`, `test_walletflow_349_execution_preview`, `test_walletflow_350_execution_consent`, `test_walletflow_351_execute_revert`, `test_walletflow_352_already_executed` | WALLETFLOW-346–WALLETFLOW-352 |
| Pending, finality, and outcomes | `test_walletflow_353_pending_and_finality`, `test_walletflow_354_outcomes`, `test_walletflow_355_abandon`, `test_walletflow_356_no_false_claim`, `test_walletflow_357_retry` | WALLETFLOW-353–WALLETFLOW-357 |
| Post-confirmation refresh | `test_walletflow_358_resolve_proposal`, `test_walletflow_359_advisory_superseded`, `test_walletflow_360_reorg_refresh` | WALLETFLOW-358–WALLETFLOW-360 |
| Errors, recovery, and idempotency | `test_walletflow_361_typed_errors`, `test_walletflow_362_owner_errors`, `test_walletflow_363_error_precedence`, `test_walletflow_364_intent_key`, `test_walletflow_365_duplicate_submission` | WALLETFLOW-361–WALLETFLOW-365 |
| Persistence, restart, and cancellation | `test_walletflow_366_draft_fields`, `test_walletflow_367_resume`, `test_walletflow_368_draft_integrity`, `test_walletflow_369_background_lock`, `test_walletflow_370_cancel` | WALLETFLOW-366–WALLETFLOW-370 |
| Offline and stale | `test_walletflow_371_offline`, `test_walletflow_372_stale_labels` | WALLETFLOW-371–WALLETFLOW-372 |
| Boundaries and inventory | `test_walletflow_373_c08_c09_boundary`, `test_walletflow_374_c15_c16_c22_c31_boundary`, `test_walletflow_375_boundaries_and_inventory` | WALLETFLOW-373–WALLETFLOW-375 |

No test is claimed as passing. The module and the test workspace do not exist yet; every row is a planned test. Unit tests make no live network call and use fakes for the draft store, the C-21 signing and read surface, the C-15 builder, the C-13 decode, the C-22 scanner, and the clock. Anvil integration tests cover a creation, a vote, an execution, the revert, the pending submission, the receipt, and the refresh against a local chain. Every test name carries its requirement ID.

## References

- [Spec conventions](../README.md)
- [Docs constitution](../../constitution.md)
- [Capability map](../capability-map.md) (C-26)
- [Glossary](../../glossary.md)
- [Clarification log](../../clarification-log.md) (Q-219–Q-231, Q-234)
- [`wallet/flows/constitution.md`](../../../wallet/flows/constitution.md)
- [`wallet/AGENTS.md`](../../../wallet/AGENTS.md)
- [Governance proposal lifecycle](../C-08-governance-proposals/spec.md) (C-08, accepted)
- [Governance actions and configuration](../C-09-governance-actions/spec.md) (C-09, accepted)
- [Proposal builders, validators, and canonical action payloads](../C-15-sdk-proposals-builders/spec.md) (C-15, accepted)
- [SDK core bindings](../C-13-sdk-core-bindings/spec.md) (C-13, accepted)
- [Wallet core keys and signing](../C-21-wallet-core-keys-and-signing/spec.md) (C-21, accepted)
- [QR payloads](../C-16-sdk-qr-payloads/spec.md) (C-16, accepted)
- [Wallet QR scanning and validation](../C-22-wallet-qr-validation/spec.md) (C-22, accepted)
- [Wallet onboarding and recovery](../C-23-wallet-onboarding/spec.md) (C-23, accepted)
- [Wallet ceremony flow](../C-24-wallet-ceremony/spec.md) (C-24, accepted)
- [Wallet payment flow](../C-25-wallet-payments/spec.md) (C-25, accepted)
- [Membership registry](../C-04-membership-registry/spec.md) (C-04, accepted; the `MEMBERSHIP-056` read is consumed)
- [Membership supply changes](../C-05-membership-supply-changes/spec.md) (C-05, accepted; boundary only)
- [Treasury custody and proposal-bound spending](../C-06-treasury-custody-and-spending/spec.md) (C-06, accepted; boundary only)
- [Funding sponsorship](../C-07-funding-sponsorship/spec.md) (C-07, accepted; boundary only)
- [Signed payloads](../C-10-shared-signed-payloads/spec.md) (C-10, accepted; boundary only)
- [Relayer sponsored submission](../C-20-relayer-sponsored-submission/spec.md) (C-20, accepted; boundary only)
- [Client architecture](../../architecture/clients.md) (§8.1)
- [Key flows](../../architecture/flows.md) (§9.3)
- [Security and trust boundaries](../../architecture/security.md)
- [Architecture decisions](../../architecture/decisions.md)
- [Root `AGENTS.md`](../../../AGENTS.md)
