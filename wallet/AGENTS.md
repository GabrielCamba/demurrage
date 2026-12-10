# Wallet — Agent Instructions

## Scope

`wallet/` is one Kotlin Multiplatform project containing the wallet engine and the Android app. Android ships first. The workspace contains no contract source, no services, no dashboard, and no server-side code.

## Read order

1. Root `AGENTS.md`
2. `docs/constitution.md`
3. The `constitution.md` in every wallet module you will touch
4. The relevant `packages/sdk-*/constitution.md`
5. The relevant requirement spec
6. The code

If a spec or requirement ID is missing, stop and ask. Do not invent protocol behavior.

## Constitutions are binding

Read `constitution.md` in every folder you touch. Do not rely on memory or this file as a substitute.

- For a module: read `wallet/<module>/constitution.md`.
- For cross-module changes: read every affected module's constitution.
- When consuming SDK semantics: read the relevant `packages/` constitution.

A constitution wins over this file, specs, and code. If a task conflicts with a constitution, stop and report the conflict.

## Current status

No `settings.gradle.kts`, `build.gradle.kts`, `src/`, or `test/` exists yet. The commands below are the target contract for the Gradle scaffold. Until the scaffold exists, do not report them as available or passing.

## Module map

| Module | Responsibility |
|---|---|
| `core` | BIP39/keystore, account derivation, chain client, multi-community state, signing. |
| `qr` | QR payload encoding/decoding, scanner logic, strict validation, replay checks. No keys or network. |
| `flows` | State machines for ceremony, payment, proposal, and vote. Orchestrates core, QR, and SDK calls. |
| `android-app` | Jetpack Compose UI. Thin rendering of flow state; no protocol logic. |

## Dependency direction

```text
wallet/core -> packages/sdk-core
wallet/qr -> packages/sdk-qr
wallet/flows -> wallet/core + wallet/qr + packages/sdk-*
wallet/android-app -> wallet/core + wallet/qr + wallet/flows + Compose
```

Rules:

- No imports from `contracts/` source; use generated SDK bindings.
- No imports from `services/` or `apps/`.
- No imports from `android-app` into library modules.
- SDK packages never import wallet code.
- Keep common source platform-neutral; isolate Android and future iOS APIs behind `expect`/`actual` interfaces.
- The Gradle root is `wallet/`. Do not create nested Gradle builds inside modules.

## Planned layout

```text
wallet/
├── settings.gradle.kts
├── build.gradle.kts
├── gradle/
│   └── libs.versions.toml
├── core/
│   ├── build.gradle.kts
│   ├── src/
│   └── test/
├── qr/
├── flows/
└── android-app/
    ├── build.gradle.kts
    ├── src/
    └── androidTest/
```

## Commands

After the scaffold exists, use:

- `./gradlew build`
- `./gradlew test`
- `./gradlew :core:test`
- `./gradlew :qr:test`
- `./gradlew :flows:test`
- `./gradlew :android-app:assembleDebug`
- `./gradlew :android-app:connectedDebugAndroidTest`

Do not guess Gradle tasks or module names before the scaffold exists.

## Kotlin rules

- Pin all dependency versions in `gradle/libs.versions.toml`; dynamic versions are denied.
- No new dependency without an approved ADR.
- Use structured coroutines. Blocking work on the main thread is denied.
- Use SDK value types for token amounts; `Double` and `Float` are denied for value-bearing fields.
- Wallet core signs only typed, human-readable EIP-712 payloads; blind signing is denied.
- Flows are explicit state machines; undefined transitions are denied.
- QR input is untrusted; validate version, community ID, chain ID, deadline, nonce, signature, and checksum.
- No mnemonic or private key enters UI state, logs, crash reports, or analytics.
- Use allow/deny language, never white/black terminology.

## Data persistence

- Chain state is authoritative. Local balances, proposals, and membership are UX caches and must reconcile.
- Keys live only in platform secure storage. No plaintext key files.
- Wallet storage migrations are versioned and forward-only; destructive changes require an ADR.
- Backup and restore flows are explicit, tested, and never automatic.
- No server sync is a source of truth.

## Testing policy

- Unit tests make no live network calls.
- `core`: BIP39 vectors, derivation, signing, state, and Anvil integration.
- `qr`: golden vectors, round-trip, fuzz, malformed input, replay, static image fixtures.
- `flows`: every state transition, restart recovery, duplicate submission, Anvil ceremony/payment/governance integration.
- `android-app`: Compose tests for onboarding, ceremony, payment, proposal, and vote.
- Every critical path and error branch has a test.
- `./gradlew test` and the Android test tasks must pass before commit.

## Security

- Keys never leave the device and are never logged or sent to a server.
- Use the platform CSPRNG for mnemonic and key generation.
- Protect sensitive screens from screenshots; require biometric or PIN unlock where configured.
- Request only camera, internet, and biometric permissions.
- Release signing keys live in CI or a secret manager; debug keys are denied in release builds.
- No mainnet wallet release without explicit user approval and a completed security review.

## Open decisions

Do not decide these unilaterally:

- KMP-compatible EVM client and WalletConnect SDK, including future iOS support.
- Platform secure-storage abstraction: Android Keystore now, iOS Keychain later.
- QR scanner library: ML Kit versus ZXing.
- Localization framework and Spanish/English string workflow.
- Dashboard-to-wallet connection: WalletConnect versus a custom QR signing handoff.
- Minimum Android SDK and target SDK.

## Phase rule

The user is iterating agent-instruction files workspace by workspace. Do not scaffold or implement this workspace until explicitly asked.
