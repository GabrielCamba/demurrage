# Android app experience

**Status:** accepted
**Area:** `ANDROID`
**Requirement IDs:** ANDROID-001–ANDROID-093
**Last updated:** 2026-12-09

## Context

The Android app is a thin Jetpack Compose UI. It renders the state that `wallet/flows` exposes and sends the holder's intents back to the owning flow. It contains no protocol logic, no state machine, no key custody, no signing, and no chain write. Its job is to make a flow state visible, operable, accessible, protected, and releasable without changing what the flow means.

The Android app ships first and is the only client that signs. The dashboard reads public data and hands write intents to the wallet through a channel that is still open. The app must therefore be usable when it is the only surface: onboarding, ceremony, payment, governance, membership, and sponsorship are all reachable from it, and every QR-only step works offline.

C-23 owns onboarding, backup, restore, unlock entry, and the community list. C-24 owns the ceremony state machine and the identity presentation. C-25 owns the payment flow and the payment address presentation. C-26 owns the governance flow and the proposal handoff semantics. C-27 owns the membership and invitation flow, the member list, and the membership invitation presentation. C-28 owns the sponsorship gate, the denial notice, and the self-paid fallback. C-21 owns keys, custody, the unlock session, signing, the chain client, pending submissions, and the C-21 lifecycle `uninitialized`, `locked`, `unlocked`, and `reset`. C-13 owns domain types, canonical addresses, `Result`, and typed errors. C-16 owns the QR envelope and the two v1 payload types. C-22 owns scanning and validation of C-16 payloads. C-29 cites those owners and restates none of their rules.

The app is also the place where a holder consents. The flows decide which fields a consent carries and when a consent is required; C-29 renders exactly those fields, in a readable order, and returns one affirmative or negative intent. It does not decide that a payment is safe, that a proposal is valid, or that sponsorship is available.

This spec is accepted and normative as of 2026-12-09. The decisions in it are recorded as Q-258 through Q-265 in the [clarification log](../../clarification-log.md). Requirement IDs are stable; a behavioral change creates a new ID and retires the old one.

## Scope and non-goals

**In scope**

- The closed route set and the complete state-to-screen map for C-23 through C-28, including the C-21 lifecycle surfaces.
- Presentation surfaces: sheets, dialogs, camera, still-image import, QR display, amount keypad, address entry, biometric prompt, permission rationale, freshness banner, and inline error.
- Navigation: entry resolution, up and back, terminal states, rotation, multi-window, process death, task removal, and the denial of deep links.
- Permissions: the closed matrix for camera, internet, and biometrics, the rationale, temporary and permanent denial, settings recovery, absent hardware, and the denied permissions.
- Accessibility: the WCAG 2.1 AA and Android guideline threshold, TalkBack, Switch Access, focus order, font scaling, touch targets, contrast, announcements, textual alternatives, reduced motion, and text direction.
- Screenshot protection: the sensitive surface set, `FLAG_SECURE`, the recents preview, screen recording, and casting.
- Localization: English and Spanish, locale selection and fallback, plurals, amounts, addresses, dates, numbers, and the string workflow, with the framework left open.
- Consent presentation, error presentation, freshness and offline presentation, and connection state.
- Release: build types, signing, versioning, the denial of debug keys, crash logs, and the mainnet gate.
- The semantics contract that Compose tests consume; C-35 links the same owner requirement IDs and does not drive the app.
- Boundaries with C-10, C-13, C-16, C-21, C-22, C-23, C-24, C-25, C-26, C-27, C-28, and C-35.

**Non-goals**

- Any flow state, transition, guard, consent field, error code, recovery action, or business rule. C-23 through C-28 own them.
- Mnemonic generation, derivation, secure storage, unlock factors, session timeout, failed-attempt threshold, lock triggers, key release, signing, gas, broadcast, receipts, finality, and pending submissions. C-21 owns them.
- QR payload types, the QR envelope, the codec, checksum, size bounds, canonical bytes, scanner validation, and scanner replay. C-16 and C-22 own them.
- The identity, payment, and membership invitation presentations' validation and semantics. C-24, C-25, and C-27 own them; C-29 decodes and renders them.
- Protocol events, protocol errors, payload types, targets, selectors, rust, supply, tallies, passage, previews, and protocol math.
- The dashboard, its pages, its proposal form, and the production of a proposal handoff. C-30 and C-31 own them.
- The dashboard-to-wallet channel. WalletConnect versus a QR handoff remains an open decision, and C-29 selects neither.
- The QR scanner library, the localization framework, the minimum and target Android SDK, the EVM client, and the secure-storage abstraction. They remain open decisions, and C-29 selects none.
- Distribution channel, store metadata, update policy, CI gates, deployment artifacts, and E2E scenarios. C-33, C-34, and C-35 own them.
- Other platforms and a cross-platform design beyond Android.
- Telemetry containing wallet addresses, aliases, community IDs, proposal content, payloads, signatures, or key material.
- Secrets, private keys, mnemonics, signed transactions, and production data.

## Actors and permissions

| Actor | Allowed | Denied |
|---|---|---|
| Wallet holder | Read every rendered state; operate the declared actions; grant or deny a consent; grant or deny a permission; choose the locale; reach settings; use TalkBack or Switch Access; copy a canonical address or invitation text | Change a flow state or transition; sign without an unlocked session and a fresh consent; bypass a permission denial; read key material; capture a sensitive surface; open a flow from a deep link |
| Android app (C-29) | Own routes, surfaces, navigation, layout, theme, permissions, accessibility, screenshot protection, localization presentation, error text, freshness presentation, release configuration, and the semantics contract; render the flow state; send declared intents | Invent a flow state or transition; decide a consent field; interpret a flow error's cause; recalculate an amount, a fee, a sponsor decision, a tally, or a rust value; hold or read key material; select an open library or SDK |
| Flow owners (C-23–C-28) | Own the states, transitions, guards, consent fields, errors, recovery, drafts, and outcomes that C-29 renders | Define a screen, a route, a permission, an accessibility rule, or a release rule |
| Wallet core (C-21) | Own the lifecycle, the unlock session, the biometric or credential factor, signing, the chain client, and pending submissions; deliver the backup words to the protected surface | Change a screen; render the mnemonic outside the reveal surface; disable screenshot protection |
| Wallet QR (C-22) | Scan and validate C-16 payloads; report typed device conditions | Define a permission policy, feedback, or an accessibility rule; scan an address or invitation presentation |
| SDK core (C-13) | Provide canonical addresses, `Result`, typed errors, and generated bindings | Be redefined, hand-written, or deep-imported |
| E2E (C-35) | Own the cross-stack scenarios, fixtures, and suites and link the same owner requirement IDs | Drive the Android app or an emulator; treat a fixture or a cache as a source of truth |

Only the wallet holder grants a consent and a permission. The app never authorizes a write by itself, and a consent is an affirmative action, never a default.

## State and data

| Item | Meaning |
|---|---|
| Route | A C-29-owned, named presentation destination. A route is identified by a stable name, never by a file, a widget, or a screen title. It renders exactly one flow state or one C-29-owned non-flow surface. |
| Gate surface | A named surface that renders a state of the C-28 reusable gate on the route of the calling flow. A gate surface is not a route because the gate has no standalone destination. |
| Presentation surface | A named, C-29-owned overlay, sheet, dialog, camera view, still-image import, QR display, keypad, address entry, permission rationale, biometric prompt, freshness banner, or inline error. A surface never changes a flow state by itself. |
| State-to-screen map | The normative table in this spec that assigns every C-23–C-28 state to exactly one route or gate surface. |
| Sensitive surface | A presentation surface whose content must not appear in a screenshot, a recents preview, a screen recording, or a cast. The set is closed in this spec. |
| Entry resolution | The C-29-owned decision, made from the C-23 resume matrix and the C-21 lifecycle, that selects the first route of a cold start. It creates no flow state. |
| Locale selection | The effective language of the app: the system locale when it is English or Spanish, otherwise the persisted manual selection, otherwise English. |
| Test tag | A stable, machine-readable semantics value whose name contains the `ANDROID-NNN` requirement it verifies. It is not user-facing text. |
| Presentation outcome | A C-29-owned typed result for a presentation-only failure: `route_unmapped`, `external_navigation_denied`, `permission_denied`, `permission_denied_permanently`, `permission_hardware_unavailable`, or `text_fallback_used`. It is not a flow, protocol, or wallet error. |

The glossary defines wallet, wallet core, wallet flows, Android app, secure storage, wallet identity, unlock session, signing request, pending submission, wallet state record, onboarding state, community list entry, ceremony draft, identity presentation, payment draft, payment address presentation, governance draft, proposal identifier, membership invitation presentation, invitation draft, known member roster, sponsorship draft, denial notice, self-paid fallback, backup reveal, scan session, static image input, scan result, finality, provisional, cache, source of truth, and private data. This spec uses those terms and does not redefine them. Route, gate surface, presentation surface, sensitive surface, entry resolution, and test tag are C-29 presentation vocabulary, not protocol terms.

