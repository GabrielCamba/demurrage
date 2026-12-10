# Wallet core keys and signing

**Status:** accepted
**Area:** `WALLETCORE`
**Requirement IDs:** WALLETCORE-001–WALLETCORE-080, WALLETCORE-081
**Last updated:** 2026-12-09

## Context

The wallet is the only signer in Demurrage. `wallet/core/` owns the device-side identity, the custody of its key material, the signing of protocol authorizations and self-paid transactions, the chain client, and the multi-community local state. It owns no protocol rule, no user flow, and no user-interface decision.

C-10 owns the signed-payload domain, envelope, canonical encoding, signature validity, nonce scope, deadline, and replay denial. C-13 owns the generated bindings, domain types, canonical forms, typed failures, and deployment registry. C-11 owns the ceremony payload `CommunityConfig`; C-20 owns the sponsored `RelayIntent`; C-08 and C-09 own proposal creation, voting, and execution; C-02 owns token transfer and approve. C-21 applies and consumes those rules and does not redefine any of them.

The wallet therefore signs exactly two artifact classes:

1. **C-10 envelope signatures.** The three-party ceremony `CommunityConfig` verified at the factory, and the `RelayIntent` verified at the per-community intent consumer. The signature is a 65-byte ECDSA secp256k1 value over the C-10 digest.
2. **Self-paid transactions.** Token `transfer` and `approve` from C-02, and governance create, vote, and execute from C-08 and C-09, from a closed operation set. The signature follows the chain's transaction encoding, not the C-10 envelope.

Proposal create, vote, and execute are calls, not C-10 payload types; the sponsored form of the same calls is a C-20 `RelayIntent`. C-21 adds no payload type, no target, and no selector.

Key material is generated with the platform CSPRNG, derived deterministically, stored encrypted in platform secure storage, and never sent to a server, logged, or rendered. Unlocking and signing require no network. The chain is the source of truth; every local value is a UX cache that must reconcile. The wallet supports several communities across more than one chain: each chain has its own deployment binding and RPC endpoint set, and every operation carries the chain ID.

This spec is accepted and normative as of 2026-12-08. Requirement IDs are stable; a behavioral change creates a new ID and retires the old one.

The requirement `WALLETCORE-081` extends the read surface of `WALLETCORE-050` with the active member address set, obtained through the C-13 binding for `MEMBERSHIP-056`, so a caller can build the prospective snapshot that C-15 requires. It is additive, permissionless at the contract, and changes no signing, nonce, finality, or state rule. It is normative as of 2026-12-09, and the decision is recorded as Q-232.

## Scope and non-goals

**In scope**

- Mnemonic generation, validation, derivation, account, address, restore, and multi-community use of one identity.
- Secure storage, encryption at rest, unlock, lock, in-memory handling, backup boundary, and key lifecycle.
- The closed signed-artifact set: C-10 envelopes and self-paid transactions.
- Domain, chain ID, verifying contract, payload type, nonce, deadline, signature format, display model, user approval, and denials.
- Self-paid transaction construction, EVM account nonce, gas, broadcast, receipt, and failure handling.
- The chain client: RPC, chain-ID verification, C-13 bindings and two-step address resolution, reads, finality, reorg, cache, offline behavior, and reconciliation.
- Per-chain deployment bindings, community deployment resolution, the wallet finality depth, and submission abandonment.
- Multi-community state keyed by `(chainId, communityId)`, community selection, UX caches, pending submissions, and forward-only migrations.
- Wallet-level errors, security and privacy rules, boundaries, invariants, deterministic examples, and the planned test map.

**Non-goals**

- The EIP-712 domain, envelope, canonical encoding, signature validation, nonce scope, deadline, and replay rules. C-10 owns them; C-21 applies them.
- Domain types, canonical forms, `Result`, typed errors, generated bindings, and the deployment registry. C-13 owns them; C-21 consumes them.
- The fields of `CommunityConfig` (C-11), `RelayIntent` (C-20), proposal actions (C-08, C-09), and token transfer and approve (C-02).
- Ceremony, onboarding, payment, governance, membership, sponsorship, and UI flows (C-23–C-29).
- Ingestion, read model, and public API (C-17, C-18, C-19).
- Protocol math: rust, supply, tallies, passage, and previews (C-01–C-14).
- QR encoding, scanning, checksum, and transport replay (C-16, C-22).
- The relayer, funding, paymaster, bundler, `UserOperation`, and sponsored submission (C-07, C-20).
- Keys of the relayer, protocol owner, dashboard, or services. C-21 has no third-party custody.
- The EVM/KMP library, WalletConnect, the secure-storage provider, the module format, the package manager, the physical schema, and code.
- New on-chain events, protocol errors, or payload types.
- Secrets, private keys, mnemonics, production data, and telemetry containing addresses or aliases without an ADR.

## Actors and permissions

| Actor | Allowed | Denied |
|---|---|---|
| Wallet holder | Create or restore the wallet; unlock with device authentication; select a community; approve one displayed signing request at a time; reset the wallet after explicit confirmation | Sign without an unlocked session; sign a request whose display is incomplete; export a private key; bypass the lock |
| Wallet core | Generate and derive the account; hold key material in secure storage; validate, display, and sign the closed artifact set; resolve a deployment binding per chain and a community deployment per community; read chain state; keep UX caches and pending submissions; run forward-only migrations | Apply a protocol rule; add a payload type, target, or selector; compute rust, supply, or tallies; log or transmit key material; sign for another address |
| Secure storage | Hold the encrypted mnemonic and key material; gate access on device authentication | Expose plaintext outside an authorized operation; synchronize to a server; include key material in platform backup |
| Wallet flows (C-23–C-28) | Build the typed request and the human-readable display; own previews and the approval UX; request one signature | Read key material; sign directly; bypass the core's validation; change the request after approval |
| Android app (C-29) | Render the display model; capture approval and device authentication; protect sensitive screens | Hold keys; render the mnemonic outside the C-23 backup flow; disable the lock |
| Chain and RPC | Provide authoritative state; accept the signed transaction; report receipts | Be trusted for chain identity without verification; cause a silent chain switch |
| Relayer (C-20 boundary) | Accept and submit a signed `RelayIntent` | Hold user keys or sign for the member; consume the wallet's EVM account nonce |
| E2E (C-35) | Use fixtures, the public test mnemonic, and Anvil | Treat a fixture or cache as a source of truth; use a funded production mnemonic |

Only the wallet holder authorizes a signature. The core validates the request and produces the signature; the flows and the app never touch key material.

## State and data

| Item | Meaning |
|---|---|
| Wallet identity | The single key identity of one wallet, derived from its mnemonic. It is not per community and does not change when a community is added or removed. |
| Mnemonic record | The encrypted BIP39 mnemonic held in platform secure storage. |
| Account record | The derived EOA address and the derivation-version identifier used to produce it. |
| Unlocked session | The time-bounded state in which the wallet is allowed to sign after device authentication. |
| Signing request | A validated request to sign one C-10 envelope or one self-paid transaction, with its complete display model and the holder's approval. |
| Self-paid transaction | An EVM transaction from the wallet's EOA in the closed operation set, whose gas the wallet pays. |
| Pending submission | A record of one broadcast transaction or signed intent that awaits a receipt or a terminal failure. |
| Wallet state record | One local UX cache entry scoped to a `(chainId, communityId)` pair, tagged with the block height it was read at. |
| Community selection | The local pointer to the community currently shown. It is a UX device and never affects the key or the address. |
| State schema version | The version of the local storage layout used by migrations. |
| Deployment binding | The per-chain record resolved through the C-13 deployment registry for one `(chainId, release identity)` pair. It carries the `Deployment` view and the chain's RPC endpoint set. The wallet holds at most one binding per chain ID. |
| Community deployment | The C-13 `CommunityDeployment` view for one `CommunityId` inside a deployment binding. It carries the community address and its labeled module addresses. |
| Wallet finality depth | The per-chain confirmation depth used to label a wallet value final or provisional. C-21 owns it as an explicit input and it is distinct from the C-17 ingestion finality depth. |
| Abandoned submission | A pending submission that the holder explicitly abandoned after no receipt was observed. It is a terminal wallet state, retained for history, and is superseded by a later observed receipt. |

Address resolution has exactly two C-13 steps and no other source. The deployment is resolved by `(chainId, release identity)` through the deployment registry (SDKCORE-048, SDKCORE-049) and yields the `Deployment` view (SDKCORE-052), which carries the factory and genesis gas treasury addresses. A community-scoped module address is then resolved by `CommunityId` through the community lookup for that deployment (SDKCORE-053, SDKCORE-084, SDKCORE-090) and yields the `CommunityDeployment` view. The intent consumer is a separate factory read, `intentConsumerOf`, per Q-176 and SDKCORE-097; it is not a `CommunityDeployment` field. The wallet derives no address and scans no registry itself.

