# Wallet onboarding and recovery

**Status:** accepted
**Area:** `WALLETFLOW`
**Requirement IDs:** WALLETFLOW-001–WALLETFLOW-068
**Last updated:** 2026-12-09

## Context

The wallet has exactly one identity, derived from one mnemonic, and that identity is useless to its holder unless it can be created safely, backed up verifiably, restored on another device, unlocked, and used with a community. `wallet/flows/` owns those state machines. This spec defines the onboarding, backup, unlock, and community-list behavior; it defines no key handling, no screen, and no protocol rule.

C-21 owns the identity and the custody it depends on: mnemonic generation and validation, the account and address, platform secure storage, the unlock session, the lock triggers and thresholds, signing, the chain client, the multi-community state records, and the wallet lifecycle `uninitialized`, `locked`, `unlocked`, and `reset`. C-13 owns the canonical address form, `Result`, typed errors, and the generated bindings. C-19 owns the indexed public reads, and the chain remains the source of truth, so C-19 is not a dependency of this spec. C-29 owns screens, permissions, accessibility, screenshot protection, and release. C-24, C-25, C-26, C-27, and C-28 own the ceremony, payment, governance, membership and invitation, and sponsorship flows. This spec only exposes the empty community state and the entry point to those flows.

The onboarding flow is therefore an overlay: its states describe how far the holder is through create, backup, restore, and first use, while the C-21 lifecycle continues to describe whether key material exists and whether the wallet may sign. The flow never becomes a second source of truth for custody, and it never holds the mnemonic, the words of the reveal, a challenge answer, or a private key.

This spec is accepted and normative as of 2026-12-09. Requirement IDs are stable; a behavioral change creates a new ID and retires the old one.

## Scope and non-goals

**In scope**

- The onboarding state machine and its closed transition set: create, restore, backup pending, ready, cancel, failure, and resume after a restart.
- The backup gate: when creation is complete, what is required before the wallet is usable, and how an interrupted creation is recovered.
- The backup reveal: consent, unlock requirement, protected surface policy, word sequence, confirmation challenge, re-reveal, and denied channels.
- The restore flow: twelve-word entry validated by C-21, the derived address, the empty community list, confirmation, and errors.
- The unlock flow: the first authentication after create or restore, re-unlock after foreground or timeout, recovery mapping for C-21 denials, reset and restore as recovery, and offline behavior.
- The community list: local entries, empty state, selection, freshness and stale marking, offline behavior, refresh, removal, and the add or join entry point.
- The non-secret onboarding progress marker, flow versioning, typed flow errors with recovery, invariants, deterministic examples, and the planned test map.

**Non-goals**

- Mnemonic generation, validation, derivation, the account, the address, secure storage, unlock factors, unlock session, timeout, failed-attempt threshold, lock triggers, key release, signing, the chain client, multi-community state records, and storage migrations. C-21 owns them.
- The EIP-712 domain, envelope, canonical encoding, nonce, deadline, signature validity, and replay. C-10 owns them; C-21 applies them.
- Domain types, canonical forms, `Result`, typed errors, and generated bindings. C-13 owns them.
- API routes, pagination, the freshness envelope, and public errors. C-19 owns them, and this spec uses none of them.
- The ceremony, community creation and join, payments, governance, membership, invitations, and sponsorship. C-24 through C-28 own them.
- Screens, navigation, layout, permissions, accessibility, screenshot protection, and release. C-29 owns them. This spec states policy and state, never presentation.
- QR encoding, scanning, and payload validation. C-16 and C-22 own them.
- Protocol math, rust, supply, tallies, passage, and previews. C-01 through C-14 own them.
- New on-chain events, protocol errors, signed payload types, or QR payload types.
- Secrets, private keys, mnemonics, signed payloads, and production data.
- A chosen EVM client, secure-storage provider, biometric or PIN API, WalletConnect, UI framework, localization library, or minimum Android SDK. They remain open decisions.

## Actors and permissions

| Actor | Allowed | Denied |
|---|---|---|
| Wallet holder | Confirm create, restore, reveal, challenge, selection, removal, reset, and unlock; transcribe the twelve words; acknowledge the derived address; read the community list | Use the wallet before the backup gate is passed; reveal words without an unlocked session; skip or acknowledge away the backup; export the words; bypass a lock or a throttle |
| Onboarding flow (C-23) | Own the onboarding state machine, the backup policy, the unlock flow around the C-21 session, and the local community list; carry positions and answers as indices; request C-21 operations | Read, copy, retain, persist, log, render, or transmit the mnemonic or any word; generate positions or evaluate answers itself; define a session, timeout, threshold, or factor; define a screen |
| Wallet core (C-21) | Generate and store the identity; validate the mnemonic; derive the account and address; own the unlock session, the lock, and the errors; deliver the reveal to the protected surface; read chain state; remove a community record | Define an onboarding state or transition; define a screen; authorize a write from an API value |
| Secure storage | Hold the encrypted mnemonic and key material; gate access on device authentication | Expose plaintext outside an authorized operation; synchronize to a server; include key material in platform backup |
| Android app (C-29) | Render the flow state; render and protect the reveal surface; evaluate the backup challenge inside that surface and return only the boolean result; capture consent and device authentication; implement screenshot protection and recents hiding | Hold or read key material outside the authorized surface; carry a word into flow state; change a state or transition; weaken a C-23 policy |
| E2E (C-35) | Drive the flow with fixtures, the public test mnemonic, and a local chain | Treat a fixture, a marker, or a cache as a source of truth; use a funded production mnemonic |

Only the wallet holder confirms an onboarding action. The flow orchestrates C-21 and C-29; it never holds key material and never authorizes a write.

## State and data

| Item | Meaning |
|---|---|
| Onboarding state | The flow's progress through onboarding: `uninitialized`, `creating`, `restoring`, `backup_pending`, or `ready`. It overlays the C-21 lifecycle and does not replace it. |
| Onboarding progress marker | The persisted, non-secret record of the onboarding state, the flow version, the completion flag, and the selected community. It contains no key material, no word, no challenge position or answer, and no signed payload. |
| Backup reveal | The holder-approved, unlocked, single-session presentation of all twelve words of the wallet mnemonic on a protected surface. C-23 owns its policy; C-21 delivers the words; C-29 renders and protects the surface. |
| Backup challenge | The confirmation step of the backup gate: three distinct word positions presented on the protected reveal surface, answered by the holder, and evaluated inside that same surface. C-23 owns the policy; C-29 implements the evaluation on the surface it already protects; only a boolean result reaches the flow. |
| Community list entry | One local row of the community list, built from a C-21 wallet state record and carrying the community identifier, its labels, its chain ID, the selection marker, and a freshness or stale marker. It is UX state, not protocol state. |
| Flow version | The semantic version of the onboarding state machine and its stored marker layout. |
| Restore acknowledgement | The holder's explicit confirmation that the address derived by C-21 matches the expected identity. It is not a signature and creates no key material. |
| Reveal dismissal | The holder's explicit action to leave the reveal surface without completing the challenge. It ends the reveal, discards the open challenge, keeps the flow in `backup_pending`, and is not a flow cancellation. |

The onboarding state and the C-21 lifecycle are distinct and are both read before a transition. A wallet with key material is `locked`, `unlocked`, or `reset` in C-21 terms and `backup_pending` or `ready` in flow terms. A wallet with no key material is `uninitialized` in both. The flow must not infer key existence from its own marker and must not infer onboarding progress from the lifecycle: the C-21 record decides whether the identity exists, and the marker decides how far onboarding had advanced.