The C-29 presentation state is deliberately smaller than the flow state. The app stores the current route name, the open surface names, the current locale selection, and the last announced presentation outcome. It never stores a flow state, a draft, a signature, a word of the mnemonic, an address book, or a copy of the chain data. The flow owns the state; the app owns only how it is shown.

### State-to-screen map

Every row maps one flow state to exactly one route. The surfaces column lists the surfaces that the route must be able to present; a surface that the state does not need is not offered on that route. The navigation column states the only allowed up and back behaviour; every other behaviour is denied by ANDROID-010.

#### C-23 onboarding

| Flow state | Route | Required surfaces | Navigation |
|---|---|---|---|
| `uninitialized` | `route.onboarding.welcome` | none | No up; system back exits the app. |
| `creating` | `route.onboarding.creating` | `surface.dialog.cancel` | Up and back open the cancel confirmation. |
| `restoring` | `route.onboarding.restoring` | `surface.dialog.cancel`, `surface.error.inline` | Up and back open the cancel confirmation. |
| `backup_pending` | `route.onboarding.backup` | `surface.backup.reveal`, `surface.backup.challenge`, `surface.dialog.cancel`, `surface.error.inline` | Back dismisses the reveal per C-23; it does not cancel the flow. |
| `ready` | `route.communities` | `surface.sheet.add-join`, `surface.dialog.remove`, `surface.freshness.banner`, `surface.error.inline`, `surface.qr.presentation.receive` | No up; system back exits the app. |

#### C-21 lifecycle surfaces

| Lifecycle | Presentation | Navigation |
|---|---|---|
| `locked` | `route.unlock` presented above the current route | Back is denied while a protected action awaits unlock; the holder may leave the protected route without unlocking. |
| `unlocked` | No dedicated route | The current route stays. |
| `uninitialized` or `reset` | `route.onboarding.welcome` | Entry resolution selects it. |

#### C-24 ceremony

| Flow state | Route | Required surfaces | Navigation |
|---|---|---|---|
| `idle` | `route.ceremony.start` | `surface.scan.camera`, `surface.scan.still-image`, `surface.qr.presentation.identity` | Up returns to `route.communities`. |
| `drafting` | `route.ceremony.config` | `surface.qr.presentation.identity`, `surface.address.manual`, `surface.scan.camera`, `surface.scan.still-image`, `surface.dialog.cancel` | Up and back open the cancel confirmation. |
| `reviewing` | `route.ceremony.review` | `surface.dialog.cancel` | Up and back open the cancel confirmation. |
| `awaiting_signature` | `route.ceremony.sign` | `surface.consent.signature`, `surface.prompt.biometric`, `surface.dialog.cancel` | Up and back open the cancel confirmation before a signature exists. |
| `signed` | `route.ceremony.carry` | `surface.qr.presentation.ceremony`, `surface.scan.camera`, `surface.scan.still-image`, `surface.dialog.cancel` | Up and back open the cancel confirmation. |
| `preflighted` | `route.ceremony.submit` | `surface.qr.presentation.ceremony`, `surface.consent.signature`, `surface.prompt.biometric`, `surface.dialog.cancel` | Up and back open the cancel confirmation. |
| `submitting` | `route.ceremony.submitting` | none | Back is denied; no second submit. |
| `pending` | `route.ceremony.pending` | `surface.freshness.banner` | Back returns to `route.communities`; the pending record is untouched. |
| `created` | `route.ceremony.created` | none | Up and back return to `route.communities`. |
| `cancelled` | `route.ceremony.cancelled` | none | Up and back return to `route.ceremony.start`. |
| `failed` | `route.ceremony.failed` | `surface.error.inline` | Up and back return to `route.ceremony.start`. |
| `expired` | `route.ceremony.expired` | none | Up and back return to `route.ceremony.start`. |

#### C-25 payment

| Flow state | Route | Required surfaces | Navigation |
|---|---|---|---|
| `idle` | `route.payment.start` | `surface.scan.camera`, `surface.address.manual` | Up returns to `route.communities`. |
| `drafting` | `route.payment.compose` | `surface.scan.camera`, `surface.address.manual`, `surface.amount.keypad`, `surface.qr.presentation.payment`, `surface.dialog.cancel`, `surface.freshness.banner` | Up and back open the cancel confirmation. |
| `reviewing` | `route.payment.review` | `surface.consent.signature`, `surface.dialog.cancel`, `surface.freshness.banner` | Up and back open the cancel confirmation. |
| `signing` | `route.payment.signing` | `surface.prompt.biometric` | Back is denied. |
| `broadcasting` | `route.payment.broadcasting` | none | Back is denied. |
| `pending` | `route.payment.pending` | `surface.freshness.banner` | Back returns to `route.communities`; the pending record is untouched. |
| `confirmed` | `route.payment.confirmed` | none | Up and back return to `route.communities`. |
| `reverted` | `route.payment.reverted` | `surface.error.inline` | Up and back return to `route.communities`. |
| `replaced` | `route.payment.replaced` | `surface.error.inline` | Up and back return to `route.communities`. |
| `dropped` | `route.payment.dropped` | `surface.error.inline` | Up and back return to `route.communities`. |
| `timed_out` | `route.payment.timed_out` | `surface.error.inline` | Up and back return to `route.communities`. |
| `abandoned` | `route.payment.abandoned` | none | Up and back return to `route.communities`. |
| `cancelled` | `route.payment.cancelled` | none | Up and back return to `route.payment.start`. |
| `failed` | `route.payment.failed` | `surface.error.inline` | Up and back return to `route.payment.start`; retry is offered only when the flow declares it. |
| Not a flow state (receive side) | `route.payment.receive` | `surface.qr.presentation.receive`, `surface.address.copy` | Up returns to `route.communities`. |

#### C-26 governance

| Flow state | Route | Required surfaces | Navigation |
|---|---|---|---|
| `idle` | `route.governance.start` | `surface.scan.camera`, `surface.scan.still-image`, `surface.identifier.manual` | Up returns to `route.communities`. |
| `drafting` | `route.governance.draft` | `surface.identifier.manual`, `surface.amount.keypad`, `surface.address.manual`, `surface.freshness.banner`, `surface.dialog.cancel`, `surface.error.inline` | Up and back open the cancel confirmation. |
| `reviewing` | `route.governance.review` | `surface.consent.signature`, `surface.dialog.cancel`, `surface.freshness.banner` | Up and back open the cancel confirmation. |
| `signing` | `route.governance.signing` | `surface.prompt.biometric` | Back is denied. |
| `broadcasting` | `route.governance.broadcasting` | none | Back is denied. |
| `pending` | `route.governance.pending` | `surface.freshness.banner` | Back returns to `route.communities`; the pending record is untouched. |
| `resolved` | `route.governance.resolved` | `surface.freshness.banner`, `surface.error.inline` | Up and back return to `route.communities`. |
| `cancelled` | `route.governance.cancelled` | none | Up and back return to `route.governance.start`. |
| `failed` | `route.governance.failed` | `surface.error.inline` | Up and back return to `route.governance.start`. |

#### C-27 membership

| Flow state | Route | Required surfaces | Navigation |
|---|---|---|---|
| `idle` | `route.membership.start` | `surface.scan.camera` | Up returns to `route.communities`. |
| `loading` | `route.membership.loading` | `surface.dialog.cancel` | Back cancels the list read. |
| `reviewing` | `route.membership.review` | `surface.freshness.banner`, `surface.consent.add-community`, `surface.dialog.cancel`, `surface.error.inline` | Up and back return to `route.membership.start` when no consent is pending; otherwise they open the cancel confirmation. |
| `presenting` | `route.membership.presenting` | `surface.qr.presentation.invitation` | Back ends the presentation. |
| `confirming` | `route.membership.confirming` | `surface.consent.add-community` | Back returns to `route.membership.review`. |
| `adding` | `route.membership.adding` | none | Back is denied. |
| `resolved` | `route.membership.resolved` | none | Up and back return to `route.communities`. |
| `cancelled` | `route.membership.cancelled` | none | Up and back return to `route.membership.start`. |
| `failed` | `route.membership.failed` | `surface.error.inline` | Up and back return to `route.membership.start`. |

#### C-28 sponsorship gate

C-28 is a reusable gate. Every state except `idle` maps to one gate surface hosted on the invoking route: `route.ceremony.*`, `route.payment.*`, or `route.governance.*`. `idle` maps to no surface because it is the absence of a sponsorship draft and the invoking route stays visible.

