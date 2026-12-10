# QR payloads

**Status:** accepted
**Area:** `SDKQR`
**Requirement IDs:** SDKQR-001–SDKQR-086
**Last updated:** 2026-12-08

## Context

`packages/sdk-qr/` owns the wire format for every QR payload exchanged by the Demurrage clients. A QR payload is versioned, bounded, public-data-only, canonically encoded, and checksummed. This spec defines that wire format, the two v1 payload types, the pure encode/decode codec, and the strict parsing rules. It does not define what a payload means: C-10 owns the signed payload, C-11 owns the community config, and C-15 owns the proposal action payload.

The QR channel is one side of the wallet connection decision. The dashboard may connect to a wallet through WalletConnect or a QR handoff; that choice remains open in [`architecture/decisions.md`](../../architecture/decisions.md). C-16 defines the QR side when that channel is used, and neither selects nor requires the channel.

C-10 defines the EIP-712 domain, the `RustPayload` signed envelope, the canonical type strings, signature validation, nonce, deadline, and replay denial. C-11 defines the ceremony `CommunityConfig`, its fields, its order, its EIP-712 encoding, the member order, the allowlist order, and its configuration rules. C-15 defines the typed proposal builders, validators, and the canonical action payload for the five C-09 actions. C-13 defines the branded domain types, the canonical address form, `Result`, and typed errors. C-16 transports those values and does not revalidate or redefine them.

The outer frame in this spec is the **QR envelope**. It is not the C-10 `RustPayload`; for the ceremony it carries the C-10 fields, the C-11 config values, and the signatures. The QR checksum detects corruption only. It is not authentication, a signature, a nonce, or a deadline. Authentication remains C-10.

V1 defines exactly two QR payload types: the three-party ceremony and the proposal handoff. Payment and membership invitation are not C-16 v1 payload types; if they are added later, they use the same envelope through a spec update. No payload contains a private key, mnemonic, signed transaction, or secret.

Consumers are `WALLETQR` (C-22), `WALLETFLOW` (C-24, C-25, and C-27), `ANDROID` (C-29), `DASHBOARD` (C-31), and `E2E` (C-35). The Android app renders wallet flow state; it does not implement the codec.

The proposal action type field is a C-16 transport hint; the authoritative action type is inside the C-15 payload. C-16 does not verify consistency; C-15 and the proposal flows verify that the hint matches the decoded C-15 action before signing or submission.

The decoder has one fixed parse order: validate `now`, check the global size and the five-byte common header, read version, type, and flags, validate the expected community once the type is known, check the per-type size and header/length, verify the checksum, then check expiry, community, and the inner payload. An input shorter than the common header or with an unknown type is denied deterministically before any per-type parse.

The codec is pure. It has no network, chain client, storage, UI, ambient clock, randomness, or side effect. `now` and the expected community are explicit inputs. The same typed input produces byte-identical output in TypeScript and Kotlin, and the golden vectors are shared between both implementations.

## Scope and non-goals

**In scope**

- The versioned QR envelope: version, type tag, flags, community scope, expiry, payload length, canonical payload, and CRC-32 checksum.
- The closed v1 payload set: ceremony and proposal handoff.
- The ceremony payload: C-11 `CommunityConfig` values in C-11 order, the C-10 `payloadType`, `payloadHash`, `nonce`, and `deadline`, and `0..3` signatures of 65 bytes.
- The proposal payload: the C-16 transport hint tag and the C-15 canonical action payload, with community and expiry in the envelope.
- Reversible canonical forms for addresses, unsigned integers, bytes, UTF-8 strings, and arrays.
- Caller input validation for `now` and the expected community, and the proposal action type transport hint.
- Pure encode/decode, strict parsing, unknown fields and trailing bytes, unknown version and type, checksum, size, community, and expiry denials.
- The CRC-32 checksum as integrity only, and the size bounds.
- Semantic versioning and the golden-vector and test obligations.
- Security and public-API constraints: no secrets, no logging, no telemetry, no `any` or unapproved suppressions, no dynamic code, and no unapproved runtime dependency.
- Boundaries with C-10, C-11, C-13, C-15, C-22, C-24, C-25, C-27, C-31, and C-34.

**Non-goals**

- The validity of the signed payload: domain, envelope, type hash, `hashStruct`, signatures, nonce, deadline, and replay are C-10.
- The fields, order, and EIP-712 encoding of `CommunityConfig`: C-11. The fields and encoding of the action payload: C-15.
- Validation of signatures, nonces, signed deadlines, configuration bounds, membership, or authorization. Each owner applies its own rule.
- Scanning, the camera, rendering, QR error-correction level, the QR library, and Android UX.
- The ceremony (C-24), payment (C-25), invitation (C-27), and proposal handoff (C-31) flows; C-16 defines only the codec.
- The WalletConnect versus QR-handoff decision; C-16 defines the QR side when that channel is used.
- Key custody and signing (C-21), addresses and artifacts (C-33), and CI gates (C-34).
- Private keys, mnemonics, signed transactions, and any secret; QR payloads are public.
- Function names, module format, package manager, storage layout, and code.
- Payload types outside the v1 set, on-chain events, and protocol errors.

## Actors and permissions

| Actor | Allowed | Denied |
|---|---|---|
| Caller (wallet flow, dashboard flow, E2E) | Supply a typed payload value, an explicit `now`, and the expected community; consume the typed result or failure | Rely on an ambient clock or ambient community; supply an opaque payload; bypass the codec with manual bytes |
| `sdk-qr` codec | Encode and decode the two payload types; enforce version, type, flags, structure, canonical wire encoding, checksum, size, expiry, and community; return typed `Result` values | Validate signatures, nonces, signed deadlines, configuration bounds, membership, or authorization; open a connection; keep state; render; log payloads |
| C-10 signed payload | Define domain, envelope, type hash, `hashStruct`, signature, nonce, deadline, and replay | Redefine the QR wire format or the checksum |
| C-11 `CommunityConfig` | Define the config fields, order, EIP-712 encoding, member order, allowlist order, and config rules | Redefine the QR wire format or the checksum |
| C-15 action payload | Define the typed builders, validators, and canonical action encoding for the five C-09 action types | Redefine the QR wire format or the checksum |
| C-13 domain types | Provide branded types, canonical addresses, `Result`, and typed errors | Be redefined, hand-written, or deep-imported by C-16 |
| C-22 wallet QR | Scan, validate scanner input, handle replay, and reject malformed input at the scanner | Encode payloads or define the codec |
| C-24, C-25, C-27, C-31 | Own ceremony, payment, invitation, and dashboard proposal flows and UX | Be implemented inside C-16 |
| C-34 CI gates | Enforce the test, golden-vector, typecheck, and regeneration obligations | Be defined or configured by C-16 |

Only the `sdk-qr` package entry point is a public surface. C-16 has no privileged actor: every consumer receives the same read-only codec surface.

## State and data

`packages/sdk-qr/` owns no durable state. Every item below is an input, a derived value, or an output.

