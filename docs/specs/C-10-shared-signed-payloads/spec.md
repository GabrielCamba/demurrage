# Signed payloads

**Status:** accepted
**Area:** `SHARED`
**Requirement IDs:** SHARED-001–SHARED-050
**Last updated:** 2026-12-08

## Context

Every signed protocol action in Demurrage uses EIP-712 typed data: the three-party ceremony, the relayer intent, and any future typed payload. C-10 defines the parts those payloads have in common: the domain, the envelope, canonical encoding, signature validation, nonce, deadline, replay denial, and the boundary of the stateless `shared` module. It does not define the fields of any individual payload.

The signed message is an envelope that binds an inner payload's type hash and hash to a nonce and a deadline, and binds all four to one chain and one verifying contract through the EIP-712 domain. The signature is over `keccak256("\x19\x01" || domainSeparator || hashStruct(RustPayload))`. A payload signed for one chain, verifying contract, payload type, payload, nonce, deadline, or signer set is denied for any other combination.

The domain is `EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)` with `name="Rust"` and `version="1"`. The chain ID is read at verification time; a domain separator cached from another chain is denied, and a chain ID change invalidates earlier signatures. The verifying contract is the non-zero contract that validates the payload or whose state authorizes its effect; each payload type declaration names exactly one.

C-11 owns the ceremony configuration, its inner payload fields, nonce generation, and the verification that the three signers are distinct and required. C-20 owns the signed intent's fields, relayer authentication, preflight, submission, and idempotency. C-10 defines the common validity that both must apply. The ceremony's chain ID and factory address are bound through the domain, satisfying the factory replay-safety requirement without duplicating them inside the inner payload. C-20 selects the EIP-712 meta-transaction with a per-community intent consumer and denies ERC-4337; C-10 defines the common signature validity that the selected mechanism applies and selects no mechanism itself.

C-07 does not validate signed intents. FUNDING-015 makes Funding reject signature, chain ID, nonce, deadline, target, selector, and value checks and defer them to C-20. C-10 owns the mechanics of the envelope and the cryptographic validity; C-20 owns applying them to an intent and submitting it. This reading does not change FUNDING-015 or FUNDING-028.

C-10 defines no membership, balance, eligibility, allowlist, funding, or action-authorization rule. An envelope that passes every C-10 check is cryptographically valid; the consumer still decides whether the signer may perform the effect and whether the effect is allowed.

C-10 distinguishes three artifacts. The **consumer** is the contract or service that accepts payloads, owns its nonce registry, and applies effects. The **payload type declaration set** is the consumer-owned, fixed list of the types it accepts, each with its canonical type string, ordered field list, verifying contract, required signer set, and signature count; the consumer's specification is the authoritative declaration. The **`shared` module** is a stateless helper library: it computes canonical hashes and digests, validates canonical ECDSA, and canonicalizes signer sets, but holds no registry and no declaration state. The binding of a type to a verifying contract is enforced by the consumer's declaration and by the domain: a consumer verifies only payloads whose declared verifying contract equals the address at which verification executes.

Some requirements bind the consumer because they are preconditions of the shared helpers: declaration conformance (SHARED-009, SHARED-042, SHARED-049), structural decoding (SHARED-014), nonce persistence (SHARED-027, SHARED-029), and the verification pipeline (SHARED-039 through SHARED-041, SHARED-048). Their tests live in the consumer's suite and cite the SHARED ID; the pure helper behavior lives in the `shared` suite. This keeps the area traceable without giving `shared` policy or state.

Signature verification is recovery-based. The accepted scheme is a 65-byte ECDSA secp256k1 signature over the fixed digest; the signer is the recovered address. The verifier must not inspect whether that address has code, so an address that carries EIP-7702 delegated code and signs with its key is treated like any other ECDSA signer. Contract signature schemes (ERC-1271, ERC-6492) cannot be represented as a 65-byte ECDSA signature and are denied by the format, recovery, or signer-set check.

The signatures supplied with one payload form a multiset. Its cardinality is the signature count; order is irrelevant. Zero signature elements are a count of zero, not a malformed signature. A present element whose length is not 65 bytes is a malformed signature.

This spec is accepted and normative as of 2026-12-07. Requirement IDs are stable; a behavioral change creates a new ID and retires the old one.

## Scope and non-goals

**In scope**

- The EIP-712 domain type, `name`, `version`, `chainId`, and `verifyingContract`.
- The common signed envelope and the binding of inner payload type hash, inner payload hash, nonce, and deadline.
- Canonical EIP-712 type strings, field order, `typeHash`, `hashStruct`, dynamic fields, and the absence of optional fields.
- ECDSA signature format, recovery, malleability, zero address, duplicate signers, and signer-count rules.
- Nonce scope, single use, permanent denial, shared ceremony nonce, and atomic consumption.
- Deadline obligation, boundary, expiry, and consumer-defined maximums.
- Replay denial across chains, verifying contracts, payload types, payloads, and nonces.
- The verifying contract's declared payload types, the consumer-owned declaration set, and the recomputation of the inner payload hash.
- Structural decoding of the inner payload against its declared fields.
- The `shared` module boundary: stateless helpers, no policy, no events, common errors, numeric domain, and deterministic denial precedence.
- Deterministic examples and a planned test map.

**Non-goals**

- The inner payload fields of the ceremony, the relayer intent, or any proposal action. See C-11, C-20, C-08, and C-09.
- Membership, roles, signer authorization, balances, eligibility, funding, and the relayer allowlist. See C-04, C-06, C-07, C-08, and C-09.
- Relayer authentication, preflight, submission, idempotency, and fallback. See C-20 and C-07.
- Key storage, wallet signing, QR transport, JSON, checksums, compression, and user flows. See C-21, C-24, C-28, and C-16.
- The choice between an ERC-4337 paymaster and an EIP-712 meta-transaction. It is decided by C-20 and ADR-0003 in favor of the EIP-712 meta-transaction; C-10 selects neither.
- Target chain, deployment addresses, factory wiring, and deployment artifacts. See C-11 and C-33.
- Function names, API signatures, storage layout, libraries, Solidity, and code.

## Actors and permissions

| Actor | Allowed | Denied |
|---|---|---|
| Signer | Sign the EIP-712 digest with its ECDSA key; be one member of a required signer set | Sign with a contract signature scheme or a non-canonical ECDSA form in v1; authorize an effect the consumer denies |
| Consumer verifier | Hold a fixed, closed payload type declaration set; name exactly one verifying contract per type; validate the envelope; own its nonce registry; apply the effect; emit its own events | Trust a caller-supplied payload hash; redefine the envelope; delegate authorization to `shared`; accept an undeclared or structurally invalid payload type |
| Payload type declaration | Fix the canonical type string, ordered field list, verifying contract, required signer set, and signature count for one type for the consumer's lifetime | Change at runtime; declare an empty signer set, zero signatures, duplicate signers, `nonce` or `deadline` fields, or a non-effect-injective struct |
| `shared` module | Compute the domain separator, type hash, `hashStruct`, and digest; validate canonical ECDSA; canonicalize the signer set; validate type-local declaration parts; expose common errors | Hold storage, ownership, admin, upgrade path, deployment code, a type registry, policy, or events; decide membership, balances, eligibility, or authorization |
| Factory (C-11) | Declare the ceremony payload type and the factory as its verifying contract; generate the ceremony nonce | Redefine the envelope, domain, or signature rules; bypass the common nonce and deadline checks |
| Relayer (C-20) | Apply the C-10 checks to a signed intent and submit it through the selected sponsorship mechanism | Choose a different envelope, domain, signature scheme, or nonce rule; bypass a C-10 denial |
| Wallet (client) | Construct and sign a typed payload under C-21 and C-16 | Change the signing digest; use a non-canonical encoding; sign a payload it cannot display under C-21 |
| Any address | Read helper results; verify a payload off-chain | Consume a nonce without the consumer's authorized effect; change consumer state through `shared` |