| Gate state | Gate surface | Navigation |
|---|---|---|
| `idle` | none | The invoking route stays. |
| `building` | `surface.gate.sponsorship.building` | Back cancels the gate only before a signature exists. |
| `reviewing` | `surface.gate.sponsorship.reviewing`, `surface.consent.sponsorship`, `surface.prompt.biometric` | Back returns to the invoking route. |
| `signing` | `surface.gate.sponsorship.signing`, `surface.prompt.biometric` | Back is denied. |
| `submitting` | `surface.gate.sponsorship.submitting` | Back is denied. |
| `tracking` | `surface.gate.sponsorship.tracking` | Back closes the surface; the submission keeps tracking. |
| `confirmed` | `surface.gate.sponsorship.confirmed` | Back returns to the invoking route. |
| `failed` | `surface.gate.sponsorship.failed`, `surface.error.inline` | Back returns to the invoking route. |
| `denied` | `surface.gate.sponsorship.denied`, `surface.consent.self-paid`, `surface.error.inline` | Back returns to the invoking route. |
| `self_paid` | `surface.gate.sponsorship.self-paid` | Back returns to the invoking route. |
| `expired` | `surface.gate.sponsorship.expired`, `surface.error.inline` | Back returns to the invoking route. |
| `cancelled` | `surface.gate.sponsorship.cancelled` | Back returns to the invoking route. |

#### C-29-only routes

| Route | Purpose | Navigation |
|---|---|---|
| `route.entry` | Entry resolution before the first visible route. It renders no holder action. | Replaced by the resolved route. |
| `route.unlock` | The C-21 unlock surface and biometric prompt. | Back leaves the protected route without unlocking. |
| `route.settings` | Locale selection, version and build information, and the permission and security entries declared in this spec. | Up returns to the previous route. |
| `route.unmapped` | Fail-closed placeholder for a state or route with no mapping. It renders no holder action. | Back triggers entry resolution. |

## Requirements

### Route set and state mapping

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| ANDROID-001 | C-29 must expose exactly the routes in the state-to-screen map plus `route.entry`, `route.unlock`, `route.settings`, and `route.unmapped`. Any other route must be denied with the presentation outcome `route_unmapped` and must not render holder data. | Each listed route is reachable; an invented route renders `route_unmapped`; no unlisted route exists. | Planned Compose test `test_android_001_route_set` (ANDROID-001). |
| ANDROID-002 | Every state of C-23, C-24, C-25, C-26, C-27, and C-28 must map to exactly one destination as the state-to-screen map defines: a route, a gate surface, or, for the C-28 `idle` state, the invoking route with no gate surface. A state with no mapping must render `route.unmapped`, must deny every holder action, and must be reported as a coverage gap. | Every state in the six state sets resolves to its mapped destination; a removed mapping yields `route_unmapped` with no action; the map covers every state. | Planned Compose and review test `test_android_002_state_map_total` (ANDROID-002). |
| ANDROID-003 | C-29 must not render a flow state that the owning flow does not expose. An unknown, newer, or corrupted flow state must render `route.unmapped` and must not be guessed from a route name, a draft, a stored value, or a previous screen. | A state outside the six state sets is fail-closed; no route name infers a state; a stored state never overrides the flow. | Planned unit and Compose test `test_android_003_no_invented_state` (ANDROID-003). |
| ANDROID-004 | C-29 must treat the flow state as read-only input. It must not write, mutate, replace, or synthesize a flow state, a draft, an outcome, a consent result, or a transition. | The app sends only declared intents; no flow state write exists; a recomposition changes no flow value. | Planned review and boundary test `test_android_004_state_read_only` (ANDROID-004). |
| ANDROID-005 | A presentation surface must not be a route and must not change a flow state by itself. Opening or closing a sheet, a dialog, a camera, a keypad, or a QR display must leave the flow state unchanged. | Every surface opens and closes over its host route; the flow state before and after is equal; no surface emits a transition. | Planned Compose test `test_android_005_surface_not_route` (ANDROID-005). |
| ANDROID-006 | A flow must have exactly one host route at a time. Two flow drafts must not be presented on one route, and a second flow request must surface the owning flow's active-draft denial unchanged instead of replacing the current route. | A second flow start is denied by its flow; the current route and draft stay; no route hosts two drafts. | Planned Compose and integration test `test_android_006_single_host` (ANDROID-006). |
| ANDROID-007 | A cold start must select its first route from the C-23 resume matrix and the C-21 lifecycle. It must not resume a wallet unlocked, must not resume into a protected action, and must not fabricate onboarding progress. | Each resume cell selects its route; a resumed wallet is locked; a protected route is reached only after unlock; no progress is invented. | Planned integration test `test_android_007_entry_resolution` (ANDROID-007). |
| ANDROID-008 | A route must be stable across rotation, configuration change, and process death: the same flow state must resolve to the same route and the same open surfaces, or to `route.unmapped` when the flow no longer reports that state. | Rotating shows the same route; process death restores the same route or the flow's resume state; no surface opens on a different route. | Planned instrumentation test `test_android_008_route_stability` (ANDROID-008). |
| ANDROID-009 | An address presentation, a payment address presentation, a receive presentation, and a membership invitation presentation must be decoded by C-29 as QR text and passed unchanged to the owning flow. C-29 must not run the C-16 or C-22 validation pipeline on them, must not parse their fields into a trusted value, and must not confirm one on the holder's behalf. | The decoded text equals the scanned text; no C-16 or C-22 invocation occurs; the flow receives the unchanged text; no confirmation is pre-set. | Planned unit and boundary test `test_android_009_presentation_decode` (ANDROID-009). |
| ANDROID-010 | C-29 must not open a flow from a deep link, an external intent, a notification action, or an app shortcut in v1. Such a request must be denied with `external_navigation_denied` and must create no draft, no route, and no consent. | Every external entry is denied; no flow route opens; no draft exists after the denial. | Planned instrumentation and security test `test_android_010_deep_link_denied` (ANDROID-010). |

### Navigation and lifecycle

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| ANDROID-011 | Up and back must obey the navigation column of the state-to-screen map. C-29 must not add an exit that the map does not list and must not skip a terminal route. Leaving a route must not change the flow state, and re-entering a flow must open the route its current state maps to. C-29 must not redirect the holder into a flow route merely because the flow still holds a state. | Every row's listed behaviour succeeds; an unlisted exit is denied; no terminal route is skipped; leaving a pending route changes no state; re-entry opens the mapped route; no unsolicited redirect occurs. | Planned Compose and navigation test `test_android_011_navigation_map` (ANDROID-011). |
| ANDROID-012 | Back during a state whose only exit requires consent must open the flow's cancel confirmation or be denied. It must not trigger a cancel, a discard, or a transition without the flow's consent result. | Back opens confirmation; an unconfirmed cancel changes nothing; no transition occurs without the flow. | Planned Compose and state test `test_android_012_back_consent` (ANDROID-012). |
| ANDROID-013 | Back during `signing`, `broadcasting`, `submitting`, or a gate `tracking` state must be denied with a visible explanation and must leave the route and the flow state unchanged. C-29 must not cancel, resubmit, or duplicate the operation. | Back is denied on each listed state; the state is unchanged; no second submission exists; the explanation is announced. | Planned Compose and integration test `test_android_013_back_in_flight` (ANDROID-013). |
| ANDROID-014 | Back during a camera or still-image scan session must end the session, discard every frame and image, and return no scan result. | Back ends the session; no result is delivered; no image is retained. | Planned Compose and unit test `test_android_014_back_scan` (ANDROID-014). |
| ANDROID-015 | Back during a backup reveal must apply the C-23 reveal dismissal: the reveal surface is cleared, the flow stays in `backup_pending`, and no challenge answer is retained. C-29 must not cancel the onboarding flow on that action. | Back clears the reveal; the flow stays `backup_pending`; no challenge survives; no cancel occurs. | Planned Compose and security test `test_android_015_back_reveal` (ANDROID-015). |
| ANDROID-016 | Leaving a terminal route (`created`, `confirmed`, `reverted`, `replaced`, `dropped`, `timed_out`, `abandoned`, `resolved`, `cancelled`, `failed`, `expired`) must return to the flow entry the map defines and must not delete a draft, a pending submission, or a community record that the flow still owns. | Each terminal route returns to its entry; no draft or pending record is deleted by navigation; the flow decides cleanup. | Planned Compose and integration test `test_android_016_terminal_exit` (ANDROID-016). |
| ANDROID-017 | In multi-window, C-29 must allow the same route in more than one window, but a sensitive surface must be presented in at most one window at a time; the other window must show a non-sensitive placeholder. The flow state stays single. | Two windows show the same route; only one shows the sensitive surface; the placeholder contains no sensitive content; the flow has one state. | Planned instrumentation test `test_android_017_multi_window` (ANDROID-017). |
| ANDROID-018 | Rotation and recomposition must not re-send a flow intent. A signature, a submission, a permission request, or a consent must be requested once per explicit holder action and must not repeat because the composition restarted. | Rotating during `reviewing` produces no signature; rotating during `pending` produces no second submission; the holder action count does not increase. | Planned instrumentation and integration test `test_android_018_no_repeat_intent` (ANDROID-018). |
| ANDROID-019 | After task removal or process death, C-29 must not fabricate a flow state, a route, an outcome, or a pending record. On return it must resolve the route from the flow's resume matrix and require unlock for a protected action. | Task removal leaves the flow to resume; the route matches the flow's resume result; a protected action requires unlock. | Planned instrumentation and recovery test `test_android_019_task_removal` (ANDROID-019). |
| ANDROID-020 | Moving to the background while a sensitive surface is displayed must let the owning flow apply its own rule: the C-23 reveal is cleared by C-23, the C-28 signed intent is cleared by C-28, and the C-21 session ends by C-21. C-29 must not add a lock rule of its own. | Each listed surface follows its owner's background rule; no new C-29 lock exists; the route does not reopen a cleared surface. | Planned instrumentation and review test `test_android_020_background_owner_rule` (ANDROID-020). |