The restore address acknowledgement of WALLETFLOW-019 is not a protected action: it exposes only the public derived address, signs nothing, and opens no surface, so it is allowed while locked and creates no session. Every other onboarding action is protected.

The glossary defines wallet, wallet core, wallet flows, secure storage, wallet identity, unlock session, private data, wallet state record, community ID, `CommunityId`, chain ID, cache, source of truth, finality, and provisional. This spec uses those terms and does not redefine them. It adds backup reveal, onboarding state, onboarding progress marker, and community list entry.

```mermaid
stateDiagram-v2
    [*] --> uninitialized
    uninitialized --> creating: create confirmed
    creating --> backup_pending: identity stored
    backup_pending --> ready: challenge passed
    uninitialized --> restoring: restore confirmed
    restoring --> ready: address acknowledged
    creating --> uninitialized: cancel or failure
    restoring --> uninitialized: cancel or failure
    backup_pending --> uninitialized: cancel and reset
    ready --> uninitialized: reset
```

The diagram shows the flow states only. It does not show the C-21 lifecycle, the lock, or the unlock session, which run in parallel and are owned by C-21.

## Requirements

### Onboarding state machine

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| WALLETFLOW-001 | The onboarding flow must expose exactly five states: `uninitialized`, `creating`, `restoring`, `backup_pending`, and `ready`. Any other state, and any transition not listed in this spec, must be denied with `OnboardingStateDenied`. | Each of the five states is reachable by its defined transition; a transition outside the set is denied; no sixth state exists. | Planned unit test `test_walletflow_001_state_set` (WALLETFLOW-001). |
| WALLETFLOW-002 | The onboarding state must overlay the C-21 lifecycle and must not replace, infer, or override it. Before every transition the flow must read the C-21 lifecycle; a create or restore is allowed only when C-21 reports `uninitialized`, and a C-21 denial must be surfaced unchanged. | A create with a stored identity is denied by C-21 and surfaces unchanged; a marker claiming `uninitialized` cannot make an existing identity disappear; no flow operation sets the C-21 lifecycle. | Planned unit and boundary test `test_walletflow_002_lifecycle_overlay` (WALLETFLOW-002). |
| WALLETFLOW-003 | Create must be allowed only from `uninitialized` and only after an explicit holder confirmation of the create action. A create requested in any other state must be denied with `OnboardingStateDenied`, and an unconfirmed create must be denied with `ConsentRequired`. | A confirmed create from `uninitialized` enters `creating`; a create from `backup_pending` or `ready` is denied; a create without confirmation is denied and changes no state. | Planned unit and state-machine test `test_walletflow_003_create_entry` (WALLETFLOW-003). |
| WALLETFLOW-004 | Restore must be allowed only from `uninitialized` and only after an explicit holder confirmation of the restore action. A restore requested in any other state must be denied with `OnboardingStateDenied`, and an unconfirmed restore must be denied with `ConsentRequired`. | A confirmed restore from `uninitialized` enters `restoring`; a restore from `ready` is denied; a restore without confirmation is denied and changes no state. | Planned unit and state-machine test `test_walletflow_004_restore_entry` (WALLETFLOW-004). |
| WALLETFLOW-005 | Before `ready`, the flow must deny every signing request, every community add or join action, and every community selection with `OnboardingIncomplete`. The denial must produce no signature and must change no community state. | A signing request in `creating`, `restoring`, or `backup_pending` is denied with `OnboardingIncomplete` and no signature; a selection in the same states is denied; the same request after `ready` is allowed. | Planned unit and negative test `test_walletflow_005_pre_ready_gate` (WALLETFLOW-005). |
| WALLETFLOW-006 | `ready` must be reachable only by a successful backup challenge from `backup_pending` or by an acknowledged address from `restoring`. No other transition, and no direct assignment, may produce `ready`. | Create without a passed challenge never reaches `ready`; restore without the acknowledgement never reaches `ready`; a forced assignment is denied. | Planned unit and invariant test `test_walletflow_006_ready_only_by_gate` (WALLETFLOW-006). |
| WALLETFLOW-007 | A wallet in `ready` must be usable with an empty community list, including signing a ceremony payload under C-21. Emptiness must not block signing, selection, the add entry, or unlock. | A restored wallet with no communities signs a ceremony payload; an empty list shows the add entry; no step requires a community first. | Planned unit and integration test `test_walletflow_007_empty_ready_usable` (WALLETFLOW-007). |
| WALLETFLOW-008 | Cancellation must be available in `creating`, `restoring`, and `backup_pending` and must require an explicit holder confirmation; an unconfirmed cancel must be denied with `ConsentRequired`. When key material already exists, cancellation must invoke the C-21 reset path and must leave `uninitialized` with no identity, no progress marker, no community list entry, and no pending flow state. | Cancel before identity creation leaves `uninitialized`; cancel after identity creation invokes the C-21 reset and removes the marker and the list; an unconfirmed cancel changes nothing; no partial identity or orphan entry remains. | Planned unit and state-machine test `test_walletflow_008_cancel` (WALLETFLOW-008). |
| WALLETFLOW-009 | A create or restore that fails must leave `uninitialized` with no key record and no partial marker, unless a key record already exists. A failure after the identity exists must keep `backup_pending` locked and must never produce `ready`. | An injected failure before identity creation leaves `uninitialized`; an injected failure after identity creation leaves `backup_pending` and locked; neither case reaches `ready`. | Planned unit and failure test `test_walletflow_009_failure_atomicity` (WALLETFLOW-009). |
| WALLETFLOW-010 | After a restart the flow must resume from the persisted progress marker and the C-21 lifecycle to exactly the state the resume matrix under WALLETFLOW-057 defines. A combination that the matrix does not define is denied by review; the flow must not fabricate progress and must never resume unlocked. | A restart in each matrix cell produces the defined state; every cell has a defined result; no resumed state is unlocked. | Planned unit and restart test `test_walletflow_010_resume` (WALLETFLOW-010). |

### Create

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| WALLETFLOW-011 | Create must request exactly one new identity from C-21: a twelve-word English BIP39 mnemonic with no passphrase. The flow must not generate, validate, derive, pad, or transform the mnemonic, must not offer a passphrase field, and must not accept a private key, a keystore, or a seed of another length. | A create yields the C-21 identity; a passphrase field does not exist; a private key or keystore input is denied; no flow code path produces or alters a word. | Planned unit and boundary test `test_walletflow_011_create_identity` (WALLETFLOW-011). |
| WALLETFLOW-012 | After the identity is stored, create must enter `backup_pending` and must not be treated as complete. The wallet must not become usable until the backup challenge passes. | The state after identity creation is `backup_pending`; a completion claim before the challenge is denied; no signing is allowed. | Planned unit and state-machine test `test_walletflow_012_backup_pending` (WALLETFLOW-012). |
| WALLETFLOW-013 | The flow must not read, copy, retain, persist, log, render, or transmit the mnemonic or any word. The only mnemonic interaction the flow performs is a reveal request to C-21 under WALLETFLOW-028 through WALLETFLOW-037. | A flow-state dump contains no word; no log, cache, or marker contains a word; a reveal request carries no word to the flow. | Planned unit and security test `test_walletflow_013_no_mnemonic_in_flow` (WALLETFLOW-013). |
| WALLETFLOW-014 | Ending the reveal without a pass — a reveal error, a background transition, a session expiry, or a holder dismissal of the reveal — must keep `backup_pending`, must close any still-open reveal session through the C-21 explicit lock, and must never reach `ready`. Surface clearing and the C-21 lock on background or expiry remain WALLETFLOW-033. A wrong challenge answer is the non-terminal case of WALLETFLOW-024, and a dismissal is not a flow cancellation under WALLETFLOW-008. It must remain recoverable by a new reveal and a new challenge on the same identity, without recreating it. | A reveal error, a background transition, a session expiry, and a dismissal each leave `backup_pending` and never `ready`; a still-open session is ended by the C-21 explicit lock; a later reveal and challenge succeed on the same identity; the address is unchanged; a dismissal keeps the flow in `backup_pending` and does not cancel it. | Planned unit and recovery test `test_walletflow_014_backup_failure_recovery` (WALLETFLOW-014). |
| WALLETFLOW-015 | Create, reveal, and challenge must require no network. With every network primitive failing, create must reach `ready` after a passed challenge. | With network calls failing, create and backup complete; no network error changes the state or the gate. | Planned unit and offline test `test_walletflow_015_offline_create` (WALLETFLOW-015). |