The consumer, not `shared`, is the authority that records used nonces and applies effects. The factory is the consumer for the ceremony; the deployed contract that validates an intent is the consumer for that intent.

## State and data

| Item | Meaning |
|---|---|
| Signed payload / envelope | The EIP-712 struct `RustPayload(bytes32 payloadType,bytes32 payloadHash,uint256 nonce,uint256 deadline)` that is signed. |
| Inner payload | The typed struct whose type hash and hash the envelope carries. Its fields are owned by the payload type, not by C-10. |
| Payload type | The EIP-712 type of an inner payload, identified by `keccak256(typeString)`. |
| Payload type declaration | The consumer-owned, fixed tuple of canonical type string, ordered field list, verifying contract, required signer set, and declared signature count for one payload type. |
| Payload hash | The EIP-712 `hashStruct` of the decoded inner payload. |
| Domain | The EIP-712 domain tuple `(name, version, chainId, verifyingContract)`. |
| Domain separator | `keccak256(typeHash(EIP712Domain) || encodeData(name, version, chainId, verifyingContract))`, recomputed for the chain in force at verification. |
| Verifying contract | The single non-zero address named in the domain that validates the payload or whose state authorizes its effect. |
| Required signer set | The set of addresses a payload type requires, declared by C-11, C-20, or another payload owner. |
| Signer set | The distinct addresses recovered from one payload. It must equal the required signer set. |
| Canonical signer set | The required signer set sorted in ascending address order, compared as unsigned 160-bit integers with the lower value first. |
| Signature multiset | The unordered collection of signature values supplied with one payload; its cardinality is the signature count. Signatures are not part of the envelope and are not hashed into the digest. |
| Nonce | A single-use `uint256` value carried by the envelope. |
| Nonce scope | `(chainId, verifyingContract, payloadType, canonical signer set)`. |
| Replay key | `(chainId, verifyingContract, payloadType, canonical signer set, nonce)`. The consumer records used replay keys. |
| Deadline | The `uint256` Unix timestamp, in seconds, through which the payload is valid. |
| Consumer | The contract or service that holds the payload type declaration set, records nonce use, and applies the authorized effect. |
| Declaration conformance | The consumer-owned, pre-deployment check that each payload type declaration satisfies SHARED-009, SHARED-042, and SHARED-049. The consumer's test suite enforces it; `shared` holds no declaration state. |

The glossary defines signed payload, domain separator, payload type, payload type declaration, payload hash, verifying contract, required signer set, signer set, nonce scope, and replay key. This spec uses those terms and does not redefine them. The envelope has no signature field: the signature multiset is a separate input and is not hashed into the signed digest.

## Requirements

### Domain

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| SHARED-001 | The EIP-712 domain type string must be exactly `EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)`, with the fields in that order. A domain computed with a different field set, field type, or field order is denied with `InvalidDomain`. | A digest computed with the required type string verifies; a digest computed with an added, removed, renamed, retyped, or reordered domain field is denied. | Planned unit and golden-vector test `test_domain_type_string` (SHARED-001). |
| SHARED-002 | The domain `name` must be `"Rust"` and the domain `version` must be `"1"`. A domain with another name or version is a different domain and is denied with `InvalidDomain`. Changing either value requires a new spec and an ADR. | The required constants verify; a domain with another name or another version is denied; no other value is accepted as the v1 domain. | Planned unit test `test_domain_constants` (SHARED-002). |
| SHARED-003 | The domain `chainId` must be the chain ID of the chain that executes the verification, read at verification time. On-chain verification must read it from the execution environment. Off-chain verification must read it from the single configured target-chain connection and must deny with `InvalidDomain` when the configuration is missing, when more than one source disagrees, or when the connection reports a different chain ID. The verifier must not submit a payload under a conflicting chain ID. A chain ID carried by the payload or supplied by an untrusted caller is not authoritative and must not be used. Chain ID `0` is not special: the domain must match the value the execution environment reports. | A payload signed for chain `10` is denied on chain `11`; a caller-supplied chain ID that differs from the execution environment does not change the computed digest or the outcome; an off-chain verifier with a missing, ambiguous, or conflicting configured chain denies; a reported chain ID `0` is compared like any other value. | Planned unit and integration test `test_chain_id_at_verification` (SHARED-003). |
| SHARED-004 | A domain separator may be cached only for the `(chainId, verifyingContract)` pair it was computed for and must be invalidated or recomputed when the chain ID changes. A separator computed for another chain ID is denied with `InvalidDomain`. A chain ID change invalidates every payload signed before the change. | After a chain ID change, a pre-change signature is denied; a separator cached before the change is not used; a separator carried from another chain is denied. | Planned unit and integration test `test_domain_separator_cache` (SHARED-004). |
| SHARED-005 | The domain `verifyingContract` must be non-zero and must be a contract account at verification time: the address must have code when the payload is verified. It must equal the address of the contract that validates the payload or whose state authorizes its effect. The zero address, an externally owned account, and an address with no code are denied with `InvalidDomain`. A declaration naming a codeless address fails conformance under SHARED-049. Code state is re-evaluated at each verification, so an address that loses its code is denied from then on. | A non-zero contract with code verifies; the zero address, an EOA address, and a codeless address are denied; an address whose code is removed between declaration and verification is denied at the next verification; the denial changes no nonce or consumer state. | Planned unit and declaration-conformance test `test_verifying_contract` (SHARED-005). |
| SHARED-006 | Each payload type declaration must name exactly one verifying contract, and the domain `verifyingContract` must equal that address. A payload presented to a different contract is denied with `InvalidDomain`, even when the payload bytes, chain, and signer are otherwise valid. | A ceremony payload verified at the declared factory succeeds; the same payload verified at another contract is denied; an intent payload verifies only at its own declared contract. | Planned unit and integration test `test_verifying_contract_per_type` (SHARED-006). |