The glossary defines wallet, wallet core, secure storage, signed payload, nonce, deadline, chain ID, community ID, `CommunityId`, EIP-712, EOA, cache, source of truth, private data, finality, provisional, and reorg. This spec uses those terms and does not redefine them. It uses `CommunityId` as the 20-byte community address and always carries the chain ID as a separate input.

## Requirements

### Wallet identity

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| WALLETCORE-001 | The wallet must generate its mnemonic from the platform CSPRNG with 128 bits of entropy and must encode it as exactly 12 words from the English BIP39 wordlist with a valid BIP39 checksum. A generation that produces another word count, another wordlist, or an invalid checksum must be discarded and regenerated, and the discarded value must not be persisted or logged. | Many generations all yield 12 English words with a valid checksum and no persisted candidate; an injected generator that returns a bad word count, a non-English word, or a bad checksum is rejected and regenerated; no discarded value appears in storage or logs. | Planned unit and property test `test_walletcore_001_mnemonic_generation` (WALLETCORE-001). |
| WALLETCORE-002 | A supplied mnemonic must be accepted only when it is exactly 12 words from the English BIP39 wordlist, in the declared order, with a valid BIP39 checksum. A mnemonic with a wrong count, a word outside the wordlist, a wrong order that breaks the checksum, mixed case that changes the word, or surrounding whitespace must be denied with `InvalidMnemonic`. | The published BIP39 vectors with a valid checksum are accepted; 11, 13, and 24 words, an unknown word, a checksum-breaking swap, and a padded input are denied; no key material is derived on denial. | Planned unit test `test_walletcore_002_mnemonic_validation` (WALLETCORE-002). |
| WALLETCORE-003 | The wallet must use no BIP39 passphrase: the effective passphrase must be the empty string. A non-empty passphrase input must be denied with `PassphraseDenied`, and the core must not offer a passphrase mode. | Derivation with the empty passphrase matches the vectors; any non-empty passphrase is denied before derivation; no stored flag enables a passphrase. | Planned unit test `test_walletcore_003_no_passphrase` (WALLETCORE-003). |
| WALLETCORE-004 | The derivation must be BIP39 seed followed by BIP44 account path `m/44'/60'/0'/0/0`, with the coin type `60`, the account `0`, the change `0`, and the address index `0`. The path and its version identifier must be fixed and recorded with the account. A different path, a different account, or a different index must not be accepted as the wallet identity. | The vectors produce the expected address at the fixed path; a path variant yields a different address and is rejected as the wallet identity; the recorded derivation version matches the implemented path. | Planned unit and golden-vector test `test_walletcore_004_derivation_path` (WALLETCORE-004). |
| WALLETCORE-005 | One wallet must use exactly one EOA for every community on every chain. The core must not derive a per-community key, a per-chain key, or a second account, and must not rotate the identity when a community is added, removed, or selected. | Two communities on the same chain resolve to the same address; the same community on two chains uses the same address; adding or removing a community changes no address; a per-community derivation path is rejected. | Planned unit and integration test `test_walletcore_005_single_eoa` (WALLETCORE-005). |
| WALLETCORE-006 | The address must be derived from the secp256k1 public key as the last 20 bytes of `keccak256` of the uncompressed public key without its `0x04` prefix, and must be exposed only in the canonical lowercase `0x`-prefixed 40-hex-digit form of C-13. A checksummed, uppercase, short, long, or unprefixed form must be rejected at the boundary. | The vectors produce the expected address; an uppercase or EIP-55 mixed-case literal is rejected as a canonical value; the exposed value round-trips through the C-13 address parser. | Planned unit and golden-vector test `test_walletcore_006_address_derivation` (WALLETCORE-006). |
| WALLETCORE-007 | Restore must accept only a mnemonic and must reproduce the same account and address on any platform and any device. A restore from a private key, a keystore file, a seed of another length, or any other source must be denied. A restored wallet with an empty community list must be usable. | Restoring a vector mnemonic on a second platform yields the same address; a private-key, keystore-file, or non-BIP39 seed input is denied; a restored wallet signs before any community is added. | Planned unit and cross-platform vector test `test_walletcore_007_restore` (WALLETCORE-007). |
| WALLETCORE-008 | Raw private-key import and private-key export must be denied. The core must expose no operation that returns a private key, and must not accept one as an input. | No import or export entry point exists; a request to import or export a private key is denied; a source scan finds no private-key serialization. | Planned unit and negative test `test_walletcore_008_no_raw_key` (WALLETCORE-008). |
| WALLETCORE-009 | The core must not expose the mnemonic or key material to UI state, logs, crash reports, analytics, or a server. A user-approved backup reveal is owned by C-23 and must read the mnemonic only inside the same authorized-session and memory rules as signing. The core exposes no other read of the mnemonic. | No core operation returns the mnemonic outside the C-23 reveal request; the reveal requires an unlocked session and a user approval; every other read path is absent; no key material reaches a log or a UI model. | Planned unit, review, and security test `test_walletcore_009_mnemonic_boundary` (WALLETCORE-009). |
| WALLETCORE-010 | The wallet must hold exactly one mnemonic record per device installation. Adding, removing, or selecting a community must not create, duplicate, rotate, or re-derive the mnemonic record, and must not change the derivation version. | A wallet with several communities has one mnemonic record and one account record; removing every community leaves the identity intact; a second record is rejected. | Planned unit and invariant test `test_walletcore_010_single_identity` (WALLETCORE-010). |

### Custody and unlock

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| WALLETCORE-011 | The mnemonic record and any derived key material must be stored only in platform secure storage, encrypted at rest, and bound to the device where the platform supports binding. The core must not write key material to a plaintext file, an ordinary application store, a database, a preferences store, or a cache. | A storage audit finds key material only in secure storage; a plaintext write attempt is denied; a device that cannot provide secure storage denies wallet creation and signing with `SecureStorageUnavailable`. | Planned unit and platform integration test `test_walletcore_011_secure_storage_only` (WALLETCORE-011). |
| WALLETCORE-012 | Decrypted key material must exist only in memory, only during one authorized operation, and must be cleared when the operation ends, when the wallet locks, and when the process loses the unlocked session. A copy that outlives the operation is denied. | After a signature, the plaintext buffer is cleared; a lock clears it; no plaintext survives in a retained object; a fixture that retains it fails the check. | Planned unit and memory-lifecycle test `test_walletcore_012_memory_lifetime` (WALLETCORE-012). |
| WALLETCORE-013 | Key material must never enter UI state, logs, crash reports, analytics, error messages, telemetry, or a server request. A denial message, a stack trace, and a crash payload must contain no mnemonic, private key, signature, or decrypted seed. | Log, crash, analytics, and error captures contain no key material; a planted key in a failing path is redacted; the wallet has no telemetry dependency that can receive it. | Planned unit and security test `test_walletcore_013_no_key_leak` (WALLETCORE-013). |
| WALLETCORE-014 | Unlock must require device authentication: a biometric factor or the device credential or PIN configured by the platform. The core must deny `SigningDeniedLocked` for any signing request made without a successful authentication for the current session. | A correct authentication unlocks; a cancelled or failed authentication keeps the wallet locked; a signing attempt while locked is denied and produces no signature. | Planned unit and instrumentation test `test_walletcore_014_unlock_requires_auth` (WALLETCORE-014). |
| WALLETCORE-015 | An unlocked session must be time-bounded by a configured timeout and must be required for every signing operation and for the C-23 backup reveal. The session must not exceed its timeout, and an expired session must be treated as locked. | A signature inside the timeout succeeds; after the timeout the same request is denied; the reveal after expiry requires re-authentication. | Planned unit and boundary test `test_walletcore_015_session_timeout` (WALLETCORE-015). |
| WALLETCORE-016 | The wallet must lock when it moves to the background, when the session timeout elapses, when the failed-attempt threshold is reached, and when the holder locks it explicitly. A lock must clear decrypted material and invalidate the session. | Each trigger locks the wallet; a locked wallet denies reads of key material and signing; a background transition drops the session even before the timeout. | Planned unit and lifecycle test `test_walletcore_016_lock_triggers` (WALLETCORE-016). |
| WALLETCORE-017 | Failed unlock attempts must be bounded. At the threshold the wallet must lock, deny further attempts with `UnlockThrottled`, and require a successful device authentication to continue. A failed attempt, a throttled attempt, and a lockout must produce no signature and must not reveal whether a guessed secret was close. | Repeated failures lock at the threshold; a throttled attempt is denied; a later correct authentication unlocks; no denial message carries key material or a partial match. | Planned unit and security test `test_walletcore_017_attempt_throttle` (WALLETCORE-017). |
| WALLETCORE-018 | Unlock and signing must require no network call. A network failure, an unavailable RPC, or an unreachable API must never unlock the wallet, bypass authentication, expose key material, or block a signature that needs no chain read. | With every network primitive failing, unlock succeeds and a C-10 envelope signature for a known deployment is produced; a network error changes no authorization result. | Planned unit and no-network test `test_walletcore_018_offline_unlock_sign` (WALLETCORE-018). |
| WALLETCORE-019 | When secure storage is unavailable, corrupted, or cannot authenticate the device, the wallet must deny signing with `SecureStorageUnavailable` and must not fall back to plaintext storage, an in-memory key cache, or a weaker cipher. A lost or reset secure-storage entry must require restore from the mnemonic. | A simulated secure-storage failure denies signing; no fallback write occurs; the wallet offers no re-derivation without the mnemonic. | Planned unit and failure test `test_walletcore_019_storage_failure` (WALLETCORE-019). |
| WALLETCORE-020 | The wallet must not create a server-side, cloud, or automatic backup of key material, and must exclude its secure-storage entries from platform backup and device-transfer mechanisms. Backup and restore are explicit, user-initiated, and owned by C-23. | No upload path exists; the platform backup configuration excludes the key entries; an automatic backup attempt is denied; the only recovery path is the C-23 mnemonic flow. | Planned unit, configuration, and review test `test_walletcore_020_backup_boundary` (WALLETCORE-020). |
| WALLETCORE-021 | The wallet must expose exactly four lifecycle states: uninitialized, locked, unlocked, and reset. Creation and restore are allowed only from uninitialized; reset is allowed only from locked or unlocked after explicit holder confirmation, must destroy the secure-storage record, and must leave the wallet uninitialized. An undefined transition must be denied. | Each defined transition succeeds; an undefined transition is denied; reset removes the key material permanently and requires a new create or restore; an interrupted reset does not leave a usable partial identity. | Planned unit and state-machine test `test_walletcore_021_lifecycle` (WALLETCORE-021). |

