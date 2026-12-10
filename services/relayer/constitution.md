# Relayer Constitution

These principles are non-negotiable for everything under `services/relayer/`.

1. **No custody.** The relayer never holds user funds or user keys; it controls only its own operational gas key.
2. **Minimal stack.** TypeScript + viem + Postgres/Redis + Vitest; no additional runtime dependency without an approved ADR.
3. **Membership-gated.** Only active DAO members are sponsored; non-members and inactive members are denied before submission.
4. **Verify before submit.** Signature, chain ID, nonce, deadline, target, selector, value, and funding budget are validated before broadcasting.
5. **Allowed targets only.** Only allowed contract and function selectors are relayed; all other targets and selectors are denied.
6. **No protocol logic.** The relayer does not decide votes, rust, membership, or spending; it submits signed user intent unchanged.
7. **Idempotent submissions.** Each submission is keyed by its user-operation hash; duplicates are denied; retries reuse the same hash; only idempotency records are persisted.
8. **Budget safety.** Every submission preflights the community budget and gas cap; insufficient budget or over-cap requests are denied; retries are bounded.
9. **Every path is tested.** Unit tests cover signature and validation; Anvil integration tests cover sponsorship, replay, expiry, allowlist denial, and budget exhaustion; unit tests make no live network calls.
10. **Safe operations.** Structured logs, metrics, alerts, and secret-manager-only keys; private keys and signed payloads are never logged or committed.