### Restore

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| WALLETFLOW-016 | Restore must accept exactly a twelve-word English BIP39 mnemonic entered by the holder and must pass it to C-21 for validation and derivation. The flow must not normalize, reorder, complete, or validate a word itself. | A valid twelve-word input is accepted through C-21; the flow performs no word validation of its own; no derivation exists in the flow. | Planned unit and boundary test `test_walletflow_016_restore_input` (WALLETFLOW-016). |
| WALLETFLOW-017 | A C-21 restore denial, including `InvalidMnemonic` and a secure-storage denial, must be surfaced unchanged and must create no identity and no marker. A denial must keep `restoring` open for a corrected retry or an explicit cancel. | A wrong word count, an unknown word, and a checksum-breaking order surface `InvalidMnemonic`; no identity exists after the denial; a corrected retry succeeds. | Planned unit and negative test `test_walletflow_017_restore_denial` (WALLETFLOW-017). |
| WALLETFLOW-018 | Restore must write the identity atomically: either the mnemonic record and the account record both exist, or neither exists. A partial restore must be denied and must not leave a usable identity. | An injected failure between the two writes leaves no identity and `uninitialized`; a successful restore leaves both records. | Planned unit and failure test `test_walletflow_018_restore_atomic` (WALLETFLOW-018). |
| WALLETFLOW-019 | After the identity exists, restore must present the canonical C-13 address obtained from C-21 and must require an explicit holder acknowledgement before `ready`; a missing acknowledgement must be denied with `ConsentRequired`. The acknowledgement must not create key material, sign anything, or change the address. | The displayed address equals the C-21 canonical address; no `ready` without the acknowledgement; a missing acknowledgement yields `ConsentRequired`; the acknowledgement produces no signature. | Planned unit and integration test `test_walletflow_019_restore_acknowledgement` (WALLETFLOW-019). |
| WALLETFLOW-020 | Restore must leave the community list empty. The flow must not restore, import, discover, or invent a community, and must not auto-add one. | A restored wallet has zero community list entries; no read of C-19 or the chain adds one; the list shows the empty state. | Planned unit and invariant test `test_walletflow_020_restore_empty_list` (WALLETFLOW-020). |
| WALLETFLOW-021 | Restore must accept no source other than the mnemonic. A private key, a keystore file, a seed of another length, a QR payload, a server response, or a copied backup file must be denied, and the flow must expose no import path for them. | Each non-mnemonic source is denied with no identity; no import entry point exists; a QR payload is not treated as a mnemonic. | Planned unit and negative test `test_walletflow_021_restore_source` (WALLETFLOW-021). |

### Backup gate and challenge

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| WALLETFLOW-022 | Creation must be complete only after the backup challenge passes. Until then the flow must remain `backup_pending`, must not claim a session, and must deny `ready`. | The completion flag is set only after the challenge; an unset flag blocks `ready`; the flow reports no session of its own and never claims the wallet is usable. | Planned unit and invariant test `test_walletflow_022_backup_gate` (WALLETFLOW-022). |
| WALLETFLOW-023 | The backup challenge must be evaluated inside the same protected reveal surface that received the words from C-21. It must present exactly three distinct word positions, compare each answer inside that surface, and return only a boolean result to the flow. The flow must not generate the positions, receive an answer, compare a word, or retain a word. | Three distinct positions are presented; a repeated position cannot form a challenge; a flow-state dump contains no answer and no word; only `passed` or `failed` crosses the surface boundary. | Planned unit, instrumentation, and boundary test `test_walletflow_023_challenge_owner` (WALLETFLOW-023). |
| WALLETFLOW-024 | A wrong challenge answer must return the flow to the reveal within `backup_pending`, must not open or extend a session, and must not invoke any unlock path. It must not lock the wallet and must not consume or affect the C-21 failed-attempt counter, because the flow performs no unlock attempt. A challenge left unanswered when the reveal ends is the terminal case of WALLETFLOW-014. | A wrong answer yields `BackupChallengeFailed`; the flow invokes no unlock and no lock; the C-21 attempt counter is unchanged; `ready` is not reached. | Planned unit and security test `test_walletflow_024_challenge_failure` (WALLETFLOW-024). |
| WALLETFLOW-025 | Each challenge must be single-use. A failed challenge must be discarded, and the next attempt must use a new challenge. Challenge positions and answers must not be persisted, logged, or included in the progress marker. | The same challenge cannot be retried; a second attempt carries new positions; the marker and the logs contain no position or answer. | Planned unit and security test `test_walletflow_025_challenge_single_use` (WALLETFLOW-025). |
| WALLETFLOW-026 | A passed challenge must set the completion flag, end the reveal session through the C-21 explicit lock, and enter `ready`, so that the first use requires a fresh device authentication under WALLETFLOW-038. | The challenge success sets the flag and enters `ready`; the C-21 explicit lock ends the session; no signature is possible until a new authentication. | Planned unit and state test `test_walletflow_026_challenge_success` (WALLETFLOW-026). |
| WALLETFLOW-027 | The backup gate must not be skippable. A skip control, a dismiss action, a reminder-only path, an acknowledgement-only path, and a state change that bypasses the challenge are denied. | No skip or dismiss operation exists; an acknowledgement-only path leaves `backup_pending`; no other transition produces `ready`. | Planned unit and negative test `test_walletflow_027_no_backup_skip` (WALLETFLOW-027). |