### Permissions

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| ANDROID-021 | C-29 must request only the camera permission, the biometric factor that C-21 declares, and the normal internet permission. It must not request background location, contacts, notifications, storage, media, activity recognition, or any other permission. | The manifest and the runtime requests contain only the closed set; every denied permission is absent; a request for a denied permission is unreachable. | Planned review and instrumentation test `test_android_021_permission_set` (ANDROID-021). |
| ANDROID-022 | The camera permission must be requested only when the holder starts a camera scan, after an in-context rationale, and never at app launch, during onboarding, or to display a QR. A still-image input must not require the camera. | The camera is requested at scan start only; launch and QR display request nothing; a still-image session runs with the camera denied. | Planned instrumentation test `test_android_022_camera_context` (ANDROID-022). |
| ANDROID-023 | The biometric prompt must be presented only when the C-21 rule requires a factor for an unlock or a signature, after a rationale that states why, and must never be used for a flow decision, a consent, or a non-C-21 action. | The prompt appears only for a C-21 factor; no consent is treated as biometric; no flow decision calls the prompt. | Planned instrumentation and boundary test `test_android_023_biometric_context` (ANDROID-023). |
| ANDROID-024 | The internet permission must be declared as a normal permission with no runtime request and no rationale dialog. C-29 must not gate a network action on a permission dialog. | No runtime internet dialog exists; a network action proceeds without a permission prompt; the permission is declared normal. | Planned review and instrumentation test `test_android_024_internet` (ANDROID-024). |
| ANDROID-025 | A first camera denial must produce an in-context explanation and a retry action without a loop. C-29 must not re-open the system prompt automatically, and the scan session must not start. | One denial shows the explanation; retry is explicit; no automatic re-prompt; no session starts. | Planned instrumentation test `test_android_025_temporary_denial` (ANDROID-025). |
| ANDROID-026 | A permanent camera denial or an absent camera must produce an explanation and a settings entry, must offer no further system prompt, and must not report a scanner error as if a scan had run. | Permanent denial shows the explanation and settings entry; no prompt repeats; no scan result or scanner error is fabricated. | Planned instrumentation test `test_android_026_permanent_denial` (ANDROID-026). |
| ANDROID-027 | When the camera is unavailable or permanently denied, an address presentation must remain usable through manual canonical address entry. A C-16 payload must remain usable through still-image import. C-29 must not offer a fake camera or a synthetic QR. | Manual entry works without the camera; still-image import works without the camera; no synthetic QR exists; the flow receives the same value type. | Planned instrumentation and flow test `test_android_027_no_camera_alternative` (ANDROID-027). |
| ANDROID-028 | Still-image import must use the platform system picker and must not require a storage or media permission. The selected bytes must be passed to C-22 as a static image input. | The system picker opens with no permission prompt; no storage permission is declared; the bytes reach C-22 as a static image input. | Planned instrumentation and boundary test `test_android_028_still_image` (ANDROID-028). |
| ANDROID-029 | When biometrics are unavailable, not enrolled, or locked out, C-29 must present the C-21 credential fallback and must surface the C-21 denial unchanged. It must not invent an alternate unlock, a recovery code, or a bypass. | The C-21 denial is shown unchanged; the credential path is offered only when C-21 declares it; no alternate unlock exists. | Planned instrumentation and security test `test_android_029_biometric_fallback` (ANDROID-029). |
| ANDROID-030 | C-29 must not infer a permission state from a failed scan, a camera error, or a flow denial, and must not present a permission rationale for a failure that C-22 or a flow already classified. | A `CameraFailure` is not shown as a permission denial; a flow denial is not shown as a permission issue; the owner code is preserved. | Planned unit and Compose test `test_android_030_no_permission_inference` (ANDROID-030). |

### Accessibility

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| ANDROID-031 | C-29 must meet WCAG 2.1 AA and the Android accessibility guidelines as its testable threshold. A surface that fails a listed criterion must be fixed or reported as a gap, not waived. | Each listed criterion has a check; a failing surface is reported; no criterion is silently waived. | Planned review and accessibility test `test_android_031_a11y_threshold` (ANDROID-031). |
| ANDROID-032 | Every interactive element must expose an accessible name. An icon-only control must have a content description, and a decorative element must be excluded from the accessibility tree. | Every control has a name; every icon-only control has a description; no decorative element is announced. | Planned accessibility test `test_android_032_names` (ANDROID-032). |
| ANDROID-033 | Every route must declare its focus order. A dialog or sheet must move focus inside on open and restore the previous focus on close. A surface must not trap focus without an exit. | Focus follows the declared order; a dialog moves and restores focus; every focus trap has an exit. | Planned accessibility test `test_android_033_focus` (ANDROID-033). |
| ANDROID-034 | Every action must be reachable with Switch Access without a gesture-only path. A camera scan must have the still-image alternative, and a QR display must have the textual alternative of ANDROID-040. | Every action is reachable by switch; the scan has a non-gesture alternative; no action requires a multi-finger gesture. | Planned accessibility test `test_android_034_switch_access` (ANDROID-034). |
| ANDROID-035 | Text must scale to the system maximum without truncating critical content. A surface that does not fit must reflow or scroll, and a value, a warning, or an action must not be hidden by the scale. | At maximum font scale every critical field is readable; the surface scrolls or reflows; no critical action is clipped. | Planned accessibility and screenshot test `test_android_035_font_scale` (ANDROID-035). |
| ANDROID-036 | Every touch target must be at least 48 dp in each dimension and must not overlap another target. | Each measured target is at least 48 dp; no two targets overlap. | Planned accessibility test `test_android_036_touch_targets` (ANDROID-036). |
| ANDROID-037 | Text contrast must be at least 4.5:1 and component and focus-indicator contrast at least 3:1. A state must not be conveyed by color alone. | Measured contrast meets the thresholds; every state has a non-color cue. | Planned accessibility and review test `test_android_037_contrast` (ANDROID-037). |
| ANDROID-038 | An error, a validation result, and a freshness change must be announced through a live region, must name the affected field or state, and must not contain a secret, a mnemonic word, a key, or a signature. | Each change is announced once; the announcement names the field or state; a planted secret is absent. | Planned accessibility and security test `test_android_038_announcements` (ANDROID-038). |
| ANDROID-039 | A state change from `pending` to a terminal state must be announced once with the state name that the flow reports. C-29 must not announce a state the flow has not reported or a finality it has not received. | Each transition announces once; the announced name equals the flow's state; no earlier or invented finality is announced. | Planned accessibility and integration test `test_android_039_state_announcement` (ANDROID-039). |
| ANDROID-040 | Every QR surface must offer a textual alternative. An address presentation or a receive presentation must show the canonical address and a copy action. A membership invitation presentation must show the canonical `chainId\|community\|inviter` text and a copy action. A C-16 ceremony or proposal handoff must offer re-scan and still-image import instead of a textual payload, because its bytes are not a human-usable value. | The address and invitation alternatives match the canonical text; copy works; the C-16 surfaces offer re-scan and still-image; no C-16 payload is rendered as text. | Planned Compose and accessibility test `test_android_040_qr_alternative` (ANDROID-040). |
| ANDROID-041 | C-29 must respect the system reduced-motion preference. A transition, a loading indicator, or a confirmation must not be the only carrier of a state, and C-29 must not carry essential information only in an animation. | Reduced motion is honored; each animated state has a static equivalent; no essential information is animation-only. | Planned instrumentation and accessibility test `test_android_041_reduced_motion` (ANDROID-041). |
| ANDROID-042 | C-29 must ship only left-to-right locales in v1: English and Spanish. It must not offer an RTL locale, and a layout must not convey meaning through left or right position alone. Adding an RTL locale requires a spec update. | Only English and Spanish are selectable; no RTL resource is shipped; no meaning is position-only; an RTL request is absent. | Planned review and localization test `test_android_042_text_direction` (ANDROID-042). |