### Signing surface

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| WALLETCORE-022 | The core must sign an EIP-712 envelope only for the closed payload type set owned by C-11 and C-20: the ceremony `CommunityConfig` and the `RelayIntent`. Any other payload type, an undeclared type, or a caller-supplied type declaration must be denied with `PayloadTypeDenied`. | Both declared types sign; a third type, an undeclared type, and a caller-supplied declaration are denied; no new type is accepted. | Planned unit and negative test `test_walletcore_022_payload_type_set` (WALLETCORE-022). |
| WALLETCORE-023 | Before signing an envelope, the core must verify the C-10 domain: `name` `Rust`, `version` `1`, the chain ID equal to the chain ID of the deployment binding selected for the request, and the verifying contract equal to the address expected for the payload type under WALLETCORE-025. A mismatch must be denied with `DomainDenied` and must not reach the signer. | The expected domain signs; a wrong name, version, chain, or verifying contract is denied; no signature is produced on denial. | Planned unit and negative test `test_walletcore_023_domain_validation` (WALLETCORE-023). |
| WALLETCORE-024 | The chain ID used for signing must come from the chain ID carried by the request and the deployment binding selected by that chain ID. It must never come from `CommunityId`, from the payload, from a QR field, or from an RPC response that disagrees with the binding. A conflict must be denied with `ChainMismatch`, and a chain with no binding must be denied with `ChainNotConfigured`. | A payload for the requested chain signs; a payload whose chain differs from the request is denied; a `CommunityId` alone never selects a chain; a caller-supplied chain ID cannot override the request; a chain without a binding is denied. | Planned unit and negative test `test_walletcore_024_chain_binding` (WALLETCORE-024). |
| WALLETCORE-025 | The verifying contract must be the factory for the ceremony payload type, taken from the selected deployment's `Deployment` view, and the per-community intent consumer for the `RelayIntent` payload type, taken from the factory `intentConsumerOf` read under the C-13 generated factory binding. Neither address is allowed to be taken from the `CommunityDeployment` view, derived locally, or hardcoded. A payload for another contract must be denied with `VerifyingContractDenied`. | The ceremony verifies only against the factory of the selected deployment; the intent verifies only against the consumer resolved by `intentConsumerOf`; a mismatched address is denied; a `CommunityDeployment` field is never used as either address. | Planned integration and negative test `test_walletcore_025_verifying_contract` (WALLETCORE-025). |
| WALLETCORE-026 | The core must pass the C-10 `nonce` and `deadline` through unchanged from the owning payload builder, must not generate, derive, increment, reuse, or replace them, and must not add either to the inner payload. A missing, zero, or expired deadline and a reused nonce are C-10 denials, surfaced unchanged. | The signed envelope carries exactly the supplied values; a zero deadline, an expired deadline, and a used nonce surface the C-10 error; the core exposes no nonce or deadline generator. | Planned unit and boundary test `test_walletcore_026_nonce_deadline_owner` (WALLETCORE-026). |
| WALLETCORE-027 | A signing request must carry a complete display model before the core signs: the payload or operation, the chain, the community when applicable, the verifying contract or target and function, the parameters that change the effect, and the expected effect. An incomplete model must be denied with `DisplayIncomplete`, and the core must not sign it. | A complete model signs; a request missing the chain, the target, the amount, the community, or the expected effect is denied; no signature is produced. | Planned unit and negative test `test_walletcore_027_display_required` (WALLETCORE-027). |
| WALLETCORE-028 | The holder must approve each signature individually, after the display model is shown. Automatic signing, pre-approved signing, a blanket approval, and an approval reused for a second request must be denied with `ApprovalRequired`. | One approval authorizes exactly one signature; a second request without a new approval is denied; a batch of two requests cannot be approved once. | Planned unit and state-machine test `test_walletcore_028_explicit_approval` (WALLETCORE-028). |
| WALLETCORE-029 | The bytes signed must be exactly the bytes validated and displayed. A request mutated after approval, a re-encoded payload, a changed parameter, a changed chain, or a changed target must be denied with `RequestMutated` and must produce no signature. | A post-approval field change is detected and denied; the approved request signs; no alternative encoding is signed. | Planned unit and invariant test `test_walletcore_029_approved_bytes` (WALLETCORE-029). |
| WALLETCORE-030 | An envelope signature must be a 65-byte ECDSA secp256k1 value in `r`, `s`, `v` order, with `r` and `s` in the open interval below the curve order, low `s`, and `v` exactly 27 or 28, over the C-10 digest. A 64-byte, 66-byte, EIP-2098, high-`s`, `v` 0 or 1, ERC-1271, ERC-6492, multisig, or smart-account form must be denied. | The produced value is 65 bytes, low-`s`, and `v` 27 or 28, and recovers the wallet address; each other form is denied; no contract-signature scheme exists. | Planned unit, golden-vector, and negative test `test_walletcore_030_envelope_signature_format` (WALLETCORE-030). |
| WALLETCORE-031 | The recovered signer of every signature must be the wallet's own account address. A request that names another signer, another member, or another address must be denied with `SignerNotWallet`. | The wallet's address signs; a request naming another member is denied; the core never signs with a key that is not the wallet identity. | Planned unit and negative test `test_walletcore_031_signer_is_wallet` (WALLETCORE-031). |
| WALLETCORE-032 | A self-paid transaction must be exactly one operation from the closed set: token `transfer`, token `approve`, governance create, governance vote, or governance execute. Any other target, selector, operation, batch, multi-call, `delegatecall`, self-call, fallback, or upgrade call must be denied with `OperationDenied`. | Each allowed operation signs; every other target, selector, and call form is denied; no denied operation produces a transaction. | Planned unit and fuzz test `test_walletcore_032_operation_set` (WALLETCORE-032). |
| WALLETCORE-033 | The calldata of a self-paid transaction must be produced by the C-13 generated binding for the declared target and selector; a governance action must use the C-15 canonical action payload inside the C-13 creation encoding. The core must decode the supplied calldata, recompute the canonical encoding, and compare it before signing. A mismatch, trailing bytes, or an undecodable payload must be denied with `CalldataMismatch`. | Exact calldata signs; a changed argument, an extra byte, a trailing byte, and an undecodable payload are denied; the core computes no selector of its own. | Planned unit and negative test `test_walletcore_033_calldata_binding` (WALLETCORE-033). |
| WALLETCORE-034 | The display model of a self-paid transaction must show the chain, the community, the target contract and function, the recipient or action parameters, the token amount or proposal choice, the expected effect, and the maximum native gas cost. An incomplete model must be denied with `DisplayIncomplete`. | A transfer displays recipient and amount plus gas; a vote displays the proposal and choice; a missing amount, choice, target, or gas bound is denied. | Planned unit and negative test `test_walletcore_034_transaction_display` (WALLETCORE-034). |
| WALLETCORE-035 | A self-paid transaction signature must follow the chain's transaction encoding for an EOA and must not be presented as a C-10 signature. Its account nonce must be the EVM account nonce read from the chain under WALLETCORE-039 and must not be a C-10 nonce or a locally invented sequence. | A produced transaction verifies on chain and recovers the wallet address; the digest is not the C-10 digest; the nonce equals the chain account nonce; a C-10 nonce is never used as the account nonce. | Planned integration and vector test `test_walletcore_035_transaction_signature` (WALLETCORE-035). |
| WALLETCORE-036 | Blind signing must be denied. The core must deny any request whose effect the holder cannot inspect, any arbitrary typed data, any arbitrary calldata, any unknown selector, any request without a display model, and any request whose payload type or operation is outside the closed sets. | An opaque payload, a generic typed-data request, an arbitrary-calldata request, and an unknown selector are each denied; no denial produces a signature. | Planned unit and negative test `test_walletcore_036_blind_signing_denied` (WALLETCORE-036). |
| WALLETCORE-037 | A signing request received while the wallet is locked, uninitialized, or reset must be denied with `SigningDeniedLocked` and must produce no partial signature, no signature share, and no key-derived value. | Each non-unlocked state denies; no output byte carries key material; after unlock the same request succeeds. | Planned unit and state test `test_walletcore_037_locked_denial` (WALLETCORE-037). |
| WALLETCORE-038 | Every signing denial must be atomic: no signature is produced, no nonce or counter is consumed, no pending submission is created, and no cached state changes. | Each denial leaves the wallet state, the pending set, and the cache unchanged; a later valid request succeeds; a denial emits no event. | Planned unit and invariant test `test_walletcore_038_denial_atomicity` (WALLETCORE-038). |