| Item | Meaning |
|---|---|
| QR envelope | The versioned binary frame defined by this spec. It is transport, not the C-10 `RustPayload`. |
| Version | The three-byte semver value `major.minor.patch`; v1 is `1.0.0`. |
| Type tag | One byte that selects the payload codec: `0x01` ceremony, `0x02` proposal handoff. |
| Flags | One byte reserved for future envelope features; must be `0x00` in v1. |
| Community ID | The 20-byte community address for the proposal type; absent for the ceremony type. It is the C-13 `CommunityId` in the typed API. |
| Expiry | The eight-byte unsigned Unix timestamp, in seconds, through which the envelope is valid. |
| Payload length | The two-byte unsigned length of the payload bytes. |
| Payload | The canonical ceremony or proposal payload bytes. |
| QR checksum | The four-byte CRC-32/IEEE value over the envelope bytes before the checksum. |
| Ceremony payload | The C-10 fields, the C-11 `CommunityConfig` values, the signature count, and the signatures. |
| Proposal payload | The C-16 action type tag and the C-15 canonical action payload bytes. |
| Action type tag | The one-byte proposal transport hint `0x01`–`0x05`; it is not the authoritative action identity. The authoritative action type is inside the C-15 payload. |
| Expected community | The caller-supplied canonical C-13 `CommunityId` required by the proposal decoder; it is not read from the environment, and an invalid input is `InvalidExpectedCommunity`. |
| `now` | The caller-supplied `bigint` Unix timestamp in `0..2^64-1` used for the expiry check; it is not read from the environment, and an invalid input is `InvalidNow`. |
| Typed result | The C-13 `Result` with a decoded ceremony or proposal value, or a C-16 failure. |
| C-16 failure | The typed codec failure defined in [Errors and events](#errors-and-events); it is not a protocol error. |
| Golden vector | A fixed typed input and its expected envelope bytes, or a fixed malformed input and its expected failure. |

### Envelope layout

The envelope field order is fixed. All multi-byte integers are unsigned big-endian.

| Offset (ceremony) | Offset (proposal) | Field | Width | Encoding | Presence |
|---|---|---|---|---|---|
| 0 | 0 | `version` | 3 | `major`, `minor`, `patch` as three `uint8` values | Always |
| 3 | 3 | `typeTag` | 1 | `uint8` | Always |
| 4 | 4 | `flags` | 1 | `uint8`, `0x00` in v1 | Always |
| — | 5 | `communityId` | 20 | 20 raw address bytes | Proposal only |
| 5 | 25 | `expiry` | 8 | `uint64` Unix seconds | Always |
| 13 | 33 | `payloadLength` | 2 | `uint16` | Always |
| 15 | 35 | `payload` | `payloadLength` | Bytes | Always |
| `15 + L` | `35 + L` | `checksum` | 4 | CRC-32/IEEE, big-endian | Always |

For ceremony, the total length is `19 + L`; for proposal, it is `39 + L`, where `L` is the payload length. A ceremony envelope must not contain the community field; a proposal envelope must contain exactly 20 community bytes.

The **common header** is exactly five bytes: `version` (3), `typeTag` (1), and `flags` (1). An input shorter than five bytes cannot be parsed as an envelope. The **per-type header** is 15 bytes for ceremony and 35 bytes for proposal, before the payload.

### Ceremony payload layout

The ceremony payload preserves the C-11 field order. It carries the C-10 envelope fields first, then the `CommunityConfig` values, then the signature section. The alias and string lengths are `uint16`; the member count is `uint8`; the allowlist count is `uint16`.

The payload carries the `CommunityConfig` values in a reversible canonical form, not the EIP-712 `encodeData`. The EIP-712 encoding hashes dynamic fields and is not reversible, so the decoder must recover the values and recompute `payloadHash` from them under C-11.

| Order | Field | Width | Encoding |
|---|---|---|---|
| 1 | `payloadType` | 32 | C-10 type hash, `bytes32` |
| 2 | `payloadHash` | 32 | C-10 `hashStruct`, `bytes32` |
| 3 | `nonce` | 32 | `uint256` big-endian |
| 4 | `deadline` | 32 | `uint256` big-endian |
| 5 | `nameLength` | 2 | `uint16` |
| 6 | `name` | `nameLength` | UTF-8 bytes |
| 7 | `symbolLength` | 2 | `uint16` |
| 8 | `symbol` | `symbolLength` | UTF-8 bytes |
| 9 | `rustRate` | 32 | `uint256` big-endian |
| 10 | `memberCount` | 1 | `uint8`, exactly `3` |
| 11 | `members` | `3 × (20 + 2 + aliasLength + 32)` | Three `MemberConfig` entries in C-11 order |
| 12 | `approvalThreshold` | 32 | `uint256` big-endian |
| 13 | `votingDuration` | 32 | `uint256` big-endian |
| 14 | `proposalLimit` | 32 | `uint256` big-endian |
| 15 | `rollingWindow` | 32 | `uint256` big-endian |
| 16 | `creationCooldown` | 32 | `uint256` big-endian |
| 17 | `fundingTransactionCap` | 32 | `uint256` big-endian |
| 18 | `fundingMemberLimit` | 32 | `uint256` big-endian |
| 19 | `fundingRateLimitPeriod` | 32 | `uint256` big-endian |
| 20 | `allowlistCount` | 2 | `uint16` |
| 21 | `allowlist` | `allowlistCount × 20` | Raw address bytes in C-11 order |
| 22 | `signatureCount` | 1 | `uint8`, `0..3` |
| 23 | `signatures` | `signatureCount × 65` | `r \|\| s \|\| v` bytes, opaque to C-16 |

Each `MemberConfig` entry is, in order: `member` 20 bytes, `aliasLength` 2 bytes, `alias` UTF-8 bytes, and `approvedValue` 32 bytes `uint256` big-endian. C-16 preserves the supplied member and allowlist order; C-11 owns the ascending-order rule and the configuration bounds.

### Proposal payload layout

| Order | Field | Width | Encoding |
|---|---|---|---|
| 1 | `actionType` | 1 | `uint8` transport hint: `0x01` add member, `0x02` change member value, `0x03` remove member, `0x04` spend treasury, `0x05` change configuration. The C-15 payload is authoritative for the action identity. |
| 2 | `actionPayloadLength` | 2 | `uint16`, at least `1` |
| 3 | `actionPayload` | `actionPayloadLength` | The exact C-15 canonical action payload bytes |

The proposal community ID and expiry are envelope fields; the proposal payload does not repeat them.

### Canonical forms

- An address on the wire is exactly 20 bytes. In the typed API it is the C-13 canonical lowercase `0x` plus 40 hexadecimal digits.
- An unsigned integer is big-endian at its fixed width: `uint8`, `uint16`, `uint64`, or `uint256`. In the typed API every numeric value is a `bigint`; `number` and floating point are denied.
- A variable-length byte sequence is length-prefixed with a `uint16` equal to its exact byte count; no padding or alignment is allowed. Fixed-size byte fields such as addresses, hashes, and signatures are not length-prefixed.
- A string is length-prefixed UTF-8 with a `uint16`; no normalization, case folding, or trimming is allowed.
- An array is count-prefixed with the width stated for that array; the codec preserves order and does not sort, deduplicate, default, or reorder.
- No field is optional, nullable, omitted when zero, or defaulted. Every field is present exactly once in every value of its type.

## Requirements

### Payload set and type tags

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| SDKQR-001 | The codec must define exactly two QR payload types: ceremony and proposal handoff. No other payload type may be represented by the typed surface, encoded, or decoded; a type tag outside the two is denied with `UnknownQrPayloadType`. Payment request and membership invitation are not C-16 v1 payload types. | The typed union has exactly two variants; an attempt to encode or decode a third type is denied with `UnknownQrPayloadType`; no payment or invitation schema exists. | Planned unit test `test_sdkqr_001_closed_payload_set` (SDKQR-001). |
| SDKQR-002 | The type tag must be one byte: `0x01` for ceremony and `0x02` for proposal handoff. `0x00` and every value `0x03`–`0xFF` are denied with `UnknownQrPayloadType`. The tags are stable for the lifetime of envelope version `1.0.0`. | `0x01` and `0x02` dispatch to the ceremony and proposal codecs; `0x00`, `0x03`, and `0xFF` are denied; no tag is reassigned. | Planned unit and boundary test `test_sdkqr_002_type_tags` (SDKQR-002). |
| SDKQR-003 | The type tag must be carried in every envelope and covered by the checksum. The decoder must dispatch to exactly one payload codec after reading the tag and must not attempt another codec after a type-specific denial. | Changing the tag changes the checksum; a ceremony-tagged payload is not parsed as a proposal; a proposal-tagged payload is not parsed as a ceremony; a type-specific denial is final. | Planned unit test `test_sdkqr_003_type_dispatch` (SDKQR-003). |
| SDKQR-004 | The ceremony payload type must transport the C-11 `CommunityConfig` and the C-10 signed envelope; the proposal payload type must transport the C-15 canonical action payload. C-16 must not define or own the fields of either. | The ceremony decoder produces the C-11 fields and the C-10 envelope fields; the proposal decoder produces the C-15 action payload bytes; no C-16 field is added to either. | Planned boundary test `test_sdkqr_004_payload_owners` (SDKQR-004). |
| SDKQR-005 | The encoder must accept only the typed discriminated union for the two payload types. It must not accept an opaque byte payload, a caller-supplied type tag independent of the typed value, or a generic map. A caller-supplied type tag that disagrees with the typed value is denied with `UnknownQrPayloadType`. | The encoder accepts a ceremony or proposal typed value; it denies raw bytes, a generic map, and a mismatched tag; the encoded tag equals the typed value's tag. | Planned unit and negative test `test_sdkqr_005_typed_encoder_input` (SDKQR-005). |
| SDKQR-006 | Adding a payload type or changing the wire layout of an existing type must require a spec update; a wire-breaking change must require a major envelope version. C-16 v1 defines no payment, invitation, event, or protocol payload type. | The v1 declaration set contains only the two types; a third type is not representable; a fixture spec addition without a version change fails review. | Planned review and boundary test `test_sdkqr_006_no_extra_payload_types` (SDKQR-006). |

### Envelope and versioning

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| SDKQR-007 | The QR envelope must be a binary frame. JSON, JSON canonicalization (JCS), URI schemes, query parameters, and free-text encodings are denied. | The encoder output is binary bytes; no JSON or URI parser is used; a fixture JSON or URI input is denied as `MalformedEnvelope`. | Planned unit and negative test `test_sdkqr_007_binary_envelope` (SDKQR-007). |
| SDKQR-008 | The envelope field order must be exactly: version, type tag, flags, community ID (proposal only), expiry, payload length, payload bytes, checksum. No field may be reordered, omitted, duplicated, or inserted. | The byte offsets match [Envelope layout](#envelope-layout); a reordered or inserted field is not decodable and is denied; the encoder emits the exact order. | Planned unit and golden-vector test `test_sdkqr_008_field_order` (SDKQR-008). |
| SDKQR-009 | Every multi-byte integer must be unsigned big-endian with the fixed width in the layout: version fields one byte each, expiry eight bytes, payload length two bytes, `uint256` values 32 bytes, counts one or two bytes as specified. No little-endian, varint, or host-endian encoding is allowed. | Golden vectors pin the big-endian bytes; a little-endian fixture is denied; no host-endian path exists. | Planned unit and golden-vector test `test_sdkqr_009_endianness_widths` (SDKQR-009). |
| SDKQR-010 | The version field must be three bytes: `major`, `minor`, and `patch`, each an unsigned 8-bit integer. Envelope version `1.0.0` is `0x01 0x00 0x00`. | `1.0.0` encodes as `010000`; a two-byte or four-byte version is `MalformedEnvelope`; the bytes are read big-endian per field. | Planned unit test `test_sdkqr_010_version_encoding` (SDKQR-010). |
| SDKQR-011 | The decoder must accept only envelope version `1.0.0`. A different major version, or a different minor or patch version until a spec update declares compatibility, is denied with `UnsupportedQrVersion`. The decoder must not ignore the version or fall back to `1.0.0`. | `1.0.0` decodes; `2.0.0`, `1.1.0`, `1.0.1`, and `0.0.0` are denied; no fallback occurs. | Planned unit and boundary test `test_sdkqr_011_version_acceptance` (SDKQR-011). |
| SDKQR-012 | The flags field must be one byte and must be `0x00` in v1. Every non-zero value is denied with `UnknownFlags`; no flag bit is defined. | `0x00` decodes; `0x01`, `0x80`, and `0xFF` are denied; no flag is interpreted. | Planned unit and boundary test `test_sdkqr_012_flags_zero` (SDKQR-012). |
| SDKQR-013 | The community field must be 20 raw bytes for the proposal type and absent for the ceremony type. Its presence must be fixed by the type tag, not by a flag, a length, a sentinel, or a default. A ceremony envelope must not carry a community field; a proposal envelope must carry exactly 20 bytes. | The proposal layout includes 20 bytes; the ceremony layout does not; a ceremony with 20 extra bytes is `MalformedEnvelope`; a proposal with a missing or 19/21-byte community is `MalformedEnvelope`. | Planned unit and boundary test `test_sdkqr_013_community_presence` (SDKQR-013). |
| SDKQR-014 | The expiry field must be eight bytes, unsigned big-endian, a Unix timestamp in seconds, and present in every envelope. It must be a non-zero value in `1..2^64-1`. There is no default, no ambient clock, and no envelope without an expiry. | Expiry `1` and `2^64-1` encode; `0` is `InvalidExpiry`; a missing expiry is `MalformedEnvelope`; the decoder uses the explicit `now` input. | Planned unit and boundary test `test_sdkqr_014_expiry_field` (SDKQR-014). |
| SDKQR-015 | The payload length field must be two bytes, unsigned big-endian, and must equal the exact number of payload bytes. A zero payload length is structurally inconsistent with both payload types and is denied with `MalformedPayload` after the envelope checks; a length that is shorter or longer than the bytes available before the checksum is denied with `MalformedEnvelope`. A payload larger than the type maximum is denied with `PayloadTooLarge`; the length field is never written for such a payload. | The length matches the payload; a zero length with a consistent total length is `MalformedPayload`; a one-byte-short or one-byte-long length is `MalformedEnvelope`; a payload larger than the type maximum is `PayloadTooLarge`. | Planned unit and boundary test `test_sdkqr_015_payload_length` (SDKQR-015). |
| SDKQR-016 | The checksum must be the last four bytes of the envelope. The total envelope length must be exactly the fixed header plus the payload length plus four bytes; no padding and no trailing bytes are allowed. | The total length equals the formula; an envelope with padding or trailing bytes is `MalformedEnvelope`; the checksum is read only from the last four bytes. | Planned unit and boundary test `test_sdkqr_016_checksum_position` (SDKQR-016). |

### Ceremony payload

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| SDKQR-017 | The ceremony payload must contain, in order: the C-10 `payloadType`, `payloadHash`, `nonce`, and `deadline`; the C-11 `CommunityConfig` fields in C-11 order; the signature count; and the signatures. It must not contain a creator, salt, decimals, module address, genesis field, or any other C-11 non-field. `nonce` and `deadline` are carried only as the C-10 envelope fields, not as C-11 fields. | The ceremony layout matches [Ceremony payload layout](#ceremony-payload-layout); an extra field is `MalformedPayload`; no C-11 non-field is accepted. | Planned unit and negative test `test_sdkqr_017_ceremony_payload_contents` (SDKQR-017). |
| SDKQR-018 | The C-10 fields in the ceremony payload must be `payloadType` 32 bytes, `payloadHash` 32 bytes, `nonce` 32 bytes `uint256` big-endian, and `deadline` 32 bytes `uint256` big-endian. They must be present exactly once and in that order. | The fields decode at the documented offsets; a missing, duplicated, or reordered field is `MalformedPayload`; nonce and deadline round-trip as `bigint`. | Planned unit and golden-vector test `test_sdkqr_018_ceremony_c10_fields` (SDKQR-018). |
| SDKQR-019 | The ceremony `payloadType` must equal `keccak256` of the canonical C-11 `CommunityConfig` type string. The decoder must recompute it and deny a mismatch with `PayloadTypeMismatch`; it must not trust the carried value. | A valid C-11 type hash matches; a one-byte change is denied; a caller-supplied hash is not trusted. | Planned unit and negative test `test_sdkqr_019_ceremony_payload_type` (SDKQR-019). |
| SDKQR-020 | The decoder must decode the `CommunityConfig` values and recompute `payloadHash = hashStruct(CommunityConfig)` using the C-11 EIP-712 encoding. It must deny a mismatch with `PayloadHashMismatch` and must not trust the carried hash. | The recomputed hash equals the carried hash for a valid config; changing one config value while keeping the carried hash is denied; an implementation that skips recomputation fails. | Planned unit and negative test `test_sdkqr_020_ceremony_payload_hash` (SDKQR-020). |
| SDKQR-021 | The `CommunityConfig` fields and types in the ceremony payload must be exactly those of C-11, in the same order. C-16 must not add, remove, reorder, rename, retype, default, or make optional a C-11 field. | A field-by-field comparison with C-11 passes; an added, removed, reordered, renamed, or retyped field is `MalformedPayload`; no default is applied. | Planned unit and review test `test_sdkqr_021_ceremony_config_exactness` (SDKQR-021). |
| SDKQR-022 | Strings in the ceremony payload (`name`, `symbol`, and each `alias`) must be length-prefixed UTF-8 with a two-byte unsigned big-endian length and must preserve the exact supplied bytes. The decoder must deny invalid UTF-8 with `InvalidUtf8`; C-16 must not validate C-11 content rules such as length bounds, character classes, or alias uniqueness. | Valid UTF-8 round-trips byte-exactly; a valid UTF-8 string containing NUL or a non-ASCII code point is transported and left to C-11; invalid UTF-8 is denied; a name of 65 bytes is transported and left to C-11 to deny; no normalization is applied. | Planned unit and boundary test `test_sdkqr_022_ceremony_strings` (SDKQR-022). |
| SDKQR-023 | The members field must be a one-byte count equal to `3` followed by exactly three member entries. Each entry must be the 20-byte member address, a two-byte alias length, the alias UTF-8 bytes, and a 32-byte `uint256` approved value. The codec must preserve the entry order and must not sort, deduplicate, or validate the alias or value. | Three entries round-trip in order; a count of `2` or `4` is `MalformedPayload`; a non-ascending order is transported and left to C-11; a zero value is transported and left to C-11. | Planned unit and boundary test `test_sdkqr_023_ceremony_members` (SDKQR-023). |
| SDKQR-024 | The relayer allowlist must be a two-byte count followed by exactly that many 20-byte addresses. The codec must preserve the order and must not sort, deduplicate, or validate zero addresses. | An empty list and a multi-entry list round-trip in order; a length mismatch is `MalformedPayload`; an unsorted or duplicate list is transported and left to C-11. | Planned unit and boundary test `test_sdkqr_024_ceremony_allowlist` (SDKQR-024). |
| SDKQR-025 | The ceremony `nonce` and `deadline` must be 32-byte `uint256` big-endian values. The codec must not truncate, narrow, or generate them, and must not validate nonce reuse or the signed deadline's validity. | `0` and `2^256-1` round-trip; a 31-byte field is `MalformedPayload`; the codec consumes no nonce and applies no deadline rule. | Planned unit and boundary test `test_sdkqr_025_ceremony_nonce_deadline` (SDKQR-025). |
| SDKQR-026 | The ceremony outer expiry must equal the C-10 `deadline`. The C-10 deadline must fit in the eight-byte outer expiry; a deadline greater than `2^64-1` is denied with `DeadlineOutOfRange`, and a deadline that differs from the outer expiry is denied with `DeadlineExpiryMismatch`. This is a C-16 transport limit; C-10's no-maximum rule remains intact, and the codec must not otherwise validate the signed deadline. | A matching deadline succeeds; a deadline of `2^64` and a mismatched deadline are denied with their named errors; no signature or nonce check occurs. | Planned unit and boundary test `test_sdkqr_026_ceremony_deadline_expiry` (SDKQR-026). |
| SDKQR-027 | The ceremony signature section must be a one-byte count in `0..3` followed by exactly `count × 65` bytes. A count greater than `3`, a section shorter than `count × 65`, or a section longer than `count × 65` is denied with `InvalidSignatureSection`. | Counts `0`, `1`, `2`, and `3` with the exact length decode; count `4`, a short section, and a long section are denied; the signatures are returned as opaque 65-byte values. | Planned unit and boundary test `test_sdkqr_027_ceremony_signature_section` (SDKQR-027). |
| SDKQR-028 | The codec must not validate signature format, `r`, `s`, `v`, recovery, signer set, duplicate signers, or signature count against C-11. It transports the count and bytes; C-10 and C-11 own signature validity and the required count. | A 65-byte arbitrary value is transported without a C-10 verdict; a high-`s` value is transported; a `0..2` count is structurally accepted and left to C-10/C-11; no signer recovery occurs. | Planned unit and boundary test `test_sdkqr_028_ceremony_no_signature_validation` (SDKQR-028). |

### Proposal payload

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| SDKQR-029 | The proposal payload must contain, in order: a one-byte action type, a two-byte action payload length, and the action payload bytes. It must not contain a community ID, expiry, nonce, deadline, signature, proposal identifier, creator, or lifecycle field. | The proposal layout matches [Proposal payload layout](#proposal-payload-layout); a repeated community or expiry is `MalformedPayload`; no lifecycle field is accepted. | Planned unit and negative test `test_sdkqr_029_proposal_payload_contents` (SDKQR-029). |
| SDKQR-030 | The proposal action type field must be one of the five C-16 wire tags `0x01`–`0x05`, corresponding to the five C-09 action types in the order C-15 projects them: `0x01` add member, `0x02` change member value, `0x03` remove member, `0x04` spend treasury, and `0x05` change configuration. The tag is a transport hint; the authoritative action type is inside the C-15 payload. `0x00` and `0x06`–`0xFF` are denied with `InvalidActionType`. | All five tags decode; `0x00`, `0x06`, and `0xFF` are denied; no sixth tag is representable; the tag is not treated as the authoritative C-09 action identity. | Planned unit and boundary test `test_sdkqr_030_proposal_action_types` (SDKQR-030). |
| SDKQR-031 | The proposal action payload length must be two bytes, unsigned big-endian, at least `1`, and exactly equal to the number of action payload bytes. A zero length is denied with `MalformedPayload`; a mismatch is denied with `MalformedPayload`. A proposal envelope that exceeds `512` bytes is denied with `PayloadTooLarge` before the length field is written. | A non-empty payload with the exact length decodes; zero length, one-byte-short, and one-byte-long lengths are denied; an envelope over `512` bytes is `PayloadTooLarge`. | Planned unit and boundary test `test_sdkqr_031_proposal_action_length` (SDKQR-031). |
| SDKQR-032 | The codec must treat the C-15 action payload as opaque bytes. It must not decode, revalidate, normalize, re-encode, or interpret the action payload, must not apply C-09 or C-15 validation, and must not use the bytes to validate the action type tag or the tag to validate the bytes. | Arbitrary bytes round-trip unchanged; an action payload that C-15 would deny is still transported; a mismatched tag and payload are transported and left to the consumer; no C-15 code is produced. | Planned unit and negative test `test_sdkqr_032_proposal_opaque_action` (SDKQR-032). |
| SDKQR-033 | The proposal community ID and expiry must be carried only in the envelope fields defined by this spec. The proposal payload must not repeat them, and the envelope must not omit them. | A proposal envelope has exactly one community and one expiry; a payload-level duplicate is `MalformedPayload`; a missing envelope field is `MalformedEnvelope`. | Planned unit test `test_sdkqr_033_proposal_no_duplicate_scope` (SDKQR-033). |
| SDKQR-034 | The proposal decoder must compare the envelope community ID with the expected community supplied by the caller. A mismatch is denied with `InvalidCommunity`; equality is required. The expected community is a 20-byte C-13 `CommunityId` and is never read from the environment; its input domain and failure are defined by SDKQR-085. | A matching community decodes; a different community is denied; a missing or invalid expected community is `InvalidExpectedCommunity` under SDKQR-085 before the comparison; the comparison uses the 20-byte values; no ambient community is used. | Planned unit and negative test `test_sdkqr_034_proposal_community_check` (SDKQR-034). |
| SDKQR-035 | The proposal codec must not validate the action's semantics, target authorization, configuration bounds, treasury balance, membership, proposal lifecycle, or execution. Those remain with C-15, C-09, C-08, and the owner modules. | A proposal with a statically invalid action is transported and left to C-15; no owner-module error is produced; no chain read occurs. | Planned boundary test `test_sdkqr_035_proposal_no_semantic_validation` (SDKQR-035). |

### Canonical forms

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| SDKQR-036 | An address on the wire must be exactly 20 bytes. In the typed API, an address must use the C-13 canonical form: `0x` followed by 40 lowercase hexadecimal digits. The encoder must deny a non-canonical address input with `InvalidCanonicalForm`; the decoder must return the canonical form. | A canonical address round-trips; uppercase, unprefixed, short, long, and non-hex inputs are denied at encode; decode output is canonical. | Planned unit and boundary test `test_sdkqr_036_canonical_addresses` (SDKQR-036). |
| SDKQR-037 | Every unsigned integer on the wire must be big-endian at its fixed width: `uint8`, `uint16`, `uint64`, or `uint256`. In the typed API every numeric value must be a `bigint`; `number` and floating point are denied. | `0` and the maximum for each width round-trip; a `number` argument does not type-check at the typed boundary and is denied at an untyped boundary; no float path exists. | Planned unit and boundary test `test_sdkqr_037_bigint_wire` (SDKQR-037). |
| SDKQR-038 | A variable-length byte sequence on the wire must be length-prefixed with a two-byte unsigned big-endian length that equals its exact byte count. Fixed-size byte fields such as addresses, hashes, and signatures are not length-prefixed. No padding, alignment, or implicit terminator is allowed. | Empty and non-empty variable-length sequences round-trip; a length mismatch is `MalformedPayload`; fixed-size fields are not length-prefixed; no padding is accepted. | Planned unit test `test_sdkqr_038_bytes_length` (SDKQR-038). |
| SDKQR-039 | A string on the wire must be length-prefixed with a two-byte unsigned big-endian length followed by its exact UTF-8 bytes. The decoder must deny invalid UTF-8 with `InvalidUtf8`; it must not normalize, case-fold, trim, or otherwise transform the bytes. | Valid UTF-8 round-trips byte-exactly; an overlong encoding and an invalid continuation byte are denied; no normalization occurs. | Planned unit and boundary test `test_sdkqr_039_utf8_strings` (SDKQR-039). |
| SDKQR-040 | An array on the wire must be count-prefixed with the width specified for that array, followed by exactly that many elements. The codec must preserve the supplied order and must not sort, deduplicate, default, or reorder elements. | Elements round-trip in the supplied order; a count mismatch is `MalformedPayload`; an unsorted array remains unsorted. | Planned unit and property test `test_sdkqr_040_array_order` (SDKQR-040). |
| SDKQR-041 | No field may be optional, nullable, omitted when zero, defaulted, or represented by a sentinel. Every field must be present exactly once in every value of its type. | A zero value is encoded as a present zero; an omitted field is `MalformedPayload`; a null or undefined input is denied; no default exists. | Planned unit and negative test `test_sdkqr_041_no_optional_fields` (SDKQR-041). |
| SDKQR-042 | The codec must not coerce input. An uppercase or unprefixed address, a non-canonical decimal string, a `number` for a numeric value, a JSON object, or a string where bytes are required is denied at the typed boundary and with `InvalidCanonicalForm` at an untyped encode boundary. A canonical decimal string is accepted only through the C-13 numeric parser, not by coercion. `InvalidCanonicalForm` is an encode/typed-boundary failure and is never produced by decode. | Each coercion is denied; a canonical C-13 decimal input is accepted only through the C-13 parser; no value is silently converted; the canonical form is the only accepted form; decode never produces `InvalidCanonicalForm`. | Planned unit and negative test `test_sdkqr_042_no_coercion` (SDKQR-042). |
| SDKQR-043 | Encoding must be deterministic: equal typed inputs must produce byte-identical envelopes. No timestamp, randomness, locale, machine path, environment value, map iteration order, or ambient state may affect the bytes. | Two encodes are byte-identical; encodes on different machines and locales are byte-identical; stubbing clock and entropy does not change the bytes. | Planned unit and property test `test_sdkqr_043_deterministic_encoding` (SDKQR-043). |
| SDKQR-044 | Decoding must be lossless for valid inputs: for every valid typed value `x`, `decode(encode(x))` must equal `x`, including zero values, empty arrays, empty aliases, and the maximum representable values. | Round-trip equality holds for ceremony and proposal fixtures; zero and maximum values round-trip; no field is lost. | Planned round-trip test `test_sdkqr_044_roundtrip` (SDKQR-044). |
| SDKQR-045 | The encoder must deny a typed value that cannot be represented in the wire form: an integer outside its field width, a string or array longer than `65,535` units, a non-canonical address, or a payload that exceeds its maximum size. The denial is `ValueOutOfRange`, `FieldTooLong`, `InvalidCanonicalForm`, or `PayloadTooLarge` respectively. | Each unrepresentable value returns its named failure; no truncation or wrap occurs; no partial envelope is returned. | Planned unit and boundary test `test_sdkqr_045_encode_range` (SDKQR-045). |

### Strict parsing and errors

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| SDKQR-046 | The decoder must be strict and must parse in this order: (1) `now` input, (2) global size, (3) five-byte common header, (4) version, (5) type tag, (6) flags, (7) expected community input, (8) per-type size, (9) per-type header and length consistency, (10) checksum, (11) expiry, (12) community, (13) inner payload. It must accept only the exact envelope and payload structure defined by this spec. Unknown fields, extra bytes, trailing bytes, duplicate fields, and non-canonical lengths are denied. | A valid envelope decodes; each extra, duplicate, or trailing byte is denied; no field is ignored; a fixture with an unknown type is denied as type, not as a per-type structural error; a fixture shorter than five bytes is `MalformedEnvelope`. | Planned unit, fuzz, and malformed-input test `test_sdkqr_046_strict_structure` (SDKQR-046). |
| SDKQR-047 | After at least the five-byte common header is available, the decoder must check the version before type dispatch, flags evaluation, and per-type parsing. An input shorter than five bytes is `MalformedEnvelope`; a version other than `1.0.0` is denied with `UnsupportedQrVersion`. | A three-byte input is `MalformedEnvelope`; a five-byte input with version `2.0.0` is `UnsupportedQrVersion`; an unknown version with an otherwise valid payload is denied as version; no per-type parser runs. | Planned unit and negative test `test_sdkqr_047_version_precedence` (SDKQR-047). |
| SDKQR-048 | After a valid version, the decoder must check the type tag before flags evaluation and before any per-type header or payload parse. A tag outside `0x01`/`0x02` is denied with `UnknownQrPayloadType`; the decoder must not attempt a per-type header, length, or payload parse for an unknown type. | A five-byte input with version `1.0.0` and type `0x99` is `UnknownQrPayloadType` regardless of the body; an unknown tag with an otherwise valid body is denied as type; no per-type parser runs. | Planned unit and negative test `test_sdkqr_048_type_precedence` (SDKQR-048). |
| SDKQR-049 | After a valid version and type, the decoder must check flags before per-type header or payload parsing. A non-zero flags value is denied with `UnknownFlags`. | A non-zero flag with an otherwise valid body is denied as flags; no per-type parser runs. | Planned unit and negative test `test_sdkqr_049_flags_precedence` (SDKQR-049). |
| SDKQR-050 | After version, type, flags, the expected community input check of SDKQR-085, and the per-type size check of SDKQR-063, the decoder must check the per-type header and total length before checksum verification: an input shorter than the 15-byte ceremony or 35-byte proposal per-type header, a payload length inconsistent with the available bytes, or bytes after the checksum are denied with `MalformedEnvelope`. An input shorter than the five-byte common header is also `MalformedEnvelope`. | A 0–4-byte input is `MalformedEnvelope`; a five-byte ceremony header with no per-type header and no expected community is `MalformedEnvelope`; if a ceremony call supplies an expected community, `InvalidExpectedCommunity` applies first under SDKQR-085; a payload length inconsistent with the input is `MalformedEnvelope`; the checksum is not evaluated on an inconsistent envelope. | Planned unit and boundary test `test_sdkqr_050_envelope_length` (SDKQR-050). |
| SDKQR-051 | After the version, type, flags, expected community, per-type size, and envelope length checks, the decoder must verify the checksum before expiry, community, or inner payload checks. Those prior checks are header, input, and transport checks, not payload semantics. A mismatch is denied with `InvalidChecksum`. | A one-bit payload change is denied as checksum; an expired but checksum-valid payload reaches the expiry check; an expired but checksum-invalid payload is denied as checksum; a wrong version is denied as version before the checksum. | Planned unit and negative test `test_sdkqr_051_checksum_before_semantics` (SDKQR-051). |
| SDKQR-052 | After a valid checksum, the decoder must check expiry: `expiry == 0` is denied with `InvalidExpiry`; `now > expiry` is denied with `ExpiredQrPayload`; `now <= expiry` is allowed. `now` is a `bigint` in `0..2^64-1`, is the explicit caller input, and is not an ambient clock; its input failure is `InvalidNow` under SDKQR-084. | At `now == expiry` the payload is allowed; at `now == expiry + 1` it is denied; expiry `0` is denied; a non-`bigint` or out-of-domain `now` is `InvalidNow` before parsing; no ambient clock is read. | Planned unit and boundary test `test_sdkqr_052_expiry_boundary` (SDKQR-052). |
| SDKQR-053 | After a valid checksum and expiry, the proposal decoder must check the community before inner payload semantics. A mismatch is denied with `InvalidCommunity`. | A wrong community with a checksum-valid, unexpired envelope is denied as community; a malformed action payload with the wrong community is denied as community first. | Planned unit and boundary test `test_sdkqr_053_community_precedence` (SDKQR-053). |
| SDKQR-054 | After the envelope checks, the decoder must check the inner payload structure: field order, counts, lengths, and wire encoding. A structural defect is denied with `MalformedPayload`; invalid UTF-8 is denied with `InvalidUtf8`. Decode does not produce `InvalidCanonicalForm`; the wire form is binary, and any invalid wire shape is `MalformedPayload`. | Each inner structural defect is denied with its named error; no partial payload; no `InvalidCanonicalForm` on decode. | Planned unit, fuzz, and malformed-input test `test_sdkqr_054_payload_structure` (SDKQR-054). |
| SDKQR-055 | After structural decoding, the ceremony decoder must check `payloadType`, recompute `payloadHash`, and check deadline range and expiry equality in that order. The errors are `PayloadTypeMismatch`, `PayloadHashMismatch`, `DeadlineOutOfRange`, and `DeadlineExpiryMismatch`. | Each inconsistency produces its named error in the stated order; a valid config passes all four. | Planned unit and negative test `test_sdkqr_055_ceremony_consistency` (SDKQR-055). |
| SDKQR-056 | After structural decoding, the proposal decoder must apply the action-type check of SDKQR-030 before returning the payload. | Each of the five tags succeeds; `0x00` and `0x06` are denied; no action payload is returned on denial. | Planned unit and boundary test `test_sdkqr_056_proposal_action_type` (SDKQR-056). |
| SDKQR-057 | When more than one check fails, the decoder must report the first failure in the precedence order in [Errors and events](#errors-and-events). The error must be independent of input order and must not depend on message text. | Overlapping failures produce the earliest code; reordering fields does not change a structural denial's code; no string matching is used. | Planned unit and fuzz test `test_sdkqr_057_error_precedence` (SDKQR-057). |
| SDKQR-058 | Every fallible codec operation must return the C-13 `Result` with a success value and a C-16 failure. An expected denial must not be thrown, and a denial must return no partial decoded value. | Each failure returns a failure discriminant; no exception is thrown; no partial value is returned. | Planned unit test `test_sdkqr_058_result_contract` (SDKQR-058). |

### Checksum

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| SDKQR-059 | The checksum must be CRC-32/IEEE 802.3 with width 32, polynomial `0x04C11DB7` (reflected `0xEDB88320`), initial value `0xFFFFFFFF`, reflected input and output, and final XOR `0xFFFFFFFF`. The check value for ASCII `123456789` must be `0xCBF43926`. | The check value matches; a known vector matches; a different CRC variant fails the vector. | Planned unit and golden-vector test `test_sdkqr_059_crc32_parameters` (SDKQR-059). |
| SDKQR-060 | The checksum must cover every envelope byte from the version through the last payload byte. It must exclude the four checksum bytes and must be stored as four bytes unsigned big-endian. | Changing any covered byte changes the checksum; the checksum bytes are not included in the computation; the stored order is big-endian. | Planned unit and golden-vector test `test_sdkqr_060_crc32_coverage` (SDKQR-060). |
| SDKQR-061 | The checksum is an integrity check only. It must not be treated as authentication, a signature, a nonce, a deadline, or an authorization, and it must never allow a payload to bypass C-10 signature, nonce, or deadline validation. | A checksum-valid payload with an invalid signature is still denied by C-10; a checksum-valid payload with a used nonce is still denied; the codec returns no authorization verdict. | Planned boundary and security test `test_sdkqr_061_checksum_not_authentication` (SDKQR-061). |

### Size and chunking

The `1,200`-byte maximum is chosen to fit a single supported QR symbol; the concrete QR version and error-correction level remain implementation choices and must not change the bound. A ceremony whose configuration and allowlist exceed `1,200` bytes, or a proposal whose C-15 action payload makes the envelope exceed `512` bytes, is not transportable by C-16. C-16 denies it with `PayloadTooLarge`; C-24 and C-31 own the flow-level handling. C-16 defines no chunked fallback.

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| SDKQR-062 | The global maximum QR envelope size must be `1,200` bytes. The decoder must deny any input larger than `1,200` bytes with `PayloadTooLarge` before parsing; the encoder must deny a result larger than `1,200` bytes. The per-type maximum is governed by SDKQR-063. | A `1,200`-byte input passes the global size check; a `1,201`-byte input is `PayloadTooLarge` at both encode and decode; no truncation occurs. | Planned unit and boundary test `test_sdkqr_062_global_size` (SDKQR-062). |
| SDKQR-063 | The ceremony maximum envelope size must be `1,200` bytes and the proposal maximum must be `512` bytes. After a valid version, type, flags, and the expected community input check of SDKQR-085, the decoder must deny a type-specific oversize with `PayloadTooLarge`; the encoder must deny it. | `1,200`-byte ceremony and `512`-byte proposal are allowed; `1,201` and `513` are denied; an invalid expected community is `InvalidExpectedCommunity` first; the global check applies first. | Planned unit and boundary test `test_sdkqr_063_per_type_size` (SDKQR-063). |
| SDKQR-064 | An oversized payload must be denied, never truncated, padded, compressed, partially decoded, or split. The denial must return no decoded value. | Each oversize case returns `PayloadTooLarge`; no partial value; no compression or padding path exists. | Planned unit and negative test `test_sdkqr_064_no_truncation` (SDKQR-064). |
| SDKQR-065 | C-16 v1 defines no chunking, multi-part QR, sequence number, assembly, or compression. There is no sequence field. Any input that is not exactly one complete envelope is denied by the common/per-type header and length rules as `MalformedEnvelope`; an oversized payload has no chunked fallback. | No sequence field exists; any extra bytes are `MalformedEnvelope`; an oversized payload has no chunked fallback; no assembly state exists. | Planned unit and boundary test `test_sdkqr_065_no_chunking` (SDKQR-065). |

### Purity

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| SDKQR-066 | The codec must not perform an RPC call, network access, chain read, or transport operation, and must expose no endpoint or chain client. | With network primitives stubbed to fail, every export returns its documented result; the public API has no network member. | Planned unit test `test_sdkqr_066_no_network` (SDKQR-066). |
| SDKQR-067 | The codec must not read or write files, a database, a cache, storage, UI, DOM, React, Android, or a Kotlin runtime. | With filesystem, database, and UI stubbed to fail, every export returns its documented result; the package has no persistence or UI dependency. | Planned unit test `test_sdkqr_067_no_storage_ui` (SDKQR-067). |
| SDKQR-068 | The codec must not read an ambient clock, randomness, locale, environment, or machine state. `now` and the expected community must be explicit inputs; `now` is required for expiry and the expected community is required for the proposal type. The `now` domain is defined by SDKQR-084; the expected community domain is defined by SDKQR-085. | With clock, entropy, locale, and environment stubbed to fail, every export returns its documented result; no API reads ambient time or community. | Planned unit test `test_sdkqr_068_explicit_now_community` (SDKQR-068). |
| SDKQR-069 | Exported codec operations must be pure and stateless: equal inputs must produce equal results, no input may be mutated, no module-level mutable state is allowed, and no log, telemetry, or side effect may occur. | Repeated calls return equal results; inputs are unchanged; no log or telemetry is emitted; two imports share no mutable state. | Planned unit and purity test `test_sdkqr_069_pure_stateless` (SDKQR-069). |

### Versioning and tests

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| SDKQR-070 | The package version must use semantic versioning. The envelope version must use the `major.minor.patch` core of semantic versioning in three bytes; pre-release and build metadata are not encoded. The two versions are distinct: the package version identifies the SDK release, and the envelope version identifies the wire format. | Both versions are valid semver; the envelope version is `1.0.0`; changing the package version does not change the envelope version; the envelope version is read from the bytes. | Planned unit test `test_sdkqr_070_semver` (SDKQR-070). |
| SDKQR-071 | A breaking change to the envelope layout, payload layout, type tags, canonical forms, checksum coverage, size bounds, or accepted versions must require a major envelope version, a spec update, and updated consumers in the same change. | A fixture breaking change without a major version and spec update fails review; a complete change passes; no silent wire change exists. | Planned unit and review test `test_sdkqr_071_breaking_change` (SDKQR-071). |
| SDKQR-072 | A non-breaking clarification that does not change wire bytes may increment the package minor or patch version; the envelope version remains `1.0.0` unless a spec update declares a new accepted version. A change that alters wire bytes is never non-breaking. | A documentation-only change keeps `1.0.0`; a wire change requires a major version; no ambiguity exists. | Planned unit and review test `test_sdkqr_072_non_breaking_change` (SDKQR-072). |
| SDKQR-073 | Golden vectors must exist for both payload types and must include at least one valid ceremony vector, one valid proposal vector, one checksum failure, one unknown version, one unknown type, one non-zero flags, one trailing-byte case, one oversized case, one wrong-community case, one expired case, one zero-expiry case, one payload-hash mismatch, one payload-type mismatch, one signature-section failure, one invalid action type, one short-input case, one zero-payload-length case, one invalid-`now` case, one invalid-expected-community case, and one action-type-hint mismatch. | Each listed vector exists with explicit input and expected output or error; a missing vector fails the golden test inventory. | Planned golden test `test_sdkqr_073_golden_vector_coverage` (SDKQR-073). |
| SDKQR-074 | Golden vectors must be shared between TypeScript and Kotlin, and round-trip, fuzz, and malformed-input tests must run in CI. No test may make a live network call. | Both implementations consume the same vector files; round-trip and fuzz suites run; a network stub fails no test; C-34 enforces the gate. | Planned cross-implementation and CI test `test_sdkqr_074_shared_vectors_ci` (SDKQR-074). |

### Boundaries

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| SDKQR-075 | C-10 owns the EIP-712 domain, the `RustPayload` envelope, the type hash, `hashStruct`, canonical encoding, ECDSA validation, nonce, deadline, replay denial, and signature validity. C-16 must transport those values and must not revalidate signature, nonce, deadline, or replay; it recomputes only the C-11 payload type hash and config hash for structural consistency. | C-16 contains no signature, nonce, or C-10 signed-deadline validity rule beyond the QR expiry check and the structural deadline/expiry consistency; a C-10 denial is not replaced by a C-16 error. | Planned boundary test `test_sdkqr_075_c10_boundary` (SDKQR-075). |
| SDKQR-076 | C-11 owns the `CommunityConfig` fields, order, EIP-712 encoding, member order, allowlist order, config bounds, and config semantics. C-16 must transport the values, preserve their order, and recompute only the hash for structural consistency; the fixed `MemberConfig[3]` wire length is structural, and C-16 must not validate or redefine any other C-11 rule. | C-16 contains no C-11 bound, alias, semantic order, or membership rule beyond the fixed `MemberConfig[3]` wire length; a C-11 denial is left to C-11; the recomputation uses C-11's encoding. | Planned boundary test `test_sdkqr_076_c11_boundary` (SDKQR-076). |
| SDKQR-077 | C-13 owns domain types, canonical addresses, `Result`, and typed errors. C-16 must consume them and must not redefine, hand-write, or deep-import them. | C-16 uses the C-13 types and canonical address form; no duplicate domain type or `Result` exists; imports use the package entry point. | Planned boundary test `test_sdkqr_077_c13_boundary` (SDKQR-077). |
| SDKQR-078 | C-15 owns the authoritative action type, the typed builders, validators, canonical action encoding, and static preflight for the five C-09 action types. C-16 owns only the transport hint tag and must transport it and the action payload bytes without decoding, revalidating, or re-encoding them. C-15/C-26/C-31 must verify that the tag matches the decoded C-15 action before signing or submission; C-16 does not verify consistency. | C-16 contains no C-15 payload validation rule; the action type tag is a transport hint, not the authoritative action identity; an action payload that C-15 would deny is still transported; a fixture consumer denies a tag/C-15 mismatch; no C-15 code is produced by C-16. | Planned boundary test `test_sdkqr_078_c15_boundary` (SDKQR-078). |
| SDKQR-079 | C-22 owns scanning, scanner validation, replay handling, malformed input at the scanner, and static images. C-16 owns the codec only and must not define a scanner, camera, image decoder, or replay store. | C-16 has no scanner or replay component; C-22 consumes the codec; a scanner denial is owned by C-22. | Planned boundary test `test_sdkqr_079_c22_boundary` (SDKQR-079). |
| SDKQR-080 | C-24, C-25, C-27, and C-31 own the ceremony, payment, invitation, and dashboard proposal flows and their UX. C-16 defines no flow state, screen, message, or user interaction; it defines only the QR codec. | C-16 has no flow state or UI; the flows consume the codec; no payment or invitation payload type exists. | Planned boundary test `test_sdkqr_080_flow_boundaries` (SDKQR-080). |
| SDKQR-081 | C-34 owns CI gates. C-16 states the test and golden-vector obligations but defines no workflow, job, or gate configuration. C-16 adds no on-chain event, protocol error, or protocol behavior. | C-16 defines no CI workflow; C-34 enforces the obligations; the spec adds no event or protocol error. | Planned boundary test `test_sdkqr_081_ci_and_no_protocol_behavior` (SDKQR-081). |

### Security and public API

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| SDKQR-082 | The package must contain no secret, private key, mnemonic, API key, signed transaction, or production data. It must not log addresses, aliases, payloads, or signatures without an approved ADR, and must not emit telemetry or analytics. | A secret scan finds no secret; without an approved ADR, no export emits a log or event; the package has no logging, telemetry, or analytics dependency. | Planned unit and security test `test_sdkqr_082_no_secrets_or_logging` (SDKQR-082). |
| SDKQR-083 | The public API must not use `any`; `@ts-ignore` or `@ts-expect-error` without an approved ADR is denied; `eval`, the `Function` constructor, and dynamic code execution are denied; a new runtime dependency without an approved ADR is denied. | A type-level check finds no `any` in the public API; a suppression without an approved ADR fails; a source scan finds no dynamic execution; a dependency addition without an approved ADR fails. | Planned unit and security test `test_sdkqr_083_public_api_constraints` (SDKQR-083). |

### Caller inputs and action type

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| SDKQR-084 | The decode `now` input must be a `bigint` Unix timestamp in `0..2^64-1`. A non-`bigint`, negative, fractional, NaN, or greater-than-`2^64-1` value is a codec input failure `InvalidNow`, returned before any envelope parsing. No ambient clock is read. | `0` and `2^64-1` succeed; `-1`, `1.5`, `NaN`, a non-`bigint`, and `2^64` return `InvalidNow`; no envelope parse occurs. | Planned unit and boundary test `test_sdkqr_084_now_domain` (SDKQR-084). |
| SDKQR-085 | The proposal decode must receive a canonical C-13 `CommunityId` expected community. A missing, non-canonical, wrong-length, or wrong-runtime-type value is `InvalidExpectedCommunity`. The ceremony decode accepts no expected community; a supplied value at an untyped boundary is `InvalidExpectedCommunity`. The check runs after the type tag is known and before per-type structure, checksum, expiry, community, or inner payload checks. | A canonical 20-byte community is accepted; missing, uppercase, short, long, and wrong-runtime-type values are denied; the ceremony entry point denies a supplied expected community; no per-type structure, checksum, expiry, community, or inner payload check runs. | Planned unit and boundary test `test_sdkqr_085_expected_community_input` (SDKQR-085). |
| SDKQR-086 | The proposal action type tag is a C-16 transport hint, not the authoritative action identity. The authoritative action type is carried inside the C-15 payload. C-16 must not derive, decode, or verify the action type from the C-15 bytes. C-15/C-26/C-31 must verify that the tag matches the decoded C-15 action before signing or submission; a mismatch is denied by the consumer, not by C-16. | C-16 transports a valid tag and arbitrary C-15 bytes without a consistency check; a fixture consumer that decodes C-15 and compares the tag denies a mismatch; C-16 produces no C-15 code and no false acceptance. | Planned boundary test `test_sdkqr_086_action_type_hint` (SDKQR-086). |

## Errors and events

### Errors

`packages/sdk-qr/` returns failures; it does not raise protocol errors and does not emit events. The codes below are the codec surface. They are not on-chain errors and must not be confused with C-10, C-11, or C-15 errors.

| Error | Raised when | State after denial |
|---|---|---|
| `InvalidNow` | The `now` input is not a `bigint` in `0..2^64-1`. | No decoded value. |
| `InvalidExpectedCommunity` | The proposal expected community is missing or invalid, or a ceremony call supplies one. | No decoded value. |
| `PayloadTooLarge` | The envelope exceeds the global or type-specific maximum. | No decoded value; no encoded bytes. |
| `MalformedEnvelope` | The input is shorter than the five-byte common header; the per-type header is truncated; the payload length is inconsistent with the available bytes; or bytes follow the checksum. | No decoded value. |
| `UnsupportedQrVersion` | The version is not `1.0.0`. | No decoded value. |
| `UnknownQrPayloadType` | The type tag is not `0x01` or `0x02`, or a caller-supplied tag disagrees with the typed value. | No decoded value; no encoded bytes. |
| `UnknownFlags` | The flags byte is not `0x00`. | No decoded value. |
| `InvalidChecksum` | The CRC-32 value does not match the covered bytes. | No decoded value. |
| `InvalidExpiry` | The expiry is `0`. | No decoded value; no encoded bytes. |
| `ExpiredQrPayload` | `now > expiry`. | No decoded value. |
| `InvalidCommunity` | The proposal community differs from the expected community. | No decoded value. |
| `MalformedPayload` | The inner payload structure, count, length, or wire encoding is invalid, including a zero payload length. | No decoded value; no encoded bytes. |
| `InvalidUtf8` | A string field is not valid UTF-8. | No decoded value; no encoded bytes. |
| `PayloadTypeMismatch` | The ceremony `payloadType` differs from the C-11 type hash. | No decoded value; no encoded bytes. |
| `PayloadHashMismatch` | The ceremony `payloadHash` differs from the C-11 recomputed hash. | No decoded value; no encoded bytes. |
| `DeadlineOutOfRange` | The ceremony C-10 deadline is greater than `2^64-1`. | No decoded value; no encoded bytes. |
| `DeadlineExpiryMismatch` | The ceremony C-10 deadline differs from the outer expiry. | No decoded value; no encoded bytes. |
| `InvalidSignatureSection` | The ceremony signature count is greater than `3`, or the section length is not `count × 65`. | No decoded value; no encoded bytes. |
| `InvalidActionType` | The proposal action type is not `0x01`–`0x05`. | No decoded value; no encoded bytes. |
| `InvalidCanonicalForm` | An encode or typed-boundary input is not in the canonical form, or its runtime shape is invalid. Decode never produces this error. | No encoded bytes. |
| `ValueOutOfRange` | An encode integer is outside its field width. | No encoded bytes. |
| `FieldTooLong` | An encode string or array exceeds its `uint16` length field. | No encoded bytes. |

The table lists the errors; it is not ordered by precedence. [Decode precedence](#decode-precedence) is authoritative. The encode-side failures are returned before any bytes are emitted and do not participate in the decode precedence.

### Decode precedence

When more than one check fails, the decoder must report the first failing check in this order. Caller input failures are evaluated first because the call is not well-formed; payload structure follows.

1. `InvalidNow`: `now` is not a `bigint` in `0..2^64-1`.
2. `PayloadTooLarge`: the global input length exceeds `1,200` bytes.
3. `MalformedEnvelope`: the input is shorter than the five-byte common header.
4. `UnsupportedQrVersion`: the version is not `1.0.0`.
5. `UnknownQrPayloadType`: the type tag is not `0x01` or `0x02`. No per-type header, length, or payload parse runs.
6. `UnknownFlags`: the flags byte is not `0x00`.
7. `InvalidExpectedCommunity`: the expected community input is missing or invalid for the proposal type, or is supplied for the ceremony type. This check runs after the type tag is known and before per-type structure, checksum, expiry, community, or inner payload checks.
8. `PayloadTooLarge`: the ceremony envelope exceeds `1,200` bytes or the proposal envelope exceeds `512` bytes.
9. `MalformedEnvelope`: the per-type header is truncated (ceremony below 15 bytes, proposal below 35 bytes); the payload length is inconsistent with the available bytes; bytes follow the checksum.
10. `InvalidChecksum`: the CRC-32 does not match.
11. `InvalidExpiry`: the expiry is `0`.
12. `ExpiredQrPayload`: `now > expiry`.
13. `InvalidCommunity`: the proposal community differs from the expected community.
14. `MalformedPayload`: the inner payload structure, count, length, or wire encoding is invalid, including a zero payload length.
15. `InvalidUtf8`: a string field is not valid UTF-8.
16. Ceremony consistency, in this sub-order: `PayloadTypeMismatch`, `PayloadHashMismatch`, `DeadlineOutOfRange`, `DeadlineExpiryMismatch`, `InvalidSignatureSection`.
17. `InvalidActionType`: the proposal action type is not `0x01`–`0x05`.

Items 16 and 17 are type-specific; only the applicable group runs. The error is independent of the order of the payload fields after a structural denial. A denial returns no decoded value, mutates no input, and emits nothing. The codec never classifies a failure by message text or error-name substring.

### Events

C-16 emits no event and defines no on-chain event. A successful encode or decode emits nothing. A denial emits nothing.

## Invariants

1. **Versioned payload.** Every envelope carries version `1.0.0`; an unknown version is denied. See SDKQR-010 and SDKQR-011.
2. **Closed payload set.** Exactly two payload types exist; no generic, opaque, payment, or invitation type is representable. See SDKQR-001, SDKQR-005, and SDKQR-006.
3. **Canonical bytes.** Equal typed inputs produce byte-identical envelopes, and the field order, widths, and endianness are fixed. See SDKQR-008, SDKQR-009, and SDKQR-043.
4. **Strict parsing.** Unknown fields, trailing bytes, duplicate fields, non-canonical lengths, and coercions are denied. See SDKQR-036 through SDKQR-046.
5. **Integrity, not authentication.** The CRC-32 detects corruption, and the C-10 signature remains the authentication. See SDKQR-059 through SDKQR-061.
6. **Bounded size.** The global and per-type maxima are enforced; oversized payloads are denied; no chunking or compression exists. See SDKQR-062 through SDKQR-065.
7. **Typed boundary.** Every fallible operation returns `Result`; expected denials are not thrown; denials are inert. See SDKQR-058.
8. **Purity.** The codec has no network, storage, UI, clock, randomness, or side effect. See SDKQR-066 through SDKQR-069.
9. **One owner per rule.** C-10 owns authentication, C-11 owns the config, C-15 owns the action, C-13 owns the types, and C-16 owns the wire format. See SDKQR-075 through SDKQR-078.
10. **Community scope.** The proposal community must equal the explicit expected community; the ceremony has no community field. See SDKQR-013 and SDKQR-034.
11. **Expiry bound.** `now <= expiry` is allowed, `now > expiry` is denied, and the ceremony outer expiry equals the C-10 deadline. See SDKQR-014, SDKQR-026, and SDKQR-052.
12. **Version compatibility.** A breaking wire change requires a major envelope version and a spec update. See SDKQR-070 through SDKQR-072.
13. **No protocol behavior.** C-16 adds no event, protocol error, or on-chain behavior. See SDKQR-081.
14. **No secrets or unsafe API.** The package contains no secret and logs no payload; the public API avoids `any`, unapproved suppressions, dynamic code, and unapproved runtime dependencies. See SDKQR-082 and SDKQR-083.
15. **Deterministic parse order.** The decoder evaluates caller inputs, global size, common header, version, type, flags, per-type header and length, checksum, expiry, community, and inner payload in that order; an input shorter than five bytes or with an unknown type is denied before any per-type parse. See SDKQR-046 through SDKQR-051 and SDKQR-084 through SDKQR-085.
16. **Action type authority.** The C-15 payload is the authoritative action identity; the C-16 tag is a transport hint, and C-16 never verifies consistency. See SDKQR-030, SDKQR-032, SDKQR-078, and SDKQR-086.
17. **Encode-only canonical form.** `InvalidCanonicalForm` is an encode or typed-boundary failure; decode reports `MalformedPayload` or `InvalidUtf8`. See SDKQR-042 and SDKQR-054.

## Deterministic examples

Notation: bytes are hexadecimal. `PT` is the C-11 `CommunityConfig` type hash, and `PH` is the C-11 `configHash`. `crc32(x)` is the CRC-32/IEEE value of the bytes `x`. `t0` is a Unix-second creation timestamp. Addresses in the examples are canonical in the typed API and 20 raw bytes on the wire. Times are Unix seconds. The exact `PT` and `PH` values are pinned by the C-11 golden vector; the examples below show the exact envelope bytes around them.

### Example 1: CRC-32 check value

Input: ASCII `123456789`, bytes `0x313233343536373839`.

Expected result: `crc32(0x313233343536373839) = 0xcbf43926`. This pins the algorithm in SDKQR-059.

### Example 2: valid proposal envelope, exact bytes

Inputs:

- Version `1.0.0`.
- Type tag `0x02` proposal.
- Flags `0x00`.
- Community `0x1111111111111111111111111111111111111111`.
- Expiry `1767225600` = `0x000000006955b900`.
- Action type `0x01` add member.
- Action payload `0x01020304` (four opaque bytes).
- Expected community `0x1111111111111111111111111111111111111111`.
- `now = 1767225600`.

Payload: `0x01 0x0004 0x01020304` = `01000401020304`, length `7`.

Envelope bytes:

```text
010000 02 00 1111111111111111111111111111111111111111 000000006955b900 0007 01000401020304 5624a82d
```

Full: `01000002001111111111111111111111111111111111111111000000006955b9000007010004010203045624a82d` (46 bytes).

Offsets: version `0..2`; type `3`; flags `4`; community `5..24`; expiry `25..32`; payload length `33..34`; payload `35..41`; checksum `42..45`.

Expected result: the decoder returns the proposal value with action type `0x01`, action payload `0x01020304`, community `0x1111...1111`, and expiry `1767225600`. At `now = 1767225600` the payload is allowed; at `now = 1767225601` it is denied with `ExpiredQrPayload`.

### Example 3: valid ceremony envelope, structural bytes

Inputs:

- Version `1.0.0`, type `0x01`, flags `0x00`, outer expiry `t0 + 3600`.
- `payloadType = PT`; `payloadHash = PH`; `nonce = 7`; `deadline = t0 + 3600`.
- `name = "Example"`; `symbol = "EX"`; `rustRate = 10^17`.
- Members `A < B < C`: aliases `"alice"`, `"bob"`, `"carol"`; approved values `100`, `200`, `300` base units.
- Governance `50`, `604800`, `2`, `604800`, `86400`.
- Funding `1e18`, `5e18`, `604800`; allowlist `[R1, R2]`.
- Signature count `3`; signatures `S(A)`, `S(B)`, `S(C)`.

Expected result: the decoder recomputes `PT` from the C-11 type string and `PH` from the decoded config, finds equality, checks that the outer expiry equals the C-10 deadline, returns the three signatures as opaque 65-byte values, and returns all C-11 fields in order. The exact `PT`, `PH`, and signature bytes are pinned by the C-11/C-16 shared golden vector; the structural bytes are:

```text
010000 01 00 <expiry:8> <payloadLength:2> PT PH <nonce:32> <deadline:32> <nameLength:2> "Example" <symbolLength:2> "EX" <rustRate:32> 03 <member A> <member B> <member C> <governance:5×32> <funding:3×32> <allowlistCount:2> <R1:20> <R2:20> 03 <S(A):65> <S(B):65> <S(C):65> <checksum:4>
```

The codec does not validate the alias content, the member order, the allowlist order, the governance bounds, or the signatures; C-04, C-09, C-10, and C-11 own those checks.

### Example 4: checksum denial

Input: Example 2 with the last payload byte changed from `04` to `05`.

Expected result: `InvalidChecksum`. The payload is not decoded.

### Example 5: unknown version

Input: Example 2 with version `2.0.0` (`020000`).

Expected result: `UnsupportedQrVersion`.

### Example 6: unknown type

Input: Example 2 with type tag `0x03`.

Expected result: `UnknownQrPayloadType`.

### Example 7: trailing bytes

Input: Example 2 followed by `0x00`.

Expected result: `MalformedEnvelope`. The trailing byte is not ignored.

### Example 8: oversized proposal

Input: a proposal envelope of `513` bytes.

Expected result: `PayloadTooLarge`. A proposal envelope of `512` bytes is allowed.

### Example 9: oversized ceremony

Input: a ceremony envelope of `1,201` bytes.

Expected result: `PayloadTooLarge`. A ceremony envelope of `1,200` bytes is allowed.

### Example 10: wrong community

Input: Example 2 decoded with expected community `0x2222222222222222222222222222222222222222`.

Expected result: `InvalidCommunity`. The action payload is not returned.

### Example 11: expired envelope

Input: Example 2 with `now = 1767225601`.

Expected result: `ExpiredQrPayload`. At `now = 1767225600` the payload is allowed.

### Example 12: zero expiry

Input: Example 2 with expiry `0`.

Expected result: `InvalidExpiry`.

### Example 13: ceremony deadline mismatch

Input: Example 3 with an outer expiry that differs from the C-10 `deadline`.

Expected result: `DeadlineExpiryMismatch`.

### Example 14: ceremony payload hash mismatch

Input: Example 3 with one config value changed while `PH` is kept.

Expected result: `PayloadHashMismatch`.

### Example 15: ceremony payload type mismatch

Input: Example 3 with `PT` changed to another 32-byte value.

Expected result: `PayloadTypeMismatch`.

### Example 16: invalid signature section

Input: Example 3 with signature count `4` and four signatures.

Expected result: `InvalidSignatureSection`.

### Example 17: invalid proposal action type

Input: Example 2 with action type `0x06`.

Expected result: `InvalidActionType`.

### Example 18: non-canonical encode input

Input: the encoder with community `0x11111111111111111111111111111111111111AA` (uppercase) or without the `0x` prefix.

Expected result: `InvalidCanonicalForm`. No bytes are emitted.

### Example 19: round-trip

Input: the valid ceremony value of Example 3 and the valid proposal value of Example 2.

Expected result: `decode(encode(x)) = x` for both values, including the zero-valued fields and the empty-array case when the allowlist is empty.

### Example 20: short input

Input: `0x0100` (2 bytes), or `0x01000002` (4 bytes), with a valid `now`.

Expected result: `MalformedEnvelope`. The five-byte common header is not complete, so version and type are not evaluated.

Input: `0x0100000200` (5 bytes: version `1.0.0`, type proposal, flags `0x00`), with a valid expected community and `now`.

Expected result: `MalformedEnvelope` because the 35-byte proposal per-type header is truncated. If the expected community is missing, `InvalidExpectedCommunity` is returned instead under Example 23.

### Example 21: unknown type

Input: `0x0100009900` (5 bytes: version `1.0.0`, type `0x99`, flags `0x00`), with any body and a valid `now`.

Expected result: `UnknownQrPayloadType`. The decoder must not attempt a per-type header, length, or payload parse for an unknown type, so the result is the same regardless of the remaining bytes.

### Example 22: invalid `now`

Input: Example 2 with `now = -1`, `now = 1.5`, `now = 2^64`, or a non-`bigint` value.

Expected result: `InvalidNow` before any envelope parse. `now = 0` and `now = 2^64 - 1` are in domain.

### Example 23: invalid or missing expected community

Input: Example 2 with the expected community omitted, or with `0x11111111111111111111111111111111111111AA` (uppercase), or with a 19-byte value.

Expected result: `InvalidExpectedCommunity` after the type tag is read and before per-type structure, checksum, expiry, community, or inner payload checks. A canonical 20-byte community proceeds to those checks.

Input: Example 3 (ceremony) with an expected community supplied at an untyped boundary.

Expected result: `InvalidExpectedCommunity`. The ceremony decoder accepts no expected community.

### Example 24: zero payload length

Input: a proposal envelope with version `1.0.0`, type `0x02`, flags `0x00`, a 20-byte community, a non-zero expiry, payload length `0`, no payload bytes, and a valid checksum over the preceding bytes. The total length is `35 + 0 + 4 = 39`.

Expected result: `MalformedPayload`, not `MalformedEnvelope`. The envelope length is consistent, but the proposal payload requires at least the action type and action payload length.

### Example 25: action type hint mismatch

Input: a proposal envelope with tag `0x01` add member and C-15 bytes that decode to the remove-member action.

Expected result: C-16 returns the proposal payload without a consistency check. The consumer (C-15, C-26, or C-31) decodes the C-15 bytes and denies the mismatch with its own error. C-16 does not produce a C-15 code and does not treat the tag as authoritative.

### Example 26: UTF-8 content boundary

Input: a ceremony with `name = "A\u0000B"` or a valid non-ASCII code point in a name or alias.

Expected result: C-16 transports the value because it is valid UTF-8. C-11 owns the content rules and may deny it; C-16 does not reject NUL or non-ASCII code points on content grounds.

### Example 27: decode never returns `InvalidCanonicalForm`

Input: a proposal envelope with a 19-byte community field or a ceremony payload with a malformed length prefix.

Expected result: `MalformedEnvelope` for the truncated/wrong-length envelope field, or `MalformedPayload` for the inner structure. Decode never returns `InvalidCanonicalForm`, which is an encode/typed-boundary failure.

## Open decisions

No blocking open decision remains for C-16. The v1 payload set, the binary envelope, the CRC-32 integrity rule, the size bounds, the deterministic parse order, the caller input domains, the action type hint, and the codec boundary are fixed by Q-146 through Q-150.

Implementation choices that do not change wire behavior remain with the workspace instructions and [`architecture/decisions.md`](../../architecture/decisions.md): the QR encoding library, the error-correction level, the camera and scanner implementation, the rendering, function names, module format, Node runtime, package manager, storage layout, and the exact fixture format for golden vectors. Those choices must not change the envelope bytes, the payload layouts, the failure codes, or the checksum.

## Test map

All tests are planned; no SDK package exists yet. The Test column in the requirements table is the authoritative mapping from each requirement to at least one test. The suites below summarize the coverage.

| Suite | Planned tests | Requirements |
|---|---|---|
| Payload set and type tags | `test_sdkqr_001_closed_payload_set`, `test_sdkqr_002_type_tags`, `test_sdkqr_003_type_dispatch`, `test_sdkqr_004_payload_owners`, `test_sdkqr_005_typed_encoder_input`, `test_sdkqr_006_no_extra_payload_types` | SDKQR-001–SDKQR-006 |
| Envelope and versioning | `test_sdkqr_007_binary_envelope`, `test_sdkqr_008_field_order`, `test_sdkqr_009_endianness_widths`, `test_sdkqr_010_version_encoding`, `test_sdkqr_011_version_acceptance`, `test_sdkqr_012_flags_zero`, `test_sdkqr_013_community_presence`, `test_sdkqr_014_expiry_field`, `test_sdkqr_015_payload_length`, `test_sdkqr_016_checksum_position` | SDKQR-007–SDKQR-016 |
| Ceremony payload | `test_sdkqr_017_ceremony_payload_contents`, `test_sdkqr_018_ceremony_c10_fields`, `test_sdkqr_019_ceremony_payload_type`, `test_sdkqr_020_ceremony_payload_hash`, `test_sdkqr_021_ceremony_config_exactness`, `test_sdkqr_022_ceremony_strings`, `test_sdkqr_023_ceremony_members`, `test_sdkqr_024_ceremony_allowlist`, `test_sdkqr_025_ceremony_nonce_deadline`, `test_sdkqr_026_ceremony_deadline_expiry`, `test_sdkqr_027_ceremony_signature_section`, `test_sdkqr_028_ceremony_no_signature_validation` | SDKQR-017–SDKQR-028 |
| Proposal payload | `test_sdkqr_029_proposal_payload_contents`, `test_sdkqr_030_proposal_action_types`, `test_sdkqr_031_proposal_action_length`, `test_sdkqr_032_proposal_opaque_action`, `test_sdkqr_033_proposal_no_duplicate_scope`, `test_sdkqr_034_proposal_community_check`, `test_sdkqr_035_proposal_no_semantic_validation` | SDKQR-029–SDKQR-035 |
| Canonical forms | `test_sdkqr_036_canonical_addresses`, `test_sdkqr_037_bigint_wire`, `test_sdkqr_038_bytes_length`, `test_sdkqr_039_utf8_strings`, `test_sdkqr_040_array_order`, `test_sdkqr_041_no_optional_fields`, `test_sdkqr_042_no_coercion`, `test_sdkqr_043_deterministic_encoding`, `test_sdkqr_044_roundtrip`, `test_sdkqr_045_encode_range` | SDKQR-036–SDKQR-045 |
| Strict parsing and errors | `test_sdkqr_046_strict_structure`, `test_sdkqr_047_version_precedence`, `test_sdkqr_048_type_precedence`, `test_sdkqr_049_flags_precedence`, `test_sdkqr_050_envelope_length`, `test_sdkqr_051_checksum_before_semantics`, `test_sdkqr_052_expiry_boundary`, `test_sdkqr_053_community_precedence`, `test_sdkqr_054_payload_structure`, `test_sdkqr_055_ceremony_consistency`, `test_sdkqr_056_proposal_action_type`, `test_sdkqr_057_error_precedence`, `test_sdkqr_058_result_contract` | SDKQR-046–SDKQR-058 |
| Checksum | `test_sdkqr_059_crc32_parameters`, `test_sdkqr_060_crc32_coverage`, `test_sdkqr_061_checksum_not_authentication` | SDKQR-059–SDKQR-061 |
| Size and chunking | `test_sdkqr_062_global_size`, `test_sdkqr_063_per_type_size`, `test_sdkqr_064_no_truncation`, `test_sdkqr_065_no_chunking` | SDKQR-062–SDKQR-065 |
| Purity | `test_sdkqr_066_no_network`, `test_sdkqr_067_no_storage_ui`, `test_sdkqr_068_explicit_now_community`, `test_sdkqr_069_pure_stateless` | SDKQR-066–SDKQR-069 |
| Versioning and golden vectors | `test_sdkqr_070_semver`, `test_sdkqr_071_breaking_change`, `test_sdkqr_072_non_breaking_change`, `test_sdkqr_073_golden_vector_coverage`, `test_sdkqr_074_shared_vectors_ci` | SDKQR-070–SDKQR-074 |
| Boundaries | `test_sdkqr_075_c10_boundary`, `test_sdkqr_076_c11_boundary`, `test_sdkqr_077_c13_boundary`, `test_sdkqr_078_c15_boundary`, `test_sdkqr_079_c22_boundary`, `test_sdkqr_080_flow_boundaries`, `test_sdkqr_081_ci_and_no_protocol_behavior` | SDKQR-075–SDKQR-081 |
| Security and public API | `test_sdkqr_082_no_secrets_or_logging`, `test_sdkqr_083_public_api_constraints` | SDKQR-082–SDKQR-083 |
| Caller inputs | `test_sdkqr_084_now_domain`, `test_sdkqr_085_expected_community_input` | SDKQR-084–SDKQR-085 |
| Action type hint | `test_sdkqr_086_action_type_hint` | SDKQR-086 |

No test is claimed as passing. The package and the test workspace do not exist yet; every row is a planned test. Golden vectors are shared between TypeScript and Kotlin, and the fuzz and malformed-input suites run in CI under C-34.

## References

- [Spec conventions](../README.md)
- [Docs constitution](../../constitution.md)
- [Capability map](../capability-map.md) (C-16)
- [Glossary](../../glossary.md)
- [Clarification log](../../clarification-log.md) (Q-114–Q-119, Q-120–Q-123, Q-140–Q-150)
- [`packages/sdk-qr/constitution.md`](../../../packages/sdk-qr/constitution.md)
- [`packages/sdk-core/constitution.md`](../../../packages/sdk-core/constitution.md)
- [`packages/sdk-proposals/constitution.md`](../../../packages/sdk-proposals/constitution.md)
- [Packages instructions](../../../packages/AGENTS.md)
- [Client architecture](../../architecture/clients.md) (§8.3)
- [Containers](../../architecture/containers.md)
- [Security and trust boundaries](../../architecture/security.md)
- [Architecture decisions](../../architecture/decisions.md)
- [Signed payloads](../C-10-shared-signed-payloads/spec.md) (C-10, accepted)
- [Factory community creation](../C-11-factory-community-creation/spec.md) (C-11, accepted)
- [SDK core bindings](../C-13-sdk-core-bindings/spec.md) (C-13, accepted)
- [Proposal builders, validators, and canonical action payloads](../C-15-sdk-proposals-builders/spec.md) (C-15, accepted)
- [Root `AGENTS.md`](../../../AGENTS.md)