### Envelope and digest

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| SHARED-007 | The signed struct must be exactly `RustPayload(bytes32 payloadType,bytes32 payloadHash,uint256 nonce,uint256 deadline)`, with the fields in that order and no additional field. A struct with an added, removed, reordered, or retyped field is not `RustPayload` and is denied. | The required type string produces the expected digest; a struct with an extra field, a missing field, or a different order is denied. | Planned unit and golden-vector test `test_envelope_type_string` (SHARED-007). |
| SHARED-008 | The envelope `payloadType` must be the EIP-712 type hash of the inner payload, `keccak256(innerTypeString)`. The envelope `payloadHash` must be the EIP-712 `hashStruct` of the decoded inner payload. Both are 32-byte values; neither may carry encoded payload bytes or free text. | A valid inner payload produces the expected type hash and hash; a `payloadType` or `payloadHash` that is not the corresponding 32-byte EIP-712 value is denied. | Planned unit and golden-vector test `test_payload_type_and_hash` (SHARED-008). |
| SHARED-009 | An inner payload type must not declare its own `nonce` or `deadline` field; those values exist only in the envelope. A declaration whose type string contains a field named `nonce` or `deadline` fails declaration conformance under SHARED-049 and must not be deployed. At runtime, a payload of such a type is denied with `InvalidPayloadType`. The check is enforced by the consumer's declaration-conformance test; `shared` holds no registry. | The declaration-conformance test rejects a type containing `nonce` or `deadline`; a runtime payload of such a type is denied; a type without them verifies normally; no shared state records the type. | Planned unit, review, and declaration-conformance test `test_inner_payload_no_nonce_deadline` (SHARED-009). |
| SHARED-010 | The signature must be over `keccak256(0x1901 || domainSeparator || hashStruct(RustPayload))`, where `0x1901` is the two-byte EIP-712 prefix and `domainSeparator = hashStruct(EIP712Domain(...))`. No other preimage is accepted. | A golden vector produces the expected 32-byte digest and verifies; changing the prefix, the separator, or the envelope hash changes the digest. | Planned unit and golden-vector test `test_signing_digest` (SHARED-010). |
| SHARED-011 | A signature over any preimage other than the SHARED-010 digest must not be accepted. Verification is recovery-based: the verifier derives the signer from the fixed digest and the signature and never compares a claimed preimage. A signature over another digest therefore recovers a different address, or the zero address when recovery fails, and is denied by SHARED-022 or SHARED-023. It is never accepted as the required signer. | A signature over `H(42)`, over the encoded inner payload bytes, or over the envelope fields without the EIP-712 prefix and domain separator recovers a signer different from the required signer, or the zero address, and is denied with `SignerSetMismatch` or `ZeroSigner`; no alternative preimage is accepted. | Planned unit and negative test `test_wrong_preimage` (SHARED-011). |

### Canonical encoding

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| SHARED-012 | A type string must be the primary type name followed by `(`, the comma-separated fields, and `)`, with no whitespace. Each field is `type name`. Types must use canonical EIP-712 names such as `uint256`, `int256`, `bytes32`, `address`, `bool`, `bytes`, `string`, and array forms; aliases such as `uint` or `int` are denied. Two implementations must produce byte-identical type strings for the same type. A non-canonical type string fails declaration conformance under SHARED-049 and is not added to the declaration set; a payload of a type excluded by conformance is denied with `UnsupportedPayloadType` at SHARED-048 step 1. | The canonical type string hashes to the expected type hash; a string with whitespace, a type alias, or a missing field fails conformance; a runtime payload of the excluded type is denied with `UnsupportedPayloadType`. | Planned unit and declaration-conformance test `test_canonical_type_string` (SHARED-012). |
| SHARED-013 | `encodeData` must encode the declared fields in the exact order of the type string, each field exactly once, as consecutive 32-byte words or the EIP-712 encoding for a dynamic type. A payload that presents fields in another order, duplicates a field, or omits a field is not decodable as the declared type and is denied with `InvalidPayload` at SHARED-048 step 2. A type string that declares a different order defines a different type; the mismatch is denied by SHARED-036 or SHARED-040. | Reordering two fields makes the instance undecodable and is denied with `InvalidPayload`; duplicating or omitting a field is denied the same way; the declared order verifies. | Planned unit and golden-vector test `test_encode_data_order` (SHARED-013). |
| SHARED-014 | A verifier must decode the inner payload as exactly the declared field sequence: every declared field present once, no extra field, no trailing bytes, each field of its declared type, and each dynamic field in its canonical EIP-712 encoding. A payload that fails this structure is denied with `InvalidPayload` before type-hash comparison and payload-hash recomputation. No field is optional, nullable, omitted when zero, or defaulted. The envelope must contain no free-text field; text is allowed only inside a typed inner field encoded by its declared type. | A missing field, an extra field, a mistyped field, trailing bytes, or a malformed dynamic encoding is denied with `InvalidPayload`; a zero-valued field is encoded as a present zero, not omitted; an envelope with free text is not a valid C-10 envelope. | Planned unit and negative test `test_payload_structure` (SHARED-014). |
| SHARED-015 | `typeHash` must be `keccak256(typeString)` over the canonical UTF-8 bytes. `hashStruct` must be `keccak256(typeHash || encodeData)`, where `||` is 32-byte concatenation. A `hashStruct` computed without the type hash, with a truncated type hash, or with a different field order is not the required value and the envelope is denied with `InvalidPayloadHash` at SHARED-048 step 7. | The required formula matches a golden vector; omitting the type hash or truncating it produces a different value and is denied with `InvalidPayloadHash`. | Planned unit and golden-vector test `test_type_hash_and_hash_struct` (SHARED-015). |
| SHARED-016 | For a dynamic field declared by an inner payload type, `bytes` and `string` must be encoded as `keccak256(contents)`, a dynamic array as `keccak256(concat(encodeData(element)))`, and a fixed array as the concatenation of its element encodings, per EIP-712. The envelope declares no dynamic field. A payload type that declares an unsupported dynamic type fails declaration conformance under SHARED-049 and is denied at runtime with `UnsupportedPayloadType`. An instance with a malformed dynamic encoding is denied with `InvalidPayload` at SHARED-048 step 2. | The declared dynamic encodings match golden vectors; an unsupported dynamic type fails conformance and is denied at runtime as unsupported; a raw `bytes` value without its hash or a malformed dynamic encoding is denied with `InvalidPayload`; the envelope has no dynamic field. | Planned unit and declaration-conformance test `test_dynamic_field_encoding` (SHARED-016). |

### Signature