### Self-paid transactions

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| WALLETCORE-039 | The EVM account nonce must be read from the chain for the wallet account immediately before signing or broadcast. The core must not reuse a nonce for two in-flight transactions, must not invent or increment a nonce without a chain read, and must allow a replacement only with the same account nonce and a new explicit holder approval. | Two sequential transactions use consecutive chain nonces; a duplicate in-flight nonce is denied; a replacement keeps the same nonce and requires a new approval; no locally sequenced nonce is used. | Planned integration test `test_walletcore_039_account_nonce` (WALLETCORE-039). |
| WALLETCORE-040 | The core must estimate gas before approval, must display the maximum native gas cost, and must deny with `InsufficientNativeBalance` when the wallet's native balance cannot cover the estimated maximum. An estimate failure must be surfaced as `GasEstimateFailed` and must not produce a transaction with a guessed limit. | A sufficient balance signs; an insufficient balance is denied before approval; a failed estimate is surfaced and produces no transaction; the displayed cost is at least the estimated maximum. | Planned unit and integration test `test_walletcore_040_gas_and_balance` (WALLETCORE-040). |
| WALLETCORE-041 | The core must verify the RPC-reported chain ID against the deployment binding selected by the transaction's chain ID before broadcast and must deny with `ChainMismatch` on any disagreement. A transaction must be broadcast only after approval and only on the chain of its binding; a denial must send no transaction. | A matching chain broadcasts; a wrong chain ID is denied before sending; no transaction is sent on denial; no silent switch to the RPC's chain or to another binding occurs. | Planned unit and integration test `test_walletcore_041_broadcast_chain` (WALLETCORE-041). |
| WALLETCORE-042 | After broadcast, the core must track the receipt to the finality depth configured for that chain under WALLETCORE-079, must report the transaction as provisional until that depth, and must report it as final only at or beyond the depth. A transaction without a receipt must remain pending. | A receipt above the depth is provisional; the same transaction becomes final at the depth; a missing receipt stays pending; no provisional transaction is reported as final. | Planned integration test `test_walletcore_042_receipt_finality` (WALLETCORE-042). |
| WALLETCORE-043 | The core must classify a terminal outcome as confirmed, reverted, replaced, dropped, or timed out. It must not resubmit with a new nonce, must not raise the fee, and must not create a second transaction without a new explicit holder approval. | A successful receipt is confirmed; a reverted receipt is reverted; a replacement and a drop are detected; a timeout is reported; no automatic resubmission occurs. | Planned integration and failure test `test_walletcore_043_outcome_classification` (WALLETCORE-043). |
| WALLETCORE-044 | A chain revert must be decoded through the C-13 typed failure for the target binding and displayed with its owner error and decoded fields. The core must not invent a protocol error, rename an owner error, or replace a revert with a wallet error. | A C-02 `ZeroAddress` revert surfaces as the C-13 contract error with its fields; an unknown selector surfaces unchanged; no wallet error replaces a protocol error. | Planned integration test `test_walletcore_044_revert_surfacing` (WALLETCORE-044). |
| WALLETCORE-045 | The sponsored path must remain owned by C-20. The core must sign a `RelayIntent` and must not submit it to a relayer, must not authenticate a relayer, and must not treat a sponsored submission as a self-paid transaction. A sponsored intent must not consume the wallet's EVM account nonce. | The core produces the intent signature only; no relayer call exists in the core; a sponsored intent leaves the account nonce unchanged; a self-paid transaction uses the account nonce. | Planned boundary and integration test `test_walletcore_045_sponsored_boundary` (WALLETCORE-045). |
| WALLETCORE-046 | A broadcast transaction must be recorded as a pending submission and must remain recorded until it reaches a terminal outcome or the holder abandons it under WALLETCORE-080. On refresh the core must reconcile the record with the chain by transaction hash and account nonce. | A broadcast transaction appears in the pending set; a restart preserves it; reconciliation resolves a confirmed and a dropped record; an abandoned record is excluded from active reconciliation but retained, and is superseded by a later receipt. | Planned integration and restart test `test_walletcore_046_pending_submission` (WALLETCORE-046). |