### Backup reveal

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| WALLETFLOW-028 | A reveal must require an unlocked C-21 session and an explicit holder consent. The flow must check the C-21 lifecycle before requesting the reveal and must deny the request with `WalletLocked` when the wallet is locked; it must not call the C-21 reveal operation while locked, so a locked reveal has exactly one outcome. Without consent it must deny with `ConsentRequired` and must not open a surface. | A locked reveal yields `WalletLocked` and opens nothing, and the flow makes no reveal call; an unconsented reveal yields `ConsentRequired`; an unlocked consented reveal opens the surface; the locked case never yields a second error code. | Planned unit and security test `test_walletflow_028_reveal_preconditions` (WALLETFLOW-028). |
| WALLETFLOW-029 | The flow must obtain the twelve words only through the dedicated C-21 reveal operation, which delivers them directly to the protected C-29 surface. The flow must not read, copy, retain, cache, persist, log, render, or transmit a word, and the words must not enter flow state. | The reveal path calls the C-21 operation only; no word appears in a flow object, log, marker, or crash report; the surface receives the words without a flow copy. | Planned unit, security, and review test `test_walletflow_029_reveal_boundary` (WALLETFLOW-029). |
| WALLETFLOW-030 | A reveal must present all twelve words in their declared order, at the same time, without truncation, reordering, masking, or a one-word-at-a-time default. A partial reveal is denied. | The surface shows twelve ordered words simultaneously; a partial or reordered presentation is rejected by the flow policy; eleven words is not a reveal. | Planned unit and policy test `test_walletflow_030_reveal_sequence` (WALLETFLOW-030). |
| WALLETFLOW-031 | A reveal must deny every export and observation channel: screenshot, screen recording, clipboard, share sheet, file export, image capture, notification, autofill, keyboard suggestion or learning, log, crash report, analytics, telemetry, and network request. A request on any channel must be denied with `BackupExportDenied` or left unimplemented, and must never carry a word. | Each listed channel is denied or absent; a planted word never appears in a log, crash, analytics event, request, clipboard, or file; the denial carries no word. | Planned unit, security, and review test `test_walletflow_031_denied_channels` (WALLETFLOW-031). |
| WALLETFLOW-032 | The reveal surface must be excluded from the recent-apps snapshot and from the system overview. C-23 requires the exclusion; C-29 implements it. | The surface is absent from the recents snapshot; a captured overview shows no word; the policy is stated once and implemented by C-29. | Planned unit, instrumentation, and review test `test_walletflow_032_recents_hidden` (WALLETFLOW-032). |
| WALLETFLOW-033 | Moving to the background or reaching the C-21 session expiry must clear the reveal surface and must leave the wallet locked under C-21. Resuming must require a fresh device authentication and must restart the reveal from the first word, discarding any open challenge. | A background transition clears the surface and locks the wallet; a resumed reveal requires authentication and starts at word one; no prior challenge survives. | Planned unit and lifecycle test `test_walletflow_033_reveal_interrupted` (WALLETFLOW-033). |
| WALLETFLOW-034 | A later re-reveal must require a fresh device authentication and the same protections as the first reveal. The flow must not cache words, keep a surface open, or reuse an earlier authentication. | A re-reveal after expiry requires new authentication; the same protections apply; no cached word or retained surface exists. | Planned unit and security test `test_walletflow_034_rereveal` (WALLETFLOW-034). |
| WALLETFLOW-035 | A reveal must be reachable only from `backup_pending` during create and from `ready` during a re-reveal. A reveal from any other state, from another flow, or from a deep link must be denied with `OnboardingStateDenied`. | Both allowed states reveal; `uninitialized`, `creating`, and `restoring` deny; a deep link outside the flow denies; no other flow opens a reveal. | Planned unit and negative test `test_walletflow_035_reveal_reachability` (WALLETFLOW-035). |
| WALLETFLOW-036 | The flow must expose no plaintext file, image, QR, clipboard, notification, email, cloud, or server transfer of the words. Such a request must be denied with `BackupExportDenied` and must produce no artifact. | No export operation exists; each attempted transfer is denied; no file or network artifact contains a word. | Planned unit, security, and review test `test_walletflow_036_no_export` (WALLETFLOW-036). |
| WALLETFLOW-037 | Reveal and challenge must require no network. With every network primitive failing, an unlocked reveal and a passed challenge must succeed. | Offline reveal and challenge succeed; a network error changes neither the gate nor the surface policy. | Planned unit and offline test `test_walletflow_037_offline_reveal` (WALLETFLOW-037). |

### Unlock flow

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| WALLETFLOW-038 | The first use after create or restore must require a fresh device authentication through C-21. A session used for the reveal, the challenge, or the address acknowledgement must not be reused, and `ready` must never imply an unlocked wallet. | A wallet in `ready` denies a protected action until authentication; a pre-backup session is not reused; the same action succeeds after authentication. | Planned unit and state test `test_walletflow_038_first_unlock` (WALLETFLOW-038). |
| WALLETFLOW-039 | When C-21 reports the wallet locked after returning to the foreground, after a timeout, or after any lock trigger, the flow must require device authentication before a protected action and must not submit a signing request while locked. | A locked foreground return routes to unlock; a signing request while locked is denied with the C-21 denial; after authentication the request proceeds. | Planned unit and lifecycle test `test_walletflow_039_reunlock` (WALLETFLOW-039). |
| WALLETFLOW-040 | The flow must map each C-21 denial to exactly one recovery action and must surface the C-21 error unchanged: `SigningDeniedLocked`, which C-21 raises for a signing request, routes to unlock; `UnlockThrottled` shows the throttled state and offers no retry bypass; `SecureStorageUnavailable` offers only reset and restore. A flow-owned protected action that is not a signing request is denied with the flow error `WalletLocked` and not with a C-21 error. | Each of the three C-21 denials selects its own recovery and keeps its C-21 name; a non-signing action while locked yields `WalletLocked`; no error is renamed; a storage failure offers no plaintext fallback. | Planned unit and recovery test `test_walletflow_040_unlock_recovery` (WALLETFLOW-040). |
| WALLETFLOW-041 | The flow must not define, override, extend, or duplicate the unlock factors, the session, the timeout, the failed-attempt threshold, the lock triggers, or key release. It must not unlock on its own, cache a session, or press the platform prompt itself. | No session value or threshold exists in the flow; the flow never unlocks without C-21; a changed C-21 timeout changes no flow constant. | Planned review and boundary test `test_walletflow_041_no_session_policy` (WALLETFLOW-041). |
| WALLETFLOW-042 | While C-21 reports the wallet locked, the flow must deny each protected action it owns — onboarding actions, the reveal, community selection, refresh, and removal — with `WalletLocked` and must route to unlock. A signing request must be passed to C-21 and its `SigningDeniedLocked` surfaced unchanged. For a flow-owned action, `WalletLocked` must take precedence over `OnboardingIncomplete` and over any community-list denial. | Each flow-owned protected action while locked yields `WalletLocked` and routes to unlock; a signing request yields the C-21 denial; a locked wallet in `backup_pending` reports `WalletLocked`, not `OnboardingIncomplete`; the two denials are never merged. | Planned unit and precedence test `test_walletflow_042_locked_precedence` (WALLETFLOW-042). |
| WALLETFLOW-043 | The holder must be able to reset the wallet only from a C-21 `locked` or `unlocked` state and only after an explicit confirmation that states the identity is destroyed; an unconfirmed reset must be denied with `ConsentRequired`. The flow must invoke the C-21 reset and must then clear the onboarding state, the progress marker, the community list, the selection, and its own pending state. | A confirmed reset from `locked` and from `unlocked` returns `uninitialized`; an unconfirmed reset is denied and changes nothing; a reset from `uninitialized` is denied; the marker, the list, and the selection are gone; C-21 key material is destroyed. | Planned unit and state-machine test `test_walletflow_043_reset` (WALLETFLOW-043). |
| WALLETFLOW-044 | After a reset, a storage loss, or a lost device, restore from the twelve-word mnemonic must be the only recovery path the flow offers. The flow must not offer re-derivation, a cached key, a server recovery, or a second key. | After each loss the only offered path is restore; no cached identity reappears; a reset wallet cannot sign until restored. | Planned unit and recovery test `test_walletflow_044_restore_only_recovery` (WALLETFLOW-044). |
| WALLETFLOW-045 | First unlock, re-unlock, reset entry, and restore must require no network. A network failure must not unlock the wallet, bypass authentication, block a correct unlock, or expose key material. | With every network primitive failing, unlock, reset entry, and restore validation succeed; no network failure changes an authorization outcome. | Planned unit and offline test `test_walletflow_045_offline_unlock` (WALLETFLOW-045). |