### Screenshot protection

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| ANDROID-043 | The sensitive surface set must be exactly: the backup reveal and the backup challenge, every signature consent surface (`surface.consent.signature`, `surface.consent.sponsorship`), every QR display surface (`surface.qr.presentation.identity`, `surface.qr.presentation.ceremony`, `surface.qr.presentation.payment`, `surface.qr.presentation.receive`, `surface.qr.presentation.invitation`), and `route.unlock`. No other surface is sensitive. | Each listed surface is protected; an unlisted surface is not; the set is closed. | Planned instrumentation and review test `test_android_043_sensitive_set` (ANDROID-043). |
| ANDROID-044 | `FLAG_SECURE` must be applied while a sensitive surface is displayed and removed when the last sensitive surface closes. It must not be applied to the whole app for its lifetime. | A sensitive surface sets the flag; closing it clears the flag when no other sensitive surface remains; a non-sensitive route has no flag. | Planned instrumentation test `test_android_044_flag_secure` (ANDROID-044). |
| ANDROID-045 | A sensitive surface must be excluded from the recents preview and the system overview. The recents snapshot must show a neutral placeholder and no word, address, amount, QR, or signature. | The recents snapshot contains no sensitive content; a neutral placeholder is shown; no sensitive value is captured. | Planned instrumentation test `test_android_045_recents` (ANDROID-045). |
| ANDROID-046 | Screen recording and casting of a sensitive surface must be blocked by the same protected-surface mechanism. If the platform cannot block a channel, the surface must not be displayed on that channel and must show the placeholder instead. | A recording or cast of a sensitive surface captures no content; an unblockable channel receives the placeholder; no override exists. | Planned instrumentation and review test `test_android_046_capture_block` (ANDROID-046). |
| ANDROID-047 | The twelve mnemonic words must be rendered only inside `surface.backup.reveal` and its challenge, and only from the C-21 delivery. They must never appear in a notification, an overlay, an autofill suggestion, a clipboard, a share sheet, a log, a crash report, or a second surface. | The words render only in the reveal surface; no other channel carries a word; a planted word is absent everywhere else. | Planned security and instrumentation test `test_android_047_words_surface_only` (ANDROID-047). |
| ANDROID-048 | A non-sensitive route must remain capturable. A canonical address or an amount outside the sensitive set must not be treated as protected, and C-29 must not claim a protection it does not apply. | A non-sensitive route can be captured; an address is not falsely protected; the protection claim matches the applied set. | Planned instrumentation and review test `test_android_048_no_false_protection` (ANDROID-048). |

### Localization

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| ANDROID-049 | English and Spanish must be complete, and every user-visible string must be externalized. A hardcoded user-visible string is denied. | Both locales contain every key; a hardcoded string fails review; no visible literal exists in a composable. | Planned review and localization test `test_android_049_strings_externalized` (ANDROID-049). |
| ANDROID-050 | The effective locale must be the system locale when it is English or Spanish; otherwise the persisted manual selection when one exists; otherwise English. The manual selection must be available in `route.settings` and must survive restart. | Each case selects the defined locale; the manual choice persists; an unknown system locale falls back to English, then to the manual choice when one exists. | Planned localization test `test_android_050_locale_selection` (ANDROID-050). |
| ANDROID-051 | Changing the locale must not change a flow state, a draft, a route, or a pending submission. While a sensitive surface is open, the change must be deferred until that surface closes. | No flow value changes on a locale change; a sensitive surface stays in the previous locale until closed; no draft is lost. | Planned localization and Compose test `test_android_051_locale_change` (ANDROID-051). |
| ANDROID-052 | Plurals, dates, times, numbers, and amounts must be formatted through the active locale. C-29 must format the amount value and unit supplied by the flow without recalculating, re-rounding, or converting it, and must not use `Double` or `Float` for a value-bearing field. | Each format follows the locale; the formatted amount equals the flow value and unit; no floating-point value exists; no re-rounding occurs. | Planned unit and localization test `test_android_052_formatting` (ANDROID-052). |
| ANDROID-053 | A canonical address must be displayed as the canonical C-13 value. If it is visually truncated, the full value must remain available to accessibility and to a copy action, and the truncation must never change, re-encode, or re-case the value. | The full address is the copied and announced value; a truncated display does not alter it; no checksum or case change occurs. | Planned unit and accessibility test `test_android_053_address_display` (ANDROID-053). |
| ANDROID-054 | English and Spanish key sets must have exact parity. A missing key must fall back to English and must be reported as `text_fallback_used`; a raw key must never be shown to the holder, and a missing English key must show the stable code and the flow's declared recovery. | Parity is enforced; a missing Spanish key falls back to English; a missing English key shows the code; no raw key is visible. | Planned localization test `test_android_054_key_parity` (ANDROID-054). |
| ANDROID-055 | C-29 must not select or depend on a localization framework. It defines the requirement and the string workflow only, and the framework remains an open decision. | No framework is named or required; a framework change changes no requirement; the open decision stays open. | Planned review and boundary test `test_android_055_no_framework` (ANDROID-055). |

### Consent presentation

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| ANDROID-056 | A consent surface must render exactly the fields the flow declares, with their labels and values, and must not add, remove, reorder, or substitute a field. | The rendered set equals the flow's declared set; an added or removed field fails; the order follows the flow. | Planned Compose and boundary test `test_android_056_consent_fields` (ANDROID-056). |
| ANDROID-057 | A consent must require an explicit affirmative action and must never be pre-selected, auto-confirmed, or triggered by a timer, a gesture, a rotation, or a default focus. | No consent is pre-selected; no timer or rotation confirms; the affirmative action is explicit. | Planned Compose and security test `test_android_057_consent_explicit` (ANDROID-057). |
| ANDROID-058 | C-29 must show community, amount, recipient, and fee or sponsorship whenever the flow declares them, and must not substitute a value, a label, or a status of its own. A flow that declares no display model must produce no confirm action. | Every declared field is present with the flow value; no substitution occurs; an empty display model has no confirm action. | Planned Compose and boundary test `test_android_058_consent_content` (ANDROID-058). |
| ANDROID-059 | A cancel action must be available before a signature exists and must be absent or denied after it. C-29 must not offer a cancel that the flow denies, and must not hide a cancel the flow allows. | Cancel is present and works before a signature; it is absent or denied after; the flow decides. | Planned Compose and state test `test_android_059_consent_cancel` (ANDROID-059). |
| ANDROID-060 | A consent surface must be a sensitive surface and must remain protected for its whole lifetime. The consent must not be rendered as a notification, an overlay, or a second window. | The consent is protected; no notification or overlay copy exists; a second window shows the placeholder. | Planned instrumentation test `test_android_060_consent_protected` (ANDROID-060). |

### Errors, freshness, and connection state

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| ANDROID-061 | A flow error must be presented from its stable code, its owner, and the recovery the flow declares. C-29 must map the code to a localized string and must not parse, match, or reinterpret a message. | Each code renders its string and recovery; no message matching exists; the owner is unchanged. | Planned Compose and unit test `test_android_061_error_code` (ANDROID-061). |
| ANDROID-062 | An unknown error code must show a generic localized message, the stable code, and the recovery the flow declared. It must not show a stack trace, an internal path, a raw revert value, or a secret. | An unknown code shows the generic message and the code; no trace or internal detail appears; the recovery is the flow's. | Planned Compose and security test `test_android_062_unknown_error` (ANDROID-062). |
| ANDROID-063 | C-29 must surface an owner error unchanged in meaning and must not rename it, wrap it in a C-29 category, or replace its recovery. A C-21, C-13, C-16, or C-22 error keeps its owner name and fields. | Each owner error keeps its name and fields; no C-29 category wraps it; the recovery is unchanged. | Planned boundary and review test `test_android_063_owner_error` (ANDROID-063). |
| ANDROID-064 | C-29 must render the freshness or preview status exactly as the owning flow supplies it, using the flow's own vocabulary: `complete`, `fresh`, `stale`, or `unavailable`, with the block reference when the flow provides one. A stale or unavailable value must not be styled, labelled, or timed as live. | Each status renders as supplied; stale and unavailable are distinct from live; the block reference is shown when provided. | Planned Compose and unit test `test_android_064_freshness` (ANDROID-064). |
| ANDROID-065 | C-29 must not infer a freshness or preview status from connectivity, a timer, a cache age, or a successful request. A device that is online must not make a stale value fresh, and an offline device must not fabricate one. | Online with a stale value stays stale; offline with no value is unavailable; no connectivity inference exists. | Planned unit and Compose test `test_android_065_no_freshness_inference` (ANDROID-065). |
| ANDROID-066 | Provisional, final, pending, and terminal labels must be rendered from the flow or C-21 value. C-29 must not derive a label from a block number, a transaction hash, a receipt, or elapsed time. | Each label equals the owner value; no derived label exists; a provisional value is never shown as final. | Planned Compose and boundary test `test_android_066_labels` (ANDROID-066). |
| ANDROID-067 | A retry, a refresh, or a recovery action must be offered only when the flow declares it. C-29 must not invent a retry for a denial that has no recovery, and must not hide a declared recovery. | Declared recoveries are shown; an undeclared retry is absent; no recovery is hidden. | Planned Compose and boundary test `test_android_067_recovery` (ANDROID-067). |
| ANDROID-068 | A non-terminal denial must be presented in context and must not be converted into a terminal screen. A terminal flow state must remain terminal even if the device reconnects or the holder retries. | A non-terminal denial keeps the route; a terminal state stays terminal; no reconnect converts a denial. | Planned Compose and state test `test_android_068_denial_scope` (ANDROID-068). |
| ANDROID-069 | Offline, C-29 must show the flow's offline, stale, unavailable, or preview status and must not disable an action the flow still allows. An action the flow denies offline must remain denied with the flow's code. | QR and signing actions allowed offline remain enabled; a denied action stays denied; stale values are labelled. | Planned Compose and offline test `test_android_069_offline` (ANDROID-069). |