### Chain client

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| WALLETCORE-047 | The chain client must read from the RPC endpoint set of the deployment binding selected by the operation's chain ID and must verify the reported chain ID at connection and before every write. An endpoint that reports another chain ID must be excluded. When no configured endpoint reports the binding's chain ID, the binding is unavailable, the read or write is denied with `RpcChainMismatch`, and the client must not silently switch to the reported chain. | The binding's chain connects and writes; an endpoint on another chain is excluded; when no endpoint matches, the operation is denied; no automatic chain switch occurs; the binding is not overwritten. | Planned unit and integration test `test_walletcore_047_chain_verification` (WALLETCORE-047). |
| WALLETCORE-048 | When several endpoints of one deployment binding are configured, the wallet must use a value only when the responding endpoints agree on the decoded value. A disagreement must make the value unavailable for authoritative use and must deny a write; the wallet must not pick the first response, a majority, a cached value, or any other single response as truth. | Agreeing endpoints produce a value; disagreeing endpoints yield an unavailable value and no write; the wallet does not choose the first, a majority, or a cached value; retrying does not turn a disagreement into a value. | Planned integration and failure test `test_walletcore_048_rpc_disagreement` (WALLETCORE-048). |
| WALLETCORE-049 | Every chain read or write must first resolve the deployment for the operation's chain ID and release identity through the C-13 deployment registry and must use the C-13 generated binding for the target contract. A missing entry, an invalid release identity, an ABI/deployment version mismatch, or an invalid registry entry must surface the C-13 failure unchanged; the wallet must not fall back to a hardcoded address, another release identity, or another chain. | The registry entry resolves and the binding decodes; each C-13 failure surfaces unchanged; no hardcoded or fallback address is used; an entry for another chain or release is never reused. | Planned unit and integration test `test_walletcore_049_deployment_binding` (WALLETCORE-049). |
| WALLETCORE-050 | The chain client must expose only reads that the wallet needs: token name, symbol, decimals, balance, allowance, total supply, membership status and approved value, proposal and vote state, treasury and funding state, community configuration, intent consumer resolution, and block data. It must not compute rust, supply, tallies, passage, or a preview; those are read from chain or from C-14. | Each listed read returns the chain value; no exported operation computes rust, supply, a tally, or a preview; removing the tokenomics package changes no read. | Planned unit and boundary test `test_walletcore_050_read_surface` (WALLETCORE-050). |
| WALLETCORE-081 | The chain client must expose a read of the complete active member address set for one community at one block, obtained through the C-13 generated binding for the `MEMBERSHIP-056` read, returning every address exactly once in the order the binding returns them and carrying the block number and block timestamp at which they were read. The read must be complete or unavailable: an empty set for a community with no active members is available and empty, while a failed, undecodable, truncated, or partial read must be unavailable and must never be served as a set. The read must not compute membership, filter an address, add the wallet address, read an alias, or read an approved value. | A complete set is returned with its block reference; a zero-member community returns an available empty set; each failed, undecodable, or partial read is unavailable; the wallet address is not injected; no alias, value, or membership computation appears. | Planned unit, integration, and failure test `test_walletcore_081_active_member_set` (WALLETCORE-081). |
| WALLETCORE-051 | A chain value must be labeled provisional until the finality depth configured for that chain under WALLETCORE-079 is reached and final at or beyond it. The core must not present a provisional value as final, must not claim finality when no depth is configured, and must not reimplement the C-17 ingestion finality computation. | A value above the depth is provisional; the same value becomes final at the depth; an absent depth yields no finality claim; no ingestion head is computed. | Planned unit and integration test `test_walletcore_051_finality_label` (WALLETCORE-051). |
| WALLETCORE-052 | After a reorg the core must replace provisional values with the canonical chain values and must not keep a replaced provisional value as current. A reorg that would change a value already labeled final must be surfaced as a critical inconsistency and must require a fresh read, not a silent overwrite. | A replaced provisional block updates the label and value; a final-height change raises the critical inconsistency; no stale provisional value is served as current. | Planned integration and reorg test `test_walletcore_052_reorg` (WALLETCORE-052). |
| WALLETCORE-053 | A local value must be a UX cache only: discardable, rebuildable from chain, never authoritative, and invalidated when the chain ID, the community, the release identity, or the state schema version changes. A cache hit must not bypass a chain read required for a write. | Deleting the cache changes no authoritative result after a rebuild; a deployment or schema change invalidates it; a write still reads chain state. | Planned unit and invariant test `test_walletcore_053_cache_policy` (WALLETCORE-053). |
| WALLETCORE-054 | Offline mode must cover QR exchange and signing and must not cover reads or confirmation. While offline the core must not fabricate a balance, a membership, a proposal, a receipt, or a finality label; it must serve only a cache entry with its original block height and must mark it stale. | Offline signing succeeds; an offline read serves a stale-marked cache entry or unavailable; no receipt or finality is invented; no write is broadcast. | Planned unit and offline test `test_walletcore_054_offline` (WALLETCORE-054). |
| WALLETCORE-055 | On refresh the core must reconcile every cached value and every pending submission with chain state. Chain state must win over the cache, a pending submission must resolve by hash and nonce, and a conflict must update the cache rather than preserve the stale value. | A cached balance that differs from chain is replaced; a pending transaction resolves; no stale value survives reconciliation; the reconciliation emits no protocol effect. | Planned integration test `test_walletcore_055_reconciliation` (WALLETCORE-055). |
| WALLETCORE-056 | Every cached value must carry the block number and block timestamp at which it was read. A displayed cached value without its block reference must be denied. | Each cache entry exposes its block number and timestamp; a value without them is denied; a refreshed value carries the new block reference. | Planned unit test `test_walletcore_056_cache_provenance` (WALLETCORE-056). |
| WALLETCORE-057 | An RPC response that is malformed, empty, undecodable, or inconsistent with the requested method must be denied with `RpcResponseInvalid`, and no partial value is allowed to be used. | A truncated or malformed response is denied; no partial value reaches the cache; a valid response decodes completely. | Planned unit and fuzz test `test_walletcore_057_rpc_response` (WALLETCORE-057). |
| WALLETCORE-058 | The core must not treat a server, an API response, or a synchronized store as a source of truth. The C-19 API is allowed to be read for indexed discovery only, and chain state must win over any API value on conflict. | An API value that conflicts with chain loses; a service outage degrades discovery only; no write is authorized from an API value. | Planned integration and boundary test `test_walletcore_058_no_server_truth` (WALLETCORE-058). |

### Multi-community state

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| WALLETCORE-059 | Every wallet state record must be keyed by the pair `(chainId, communityId)`. The core must not use a global token assumption, must not key a record by community alone, and must not merge two communities that share a label. | Two communities on one chain have distinct records; the same community ID on two chains has distinct records; a community-only key is rejected. | Planned unit and invariant test `test_walletcore_059_state_key` (WALLETCORE-059). |
| WALLETCORE-060 | Community selection must be local UX state per device. Selecting, switching, or deselecting a community must not change the mnemonic, the account, the address, or any signature, and must not require re-derivation. | Switching communities changes no address and no key state; a signature after switching recovers the same address; selection is absent from the signed bytes. | Planned unit and integration test `test_walletcore_060_community_selection` (WALLETCORE-060). |
| WALLETCORE-061 | Each `(chainId, communityId)` record must isolate its cache: a balance, a membership, a proposal, a vote, and a funding value of one community must never be served for another, even when the addresses or labels look similar. | A value written for community A is absent for community B; a cross-community read returns unavailable; no merge occurs. | Planned unit and isolation test `test_walletcore_061_cache_isolation` (WALLETCORE-061). |
| WALLETCORE-062 | A pending submission must be keyed by `(chainId, communityId, transaction hash)` for a self-paid transaction and by `(chainId, communityId, user-operation hash)` for a sponsored intent. A pending record must not be shared across communities or chains. | Each submission appears only under its own key; the same hash on two chains yields two records; a cross-community lookup returns none. | Planned unit and integration test `test_walletcore_062_pending_key` (WALLETCORE-062). |
| WALLETCORE-063 | Wallet storage migrations must be versioned and forward-only. A destructive migration requires an ADR. A migration failure must fail closed: the wallet must remain locked or uninitialized, must not serve a partially migrated record, and must not sign. | Each version step applies once in order; a downgrade is denied; a failed migration leaves the wallet locked and no partial record is served. | Planned unit and migration test `test_walletcore_063_migrations` (WALLETCORE-063). |
| WALLETCORE-064 | The stored state schema version must be recorded and compared at startup. A version newer than the running wallet must deny writes with `StateVersionUnsupported` and must not overwrite or reinterpret the record. | A current version loads; a newer version denies writes; the record is not modified; a supported upgrade applies its migration. | Planned unit and compatibility test `test_walletcore_064_schema_version` (WALLETCORE-064). |
| WALLETCORE-065 | Removing a community must delete only that community's UX cache and pending records, after any in-flight submission reaches a terminal outcome or is explicitly abandoned under WALLETCORE-080. Key material, the account, and other communities must remain unchanged. | Removing a community deletes only its records; the address and other communities are intact; an in-flight submission blocks deletion until it reaches a terminal state. | Planned unit and integration test `test_walletcore_065_community_removal` (WALLETCORE-065). |
| WALLETCORE-066 | The wallet must support many communities on one or more chains with one identity, and must not exchange, swap, bridge, or convert value between communities. A requested cross-community exchange must be denied. | Several communities coexist with one address; no exchange operation exists; a cross-community transfer request is denied. | Planned unit and boundary test `test_walletcore_066_multi_community` (WALLETCORE-066). |