### Community list

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| WALLETFLOW-046 | The community list must contain only the communities the wallet added explicitly, read from the C-21 wallet state records keyed by `(chainId, communityId)`. The flow must not discover communities globally, auto-add a community, or build the list from a server, an API, or a chain scan. | Only explicitly added communities appear; no discovery or auto-add path exists; a C-19 or server outage does not change the list; a chain scan adds nothing. | Planned unit and boundary test `test_walletflow_046_list_source` (WALLETFLOW-046). |
| WALLETFLOW-047 | After create and after restore the list must be empty, and the empty state must be a valid usable state, not an error. The empty state must show the add or join entry defined in WALLETFLOW-054. | Create and restore both yield zero entries; the empty state renders without an error; the add entry is present; signing from the empty state is allowed. | Planned unit and UI-state test `test_walletflow_047_empty_state` (WALLETFLOW-047). |
| WALLETFLOW-048 | Each entry must show the canonical C-13 community identifier, the community label, the chain ID, the selection marker, and a freshness or stale marker with the block reference of the read that produced it. An entry must not show a balance, a membership, a proposal, a rust value, a tally, a preview, or any computed protocol value. | Every listed field is present and canonical; an entry with a computed balance, membership, rust, or tally field fails; a value without its block reference is denied. | Planned unit and boundary test `test_walletflow_048_entry_fields` (WALLETFLOW-048). |
| WALLETFLOW-049 | Selection must be local UX state that changes no identity, address, key, signature, or derivation, and must require no re-derivation. Selecting an entry while locked must be denied under WALLETFLOW-042. | Switching between entries changes no address and no signature; the selection is absent from signed bytes; a locked selection is denied. | Planned unit and integration test `test_walletflow_049_selection` (WALLETFLOW-049). |
| WALLETFLOW-050 | A refresh must read chain state only through C-21, must let the chain win, and must not create, add, or discover an entry. The flow must not resolve a community by label, name, symbol, or an API value. | A refresh updates freshness and the block reference; a chain value conflicts and wins; a refresh adds no entry; a name or symbol resolution is denied. | Planned unit and Anvil integration test `test_walletflow_050_refresh` (WALLETFLOW-050). |
| WALLETFLOW-051 | Offline, the list must serve entries marked stale with their last block reference or mark them unavailable. The flow must not fabricate an entry, a freshness value, a finality label, a balance, or a membership. | Offline entries carry the stale marker and the last block reference; no entry is invented; no finality or membership is claimed offline. | Planned unit and offline test `test_walletflow_051_offline_list` (WALLETFLOW-051). |
| WALLETFLOW-052 | Removal must be explicit, must require holder confirmation, and must delegate the record deletion to C-21. While the community has an in-flight pending submission that has not reached a terminal outcome and has not been abandoned, the flow must deny the removal with `CommunityRemovalDenied` and must not call the C-21 removal. An unconfirmed removal must be denied with `ConsentRequired`. | A confirmed removal with no in-flight submission deletes the entry through C-21; an in-flight submission yields `CommunityRemovalDenied` and leaves the entry; an unconfirmed removal changes nothing; a removal after a terminal outcome succeeds. | Planned unit and integration test `test_walletflow_052_removal` (WALLETFLOW-052). |
| WALLETFLOW-053 | Removing a community must not change the mnemonic, the account, the address, another community, or the onboarding state, and must not reset the wallet. | The address is unchanged after a removal; other entries remain; the onboarding state stays `ready`; no reset occurs. | Planned unit and invariant test `test_walletflow_053_removal_scope` (WALLETFLOW-053). |
| WALLETFLOW-054 | The flow must expose exactly one entry point to add or join a community and must route it to the owning flow. It must not define, perform, preview, or partially execute a ceremony, an invitation, a join, a payment, a governance action, a membership change, or a sponsorship. | The entry point resolves to the owning flow; no ceremony, invitation, payment, governance, membership, or sponsorship step is implemented here; no partial state is produced. | Planned boundary test `test_walletflow_054_add_entry` (WALLETFLOW-054). |
| WALLETFLOW-055 | The list must not offer an exchange, swap, bridge, or conversion between communities. Such a request must be denied and must produce no state change. | No exchange or swap operation exists; a cross-community conversion request is denied; no entry or balance changes. | Planned unit and boundary test `test_walletflow_055_no_cross_community` (WALLETFLOW-055). |

### Progress marker, versioning, and errors

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| WALLETFLOW-056 | The persisted progress marker must contain only the onboarding state, the flow version, the completion flag, and the selected community, where the selected community is either absent or the canonical pair `(chainId, communityId)`. It must contain no key material, no mnemonic word, no challenge position or answer, no signed payload, and no secret. On resume a selected community that does not match an existing C-21 record must be cleared and must not be recreated. | The marker schema has only the four fields; the selection is a canonical pair or absent; a secret scan finds no key material or word; a stored selection with no matching record is cleared; a challenge cannot be reconstructed from the marker. | Planned unit and security test `test_walletflow_056_marker_content` (WALLETFLOW-056). |
| WALLETFLOW-057 | Resume must produce exactly the result defined by the resume matrix below for the persisted marker and the C-21 lifecycle. A state resumed with an identity must be locked; no cell may produce `ready` with an unlocked wallet or an invented completion. | Every cell is exercised and yields its defined state or error; `ready` is never resumed unlocked; `OnboardingProgressInvalid` cells offer only reset or restore. | Planned unit and restart test `test_walletflow_057_resume_matrix` (WALLETFLOW-057). |
| WALLETFLOW-058 | The flow must carry a semantic version. A breaking change to a state, a transition, the gate, the marker layout, or the reveal policy must require a major version and a spec update to this document. | The version is stored in the marker; a breaking change without a major version and a spec update fails review; a compatible change keeps the major version. | Planned review and compatibility test `test_walletflow_058_flow_version` (WALLETFLOW-058). |
| WALLETFLOW-059 | A stored flow version newer than the running flow must deny onboarding actions with `FlowVersionUnsupported` and must not overwrite, reinterpret, or downgrade the marker. Key-record and state-schema migrations remain owned by C-21. | A newer marker denies onboarding and is left unchanged; an older supported marker is used as is; the flow performs no key-record migration. | Planned unit and compatibility test `test_walletflow_059_version_fail_closed` (WALLETFLOW-059). |
| WALLETFLOW-060 | Every flow failure must map to a typed flow error with a recovery action, and silent failure is denied. A C-21 or C-13 error must be surfaced unchanged and must not be renamed or wrapped in a flow category. | Each flow failure has its own category and recovery; a C-21 denial appears unchanged; a swallowed failure fails the test; no error text contains a secret. | Planned unit and error-surface test `test_walletflow_060_typed_errors` (WALLETFLOW-060). |

#### Resume matrix (WALLETFLOW-010, WALLETFLOW-057)

A usable identity means that C-21 holds a mnemonic record and reports `locked` or `unlocked`. `uninitialized` and `reset` both mean that no usable identity exists. Every cell is normative; a combination outside the table is a spec gap and is denied by review.

