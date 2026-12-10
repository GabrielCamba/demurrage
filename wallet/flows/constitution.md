# Wallet Flows Constitution

These principles are non-negotiable for everything under `wallet/flows/`.

1. **One flow, one state machine.** Every flow — create community, join, pay, propose, vote — is an explicit state machine; undefined transitions are denied.
2. **Minimal stack.** Kotlin Multiplatform + coroutines + Kotest; no additional dependency without an approved ADR.
3. **No key access.** Flows call wallet core signing APIs; they never read, copy, or store mnemonics or private keys.
4. **No protocol logic.** Flows orchestrate SDK calls; contract rules and rust math are never duplicated.
5. **Explicit user consent.** Every state-changing action shows community, amount, recipient, fee/sponsorship, and requires confirmation; cancel is always available.
6. **Idempotent operations.** Retries reuse the same intent and nonce; duplicate submissions are denied; a flow resumes after app restart.
7. **Offline-tolerant.** QR exchange works offline; network steps retry with bounded backoff; partial state always has a recovery path.
8. **Explicit failures.** Every failure maps to a typed error with a recovery action; silent failure is denied.
9. **Every transition is tested.** Unit tests cover every state transition; Anvil integration tests cover ceremony, payment, and governance flows; unit tests make no live network calls.
10. **Versioned flows.** Semantic versioning is mandatory; a breaking flow or payload change requires a major version and a spec update.