Signature requirements apply to each signature carried by a payload. When several signatures fail, SHARED-048 defines the reported error independent of signature order.

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| SHARED-017 | Only a 65-byte ECDSA secp256k1 signature over the SHARED-010 digest is accepted. The signer is the recovered address; the verifier must not inspect whether that address has code. An address with code, including EIP-7702 delegated code, is accepted when it presents a valid ECDSA signature. ERC-1271, ERC-6492, and contract-account signature schemes cannot be represented as a 65-byte ECDSA signature: a non-65-byte response is denied with `InvalidSignatureFormat`, and a 65-byte value is judged only by recovery. A smart-account or multisig scheme requires a new spec and an ADR. | A valid ECDSA signature verifies for a codeless address and for an address with code; an ERC-1271 response is denied with `InvalidSignatureFormat`; a 65-byte contract blob is denied by `SignerSetMismatch` or `ZeroSigner`; the verifier performs no code read and no external call for a signature. | Planned unit and negative test `test_signature_scheme` (SHARED-017). |
| SHARED-018 | A signature must be exactly 65 bytes: `r || s || v` as 32 + 32 + 1 bytes. Any other length is denied with `InvalidSignatureFormat`. An EIP-2098 compact signature of 64 bytes is denied. | A 65-byte canonical signature verifies; 64-byte, 64-byte compact, 63-byte, and 66-byte inputs are denied. | Planned unit and boundary test `test_signature_format` (SHARED-018). |
| SHARED-019 | `r` and `s` must each be in the open interval `1 <= r,s < n`, where `n` is the secp256k1 order. `r == 0`, `s == 0`, `r >= n`, or `s >= n` is denied with `InvalidSignature`. When `r >= n` or `s >= n`, the verifier must not attempt recovery; "unrecoverable" in SHARED-022 refers only to in-range values that fail recovery and yield the zero address. | A valid signature verifies; `r = 0`, `s = 0`, `r = n`, and `s = n` are denied; no out-of-range value reaches recovery; no denial consumes a nonce. | Planned unit and boundary test `test_signature_values` (SHARED-019). |
| SHARED-020 | `v` must be exactly 27 or 28. `v` 0, `v` 1, and any other value are denied with `InvalidSignatureFormat`. | `v = 27` and `v = 28` verify when the other checks pass; `v = 0`, `v = 1`, and `v = 29` are denied. | Planned unit and boundary test `test_signature_v` (SHARED-020). |
| SHARED-021 | `s` must be in the lower half of the secp256k1 order, `s <= n/2` where `n` is the curve order. A high-`s` signature is denied with `InvalidSignature` even when it recovers an address, because it is the malleable counterpart of a valid low-`s` signature. | A low-`s` signature verifies; its high-`s` counterpart recovers the same address but is denied; no high-`s` form is accepted. | Planned unit and malleability test `test_low_s` (SHARED-021). |
| SHARED-022 | Every signature must recover a non-zero address. A recovery that yields the zero address is denied with `ZeroSigner`. | A valid signature recovers a non-zero signer; a signature whose recovery yields the zero address is denied; the denial consumes no nonce. | Planned unit and negative test `test_zero_recovered_address` (SHARED-022). |
| SHARED-023 | A payload type must declare a non-empty required signer set and a declared signature count equal to its size; otherwise the declaration fails conformance under SHARED-049 and no payload of that type is accepted. The signatures supplied with one payload are a multiset of signature values; order is irrelevant and the count is the number of elements. A payload with zero signature elements, or any count different from the declared count, is denied with `SignerSetMismatch`. There is no per-position absence: a missing signature is a lower-cardinality multiset. When the count matches, the recovered addresses must be distinct and must equal the required set; a different set is denied with `SignerSetMismatch`, and a duplicate recovered address is denied under SHARED-024. C-10 defines no threshold, partial set, or subset rule. | An empty declaration and a zero count fail conformance; a payload with zero signature elements is denied with `SignerSetMismatch`; a partially signed payload is denied by the count check; a payload with exactly the required set in any order verifies; a different set is denied. | Planned unit and property test `test_signer_count_and_set` (SHARED-023). |
| SHARED-024 | If two signatures in one payload recover the same address, the payload is denied with `DuplicateSigner`, even when the duplicated address is in the required set and the declared signature count is met. | A payload with two signatures from the same signer is denied; two distinct signers succeed; the denial consumes no nonce. | Planned unit and negative test `test_duplicate_signers` (SHARED-024). |

### Nonce

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| SHARED-025 | A nonce must be a single-use `uint256` value. Any nonce value not already used in its scope is allowed. Nonces are not ordered; the consumer must not require a sequence, a gap-free series, or an increasing value. | Two payloads with arbitrary unused nonces succeed in any order; a payload with a nonce that skips values succeeds; no sequence is required. | Planned unit and property test `test_nonce_single_use` (SHARED-025). |
| SHARED-026 | The nonce scope must be `(chainId, verifyingContract, payloadType, canonical signer set)`. The verifier must canonicalize the declared required signer set by sorting its addresses in ascending order. Comparison under SHARED-023 and scope computation under this requirement both use the canonical form. A declaration with duplicate required signers is invalid. A nonce used in one scope must not block the same value in another scope. | The same nonce value in two chains, two verifying contracts, two payload types, or two signer sets is independent; reordering the declared signers leaves the scope unchanged; a duplicate-signer declaration is rejected; reuse within one scope is denied. | Planned unit and integration test `test_nonce_scope` (SHARED-026). |
| SHARED-027 | A nonce recorded as used in a scope must be denied for every later payload in that scope, without expiry. `uint256` exhaustion is not a protocol concern. | A used nonce is denied immediately and after any elapsed time; the denial changes no consumer state; the value is never available again in that scope. | Planned unit and invariant test `test_nonce_permanent_denial` (SHARED-027). |
| SHARED-028 | The three-party ceremony must use one nonce value shared by the three signers and one scope for the ceremony signer set. The three signatures authorize one payload. C-11 owns the ceremony configuration, nonce generation, and the verification that the three signers are distinct and required; C-10 requires the shared nonce to obey SHARED-025 through SHARED-027. | One ceremony payload with three signatures and one nonce consumes the nonce once and succeeds; the same payload resubmitted is denied; a different ceremony payload with the same nonce and signer set is denied. | Planned integration test `test_ceremony_shared_nonce` (SHARED-028). |
| SHARED-029 | Nonce consumption and the authorized effect must be atomic in the consumer. A denied, expired, invalid-signature, unsupported-type, or reverted payload must not consume the nonce and must not change consumer state. A successful consumption must commit the effect and the used nonce together; if the effect reverts, the nonce remains unused. The consumer owns the nonce registry. | A valid payload consumes the nonce and applies its effect in one transaction; a later revert in the effect leaves the nonce unused; each denial leaves the nonce unused and the consumer state unchanged. | Planned unit, reentrancy, and invariant test `test_nonce_atomicity` (SHARED-029). |

### Deadline

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| SHARED-030 | Every payload must carry a deadline as a `uint256` count of seconds since the Unix epoch. A payload type must not omit it, and the envelope must not treat it as optional. | A payload without a deadline is not a valid envelope; a present deadline is used by the boundary rule; no default deadline exists. | Planned unit test `test_deadline_required` (SHARED-030). |
| SHARED-031 | A payload must be allowed while `now <= deadline` and denied with `ExpiredPayload` when `now > deadline`. `now` is the timestamp of the block in which verification executes. `now == deadline` is allowed; `now == deadline + 1` is denied. | With deadline `D`, verification at `D` succeeds and at `D + 1` is denied; an expired payload consumes no nonce and changes no consumer state. | Planned unit and boundary test `test_deadline_boundary` (SHARED-031). |
| SHARED-032 | `deadline == 0` must be denied with `InvalidDeadline`. Zero is representable as a `uint256` but is not a valid deadline. | A payload with deadline `0` is denied at any timestamp; a payload with deadline `1` is governed by SHARED-031. | Planned unit and boundary test `test_zero_deadline` (SHARED-032). |
| SHARED-033 | C-10 defines no maximum deadline. A consumer is allowed to impose a shorter maximum, for example `deadline <= now + D`; that bound belongs to the consumer and the consumer owns its denial. The shared deadline check must not add a protocol maximum. A deadline equal to `2^256 - 1` is allowed. | A payload with a far-future or maximum deadline passes the shared check and may be denied by a consumer cap; a consumer with no cap accepts it; `shared` exposes no maximum. | Planned unit and integration test `test_consumer_deadline_cap` (SHARED-033). |

### Replay denial

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| SHARED-034 | A payload signed for chain `A` must be denied on chain `B` with `InvalidDomain`, including when both chains share the verifying contract address and the payload bytes. | A valid signature on chain `10` is denied on chain `11` at the same contract address; no nonce is consumed on either chain. | Planned unit and cross-chain test `test_cross_chain_replay` (SHARED-034). |
| SHARED-035 | A payload signed for verifying contract `V1` must be denied at `V2` with `InvalidDomain`, even when both contracts are on the same chain and the inner payload bytes match. | A valid signature at `V1` is denied at `V2`; the denial consumes no nonce at either contract. | Planned unit and integration test `test_cross_contract_replay` (SHARED-035). |
| SHARED-036 | A signature over payload type `T1` must be denied for payload type `T2` with `InvalidPayloadType`, even when the encoded inner data is identical. The payload type is part of the signed envelope and of the nonce scope. | A signature for `T1` presented as `T2` is denied; the same encoded data under each type has a different type hash; the denial consumes no nonce. | Planned unit and negative test `test_cross_type_replay` (SHARED-036). |
| SHARED-037 | A signature over one inner payload must be denied for a different inner payload with `InvalidPayloadHash`. The verifier must compare the envelope `payloadHash` with the recomputed `hashStruct` of the decoded inner payload; a mismatch is denied. | Changing one inner field while keeping the envelope produces a different hash and is denied; the original payload verifies; no nonce is consumed by the denial. | Planned unit and negative test `test_payload_substitution` (SHARED-037). |
| SHARED-038 | A payload whose nonce is already used in its scope must be denied with `NonceAlreadyUsed`, including an otherwise valid payload with a valid signature and an unexpired deadline. | The first valid payload consumes the nonce; an identical resubmission and a different payload with the same nonce and scope are denied; consumer state is unchanged by the denial. | Planned unit and integration test `test_nonce_replay` (SHARED-038). |