### Release

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| ANDROID-070 | C-29 must define a debug build type and a release build type. A release build must be signed with a release key supplied from CI or a secret manager, and a debug key must be denied in a release build. | The release artifact is signed by the release key; a debug-signed release is rejected; the key is absent from the repository. | Planned build and review test `test_android_070_release_signing` (ANDROID-070). |
| ANDROID-071 | A release build must set a version code and a version name, must increase the version code monotonically across releases, and must not ship with a placeholder or a zero version. | The version code increases; the version name is set; a placeholder or zero version fails the release check. | Planned build test `test_android_071_versioning` (ANDROID-071). |
| ANDROID-072 | A release build must not contain debug affordances, test fixtures, fake flows, a debug route, or a debuggable flag. | The release artifact contains no debug flag, fixture, fake, or debug route; a debuggable release is rejected. | Planned build and review test `test_android_072_no_debug_affordances` (ANDROID-072). |
| ANDROID-073 | A crash log, a diagnostic, and a telemetry event must exclude the mnemonic, a private key, a signature, a signed payload, a wallet address, an alias, a community label, and proposal content. C-29 must not add a telemetry field that carries one of them. | No listed field appears in a crash or a telemetry event; a planted address or alias is absent; no C-29 telemetry field carries one. | Planned unit and security test `test_android_073_crash_no_secrets` (ANDROID-073). |
| ANDROID-074 | A mainnet release must require a completed security review and explicit user approval. C-29 must not treat a testnet release, a store listing, or a passing build as that approval. | The mainnet gate is absent without both inputs; a testnet build does not satisfy it; no release path bypasses it. | Planned review and release test `test_android_074_mainnet_gate` (ANDROID-074). |
| ANDROID-075 | C-29 must not define the distribution channel, the store metadata, the update policy, the CI gates, or the deployment artifacts. Those remain with C-33 and C-34, and C-29 cites them. | No distribution, store, update, or CI rule exists here; the owners are cited; a request for one resolves to C-33 or C-34. | Planned review and boundary test `test_android_075_release_boundary` (ANDROID-075). |
| ANDROID-076 | `route.settings` must show the version name, the version code, and whether the build is debug or release. It must not present a debug build as a release build. | The settings route shows the three values; a debug build is labelled debug; no false release label exists. | Planned Compose test `test_android_076_build_info` (ANDROID-076). |

### Testing and semantics

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| ANDROID-077 | Every route root and every critical action must expose a stable test tag whose name contains the `ANDROID-NNN` requirement it verifies. A tag must not depend on the visible copy, the locale, or the position of the element. | Each route and critical action has its tag; a copy or locale change leaves the tag unchanged; the tag contains the ID. | Planned Compose test `test_android_077_test_tags` (ANDROID-077). |
| ANDROID-078 | A test tag must not replace an accessible name. An element must expose both, and an accessibility test must be able to select it by its accessible name. | Each tagged element also has a name; the accessibility selector finds it; no tag-only control exists. | Planned accessibility test `test_android_078_tags_and_names` (ANDROID-078). |
| ANDROID-079 | Compose UI tests must cover onboarding, ceremony, payment, proposal creation, vote, permissions, and accessibility. A critical path or an error branch in those surfaces must have a test. | Each listed surface has a passing test; every critical branch is covered; a missing branch fails review. | Planned Compose test suite `test_android_079_required_suites` (ANDROID-079). |
| ANDROID-080 | ViewModel tests must use deterministic fakes and must make no live network call, no chain call, and no real secure-storage call. | No test opens a socket or a chain; fakes are deterministic; a real storage call fails the suite. | Planned unit test `test_android_080_no_live_calls` (ANDROID-080). |
| ANDROID-081 | Compose tests must drive declared flow-state fixtures, and a fixture must never be treated as a source of truth or as a state the flow does not expose. | Each fixture matches a declared state; an undeclared state fails; the fixture is a double. | Planned unit and review test `test_android_081_fixtures` (ANDROID-081). |
| ANDROID-082 | Accessibility tests must verify accessible names, focus order, font-scale layout, touch-target size, and error announcements for every route in the map. | Each listed check runs per route; a failure is actionable; the route set is complete. | Planned accessibility test `test_android_082_a11y_suite` (ANDROID-082). |
| ANDROID-083 | Sensitive-surface tests must verify `FLAG_SECURE` on and off, the recents mask, the multi-window placeholder, and the absence of a word outside the reveal surface. | Each protection is asserted; the recents and multi-window cases pass; no word escapes. | Planned instrumentation test `test_android_083_protection_suite` (ANDROID-083). |
| ANDROID-084 | Permission tests must cover the rationale, the first denial, the permanent denial, the settings entry, the absent camera, the still-image alternative, and the biometric fallback. | Each case has a test; the alternatives work; no prompt loop exists. | Planned instrumentation test `test_android_084_permission_suite` (ANDROID-084). |
| ANDROID-085 | Localization tests must cover English and Spanish key parity, the fallback chain, plural and amount formatting, and the absence of a hardcoded string. | Parity passes; fallback is correct; formatting matches the locale; no hardcoded string exists. | Planned localization test `test_android_085_localization_suite` (ANDROID-085). |
| ANDROID-086 | **Superseded by ANDROID-093; not binding.** C-35 must consume the stable test tags for its cross-stack scenarios. C-29 exposes the tags and owns no E2E scenario, no fixture layout, and no CI gate. | C-35 selects the documented tags; no E2E scenario exists in C-29; no CI gate is defined. | Superseded; replaced by `test_android_093_e2e_boundary` (ANDROID-093). |

### Boundaries

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| ANDROID-087 | C-29 must not define or compute a protocol event, a protocol error, a payload type, a target, a selector, a rust value, a supply, a tally, a passage result, or a preview. Every protocol value comes from an owner surface. | A review finds no protocol definition or computation; every value is an owner value; a preview is only composed by the flow. | Planned review and boundary test `test_android_087_protocol_boundary` (ANDROID-087). |
| ANDROID-088 | C-29 must not define a flow state, a transition, a guard, a consent field, an error code, a recovery action, or an outcome. It renders the owner state and sends only the owner's declared intents. | No flow definition exists here; every state and field is cited; no undeclared intent is sent. | Planned review and boundary test `test_android_088_flow_boundary` (ANDROID-088). |
| ANDROID-089 | C-29 must not read, copy, retain, persist, log, render, or transmit a mnemonic or a private key, must not sign, and must not custody a key. It receives the backup words only from the C-21 delivery on the protected reveal surface. | No key material exists in UI state, logs, or storage; no signing call exists; the words arrive only from C-21. | Planned security and review test `test_android_089_key_boundary` (ANDROID-089). |
| ANDROID-090 | QR encoding, decoding, validation, and replay of C-16 payloads must remain with C-16 and C-22. C-29 renders a QR from the bytes the flow supplies and starts or stops a scan session; it does not validate a payload. | C-29 passes bytes and receives typed results; no validation rule exists here; the scanner's codes are surfaced unchanged. | Planned boundary test `test_android_090_qr_boundary` (ANDROID-090). |
| ANDROID-091 | C-29 must not select the dashboard-to-wallet channel. WalletConnect and a QR handoff remain open, and C-29 must provide only the surfaces a chosen channel needs: a scan surface and a QR display surface, with no channel-specific session, pairing, or protocol UI. | No channel is selected; no WalletConnect session or pairing UI exists; the scan and display surfaces are channel-neutral. | Planned review and boundary test `test_android_091_channel_open` (ANDROID-091). |
| ANDROID-092 | C-29 must not select the QR scanner library, the localization framework, the minimum or target Android SDK, the EVM client, or the secure-storage abstraction. A requirement that needs an API level or a library must be reported as an input, not decided here. | No library or API level is selected; an API-dependent need is reported; the open decisions remain open. | Planned review and boundary test `test_android_092_open_selection` (ANDROID-092). |
| ANDROID-093 | C-35 must not drive the Android app or an emulator. Android UI coverage remains in `wallet/android-app/` against the same owner requirement IDs. C-29 exposes stable test tags for its own Compose and instrumentation tests, and C-35 is not required to consume them. | C-35 contains no Android scenario and starts no emulator; the Android UI tests remain in `wallet/android-app/`; both suites link the same owner requirement IDs. | Planned review and boundary test `test_android_093_e2e_boundary` (ANDROID-093). |