### Errors, security, and boundaries

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| WALLETCORE-067 | A wallet failure must be a typed wallet error with a stable category, distinct from a protocol error and from a C-13 decoded contract failure. A protocol error must be surfaced unchanged, and a wallet error message must contain no key material, mnemonic, signature, calldata, or raw secret. | Each wallet failure has its own category; a C-10 or contract error is not renamed; no error text contains a secret or a raw payload. | Planned unit and security test `test_walletcore_067_error_surface` (WALLETCORE-067). |
| WALLETCORE-068 | When more than one signing precondition fails, the first failing check must determine the error, in this order: wallet state; deployment binding and chain; payload type or operation; domain or target and selector; display completeness; approval; calldata comparison; signature production. | Overlapping failures report the earliest category; a locked wallet with a wrong chain reports the wallet-state error; an incomplete display with a wrong domain reports the domain error. | Planned unit and fuzz test `test_walletcore_068_denial_precedence` (WALLETCORE-068). |
| WALLETCORE-069 | The wallet must not emit telemetry or analytics containing addresses, aliases, community IDs, proposal content, payloads, signatures, or key material without an approved ADR. A crash report must exclude the same fields. | No event carries the listed fields; a planted address or alias is absent from crashes and analytics; the wallet has no telemetry dependency that receives them. | Planned unit and review test `test_walletcore_069_no_telemetry` (WALLETCORE-069). |
| WALLETCORE-070 | The core must never render or return a mnemonic, private key, or decrypted seed as part of a signing display, and must keep the display model free of key material. Screenshot protection, secure-screen flags, and the presentation of the display are owned by C-29. | No display model contains key material; a signature display shows only the operation and its effect; screenshot policy is not defined here. | Planned unit and boundary test `test_walletcore_070_display_secrets` (WALLETCORE-070). |
| WALLETCORE-071 | C-10 must own the EIP-712 domain, envelope, canonical encoding, signature validity, nonce, deadline, and replay. C-21 must apply those rules and must not redefine, relax, or restate them; a C-10 denial must be surfaced unchanged. | A review finds no redefined C-10 rule; each C-10 denial appears with its C-10 error; changing a C-10 rule changes no C-21 requirement. | Planned review and boundary test `test_walletcore_071_c10_boundary` (WALLETCORE-071). |
| WALLETCORE-072 | C-13 must own the generated bindings, domain types, canonical forms, typed errors, and deployment registry. C-21 must consume the generated bindings and must not hand-write a binding, a domain type, or an address registry. The Kotlin binding output is an implementation artifact of C-33 and C-34. | No hand-written binding exists in the wallet; the consumed types match C-13 canonical forms; a missing generated binding denies the build, not a runtime fallback. | Planned review, boundary, and dependency test `test_walletcore_072_c13_boundary` (WALLETCORE-072). |
| WALLETCORE-073 | C-11, C-20, C-09, and C-02 must own the fields of `CommunityConfig`, `RelayIntent`, proposal action payloads, and token transfer and approve. C-08 owns the proposal lifecycle and fixes no action field. C-21 must sign those artifacts without adding, removing, renaming, reordering, or reinterpreting a field. | A review finds no payload field defined in C-21; the signed artifact equals the owner's encoding; a proposal action field change is a change to C-09, not C-08 or C-21. | Planned review and boundary test `test_walletcore_073_payload_owner_boundary` (WALLETCORE-073). |
| WALLETCORE-074 | C-19 must own the public API surface, pagination, freshness envelope, and public errors. C-21 is allowed to read the API for indexed discovery only and must not define a route, a cursor, or an API response shape. | No API route or envelope is defined in C-21; an API read is treated as a cache; a conflict with chain loses. | Planned review and boundary test `test_walletcore_074_api_boundary` (WALLETCORE-074). |
| WALLETCORE-075 | C-23–C-29 must own onboarding, recovery and backup, ceremony, payment, governance, membership, sponsorship, and Android UI. C-21 must own only generation, derivation, custody, signing, chain client, and multi-community state, and must not define a screen, a flow transition, or a preview. | The spec defines no screen or flow; a request for onboarding or payment behavior resolves to C-23–C-28; backup UX is not defined here. | Planned review and boundary test `test_walletcore_075_flow_boundary` (WALLETCORE-075). |
| WALLETCORE-076 | C-32–C-35 must own the local stack, deployment artifacts, CI gates, and cross-stack scenarios. C-21 must not define a stack, an artifact schema, a CI configuration, or an E2E scenario; it is allowed to cite the C-33 artifacts as the source of addresses. | The spec contains no stack, artifact schema, or CI gate; addresses are consumed from the C-13 registry; E2E scenarios are not defined here. | Planned review and boundary test `test_walletcore_076_infra_boundary` (WALLETCORE-076). |

### Address resolution, multi-chain, and finality

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| WALLETCORE-077 | A community-scoped read or write must resolve the community's module addresses from the C-13 `CommunityDeployment` view for the requested `CommunityId` inside the deployment binding selected by the chain ID, and must use each address only in its labeled role. A community absent from that deployment must surface the C-13 community-not-found failure unchanged; the wallet must not derive an address, scan the factory registry, or substitute another community. The `CommunityDeployment` view must not supply the factory or the intent consumer. | A present community resolves token, membership, treasury, governance, and funding as labeled; an absent community surfaces community-not-found; no address is derived or scanned; the factory and consumer are never taken from the view. | Planned integration and negative test `test_walletcore_077_community_addresses` (WALLETCORE-077). |
| WALLETCORE-078 | Deployment bindings must be keyed by chain ID, with at most one binding per chain ID. Every operation must carry a chain ID, and the wallet must select the binding and its RPC endpoint set by that chain ID. The wallet must not hold a single global binding, must infer no chain from `CommunityId`, and must not apply one chain's addresses, release identity, or endpoints to another chain. | Two chains each resolve their own binding; an operation on chain B never uses chain A's addresses or endpoints; a second binding for the same chain is rejected; a chain without a binding is denied with `ChainNotConfigured`. | Planned unit and integration test `test_walletcore_078_chain_bindings` (WALLETCORE-078). |
| WALLETCORE-079 | The finality depth used to label wallet values must be an explicit per-chain wallet configuration input with no universal default, owned by C-21 and distinct from the C-17 ingestion finality depth. When no depth is configured for a chain, the wallet must report finality as unavailable and must not label any value final. A depth change must apply to values read after the change and must not retroactively relabel a stored value. | A configured depth labels values; an absent depth yields unavailable finality and no final label; a depth change does not relabel stored final values; no C-17 ingestion value is read. | Planned unit and integration test `test_walletcore_079_wallet_finality_depth` (WALLETCORE-079). |
| WALLETCORE-080 | The holder must be allowed to abandon a pending submission only when no receipt has been observed, no successful broadcast is confirmed, and the submission has not reached another terminal outcome under WALLETCORE-043. Abandonment must require an explicit holder confirmation and must move the record to the terminal `abandoned` state; a submission with an observed receipt or a confirmed broadcast must be denied with `AbandonDenied`. An abandoned record must be excluded from active reconciliation and retained for history; if a receipt is later observed, the submission must be reclassified as confirmed or reverted and must supersede the abandonment. No other transition to `abandoned` is allowed. | A submission with no receipt and no other terminal outcome abandons after confirmation; a submission with a receipt or a confirmed broadcast is denied with `AbandonDenied`; a later receipt reclassifies and supersedes; the record remains in history; no silent abandonment occurs. | Planned integration and state-machine test `test_walletcore_080_abandonment` (WALLETCORE-080). |

## Errors and events

### Errors

Wallet failures are typed wallet categories. They are not protocol errors and do not replace a C-10 or C-13 error. When a C-10 check or a contract revert fails, the owner error is surfaced unchanged; the wallet categories below cover only pre-sign validation, custody, local state, and transport.

| Error | Raised when | State after denial |
|---|---|---|
| `InvalidMnemonic` | A supplied mnemonic has a wrong word count, a word outside the English BIP39 wordlist, or an invalid checksum. | No key material is derived; no identity is created. |
| `PassphraseDenied` | A non-empty BIP39 passphrase is supplied. | No derivation occurs. |
| `SecureStorageUnavailable` | Platform secure storage is missing, corrupted, or unable to authenticate the device. | No key material is written or read; signing is denied. |
| `SigningDeniedLocked` | A signing request arrives while the wallet is uninitialized, locked, or reset. | No signature, no signature share, no key-derived value. |
| `UnlockThrottled` | The failed-attempt threshold is reached. | The wallet stays locked until a successful device authentication. |
| `PayloadTypeDenied` | The requested EIP-712 payload type is outside the ceremony and `RelayIntent` set. | No signature; no nonce consumed. |
| `DomainDenied` | The C-10 domain name, version, chain ID, or verifying contract does not match the deployment binding. | No signature; no nonce consumed. |
| `ChainMismatch` | The chain ID in the request or the RPC response differs from the deployment binding. | No signature and no broadcast. |
| `VerifyingContractDenied` | The requested verifying contract is not the factory for the ceremony type or the resolved intent consumer for the intent type. | No signature. |
| `DisplayIncomplete` | The request lacks the operation, chain, community, target, parameters, expected effect, or gas bound required by its class. | No signature. |
| `ApprovalRequired` | No fresh holder approval exists for this request, or one approval is reused for a second request. | No signature. |
| `RequestMutated` | The request changed after approval. | No signature. |
| `SignerNotWallet` | The request names a signer other than the wallet's own address. | No signature. |
| `OperationDenied` | The self-paid target, selector, operation, or call form is outside the closed set. | No signature and no broadcast. |
| `CalldataMismatch` | The supplied calldata does not match the canonical encoding for the target and selector, or it carries trailing or undecodable bytes. | No signature. |
| `SigningDeniedBlind` | The request is blind, has no inspectable effect, or uses an unsupported signing scheme. | No signature. |
| `InsufficientNativeBalance` | The native balance cannot cover the estimated maximum gas cost. | No signature and no broadcast. |
| `GasEstimateFailed` | Gas estimation fails or returns no usable bound. | No transaction is produced. |
| `RpcChainMismatch` | The RPC reports a chain ID that differs from the deployment binding. | No read is used as truth and no write is sent. |
| `RpcResponseInvalid` | An RPC response is malformed, empty, or undecodable. | No partial value is cached or used. |
| `ChainNotConfigured` | No deployment binding exists for the requested chain ID. | No read or write; no fallback chain or address is used. |
| `AbandonDenied` | The holder attempts to abandon a submission that has an observed receipt or a confirmed broadcast. | The record keeps its current state; no abandonment occurs. |
| `StateVersionUnsupported` | The stored state schema version is newer than the running wallet. | Writes are denied; the record is not modified. |
| `MigrationFailed` | A storage migration cannot complete. | The wallet stays locked or uninitialized; no partial record is served. |