### Inner payload declaration

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| SHARED-039 | A verifier must have a fixed, closed payload type declaration set under SHARED-049. A payload type outside that set is denied with `UnsupportedPayloadType` as the first SHARED-048 check, regardless of a valid signature. | A declared type verifies; an undeclared type is denied as the first check; the denial consumes no nonce. | Planned unit and negative test `test_payload_type_registry` (SHARED-039). |
| SHARED-040 | The verifier must decode the inner payload, derive its type string from the declared type, recompute its type hash, and require equality with the envelope `payloadType`. A mismatch is denied with `InvalidPayloadType`. | A matching type hash verifies; a declared type whose recomputed hash differs from the envelope is denied; the denial consumes no nonce. | Planned unit and negative test `test_payload_type_hash_match` (SHARED-040). |
| SHARED-041 | The verifier must recompute `payloadHash` from the decoded inner payload. A `payloadHash` supplied by the caller and accepted without recomputation is denied. The verifier must not trust a hash transported beside the payload. | A recomputed hash equal to the envelope verifies; a caller-supplied hash that differs from the recomputed value is denied; an implementation that skips recomputation fails the test. | Planned unit and negative test `test_payload_hash_recompute` (SHARED-041). |
| SHARED-042 | Every payload type declaration must be effect-injective: two payloads that authorize different effects must have different inner `hashStruct` values. The inner struct must therefore contain a field or fields that uniquely determine the community, the target whose state changes, the action, and every parameter that changes the effect. If two distinct effects can be encoded with identical field values, the declaration fails conformance under SHARED-049. Field names and coverage are owned by C-11 and C-20; C-10 owns the injectivity requirement. | For each pair of effects that differ only in community, target, action, or one parameter, the recomputed `hashStruct` values differ; a constructed pair of distinct effects with identical encoding fails declaration conformance; a declaration with sufficient distinguishing fields passes. | Planned property, review, and declaration-conformance test `test_inner_payload_context` (SHARED-042). |

### Module boundary

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| SHARED-043 | Shared signed-payload helpers must be `pure` or `view`. Shared must have no mutable storage, ownership, admin, upgrade path, deployment code, constructor state, or per-community state. | A review of the shared surface finds only `pure` or `view` helpers; no storage variable, owner, proxy, upgrade, constructor, or deployment function exists; calling a helper changes no state. | Planned unit and surface test `test_shared_stateless` (SHARED-043). |
| SHARED-044 | Shared must not decide membership, balances, eligibility, allowlist status, funding, voting power, or whether a signer is authorized to perform an action. Shared validates only the envelope, signature, nonce scope, and deadline; the consumer owns authorization and effect. | No shared helper reads membership, token, funding, or governance state; a payload that passes every shared check is still subject to the consumer's authorization; the consumer's denial changes no shared result. | Planned unit and integration test `test_no_policy` (SHARED-044). |
| SHARED-045 | Shared must not emit events. The consumer owns the nonce registry, the events that record consumption and effect, and their indexing. | No shared helper emits an event; a successful payload emits only consumer events; a denied payload emits nothing from `shared`. | Planned unit and event test `test_no_events` (SHARED-045). |
| SHARED-046 | The errors in this spec must be declared once in `shared` and reused by every consumer. A consumer must not redeclare an equivalent error with a different meaning. A consumer may add its own authorization or effect errors, which are outside C-10. | Every consumer uses the shared error for each C-10 denial; an equivalent redeclaration is rejected by review; consumer-specific errors are distinct and do not replace a shared error. | Planned unit and surface test `test_common_errors` (SHARED-046). |

### Numeric domain, declarations, and precedence

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| SHARED-047 | `nonce` and `deadline` must be `uint256`. A value outside that domain is rejected at the ABI boundary and is not a C-10 rule. A shared helper must not truncate, wrap, or narrow either value, and must not generate a nonce or a deadline. | Boundary values `0` and `2^256 - 1` pass the ABI; a non-`uint256` input is rejected before the helper; no helper truncates or wraps; no helper generates either value. | Planned fuzz and boundary test `test_numeric_domain` (SHARED-047). |
| SHARED-048 | When more than one check fails, the verifier must report the first failing check in this order: (1) `UnsupportedPayloadType`, the payload type is outside the declaration set, including a type excluded by conformance; (2) `InvalidPayload`, the inner payload is not structurally decodable under SHARED-014, including a non-canonical field order or a malformed dynamic encoding; (3) `InvalidPayloadType`, the recomputed type hash differs or the declared type violates SHARED-009; (4) `InvalidDomain`, in the sub-order domain type string, name, version, chain ID, verifying contract; (5) `InvalidDeadline`; (6) `ExpiredPayload`; (7) `InvalidPayloadHash`; (8) `InvalidSignatureFormat`, any present signature element whose length is not 65 bytes or whose `v` is other than 27 or 28 — zero signature elements is not this step; (9) `InvalidSignature`, any `r` or `s` outside `1 <= r,s < n` or any high `s`, with no recovery attempted in this step; (10) `ZeroSigner`, any in-range signature that recovers the zero address, including an in-range signature that cannot be recovered; (11) `DuplicateSigner`; (12) `SignerSetMismatch`, the number of signature elements differs from the declared count, including zero elements, or the recovered set differs; (13) `NonceAlreadyUsed`; (14) consumer authorization and effect. Steps 8 through 11 are existential over each signature element: if any element fails the category, the category fails. Step 12 is evaluated on the whole multiset. The earliest failing category determines the error independent of signature order. Each denial is atomic and consumes no nonce. | Each single failure produces its named error; overlapping failures produce the earliest category in the order, including two failures in the same step 8–12 group; zero signatures produce `SignerSetMismatch`, while one zero-length signature element produces `InvalidSignatureFormat`; an out-of-range `r` or `s` produces `InvalidSignature` without recovery; reordering the signatures does not change the error; a valid payload succeeds; every denial leaves the nonce and consumer state unchanged. | Planned unit, fuzz, and boundary test `test_denial_precedence` (SHARED-048). |
| SHARED-049 | Every consumer must have a fixed, closed payload type declaration set. Each declaration must name the canonical type string, the ordered field list, exactly one verifying contract, the required signer set, and the declared signature count. Declaration conformance must check each declaration against SHARED-005, SHARED-006, SHARED-009, SHARED-023, SHARED-026, and SHARED-042; those requirements own the individual checks and are not restated here. The consumer's specification is the authoritative declaration, and the implementation must not change the set during the consumer's lifetime. `shared` holds no registry and no declaration state; it provides `pure` or `view` helpers for type-local declaration parts. A payload type outside the set is denied under SHARED-039. | The consumer specification lists every accepted type with all five declaration elements; conformance denies a declaration that violates any referenced requirement; the runtime denies every type not listed; no operation changes the declaration set after deployment; `shared` exposes no registry; a declaration missing an element fails conformance. | Planned review, integration, and declaration-conformance test `test_payload_declaration_set` (SHARED-049). |
| SHARED-050 | C-10 reserves no field value. `nonce` `0` and any other unused `uint256` are valid. `payloadType` `0` and `payloadHash` `0` are not special; they are accepted only when they equal the recomputed type hash and payload hash. A deadline of `2^256 - 1` is valid; only deadline `0` is invalid. Signer-set cardinality is governed by SHARED-023. | A payload with nonce `0` succeeds; a zero `payloadType` or `payloadHash` follows the normal matching rule and is denied by `UnsupportedPayloadType`, `InvalidPayloadType`, or `InvalidPayloadHash` when it does not match, with no special zero branch; a maximum deadline is allowed at `now == deadline`; no reserved-value branch exists. | Planned unit and boundary test `test_no_reserved_values` (SHARED-050). |