## Errors and events

C-29 defines no flow error, no protocol error, and no wallet error. A flow error, a C-21 denial, a C-13 failure, a C-16 codec failure, and a C-22 scanner failure are surfaced with their owner name, fields, and recovery, and are rendered by the code mapping of ANDROID-061.

### Presentation outcomes

These outcomes are C-29-owned and are not protocol errors, flow errors, or scanner errors.

| Outcome | Raised when | Presentation result |
|---|---|---|
| `route_unmapped` | A flow state or a route has no mapping, is unknown, or is newer than the running UI. | Fail-closed placeholder; no holder action; the gap is reported. |
| `external_navigation_denied` | A deep link, an external intent, a notification action, or a shortcut targets a flow route. | No flow opens; no draft exists; the denial is announced. |
| `permission_denied` | A required permission is denied once. | In-context explanation and an explicit retry; no session starts. |
| `permission_denied_permanently` | A required permission is denied with no further prompt, or the platform reports a permanent denial. | Explanation and a settings entry; no automatic re-prompt. |
| `permission_hardware_unavailable` | The device has no camera or no biometric hardware, or the hardware is unavailable. | The alternative of ANDROID-027 or the C-21 fallback of ANDROID-029. |
| `text_fallback_used` | A string key is missing in the active locale. | English fallback, then the stable code; the gap is reported; no raw key is shown. |

### Events

C-29 emits no on-chain event and no analytics event that carries a wallet address, an alias, a community label, a proposal, a payload, a signature, or key material. The only events it emits are accessibility announcements for a state change, an error, a freshness change, and a permission result. A permission denial and a scan cancel emit no flow event.

## Invariants

1. Every state of C-23 through C-28 has exactly one mapped route or gate surface, and no route renders a state the flow does not expose.
2. The app never writes a flow state, a draft, a consent field, or an outcome; it sends only declared intents.
3. A recomposition, a rotation, a navigation, or a multi-window change never produces a second signature, a second submission, or a second consent.
4. The mnemonic words exist only on the protected reveal surface and never in UI state, a log, a crash report, a notification, a clipboard, or a screenshot.
5. A sensitive surface is protected for its whole lifetime and leaves no content in the recents preview, a recording, or a cast.
6. Every user-visible string is externalized in English and Spanish, and no raw key or missing string is shown to the holder.
7. A stale or unavailable value is never presented as live, and no label is derived from connectivity or from a block number by C-29.
8. The permission set is closed, and no denied permission is requested or inferred.
9. A privacy field is never added to telemetry, a crash log, or a diagnostic.
10. The app selects none of the open implementation decisions and contains no protocol logic.

## Deterministic examples

**Example 1: rotation during a payment review**

Inputs: C-25 is in `reviewing`; the route is `route.payment.review`; the device rotates once.

Expected result: the route remains `route.payment.review`; the draft is unchanged; no signature is requested; the consent is still unconfirmed. See ANDROID-008 and ANDROID-018.

**Example 2: back during a signature**

Inputs: C-25 is in `signing`; the route is `route.payment.signing`; the holder presses back.

Expected result: back is denied with a visible explanation; the route and the flow state remain `signing`; no second signature and no second submission exist. See ANDROID-013.

**Example 3: permanent camera denial at a recipient scan**

Inputs: C-25 is in `drafting`; the holder starts a camera scan; the camera permission was permanently denied.

Expected result: `permission_denied_permanently` is presented with a settings entry; no scan session starts; manual canonical address entry remains available and the flow receives the same value type. See ANDROID-026 and ANDROID-027.

**Example 4: unmapped state after a flow upgrade**

Inputs: the flow reports a state named `settling`; the state-to-screen map has no row for it.

Expected result: `route.unmapped` renders a non-interactive placeholder; no holder action is offered; the route is reported as a coverage gap. See ANDROID-002 and ANDROID-003.

**Example 5: stale balance while offline**

Inputs: C-25 is in `reviewing`; the last read is a cached balance at block 41; the device is offline.

Expected result: the balance is shown with `stale` and block 41; the consent remains available when C-25 allows it; no balance is fabricated and no value is labelled fresh. See ANDROID-064 and ANDROID-069.

**Example 6: maximum font scale on a consent**

Inputs: C-28 declares the sponsorship consent fields; the system font scale is the maximum; the screen is narrow.

Expected result: every declared field is readable, the surface scrolls, and the consent and cancel actions remain reachable; no field is truncated. See ANDROID-035 and ANDROID-056.

**Example 7: capture attempt on a backup reveal**

Inputs: `surface.backup.reveal` is open with twelve words; the holder attempts a screenshot and then opens the recents overview.

Expected result: the screenshot fails; the recents snapshot shows a neutral placeholder; no word, address, or challenge appears. See ANDROID-044, ANDROID-045, and ANDROID-047.

**Example 8: unknown presentation string**

Inputs: the active locale is Spanish; the flow returns code `WALLETFLOW-999`; the Spanish key for that code is missing; the English key is also missing.

Expected result: a generic localized message, the stable code `WALLETFLOW-999`, and the recovery the flow declared are shown; no raw key and no stack trace appear. See ANDROID-054 and ANDROID-062.

**Example 9: unknown system locale**

Inputs: the system locale is French; no manual selection has ever been stored.

Expected result: the app renders in English; `route.settings` offers English and Spanish; choosing Spanish persists and applies immediately, because no sensitive surface is open. See ANDROID-050 and ANDROID-051.

**Example 10: process death during a pending payment**

Inputs: C-25 is in `pending`; the process is killed; the holder reopens the app.

Expected result: entry resolution returns to the flow's resume result, which is `pending`; the pending record is shown; no second broadcast and no new signature occur. See ANDROID-007, ANDROID-019, and ANDROID-018.

## Open decisions

These decisions remain open and are not requirements. C-29 selects none of them.

| Decision | Owner | Effect on C-29 |
|---|---|---|
| QR scanner library: ML Kit versus ZXing | `wallet/qr` and an ADR | C-29 defines the camera, still-image, permission, and feedback surfaces only. |
| Localization framework and string workflow tooling | `wallet/android-app` and an ADR | C-29 defines the languages, fallback, parity, and formatting only. |
| Minimum and target Android SDK | `wallet/android-app` and an ADR | C-29 states no API-level requirement. A need discovered later is reported as an input, not decided here. |
| EVM client and chain client library | `wallet/core` and an ADR | C-29 consumes the flow and C-21 values only. |
| Secure-storage abstraction for Android and a future iOS target | `wallet/core` and an ADR | C-29 never touches key storage and renders only the C-21 reveal delivery. |
| Dashboard-to-wallet channel: WalletConnect versus a QR handoff | `apps/dashboard`, `wallet`, and an ADR | C-29 provides channel-neutral scan and QR display surfaces and selects no pairing or session model. |
| Distribution channel, store metadata, and update policy | C-33 and C-34 | C-29 defines build type, signing, versioning, crash hygiene, and the mainnet gate only. |

Inherited gaps reported to their owners, not solved here:

- C-21 exposes no alias read, so the C-27 member list cannot show an alias. C-29 renders the list without one and does not invent a label.
- C-21 exposes proposal and vote state by identifier but no proposal enumeration, and C-26 defines no listing. C-29 therefore offers no proposal list; it offers an explicit identifier entry and the proposal handoff scan only.
- C-16 v1 defines no textual alternative for a ceremony or proposal payload. C-29 offers re-scan and still-image import instead and does not fabricate a human-readable payload.

No open decision blocks this spec. The map, the state sets, the permission set, the accessibility threshold, the sensitive set, the localization rules, the error mapping, the release scope, and the semantics contract are all decided above.

## Test map

Every planned test name contains the requirement ID it verifies. All tests are planned; none is claimed as implemented.