| Progress marker | No usable identity (C-21 `uninitialized` or `reset`) | Usable identity (C-21 `locked` or `unlocked`) |
|---|---|---|
| Absent | `uninitialized` | `backup_pending`, locked, re-backup required; the flow must not claim a completed backup |
| `uninitialized` | `uninitialized` | `OnboardingProgressInvalid`; recovery is reset or restore |
| `creating` | `uninitialized` | `backup_pending`, locked; the identity was stored before the marker advanced |
| `restoring` | `uninitialized` | `restoring`, locked, address acknowledgement pending; the acknowledgement needs no unlock per WALLETFLOW-019 |
| `backup_pending` | `OnboardingProgressInvalid`; recovery is create or restore after the marker is cleared | `backup_pending`, locked |
| `ready` | `OnboardingProgressInvalid`; recovery is create or restore | `ready`, locked |
| Unreadable or corrupt | `uninitialized` | `OnboardingProgressInvalid`; recovery is reset or restore |
| Flow version newer than the running flow | `FlowVersionUnsupported`; no onboarding action | `FlowVersionUnsupported`; no onboarding action; the marker is not overwritten |

No cell produces an unlocked wallet. A `ready` resume is locked and requires the first authentication of WALLETFLOW-038.

### Boundaries

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| WALLETFLOW-061 | C-21 must own the mnemonic, the derivation, the address, secure storage, the unlock session, the lock triggers, the timeout, the failed-attempt threshold, key release, signing, the chain client, the multi-community state records, and the migrations. This spec must consume those rules and must not redefine, relax, or restate them. | A review finds no redefined C-21 rule; the flow holds no key material; a C-21 change needs no change to a C-23 requirement except this spec's cited behavior. | Planned review and boundary test `test_walletflow_061_c21_boundary` (WALLETFLOW-061). |
| WALLETFLOW-062 | C-13 must own the canonical address form, `Result`, the typed errors, and the generated bindings. The flow must consume them and must not hand-write a binding, define an alternate address form, or format a value for display. | Addresses are canonical C-13 values; no hand-written binding exists; no formatted numeric string is produced by the flow. | Planned review and boundary test `test_walletflow_062_c13_boundary` (WALLETFLOW-062). |
| WALLETFLOW-063 | C-19 must own the indexed public reads, the routes, the pagination, the freshness envelope, and the public errors. This spec must not depend on C-19, must not define a route or an envelope, and must not source a community list entry from an API value. | No C-19 type, route, or envelope appears here; the community list works with the API unavailable; a conflicting API value changes no list entry. | Planned review and boundary test `test_walletflow_063_c19_boundary` (WALLETFLOW-063). |
| WALLETFLOW-064 | C-24, C-25, C-26, C-27, and C-28 must own the ceremony, payments, governance, membership and invitations, and sponsorship. This spec must expose only the empty community state and the add or join entry point and must not define those flows. | A review finds no ceremony, payment, governance, membership, invitation, or sponsorship rule here; the only cross-reference is the entry point. | Planned review and boundary test `test_walletflow_064_flow_owner_boundary` (WALLETFLOW-064). |
| WALLETFLOW-065 | C-29 must own screens, navigation, layout, permissions, accessibility, screenshot protection, and release. This spec must state the flow state and the reveal policy and must not define a screen, a widget, a permission, or an accessibility rule. | The spec contains no screen, widget, permission, or accessibility requirement; the reveal policy is stated once and implemented by C-29. | Planned review and boundary test `test_walletflow_065_android_boundary` (WALLETFLOW-065). |
| WALLETFLOW-066 | C-34 and C-35 must own the CI gates and the cross-stack scenarios. This spec must not define a workflow, a gate, a fixture layout, or an E2E scenario; it may cite the test names in this document. | No CI configuration or E2E scenario is defined here; the test map is a requirement and not a pipeline. | Planned review and boundary test `test_walletflow_066_infra_boundary` (WALLETFLOW-066). |
| WALLETFLOW-067 | This spec must not define a protocol event, a protocol error, a signed payload type, a QR payload type, an on-chain target, or a selector, and must not compute rust, supply, a tally, a preview, or a result. | A review finds no event, protocol error, payload type, target, selector, or protocol math; every value comes from C-21 or C-13. | Planned review and boundary test `test_walletflow_067_protocol_boundary` (WALLETFLOW-067). |
| WALLETFLOW-068 | The flow must not emit telemetry or analytics containing the mnemonic, a word, a challenge answer, a key, an address, an alias, a community label, a payload, or a signature. A crash report and a log must exclude the same fields, and the flow must not depend on a telemetry sink that can receive them. | No emitted event carries a listed field; a planted word or address is absent from logs and crashes; no telemetry dependency exists. | Planned unit and review test `test_walletflow_068_no_telemetry` (WALLETFLOW-068). |

## Errors and events

### Errors

These are flow errors. They are distinct from a C-21 wallet error, a C-13 failure, a C-10 denial, and a protocol error. When C-21 or C-13 denies an operation, its error is surfaced unchanged; the flow does not rename it and does not wrap it.

| Error | Raised when | State after denial |
|---|---|---|
| `OnboardingStateDenied` | A transition, a create, a restore, a reveal, or a state change is requested outside its allowed state, or an undefined transition is requested. | No transition; the state is unchanged; no key material is touched. |
| `OnboardingIncomplete` | A protected action is requested before `ready`. | No signature and no community change; the state is unchanged. |
| `ConsentRequired` | A create, a restore, a reveal, a removal, or a reset is requested without the holder's explicit confirmation. | The action does not start; no state change; no surface opens. |
| `WalletLocked` | A protected action owned by the flow is requested while C-21 reports the wallet locked. | The action is denied and routed to unlock; no state change; a signing request is not covered by this error and surfaces the C-21 denial instead. |
| `CommunityRemovalDenied` | A community removal is requested while that community has an in-flight pending submission that is neither terminal nor abandoned. | The entry remains; the C-21 removal is not called; no other record changes. |
| `BackupChallengeFailed` | A challenge answer does not match the positions presented on the protected surface. | The challenge is discarded; the flow stays in `backup_pending`; no session is opened or ended; `ready` is not reached. |
| `BackupExportDenied` | A screenshot, clipboard, share, file, image, notification, network, or other export of the words is requested. | The export does not occur; no artifact is produced; no word leaves the surface. |
| `OnboardingProgressInvalid` | The persisted marker is missing, corrupt, or inconsistent with the C-21 lifecycle, as defined by the resume matrix. | Onboarding actions are denied; the matrix defines whether reset, create, or restore is the recovery; no progress is fabricated. |
| `FlowVersionUnsupported` | The stored flow version is newer than the running flow. | Onboarding actions are denied; the marker is not overwritten, reinterpreted, or downgraded. |

The C-21 errors that this flow routes but does not define are `InvalidMnemonic`, `SecureStorageUnavailable`, `UnlockThrottled`, and `SigningDeniedLocked`. They keep their C-21 meaning and fields. `PassphraseDenied` cannot arise here because the flow exposes no passphrase path. A C-13 failure and a C-10 denial likewise keep their owner name and fields.

### Events

The flow emits no on-chain event and defines no new event. A create, a restore, a reveal, a challenge, a selection, a refresh, a removal, a reset, and a resume emit nothing on chain. The on-chain effect and its events belong to the consuming or target contract.

## Invariants