## Errors and events

### Errors

| Error | Raised when | State after denial |
|---|---|---|
| `UnsupportedPayloadType` | The payload type is outside the consumer's fixed declaration set. | No nonce consumed; no consumer state or event change. |
| `InvalidPayload` | The inner payload is not structurally decodable as exactly the declared fields: a missing, extra, or mistyped field, trailing bytes, or a malformed dynamic encoding. | No nonce consumed; no consumer state or event change. |
| `InvalidPayloadType` | The envelope `payloadType` differs from the recomputed type hash of the decoded inner payload, or the declared type violates SHARED-009. | No nonce consumed; no consumer state or event change. |
| `InvalidDomain` | The domain type string, `name`, `version`, chain ID, or verifying contract does not match the required domain for the verification context, including a cached separator from another chain and a zero, externally owned, or codeless verifying contract. | No nonce consumed; no consumer state or event change. |
| `InvalidDeadline` | The deadline is zero. | No nonce consumed; no consumer state or event change. |
| `ExpiredPayload` | The block timestamp is greater than the deadline. | No nonce consumed; no consumer state or event change. |
| `InvalidPayloadHash` | The envelope `payloadHash` differs from the recomputed `hashStruct` of the decoded inner payload. | No nonce consumed; no consumer state or event change. |
| `InvalidSignatureFormat` | A present signature element is not 65 bytes, an EIP-2098 compact signature is presented, or any `v` is other than 27 or 28. Zero signature elements is not this error. | No nonce consumed; no consumer state or event change. |
| `InvalidSignature` | Any `r` or `s` is outside `1 <= r,s < n`, or any `s` is high; recovery is not attempted for an out-of-range value. | No nonce consumed; no consumer state or event change. |
| `ZeroSigner` | An in-range signature recovers the zero address, including an in-range signature that cannot be recovered. | No nonce consumed; no consumer state or event change. |
| `DuplicateSigner` | Two signatures in one payload recover the same address. | No nonce consumed; no consumer state or event change. |
| `SignerSetMismatch` | The number of signature elements differs from the declared count, including zero elements, or the recovered signer set differs from the required signer set. | No nonce consumed; no consumer state or event change. |
| `NonceAlreadyUsed` | The nonce is already used in its scope. | No nonce consumed; no consumer state or event change; the earlier use stands. |

The table follows the SHARED-048 precedence order, including its internal sub-order. A zero-length signature element is `InvalidSignatureFormat`; zero signature elements is `SignerSetMismatch`. A verifier must not replace a C-10 error with a consumer error for a C-10 check. Consumer authorization and effect errors are owned by the consumer and are outside this table. A failed effect reverts under SHARED-029 and leaves the nonce unused; it is not a C-10 denial. Contract signatures have no separate error: a non-65-byte response is `InvalidSignatureFormat`, and a 65-byte value is judged by recovery as `SignerSetMismatch` or `ZeroSigner`.

### Events

Shared emits no events. The consumer emits the events that record nonce consumption and the authorized effect; C-11 and C-20 own their payload events. A C-10 denial emits no event. This spec defines no event data.

## Invariants

1. **Domain isolation.** A payload verifies only on the chain and at the verifying contract named by its domain. See SHARED-003 through SHARED-006 and SHARED-034 through SHARED-035.
2. **Envelope binding.** A signed payload is bound to exactly one chain, verifying contract, payload type, inner payload, nonce, deadline, and signer set; changing any of them invalidates the signature or the payload. See SHARED-007 through SHARED-010 and SHARED-034 through SHARED-038.
3. **Canonical encoding.** The same typed value always produces the same type string, `typeHash`, `hashStruct`, and digest across implementations. See SHARED-012 through SHARED-016.
4. **Structural decoding.** Every accepted inner payload decodes exactly as its declared fields, with no missing, extra, mistyped, or trailing data. See SHARED-014.
5. **Signature canonicality.** Every accepted signature is the unique low-`s`, 65-byte ECDSA form that recovers a non-zero address; the verifier does not inspect code at the signer address, and no contract signature scheme is representable. See SHARED-017 through SHARED-021.
6. **Signer-set exactness.** Every accepted payload has a non-empty required signer set, a signature multiset whose cardinality equals that set, and recovered addresses that equal the required set, canonicalized in ascending address order, with distinct addresses and no extra or missing signer. See SHARED-022 through SHARED-026.
7. **Nonce single use.** A nonce is used at most once in its scope and is denied forever after in that scope. See SHARED-025 through SHARED-027.
8. **Nonce atomicity.** Nonce consumption and the authorized effect commit or revert together. See SHARED-029.
9. **Deadline bound.** No accepted payload has a zero deadline or a block timestamp greater than its deadline; there is no maximum deadline. See SHARED-030 through SHARED-033.
10. **Recomputed trust.** The verifier accepts only the type hash and payload hash it recomputes from the structurally decoded payload. See SHARED-040 and SHARED-041.
11. **Fixed and injective declarations.** The consumer's declaration set is fixed for its lifetime, and distinct effects always produce distinct inner hashes. See SHARED-042 and SHARED-049.
12. **No reserved values.** Nonce `0`, zero type and payload hashes, and the maximum deadline have no special branch; only deadline `0` is denied by value, and signer-set cardinality is governed by SHARED-023. See SHARED-050.
13. **No policy and no state.** Shared never decides authorization and never stores, emits, or upgrades. See SHARED-043 through SHARED-046.
14. **Deterministic denial.** A payload with several failures produces the first error in the SHARED-048 order and sub-order, independent of signature order, and every denial is atomic. See SHARED-048.

## Deterministic examples

The examples use a neutral, illustrative inner payload type `ExamplePayload(uint256 exampleId)`. It is not a protocol payload and is not owned by C-11 or C-20. `T` is its type hash; `H(x)` is its `hashStruct` for `exampleId = x`. `D` is the digest for chain `10`, verifying contract `V1`, type `T`, payload `H(42)`, nonce `7`, and deadline `1,000,000`. `A`, `B`, and `C` are distinct non-zero addresses controlled by their keys, with `A < B < C` in ascending address order. `V1` and `V2` are distinct non-zero contracts on chain `10`; `V1` has the same address on chain `11`. `S(X)` is a valid low-`s` 65-byte signature by `X` over `D`. Time is in Unix seconds.

### Example 1: valid payload

Inputs:

- Chain `10`; verifying contract `V1`; payload type `T`; inner payload `{exampleId: 42}`; nonce `7`; deadline `1,000,000`; block timestamp `999,999`; signature `S(A)`.
- The type declares the required signer set `{A}`.