A C-10 denial (`InvalidDomain`, `ExpiredPayload`, `NonceAlreadyUsed`, `InvalidSignatureFormat`, or any other SHARED error) and a C-13 decoded contract failure are surfaced with their owner name and fields and are not wrapped in a wallet category. A C-13 deployment-not-found, community-not-found, version-mismatch, or input-rejection failure is likewise surfaced unchanged under WALLETCORE-049 and WALLETCORE-077 and is not replaced by `ChainNotConfigured`.

### Events

The wallet emits no on-chain event and defines no new event. A signature, a broadcast transaction, a receipt, and a local cache update emit nothing; the on-chain effect and its events belong to the consumer or target contract.

## Invariants

1. **Keys never leave the device.** Key material is generated locally, stored only in platform secure storage, and never logged, rendered, synchronized, or sent to a server. See WALLETCORE-011 through WALLETCORE-013 and WALLETCORE-020.
2. **Deterministic identity.** The same mnemonic always yields the same account and address at the fixed derivation path on every platform. See WALLETCORE-004 through WALLETCORE-007.
3. **One identity across communities.** One wallet uses one EOA for every community and chain, and community state never changes the key. See WALLETCORE-005 and WALLETCORE-010.
4. **Offline secrets.** Unlock and signing require no network, and no network failure unlocks, bypasses authentication, or exposes a key. See WALLETCORE-018.
5. **Chain is truth.** Every local value is a discardable UX cache with a block reference, reconciled against chain state. See WALLETCORE-053 through WALLETCORE-058.
6. **No protocol math.** The core never computes rust, supply, tallies, passage, or a preview. See WALLETCORE-050.
7. **Closed signing surface.** Only the two C-10 payload types and the five self-paid operations are signable; no blind signing and no arbitrary typed data or calldata. See WALLETCORE-022, WALLETCORE-032, and WALLETCORE-036.
8. **Owner nonce and deadline.** C-10 payloads carry the owner's nonce and deadline unchanged; a self-paid transaction carries the EVM account nonce. See WALLETCORE-026 and WALLETCORE-039.
9. **Approved bytes.** The signed bytes are exactly the validated and displayed bytes. See WALLETCORE-027 through WALLETCORE-029.
10. **Denials are inert.** A denied request produces no signature, consumes no nonce, and changes no state. See WALLETCORE-038.
11. **Community isolation.** State is keyed by `(chainId, communityId)` and never mixed. See WALLETCORE-059 through WALLETCORE-062.
12. **Forward-only state.** Migrations are versioned and forward-only, and a failed migration fails closed. See WALLETCORE-063 and WALLETCORE-064.
13. **No server backup and no server truth.** No cloud copy of key material exists, and no service value overrides chain state. See WALLETCORE-020 and WALLETCORE-058.
14. **Per-chain bindings and owned finality.** A binding exists per chain ID, an operation selects it by its chain ID, and the finality label uses the wallet depth configured for that chain. See WALLETCORE-078 and WALLETCORE-079.
15. **Two-step address resolution.** A deployment address comes from the `Deployment` view and a community module address from the `CommunityDeployment` view; the intent consumer comes from the factory read. See WALLETCORE-025, WALLETCORE-049, and WALLETCORE-077.

## Deterministic examples

The examples use public, test-only fixtures. `M1` is the published Anvil/Hardhat default test mnemonic, which is never funded on a production network and is never a real secret. `M2` is the published BIP39 test vector whose first account is well known. Neither mnemonic is printed in this document; both are fixed fixtures supplied by the test suite.

| # | Input | Expected result |
|---|---|---|
| 1 | `M1`, empty passphrase, path `m/44'/60'/0'/0/0`, chain `31337`. | Address `0xf39fd6e51aad88f6f4ce6ab8827279cfffb92266`, exposed in canonical lowercase form. |
| 2 | `M2`, empty passphrase, same path, another platform. | Address `0x9858efd232b4033e47d90003d41ec34ecaeda94`; identical to the first platform. |
| 3 | Restore `M1` on a fresh device, then add community A and community B. | The account and address are unchanged; two state records exist under `(31337, A)` and `(31337, B)`; one mnemonic record exists. |
| 4 | Locked wallet, holder authenticates with the device credential, then signs a ceremony payload inside the timeout. | Unlocked session created; signature produced; after the timeout the next signing request is denied with `SigningDeniedLocked`. |
| 5 | Ceremony on chain `31337`, factory `0x5fbdb2315678afecb367f032d93f642f64180aa3`, three signers including `0xf39f…2266`, nonce `7`, deadline `2000000000`, valid `CommunityConfig` hash. | A 65-byte low-`s` signature with `v` 27 or 28 that recovers `0xf39f…2266`; the display shows name, symbol, rust rate, three members, and the governance and funding values. |
| 6 | `RelayIntent` on chain `31337`, member `0xf39f…2266`, community `0xe7f1…aa3`, token target, selector `0xa9059cbb`, value `0`, valid calldata hash, gas limit `120000`, nonce `8`, deadline `2000000000`. | Signature recovers the member; the core submits nothing; the wallet's EVM account nonce is unchanged by the sponsored intent. |
| 7 | Self-paid governance vote on chain `31337`, governance `0x9fe4…c9`, proposal `3`, choice yes, chain account nonce `5`, sufficient native balance. | One transaction signed with the EVM encoding and account nonce `5`; display shows proposal `3`, choice yes, and the maximum native gas cost; receipt is provisional until the finality depth. |
| 8 | Self-paid token transfer on chain `31337`, token `0xe7f1…aa3`, recipient `0x7099…79c8`, amount `2500000000000000000`, account nonce `6`. | Transaction signed; display shows `2.5` tokens, the recipient, and the gas bound; the transaction is recorded as pending until a terminal outcome. |
| 9 | Payload built for chain `31337`; the request carries chain `1` and selects the chain-1 binding. | Denied with `ChainMismatch`; no signature. |
| 10 | Ceremony payload with deadline `100`, verified at `now = 101`. | C-10 `ExpiredPayload` surfaced unchanged; no signature. |
| 11 | Ceremony payload with nonce `7` already used in its scope. | C-10 `NonceAlreadyUsed` surfaced unchanged; no signature. |
| 12 | Request for a payload type outside `CommunityConfig` and `RelayIntent`, or an arbitrary transaction with unknown selector. | `PayloadTypeDenied` or `OperationDenied`; no signature; the wallet state is unchanged. |
| 13 | Signing request while the wallet is locked. | `SigningDeniedLocked`; no partial signature. |
| 14 | RPC reports chain `1`; deployment binding is `31337`. | `RpcChainMismatch`; no read is used as truth and no transaction is broadcast. |
| 15 | Indexed head `100`, finality depth `12`, value read at block `100`; later head `112`. | At head `100` the value is provisional; at head `112` block `100` is final. |
| 16 | Cached balance `10` at block `90`; chain reports `7` at block `100`. | The cache is replaced with `7` at block `100`; the stale value is not served as current. |
| 17 | Community A and community B on chain `31337`; a balance is cached for A. | A read for B returns unavailable; no balance is shared; switching the selected community changes no address. |
| 18 | Bindings for chain `31337` and chain `1`; a transfer is read on each. | Each operation uses its own factory, community view, release identity, and endpoint set; no address or endpoint of one chain is used for the other; a chain without a binding is denied with `ChainNotConfigured`. |
| 19 | `CommunityId` `0x1111…1111` absent from the selected deployment's community lookup. | The C-13 community-not-found failure is surfaced unchanged; no read, write, or derived address; no other community is substituted. |
| 20 | Broadcast transfer with no receipt; the holder confirms abandonment; a receipt is later observed at the depth. | The record becomes `abandoned` and leaves active reconciliation; the later receipt reclassifies it as confirmed and supersedes the abandonment; a submission that already had a receipt cannot be abandoned. |

## Open decisions

None blocking. The EVM/KMP library, WalletConnect, the secure-storage provider and abstraction, the QR scanner, the localization framework, the dashboard-wallet channel, the minimum Android SDK, the target chain, and the RPC provider remain open implementation decisions tracked in the root and wallet `AGENTS.md` files and `docs/architecture/decisions.md`. They do not change the behavior in this spec, and this spec selects none of them. The C-33 deployment-artifact schema is owned by C-33 and is not defined here.

## Test map