1. **One identity.** Create and restore produce exactly one mnemonic-derived identity, and no onboarding action, selection, or removal changes the address. See WALLETFLOW-011, WALLETFLOW-016, WALLETFLOW-021, and WALLETFLOW-053.
2. **No key access in the flow.** The flow never reads, copies, retains, persists, logs, or transmits the mnemonic or a word; the reveal is delivered by C-21 to a C-29 surface. See WALLETFLOW-013, WALLETFLOW-029, WALLETFLOW-031, and WALLETFLOW-036.
3. **No plaintext and no automatic backup.** There is no plaintext key file, no cloud backup, no server sync, and no export of the words. See WALLETFLOW-013, WALLETFLOW-036, and WALLETFLOW-056.
4. **No partial wallet.** A failed or cancelled create or restore leaves no usable identity and no orphan marker. See WALLETFLOW-008, WALLETFLOW-009, WALLETFLOW-014, and WALLETFLOW-018.
5. **No use before the gate.** No signing and no community action before `ready`, and no `ready` without a passed challenge or an acknowledged restore. See WALLETFLOW-005, WALLETFLOW-006, WALLETFLOW-022, and WALLETFLOW-027.
6. **Locked by default.** A resumed wallet is never unlocked, and `ready` never implies a session. See WALLETFLOW-026, WALLETFLOW-038, and WALLETFLOW-057.
7. **Chain is truth.** The community list is local UX state, a refresh reads the chain through C-21, and an offline value is stale-marked or unavailable. See WALLETFLOW-046, WALLETFLOW-050, and WALLETFLOW-051.
8. **Empty is usable.** A wallet with an empty community list can unlock, sign a ceremony payload, and reach the add entry. See WALLETFLOW-007, WALLETFLOW-020, and WALLETFLOW-047.
9. **Owner errors are unchanged.** A C-21 or C-13 denial keeps its owner category and fields. See WALLETFLOW-002, WALLETFLOW-017, WALLETFLOW-040, and WALLETFLOW-060.
10. **Offline secrets.** Create, restore, reveal, challenge, and unlock require no network, and a network failure never bypasses authentication or the gate. See WALLETFLOW-015, WALLETFLOW-037, and WALLETFLOW-045.
11. **Deterministic and versioned.** Resume is a function of the marker and the lifecycle, and a breaking change requires a major version and a spec update. See WALLETFLOW-010, WALLETFLOW-057, WALLETFLOW-058, and WALLETFLOW-059.
12. **No protocol rule and no UI.** The flow owns no protocol math, event, payload, screen, permission, or implementation choice. See WALLETFLOW-061 through WALLETFLOW-067.

## Deterministic examples

The examples use public, test-only fixtures. `M1` is the published Anvil/Hardhat default test mnemonic, which is never funded on a production network and is never a real secret. It is supplied by the test suite and is not printed here. `M2` is the published BIP39 test vector used by C-21. `A1` is the address C-21 fixes for `M1`, `0xf39fd6e51aad88f6f4ce6ab8827279cfffb92266`, in canonical lowercase form.

| # | Input | Expected result |
|---|---|---|
| 1 | Fresh install, C-21 reports `uninitialized`, holder confirms create. | Flow enters `creating`, then `backup_pending`; a signing request is denied with `OnboardingIncomplete`; the wallet is locked. |
| 2 | Create in `backup_pending`, unlocked reveal of `M1`, twelve words shown in order, challenge positions 3, 7, and 11 answered correctly on the protected surface, flow receives `passed`. | Completion flag set; flow enters `ready`; the C-21 explicit lock ends the reveal session; the community list is empty; the address is `A1`. |
| 3 | Same create, challenge answer at position 7 is the word at position 8. | `BackupChallengeFailed`; the challenge is discarded; the flow stays in `backup_pending`; no session is opened or ended; a new challenge uses new positions; `ready` is not reached. |
| 4 | Reveal in `backup_pending`, the app moves to the background after word 5. | The surface is cleared and the wallet is locked under C-21; on return, authentication is required and the reveal restarts at word 1; no open challenge survives. |
| 5 | Restart while in `backup_pending` with a stored identity. | Resume to `backup_pending`, locked; the reveal must be opened again and the challenge re-run. |
| 6 | Restart while in `creating` with no stored identity. | Resume to `uninitialized`; create or restore is required. |
| 7 | Restore `M1` as twelve English words, C-21 validates and derives, holder acknowledges `A1`. | Flow enters `ready`; the community list is empty; the wallet is locked; the add entry is shown. |
| 8 | Restore with eleven words, then with an unknown word, then with two words swapped so the checksum fails. | Each attempt surfaces the C-21 `InvalidMnemonic` unchanged; no identity exists; the flow stays in `restoring`. |
| 9 | Restore from a private key, a keystore file, or a QR payload. | Denied; no identity; no import path exists. |
| 10 | Create in `backup_pending`, holder confirms cancel. | The C-21 reset destroys the key record; the flow returns to `uninitialized`; the marker and the community list are empty. |
| 11 | `ready` wallet, locked; holder opens the app and authenticates. | Unlock prompt; after authentication a protected action proceeds; before authentication a flow-owned action is denied with `WalletLocked` and a signing request with the C-21 `SigningDeniedLocked`. |
| 12 | `ready` wallet; three failed authentications reach the C-21 threshold. | `UnlockThrottled` surfaced unchanged; no bypass and no retry through the flow; a later correct authentication unlocks. |
| 13 | `ready` wallet; secure storage is corrupted. | `SecureStorageUnavailable` surfaced unchanged; the flow offers only reset and restore; no plaintext fallback and no signing. |
| 14 | Restored wallet with an empty list, offline, holder unlocks and signs a ceremony payload for a known deployment. | Signing succeeds offline; the list stays empty; no network is required. |
| 15 | Community list with entries `(31337, A)` and `(31337, B)`, device offline. | Two entries with their last block reference, marked stale; no balance, membership, or finality is invented; no entry is added. |
| 16 | Community `A` has an in-flight submission; holder confirms removal of `A`. | The C-21 denial is surfaced unchanged; `A` remains; `B` and the address `A1` are unchanged. |
| 17 | Same removal after the submission reaches a terminal outcome. | `A` is removed; only `A`'s records are deleted; `B`, the identity, `A1`, and the onboarding state remain. |
| 18 | `ready` wallet, holder confirms reset from `unlocked`. | C-21 destroys the identity; the flow returns to `uninitialized`; the marker, the list, and the selection are cleared; the address `A1` is gone until a restore. |
| 19 | Marker carries flow version `2.0.0`; the running flow is `1.0.0`. | `FlowVersionUnsupported`; onboarding actions are denied; the marker is not overwritten. |
| 20 | `ready` wallet; holder requests a share of the reveal surface to a chat application. | `BackupExportDenied`; no artifact is produced; no word leaves the surface. |

## Open decisions

None blocking for this spec. The EVM/KMP client, the secure-storage provider and abstraction, the biometric or PIN API, the WalletConnect or QR handoff channel, the UI framework, the localization library, the QR scanner, the target chain, the RPC provider, and the minimum Android SDK remain open implementation decisions tracked in the root and wallet `AGENTS.md` files and in [`docs/architecture/decisions.md`](../../architecture/decisions.md). They do not change the behavior in this spec, and this spec selects none of them.

## Test map