Result:

- The envelope is valid. The effect is applied and nonce `7` is recorded as used in scope `(10, V1, T, {A})` atomically.

### Example 2: wrong chain ID

Inputs:

- The Example 1 payload and `S(A)` presented on chain `11` at the same `V1` address, at timestamp `999,999`.

Result:

- Denied with `InvalidDomain`. Nonce `7` remains unused on chain `10` and on chain `11`.

### Example 3: wrong verifying contract

Inputs:

- The Example 1 payload and `S(A)` presented at `V2` on chain `10`.

Result:

- Denied with `InvalidDomain`. Nonce `7` remains unused at `V1` and `V2`.

### Example 4: different payload type

Inputs:

- The verifier declares `ExamplePayload(uint256 exampleId)` and a second type `ExamplePayload2(uint256 exampleId)`.
- A payload with inner data `{exampleId: 42}`, envelope `payloadType = T`, and a decoded type of `ExamplePayload2`.

Result:

- Denied with `InvalidPayloadType`. The encoded inner data being identical does not make the types equal. Nonce `7` remains unused.

### Example 5: different payload

Inputs:

- The envelope carries `payloadType = T` and `payloadHash = H(42)`; the decoded inner payload is `{exampleId: 43}`.

Result:

- Denied with `InvalidPayloadHash`. The recomputed hash is `H(43)`, which differs from the envelope. Nonce `7` remains unused.

### Example 6: reused nonce

Inputs:

- Example 1 has succeeded and nonce `7` is used in scope `(10, V1, T, {A})`.
- The identical payload and `S(A)` are submitted again.

Result:

- Denied with `NonceAlreadyUsed`. The applied effect is unchanged and no second effect occurs.

### Example 7: parallel nonces

Inputs:

- Payload `P1` uses nonce `7` and payload `P2` uses nonce `8` in the same scope; both are otherwise valid.

Result:

- Both succeed in either order. Nonce `9` may be used next; no gap-free sequence is required.

### Example 8: shared ceremony nonce

Inputs:

- An illustrative multi-signer type `ExampleThreeParty(uint256 exampleId)` declares required signers `{A, B, C}`.
- One payload uses nonce `7` and carries `S(A)`, `S(B)`, and `S(C)`; the scope is `(10, V1, T3, {A, B, C})`.

Result:

- The payload succeeds once and consumes nonce `7` for that scope. A resubmission is denied with `NonceAlreadyUsed`. A payload for the same type with only `{A, B}` is denied with `SignerSetMismatch` and consumes no nonce.

### Example 9: deadline boundary

Inputs:

- Example 1 with deadline `1,000,000`.
- Case A: block timestamp `1,000,000`. Case B: block timestamp `1,000,001`.

Result:

- Case A is allowed; `now == deadline`.
- Case B is denied with `ExpiredPayload`; nonce `7` remains unused.

### Example 10: zero deadline

Inputs:

- A valid envelope with deadline `0`, verified at timestamp `0`.

Result:

- Denied with `InvalidDeadline`. The payload is never valid, regardless of the timestamp.

### Example 11: high-s signature

Inputs:

- The Example 1 payload with a signature whose `s' = n - s` for the valid low-`s` value `s`, and the matching `v`.

Result:

- Denied with `InvalidSignature`. The high-`s` form recovers `A` but is the malleable counterpart of `S(A)` and is never accepted.

### Example 12: zero signature component

Inputs:

- Case A: a signature with `r = 0`. Case B: a signature with `s = 0`.

Result:

- Both are denied with `InvalidSignature`; neither consumes nonce `7`.

### Example 13: zero recovered address

Inputs:

- A signature whose recovery yields the zero address.

Result:

- Denied with `ZeroSigner`; nonce `7` remains unused.

### Example 14: duplicate signer

Inputs:

- A type declares required signers `{A, B}`.
- The payload carries two signatures that both recover `A`.

Result:

- Denied with `DuplicateSigner`; the signer count alone does not make the set valid; nonce `7` remains unused.

### Example 15: contract signature

Inputs:

- A smart account `W` returns an ERC-1271 acceptance for `D`; the payload presents the ABI-encoded contract response instead of a 65-byte ECDSA signature.
- Case B: the payload presents a 65-byte value that recovers an address `X` that is not the required signer.

Result:

- Case A is denied with `InvalidSignatureFormat`; the response is not 65 bytes.
- Case B is denied with `SignerSetMismatch`; recovery succeeds but `X` is not required.
- No external call makes a contract signature valid in v1.

### Example 16: reverted effect

Inputs:

- A valid envelope with nonce `7`; the consumer's authorized effect reverts.

Result:

- The transaction reverts atomically. Nonce `7` remains unused and the consumer state is unchanged. A later retry with the same payload is allowed.

### Example 17: unknown payload type

Inputs:

- An envelope whose `payloadType` is a type the verifier does not declare, with an otherwise valid signature.

Result:

- Denied with `UnsupportedPayloadType` before signature recovery; nonce `7` remains unused.

### Example 18: caller-supplied hash

Inputs:

- The caller supplies `payloadHash = H(43)` beside a decoded payload `{exampleId: 42}`; the verifier recomputes `H(42)`.

Result:

- Denied with `InvalidPayloadHash`. A verifier that accepts the caller value without recomputation fails SHARED-041.

### Example 19: wrong preimage

Inputs:

- The signer `A` signs `H(42)` instead of the SHARED-010 digest `D`; the resulting 65-byte signature is presented with the Example 1 envelope.

Result:

- Recovery yields an address `X` different from `A`; the payload is denied with `SignerSetMismatch`.
- If recovery instead yields the zero address, the denial is `ZeroSigner`.
- The payload is never accepted as `A`.

### Example 20: competing payloads with the same nonce

Inputs:

- Two different, otherwise valid payloads `P1` and `P2` use nonce `7` in the same scope; nonce `7` is unused.
- Case A: `P1` executes first. Case B: `P1`'s effect reverts.

Result:

- Case A: `P1` succeeds and consumes nonce `7`; `P2` is then denied with `NonceAlreadyUsed`.
- Case B: `P1` consumes no nonce; `P2` may succeed with nonce `7`.
- There is no reservation; the first successful effect wins.

### Example 21: edge values

Inputs:

- Case A: a valid payload with nonce `0`, deadline `2^256 - 1`, verified at `now = 2^256 - 1`.
- Case B: an envelope with `payloadType = 0` and an otherwise valid declaration set.
- Case C: a declared type with `payloadHash = 0` and a decoded inner payload whose recomputed hash is not zero.

Result:

- Case A is allowed: nonce `0` is consumed and the maximum deadline is valid at `now == deadline`.
- Case B is denied with `UnsupportedPayloadType` because `0` is not in the declaration set, not because it is zero.
- Case C is denied with `InvalidPayloadHash` because `0` does not match the recomputed hash, not because it is zero.

### Example 22: codeless verifying contract

Inputs:

- A consumer declaration names an externally owned account `E` as its verifying contract.

Result:

- The declaration fails conformance under SHARED-049, and no payload of that type is accepted. A verifier that presents a payload at `E` is denied with `InvalidDomain`.

### Example 23: zero signatures

Inputs:

- A declared type requires signer set `{A}`.
- Case A: the payload supplies zero signature elements.
- Case B: the payload supplies one signature element of zero length.

Result:

- Case A is denied with `SignerSetMismatch` at SHARED-048 step 12; the count is `0`.
- Case B is denied with `InvalidSignatureFormat` at SHARED-048 step 8; a present element has an invalid length.
- Neither case is a malformed envelope.

