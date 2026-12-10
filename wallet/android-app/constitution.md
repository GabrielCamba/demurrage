# Wallet Android App Constitution

These principles are non-negotiable for everything under `wallet/android-app/`.

1. **Thin UI.** The Android app contains no protocol logic; it renders wallet/flows state and sends user intents.
2. **Minimal stack.** Kotlin + Jetpack Compose + AndroidX + Compose UI Test/Kotest; no additional dependency without an approved ADR.
3. **Secure by default.** No mnemonic or private key enters UI state, logs, or screenshots; sensitive screens use `FLAG_SECURE`; keys stay in platform secure storage.
4. **Explicit consent.** Every payment, proposal, vote, or community action shows community, amount, recipient, fee/sponsorship, and requires confirmation; blind signing is denied.
5. **Accessible and localized.** Content descriptions, scalable text, and externalized English/Spanish strings are mandatory; hardcoded UI strings are denied.
6. **Offline-first QR.** Scan and generate work without network; network-required actions show an explicit connection state.
7. **Lifecycle-safe state.** ViewModels and flow state survive rotation and process death; recomposition never duplicates a submission.
8. **Minimal permissions.** Only camera, internet, and biometrics; permissions are requested in context with a rationale; background location and contacts are denied.
9. **Critical paths are tested.** Compose UI tests cover onboarding, ceremony, payment, proposal, and vote; unit tests cover ViewModels; tests make no live network calls.
10. **Release discipline.** Release builds are signed, debug keys are denied, version code/name are set, and crash logs contain no secrets.