| Test | Requirements | Kind |
|---|---|---|
| `test_walletflow_001_state_set` | WALLETFLOW-001 | Unit, state machine, no live network |
| `test_walletflow_002_lifecycle_overlay` | WALLETFLOW-002 | Unit and boundary |
| `test_walletflow_003_create_entry` | WALLETFLOW-003 | Unit and state machine |
| `test_walletflow_004_restore_entry` | WALLETFLOW-004 | Unit and state machine |
| `test_walletflow_005_pre_ready_gate` | WALLETFLOW-005 | Unit and negative |
| `test_walletflow_006_ready_only_by_gate` | WALLETFLOW-006 | Unit and invariant |
| `test_walletflow_007_empty_ready_usable` | WALLETFLOW-007 | Unit and integration |
| `test_walletflow_008_cancel` | WALLETFLOW-008 | Unit and state machine |
| `test_walletflow_009_failure_atomicity` | WALLETFLOW-009 | Unit and failure |
| `test_walletflow_010_resume` | WALLETFLOW-010 | Unit and restart |
| `test_walletflow_011_create_identity` | WALLETFLOW-011 | Unit and boundary |
| `test_walletflow_012_backup_pending` | WALLETFLOW-012 | Unit and state machine |
| `test_walletflow_013_no_mnemonic_in_flow` | WALLETFLOW-013 | Unit and security |
| `test_walletflow_014_backup_failure_recovery` | WALLETFLOW-014 | Unit and recovery |
| `test_walletflow_015_offline_create` | WALLETFLOW-015 | Unit and offline |
| `test_walletflow_016_restore_input` | WALLETFLOW-016 | Unit and boundary |
| `test_walletflow_017_restore_denial` | WALLETFLOW-017 | Unit and negative, BIP39 vectors via C-21 |
| `test_walletflow_018_restore_atomic` | WALLETFLOW-018 | Unit and failure |
| `test_walletflow_019_restore_acknowledgement` | WALLETFLOW-019 | Unit and integration |
| `test_walletflow_020_restore_empty_list` | WALLETFLOW-020 | Unit and invariant |
| `test_walletflow_021_restore_source` | WALLETFLOW-021 | Unit and negative |
| `test_walletflow_022_backup_gate` | WALLETFLOW-022 | Unit and invariant |
| `test_walletflow_023_challenge_owner` | WALLETFLOW-023 | Unit, instrumentation, boundary |
| `test_walletflow_024_challenge_failure` | WALLETFLOW-024 | Unit and security |
| `test_walletflow_025_challenge_single_use` | WALLETFLOW-025 | Unit and security |
| `test_walletflow_026_challenge_success` | WALLETFLOW-026 | Unit and state |
| `test_walletflow_027_no_backup_skip` | WALLETFLOW-027 | Unit and negative |
| `test_walletflow_028_reveal_preconditions` | WALLETFLOW-028 | Unit and security |
| `test_walletflow_029_reveal_boundary` | WALLETFLOW-029 | Unit, security, review |
| `test_walletflow_030_reveal_sequence` | WALLETFLOW-030 | Unit and policy |
| `test_walletflow_031_denied_channels` | WALLETFLOW-031 | Unit, security, review |
| `test_walletflow_032_recents_hidden` | WALLETFLOW-032 | Unit, instrumentation, review |
| `test_walletflow_033_reveal_interrupted` | WALLETFLOW-033 | Unit and lifecycle |
| `test_walletflow_034_rereveal` | WALLETFLOW-034 | Unit and security |
| `test_walletflow_035_reveal_reachability` | WALLETFLOW-035 | Unit and negative |
| `test_walletflow_036_no_export` | WALLETFLOW-036 | Unit, security, review |
| `test_walletflow_037_offline_reveal` | WALLETFLOW-037 | Unit and offline |
| `test_walletflow_038_first_unlock` | WALLETFLOW-038 | Unit and state |
| `test_walletflow_039_reunlock` | WALLETFLOW-039 | Unit and lifecycle |
| `test_walletflow_040_unlock_recovery` | WALLETFLOW-040 | Unit and recovery |
| `test_walletflow_041_no_session_policy` | WALLETFLOW-041 | Review and boundary |
| `test_walletflow_042_locked_precedence` | WALLETFLOW-042 | Unit and precedence |
| `test_walletflow_043_reset` | WALLETFLOW-043 | Unit and state machine |
| `test_walletflow_044_restore_only_recovery` | WALLETFLOW-044 | Unit and recovery |
| `test_walletflow_045_offline_unlock` | WALLETFLOW-045 | Unit and offline |
| `test_walletflow_046_list_source` | WALLETFLOW-046 | Unit and boundary |
| `test_walletflow_047_empty_state` | WALLETFLOW-047 | Unit and UI state |
| `test_walletflow_048_entry_fields` | WALLETFLOW-048 | Unit and boundary |
| `test_walletflow_049_selection` | WALLETFLOW-049 | Unit and integration |
| `test_walletflow_050_refresh` | WALLETFLOW-050 | Unit and Anvil integration |
| `test_walletflow_051_offline_list` | WALLETFLOW-051 | Unit and offline |
| `test_walletflow_052_removal` | WALLETFLOW-052 | Unit and integration |
| `test_walletflow_053_removal_scope` | WALLETFLOW-053 | Unit and invariant |
| `test_walletflow_054_add_entry` | WALLETFLOW-054 | Boundary |
| `test_walletflow_055_no_cross_community` | WALLETFLOW-055 | Unit and boundary |
| `test_walletflow_056_marker_content` | WALLETFLOW-056 | Unit and security |
| `test_walletflow_057_resume_matrix` | WALLETFLOW-057 | Unit and restart |
| `test_walletflow_058_flow_version` | WALLETFLOW-058 | Review and compatibility |
| `test_walletflow_059_version_fail_closed` | WALLETFLOW-059 | Unit and compatibility |
| `test_walletflow_060_typed_errors` | WALLETFLOW-060 | Unit and error surface |
| `test_walletflow_061_c21_boundary` | WALLETFLOW-061 | Review and boundary |
| `test_walletflow_062_c13_boundary` | WALLETFLOW-062 | Review and boundary |
| `test_walletflow_063_c19_boundary` | WALLETFLOW-063 | Review and boundary |
| `test_walletflow_064_flow_owner_boundary` | WALLETFLOW-064 | Review and boundary |
| `test_walletflow_065_android_boundary` | WALLETFLOW-065 | Review and boundary |
| `test_walletflow_066_infra_boundary` | WALLETFLOW-066 | Review and boundary |
| `test_walletflow_067_protocol_boundary` | WALLETFLOW-067 | Review and boundary |
| `test_walletflow_068_no_telemetry` | WALLETFLOW-068 | Unit and review |

All unit tests make no live network call and use fakes for secure storage, device authentication, the clock, and the chain client. Anvil integration tests cover the refresh and selection behavior of the community list against a local chain. Every test name carries its requirement ID.

## References

- [C-21 wallet core keys and signing](../C-21-wallet-core-keys-and-signing/spec.md)
- [C-13 SDK core bindings](../C-13-sdk-core-bindings/spec.md)
- [C-19 public reads](../C-19-api-public-reads/spec.md)
- [C-24–C-28 wallet flows](../capability-map.md)
- [C-29 Android experience](../capability-map.md)
- [C-34 CI gates and C-35 cross-stack scenarios](../capability-map.md)
- [Capability map](../capability-map.md)
- [Spec conventions](../README.md)
- [Glossary](../../glossary.md)
- [Clarification log](../../clarification-log.md)
- [`wallet/flows/constitution.md`](../../../wallet/flows/constitution.md)
- [Wallet instructions](../../../wallet/AGENTS.md)
- [Root `AGENTS.md`](../../../AGENTS.md)
- [Security and trust boundaries](../../architecture/security.md)
- [Client architecture](../../architecture/clients.md)