### Example 24: code-bearing signer

Inputs:

- Address `A` has EIP-7702 delegated code at verification time and presents a valid low-`s` 65-byte ECDSA signature `S(A)` over `D`.

Result:

- The payload is accepted; the signer is the recovered address `A`, and the verifier does not inspect code at `A`.
- A contract signature scheme that cannot produce `S(A)` remains denied under SHARED-017.

### Example 25: non-canonical type string

Inputs:

- Case A: a declaration uses `ExamplePayload(uint exampleId)` with the alias `uint`.
- Case B: a runtime payload presents a type excluded by declaration conformance.

Result:

- Case A fails conformance under SHARED-012 and SHARED-049; the type is not added to the set.
- Case B is denied with `UnsupportedPayloadType` at SHARED-048 step 1.

### Example 26: verifying contract loses code

Inputs:

- `V1` is a contract with code at declaration time and loses its code before a later verification.

Result:

- The declaration itself remains fixed, but the later verification is denied with `InvalidDomain` because `V1` has no code at verification time; the nonce is not consumed.

## Open decisions

No open decision remains for C-10. It is accepted with the Q-119 clarifications: a code-bearing address, including an EIP-7702 address, is accepted when it presents a valid 65-byte ECDSA signature, and the verifier does not inspect code at the signer address; the verifying contract must have code at each verification, and its code state is re-evaluated there. The signature multiset is a separate input and is not part of the envelope or the signed digest.

The choice between an ERC-4337 paymaster and an EIP-712 meta-transaction is decided by C-20 and [ADR-0003](../../adr/0003-relay-intent-consumer.md); ERC-4337 is not selected for v1. C-10 defines the common signature validity that the selected mechanism applies and selects no mechanism itself.

The inner payload fields of the ceremony are defined by C-11 and the intent fields by C-20, both accepted; their definitions do not change the envelope, domain, signature, nonce, deadline, or replay rules in this spec.

Under this accepted spec, the consumer-owned SHARED requirements remain enforceable only in the consumer's specification and test suite. `shared` must not gain a type registry, a code read at signer addresses, or policy to satisfy them; doing so would conflict with SHARED-043 through SHARED-046 and the shared constitution.

## Test map

| Planned test | Requirement IDs | Type | Status |
|---|---|---|---|
| `test_domain_type_string` | SHARED-001 | Unit, golden vector | Planned |
| `test_domain_constants` | SHARED-002 | Unit | Planned |
| `test_chain_id_at_verification` | SHARED-003 | Unit, integration | Planned |
| `test_domain_separator_cache` | SHARED-004 | Unit, integration | Planned |
| `test_verifying_contract` | SHARED-005 | Unit, declaration conformance | Planned |
| `test_verifying_contract_per_type` | SHARED-006 | Unit, integration | Planned |
| `test_envelope_type_string` | SHARED-007 | Unit, golden vector | Planned |
| `test_payload_type_and_hash` | SHARED-008 | Unit, golden vector | Planned |
| `test_inner_payload_no_nonce_deadline` | SHARED-009 | Unit, review, declaration conformance | Planned |
| `test_signing_digest` | SHARED-010 | Unit, golden vector | Planned |
| `test_wrong_preimage` | SHARED-011 | Unit, negative | Planned |
| `test_canonical_type_string` | SHARED-012 | Unit, declaration conformance | Planned |
| `test_encode_data_order` | SHARED-013 | Unit, golden vector | Planned |
| `test_payload_structure` | SHARED-014 | Unit, negative | Planned |
| `test_type_hash_and_hash_struct` | SHARED-015 | Unit, golden vector | Planned |
| `test_dynamic_field_encoding` | SHARED-016 | Unit, declaration conformance | Planned |
| `test_signature_scheme` | SHARED-017 | Unit, negative | Planned |
| `test_signature_format` | SHARED-018 | Unit, boundary | Planned |
| `test_signature_values` | SHARED-019 | Unit, negative | Planned |
| `test_signature_v` | SHARED-020 | Unit, boundary | Planned |
| `test_low_s` | SHARED-021 | Unit, malleability | Planned |
| `test_zero_recovered_address` | SHARED-022 | Unit, negative | Planned |
| `test_signer_count_and_set` | SHARED-023 | Unit, property | Planned |
| `test_duplicate_signers` | SHARED-024 | Unit, negative | Planned |
| `test_nonce_single_use` | SHARED-025 | Unit, property | Planned |
| `test_nonce_scope` | SHARED-026 | Unit, integration | Planned |
| `test_nonce_permanent_denial` | SHARED-027 | Unit, invariant | Planned |
| `test_ceremony_shared_nonce` | SHARED-028 | Integration | Planned |
| `test_nonce_atomicity` | SHARED-029 | Unit, reentrancy, invariant | Planned |
| `test_deadline_required` | SHARED-030 | Unit | Planned |
| `test_deadline_boundary` | SHARED-031 | Unit, boundary | Planned |
| `test_zero_deadline` | SHARED-032 | Unit, boundary | Planned |
| `test_consumer_deadline_cap` | SHARED-033 | Unit, integration | Planned |
| `test_cross_chain_replay` | SHARED-034 | Unit, cross-chain | Planned |
| `test_cross_contract_replay` | SHARED-035 | Unit, integration | Planned |
| `test_cross_type_replay` | SHARED-036 | Unit, negative | Planned |
| `test_payload_substitution` | SHARED-037 | Unit, negative | Planned |
| `test_nonce_replay` | SHARED-038 | Unit, integration | Planned |
| `test_payload_type_registry` | SHARED-039 | Unit, negative | Planned |
| `test_payload_type_hash_match` | SHARED-040 | Unit, negative | Planned |
| `test_payload_hash_recompute` | SHARED-041 | Unit, negative | Planned |
| `test_inner_payload_context` | SHARED-042 | Property, review, declaration conformance | Planned |
| `test_shared_stateless` | SHARED-043 | Unit, surface | Planned |
| `test_no_policy` | SHARED-044 | Unit, integration | Planned |
| `test_no_events` | SHARED-045 | Unit, event | Planned |
| `test_common_errors` | SHARED-046 | Unit, surface | Planned |
| `test_numeric_domain` | SHARED-047 | Fuzz, boundary | Planned |
| `test_denial_precedence` | SHARED-048 | Unit, fuzz, boundary | Planned |
| `test_payload_declaration_set` | SHARED-049 | Review, integration, declaration conformance | Planned |
| `test_no_reserved_values` | SHARED-050 | Unit, boundary | Planned |

No test is claimed as passing. The module and the test workspace do not exist yet; every row is a planned test.

## References

- [Spec conventions](../README.md)
- [Capability map](../capability-map.md)
- [Glossary](../../glossary.md)
- [Docs constitution](../../constitution.md)
- [`contracts/shared/constitution.md`](../../../contracts/shared/constitution.md)
- [`contracts/factory/constitution.md`](../../../contracts/factory/constitution.md)
- [On-chain architecture](../../architecture/onchain.md)
- [Key flows](../../architecture/flows.md)
- [Architecture decisions](../../architecture/decisions.md)
- [Clarification log](../../clarification-log.md)
- [Funding and gas sponsorship](../C-07-funding-sponsorship/spec.md) (C-07, accepted; FUNDING-015 and FUNDING-028)
- [`contracts/AGENTS.md`](../../../contracts/AGENTS.md)
- [Root `AGENTS.md`](../../../AGENTS.md)