| Test | Requirement | Type |
|---|---|---|
| `test_android_001_route_set` | ANDROID-001 | Compose |
| `test_android_002_state_map_total` | ANDROID-002 | Compose and review |
| `test_android_003_no_invented_state` | ANDROID-003 | Unit and Compose |
| `test_android_004_state_read_only` | ANDROID-004 | Review and boundary |
| `test_android_005_surface_not_route` | ANDROID-005 | Compose |
| `test_android_006_single_host` | ANDROID-006 | Compose and integration |
| `test_android_007_entry_resolution` | ANDROID-007 | Integration |
| `test_android_008_route_stability` | ANDROID-008 | Instrumentation |
| `test_android_009_presentation_decode` | ANDROID-009 | Unit and boundary |
| `test_android_010_deep_link_denied` | ANDROID-010 | Instrumentation and security |
| `test_android_011_navigation_map` | ANDROID-011 | Compose and navigation |
| `test_android_012_back_consent` | ANDROID-012 | Compose and state |
| `test_android_013_back_in_flight` | ANDROID-013 | Compose and integration |
| `test_android_014_back_scan` | ANDROID-014 | Compose and unit |
| `test_android_015_back_reveal` | ANDROID-015 | Compose and security |
| `test_android_016_terminal_exit` | ANDROID-016 | Compose and integration |
| `test_android_017_multi_window` | ANDROID-017 | Instrumentation |
| `test_android_018_no_repeat_intent` | ANDROID-018 | Instrumentation and integration |
| `test_android_019_task_removal` | ANDROID-019 | Instrumentation and recovery |
| `test_android_020_background_owner_rule` | ANDROID-020 | Instrumentation and review |
| `test_android_021_permission_set` | ANDROID-021 | Review and instrumentation |
| `test_android_022_camera_context` | ANDROID-022 | Instrumentation |
| `test_android_023_biometric_context` | ANDROID-023 | Instrumentation and boundary |
| `test_android_024_internet` | ANDROID-024 | Review and instrumentation |
| `test_android_025_temporary_denial` | ANDROID-025 | Instrumentation |
| `test_android_026_permanent_denial` | ANDROID-026 | Instrumentation |
| `test_android_027_no_camera_alternative` | ANDROID-027 | Instrumentation and flow |
| `test_android_028_still_image` | ANDROID-028 | Instrumentation and boundary |
| `test_android_029_biometric_fallback` | ANDROID-029 | Instrumentation and security |
| `test_android_030_no_permission_inference` | ANDROID-030 | Unit and Compose |
| `test_android_031_a11y_threshold` | ANDROID-031 | Review and accessibility |
| `test_android_032_names` | ANDROID-032 | Accessibility |
| `test_android_033_focus` | ANDROID-033 | Accessibility |
| `test_android_034_switch_access` | ANDROID-034 | Accessibility |
| `test_android_035_font_scale` | ANDROID-035 | Accessibility and screenshot |
| `test_android_036_touch_targets` | ANDROID-036 | Accessibility |
| `test_android_037_contrast` | ANDROID-037 | Accessibility and review |
| `test_android_038_announcements` | ANDROID-038 | Accessibility and security |
| `test_android_039_state_announcement` | ANDROID-039 | Accessibility and integration |
| `test_android_040_qr_alternative` | ANDROID-040 | Compose and accessibility |
| `test_android_041_reduced_motion` | ANDROID-041 | Instrumentation and accessibility |
| `test_android_042_text_direction` | ANDROID-042 | Review and localization |
| `test_android_043_sensitive_set` | ANDROID-043 | Instrumentation and review |
| `test_android_044_flag_secure` | ANDROID-044 | Instrumentation |
| `test_android_045_recents` | ANDROID-045 | Instrumentation |
| `test_android_046_capture_block` | ANDROID-046 | Instrumentation and review |
| `test_android_047_words_surface_only` | ANDROID-047 | Security and instrumentation |
| `test_android_048_no_false_protection` | ANDROID-048 | Instrumentation and review |
| `test_android_049_strings_externalized` | ANDROID-049 | Review and localization |
| `test_android_050_locale_selection` | ANDROID-050 | Localization |
| `test_android_051_locale_change` | ANDROID-051 | Localization and Compose |
| `test_android_052_formatting` | ANDROID-052 | Unit and localization |
| `test_android_053_address_display` | ANDROID-053 | Unit and accessibility |
| `test_android_054_key_parity` | ANDROID-054 | Localization |
| `test_android_055_no_framework` | ANDROID-055 | Review and boundary |
| `test_android_056_consent_fields` | ANDROID-056 | Compose and boundary |
| `test_android_057_consent_explicit` | ANDROID-057 | Compose and security |
| `test_android_058_consent_content` | ANDROID-058 | Compose and boundary |
| `test_android_059_consent_cancel` | ANDROID-059 | Compose and state |
| `test_android_060_consent_protected` | ANDROID-060 | Instrumentation |
| `test_android_061_error_code` | ANDROID-061 | Compose and unit |
| `test_android_062_unknown_error` | ANDROID-062 | Compose and security |
| `test_android_063_owner_error` | ANDROID-063 | Boundary and review |
| `test_android_064_freshness` | ANDROID-064 | Compose and unit |
| `test_android_065_no_freshness_inference` | ANDROID-065 | Unit and Compose |
| `test_android_066_labels` | ANDROID-066 | Compose and boundary |
| `test_android_067_recovery` | ANDROID-067 | Compose and boundary |
| `test_android_068_denial_scope` | ANDROID-068 | Compose and state |
| `test_android_069_offline` | ANDROID-069 | Compose and offline |
| `test_android_070_release_signing` | ANDROID-070 | Build and review |
| `test_android_071_versioning` | ANDROID-071 | Build |
| `test_android_072_no_debug_affordances` | ANDROID-072 | Build and review |
| `test_android_073_crash_no_secrets` | ANDROID-073 | Unit and security |
| `test_android_074_mainnet_gate` | ANDROID-074 | Review and release |
| `test_android_075_release_boundary` | ANDROID-075 | Review and boundary |
| `test_android_076_build_info` | ANDROID-076 | Compose |
| `test_android_077_test_tags` | ANDROID-077 | Compose |
| `test_android_078_tags_and_names` | ANDROID-078 | Accessibility |
| `test_android_079_required_suites` | ANDROID-079 | Compose suite |
| `test_android_080_no_live_calls` | ANDROID-080 | Unit |
| `test_android_081_fixtures` | ANDROID-081 | Unit and review |
| `test_android_082_a11y_suite` | ANDROID-082 | Accessibility |
| `test_android_083_protection_suite` | ANDROID-083 | Instrumentation |
| `test_android_084_permission_suite` | ANDROID-084 | Instrumentation |
| `test_android_085_localization_suite` | ANDROID-085 | Localization |
| `test_android_086_e2e_boundary` | ANDROID-086 | Superseded by `test_android_093_e2e_boundary` |
| `test_android_087_protocol_boundary` | ANDROID-087 | Review and boundary |
| `test_android_088_flow_boundary` | ANDROID-088 | Review and boundary |
| `test_android_089_key_boundary` | ANDROID-089 | Security and review |
| `test_android_090_qr_boundary` | ANDROID-090 | Boundary |
| `test_android_091_channel_open` | ANDROID-091 | Review and boundary |
| `test_android_092_open_selection` | ANDROID-092 | Review and boundary |
| `test_android_093_e2e_boundary` | ANDROID-093 | Review and boundary |

## References

- [Spec convention](../README.md)
- [Capability map](../capability-map.md) (C-29)
- [Clarification log](../../clarification-log.md) (Q-258–Q-265)
- [Glossary](../../glossary.md)
- [Docs constitution](../../constitution.md)
- [`wallet/android-app/constitution.md`](../../../wallet/android-app/constitution.md)
- [`wallet/flows/constitution.md`](../../../wallet/flows/constitution.md)
- [`wallet/core/constitution.md`](../../../wallet/core/constitution.md)
- [`wallet/qr/constitution.md`](../../../wallet/qr/constitution.md)
- [Wallet instructions](../../../wallet/AGENTS.md)
- [Client architecture](../../architecture/clients.md)
- [Key flows](../../architecture/flows.md)
- [Security and trust boundaries](../../architecture/security.md)
- [Architecture decisions](../../architecture/decisions.md)
- [C-10 signed payloads](../C-10-shared-signed-payloads/spec.md)
- [C-13 SDK core bindings](../C-13-sdk-core-bindings/spec.md)
- [C-16 QR payloads](../C-16-sdk-qr-payloads/spec.md)
- [C-21 wallet core keys and signing](../C-21-wallet-core-keys-and-signing/spec.md)
- [C-22 wallet QR validation](../C-22-wallet-qr-validation/spec.md)
- [C-23 wallet onboarding](../C-23-wallet-onboarding/spec.md)
- [C-24 wallet ceremony](../C-24-wallet-ceremony/spec.md)
- [C-25 wallet payments](../C-25-wallet-payments/spec.md)
- [C-26 wallet governance](../C-26-wallet-governance/spec.md)
- [C-27 wallet membership](../C-27-wallet-membership/spec.md)
- [C-28 wallet sponsorship](../C-28-wallet-sponsorship/spec.md)
- [C-35 E2E scenarios](../C-35-e2e-scenarios/spec.md) (accepted)
