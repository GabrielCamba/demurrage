# Wallet Core Constitution

These principles are non-negotiable for everything under `wallet/core/`.

1. **Keys never leave the device.** Mnemonics and private keys are generated with the platform CSPRNG, stored in platform secure storage, and never sent to a server or logged.
2. **Minimal stack.** Kotlin Multiplatform + Kotest; no additional dependency without an approved ADR. The EVM client, the WalletConnect integration, and the secure-storage abstraction remain open decisions until an ADR resolves them.
3. **Chain is truth.** Balances, membership, proposals, and rust are read from chain or indexer; local caches are UX-only and must reconcile.
4. **Multi-community by design.** One wallet supports many communities and tokens; no global-token assumption; every operation carries a community ID.
5. **Sign only explicit intent.** Every signature covers a typed, human-readable authorization shown to the user: a C-10 EIP-712 payload or a transaction from the closed operation set defined by C-21. Blind signing is denied.
6. **No protocol logic.** Wallet core does not calculate governance outcomes or rust; it uses the SDK tokenomics and proposal packages and duplicates no contract rule.
7. **Deterministic derivation.** BIP39/BIP44 paths are fixed and versioned; the same mnemonic yields the same addresses on every platform.
8. **Offline-safe secrets.** Unlocking and signing require no network call; network failures never expose keys or bypass authentication.
9. **Every path is tested.** BIP39 vectors, key derivation, signing, state, and Anvil integration tests run in CI; unit tests make no live network calls.
10. **Versioned migrations.** Wallet storage migrations are versioned and forward-only; backup and restore are tested; destructive changes require an ADR.