| Test | Requirements | Kind |
|---|---|---|
| `test_walletcore_001_mnemonic_generation` | WALLETCORE-001 | Unit, property, no live network |
| `test_walletcore_002_mnemonic_validation` | WALLETCORE-002 | Unit with BIP39 vectors |
| `test_walletcore_003_no_passphrase` | WALLETCORE-003 | Unit |
| `test_walletcore_004_derivation_path` | WALLETCORE-004 | Unit and golden vector |
| `test_walletcore_005_single_eoa` | WALLETCORE-005 | Unit and integration |
| `test_walletcore_006_address_derivation` | WALLETCORE-006 | Unit and golden vector |
| `test_walletcore_007_restore` | WALLETCORE-007 | Unit and cross-platform vector |
| `test_walletcore_008_no_raw_key` | WALLETCORE-008 | Unit and negative |
| `test_walletcore_009_mnemonic_boundary` | WALLETCORE-009 | Unit, review, security |
| `test_walletcore_010_single_identity` | WALLETCORE-010 | Unit and invariant |
| `test_walletcore_011_secure_storage_only` | WALLETCORE-011 | Unit and platform integration |
| `test_walletcore_012_memory_lifetime` | WALLETCORE-012 | Unit and memory lifecycle |
| `test_walletcore_013_no_key_leak` | WALLETCORE-013 | Unit and security |
| `test_walletcore_014_unlock_requires_auth` | WALLETCORE-014 | Unit and instrumentation |
| `test_walletcore_015_session_timeout` | WALLETCORE-015 | Unit and boundary |
| `test_walletcore_016_lock_triggers` | WALLETCORE-016 | Unit and lifecycle |
| `test_walletcore_017_attempt_throttle` | WALLETCORE-017 | Unit and security |
| `test_walletcore_018_offline_unlock_sign` | WALLETCORE-018 | Unit, no live network |
| `test_walletcore_019_storage_failure` | WALLETCORE-019 | Unit and failure |
| `test_walletcore_020_backup_boundary` | WALLETCORE-020 | Unit, configuration, review |
| `test_walletcore_021_lifecycle` | WALLETCORE-021 | Unit and state machine |
| `test_walletcore_022_payload_type_set` | WALLETCORE-022 | Unit and negative |
| `test_walletcore_023_domain_validation` | WALLETCORE-023 | Unit and negative |
| `test_walletcore_024_chain_binding` | WALLETCORE-024 | Unit and negative |
| `test_walletcore_025_verifying_contract` | WALLETCORE-025 | Integration and negative |
| `test_walletcore_026_nonce_deadline_owner` | WALLETCORE-026 | Unit and boundary |
| `test_walletcore_027_display_required` | WALLETCORE-027 | Unit and negative |
| `test_walletcore_028_explicit_approval` | WALLETCORE-028 | Unit and state machine |
| `test_walletcore_029_approved_bytes` | WALLETCORE-029 | Unit and invariant |
| `test_walletcore_030_envelope_signature_format` | WALLETCORE-030 | Unit, golden vector, negative |
| `test_walletcore_031_signer_is_wallet` | WALLETCORE-031 | Unit and negative |
| `test_walletcore_032_operation_set` | WALLETCORE-032 | Unit and fuzz |
| `test_walletcore_033_calldata_binding` | WALLETCORE-033 | Unit and negative |
| `test_walletcore_034_transaction_display` | WALLETCORE-034 | Unit and negative |
| `test_walletcore_035_transaction_signature` | WALLETCORE-035 | Integration and vector |
| `test_walletcore_036_blind_signing_denied` | WALLETCORE-036 | Unit and negative |
| `test_walletcore_037_locked_denial` | WALLETCORE-037 | Unit and state |
| `test_walletcore_038_denial_atomicity` | WALLETCORE-038 | Unit and invariant |
| `test_walletcore_039_account_nonce` | WALLETCORE-039 | Anvil integration |
| `test_walletcore_040_gas_and_balance` | WALLETCORE-040 | Unit and Anvil integration |
| `test_walletcore_041_broadcast_chain` | WALLETCORE-041 | Unit and Anvil integration |
| `test_walletcore_042_receipt_finality` | WALLETCORE-042 | Anvil integration |
| `test_walletcore_043_outcome_classification` | WALLETCORE-043 | Anvil integration and failure |
| `test_walletcore_044_revert_surfacing` | WALLETCORE-044 | Anvil integration |
| `test_walletcore_045_sponsored_boundary` | WALLETCORE-045 | Boundary and integration |
| `test_walletcore_046_pending_submission` | WALLETCORE-046 | Anvil integration and restart |
| `test_walletcore_047_chain_verification` | WALLETCORE-047 | Unit and Anvil integration |
| `test_walletcore_048_rpc_disagreement` | WALLETCORE-048 | Integration and failure |
| `test_walletcore_049_deployment_binding` | WALLETCORE-049 | Unit and integration |
| `test_walletcore_050_read_surface` | WALLETCORE-050 | Unit and boundary |
| `test_walletcore_081_active_member_set` | WALLETCORE-081 | Unit, integration, failure |
| `test_walletcore_051_finality_label` | WALLETCORE-051 | Unit and Anvil integration |
| `test_walletcore_052_reorg` | WALLETCORE-052 | Anvil reorg integration |
| `test_walletcore_053_cache_policy` | WALLETCORE-053 | Unit and invariant |
| `test_walletcore_054_offline` | WALLETCORE-054 | Unit and offline |
| `test_walletcore_055_reconciliation` | WALLETCORE-055 | Anvil integration |
| `test_walletcore_056_cache_provenance` | WALLETCORE-056 | Unit |
| `test_walletcore_057_rpc_response` | WALLETCORE-057 | Unit and fuzz |
| `test_walletcore_058_no_server_truth` | WALLETCORE-058 | Integration and boundary |
| `test_walletcore_059_state_key` | WALLETCORE-059 | Unit and invariant |
| `test_walletcore_060_community_selection` | WALLETCORE-060 | Unit and integration |
| `test_walletcore_061_cache_isolation` | WALLETCORE-061 | Unit and isolation |
| `test_walletcore_062_pending_key` | WALLETCORE-062 | Unit and integration |
| `test_walletcore_063_migrations` | WALLETCORE-063 | Unit and migration |
| `test_walletcore_064_schema_version` | WALLETCORE-064 | Unit and compatibility |
| `test_walletcore_065_community_removal` | WALLETCORE-065 | Unit and integration |
| `test_walletcore_066_multi_community` | WALLETCORE-066 | Unit and boundary |
| `test_walletcore_067_error_surface` | WALLETCORE-067 | Unit and security |
| `test_walletcore_068_denial_precedence` | WALLETCORE-068 | Unit and fuzz |
| `test_walletcore_069_no_telemetry` | WALLETCORE-069 | Unit and review |
| `test_walletcore_070_display_secrets` | WALLETCORE-070 | Unit and boundary |
| `test_walletcore_071_c10_boundary` | WALLETCORE-071 | Review and boundary |
| `test_walletcore_072_c13_boundary` | WALLETCORE-072 | Review, boundary, dependency |
| `test_walletcore_073_payload_owner_boundary` | WALLETCORE-073 | Review and boundary |
| `test_walletcore_074_api_boundary` | WALLETCORE-074 | Review and boundary |
| `test_walletcore_075_flow_boundary` | WALLETCORE-075 | Review and boundary |
| `test_walletcore_076_infra_boundary` | WALLETCORE-076 | Review and boundary |
| `test_walletcore_077_community_addresses` | WALLETCORE-077 | Integration and negative |
| `test_walletcore_078_chain_bindings` | WALLETCORE-078 | Unit and integration |
| `test_walletcore_079_wallet_finality_depth` | WALLETCORE-079 | Unit and integration |
| `test_walletcore_080_abandonment` | WALLETCORE-080 | Integration and state machine |

All unit tests make no live network call. Anvil integration tests run against a local chain and the C-11, C-02, and C-08 contracts. Every test name carries its requirement ID.

## References

- [C-10 signed payloads](../C-10-shared-signed-payloads/spec.md)
- [C-13 SDK core bindings](../C-13-sdk-core-bindings/spec.md)
- [C-11 community creation](../C-11-factory-community-creation/spec.md)
- [C-20 sponsored submission](../C-20-relayer-sponsored-submission/spec.md)
- [C-08 governance proposals](../C-08-governance-proposals/spec.md)
- [C-09 governance actions](../C-09-governance-actions/spec.md)
- [C-02 token and spendable balance](../C-02-token-erc20/spec.md)
- [C-19 public reads](../C-19-api-public-reads/spec.md)
- [Capability map](../capability-map.md)
- [Spec conventions](../README.md)
- [Glossary](../../glossary.md)
- [Clarification log](../../clarification-log.md)
- [`wallet/core/constitution.md`](../../../wallet/core/constitution.md)
- [Wallet instructions](../../../wallet/AGENTS.md)
- [Root `AGENTS.md`](../../../AGENTS.md)
- [Security and trust boundaries](../../architecture/security.md)
- [Client architecture](../../architecture/clients.md)
