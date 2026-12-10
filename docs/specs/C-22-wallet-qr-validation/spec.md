# Wallet QR scanning and validation

**Status:** accepted
**Area:** `WALLETQR`
**Requirement IDs:** WALLETQR-001–WALLETQR-076
**Last updated:** 2026-12-09

## Context

`wallet/qr/` owns the wallet side of the QR channel: the scan session, the scanner input contract, the extraction of one QR envelope, the invocation of the codec and the signature verifier, the scanner-level replay record, and the denial of malformed input at the scanner. It owns no wire format and no protocol rule. C-16 owns the QR envelope, the canonical wire encoding, the two v1 payload types, the CRC-32 checksum, the size bounds, the expiry, the community scope, and strict parsing. C-10 owns the EIP-712 domain, the `RustPayload` envelope, the type hash, the payload hash, signature validity, nonce, deadline, and protocol replay. C-11 owns `CommunityConfig`, C-15 owns the proposal action payload, and C-13 owns the domain types, the canonical forms, `Result`, and the typed errors.

The `wallet/qr/` module exposes the C-16 codec, including encoding and decoding, and implements the scanning capability defined here. This spec defines only the scanning and validation behavior. The wire format, the canonical QR bytes, and the codec are C-16's, so the module produces QR bytes only through that codec. Signatures verify over the C-10 canonical signed bytes, never over the QR envelope bytes.

The scanner is a preflight, not an authority. It delivers a typed C-16 value after validating the envelope and, for a ceremony envelope carrying three signatures, after invoking the C-10 verification surface; a ceremony envelope carrying zero, one, or two signatures is delivered as a partial ceremony value with no C-10 verdict. It never claims that a payload is accepted by the protocol, never consumes a nonce, and never substitutes for the on-chain verification that the consumer performs at authorization and execution. The scanner-level replay record is a local wallet denial; it is not the C-10 nonce and must never be presented as protocol replay protection.

The ceremony is a three-round exchange: one proposal round with no signature and two approval rounds carrying one and two signatures. C-16 carries `0..3` signatures and treats the signature section as opaque. C-10 requires the declared count of three and denies any other cardinality, so applying the C-10 preflight to every ceremony envelope would deny the proposal and approval rounds before the flow could assemble the final envelope. This spec therefore classifies a decoded ceremony envelope by its decoded signature count. A count of `0`, `1`, or `2` is delivered as a partial ceremony value that carries no C-10 verdict, requires no C-10 surface, and touches no replay record. A count of `3` receives the C-10 preflight exactly as before. C-10 remains the only signature authority, C-16 remains the only wire format, and a partial ceremony value is never an acceptance. Only the three-signature envelope is ever submitted.

C-10 requires two checks that depend on chain state: the verifying contract must have code at verification time (SHARED-005), and a nonce must be unused in its scope (SHARED-027 and SHARED-038). A scan session has no network. Those checks therefore remain with C-10 at authorization and execution, and the scanner's C-10 application covers only what is decidable from the envelope and the explicit inputs. The scanner surfaces every C-10 denial it receives unchanged and does not simulate, cache, or infer a chain-state result.

QR input is untrusted. A symbol, an image, a filename, image metadata, a camera frame, and any value read from them are hostile until the pipeline succeeds. The scanner denies by default, returns no partial payload, and offers no retry path that skips validation.

The dashboard-to-wallet channel remains an open decision between WalletConnect and a QR handoff. This spec defines the wallet QR side when a QR channel is used and neither selects nor requires the channel. C-24, C-25, C-27, and C-31 own the ceremony, payment, membership, and dashboard proposal flows; C-29 owns the Android permissions, screens, accessibility, and screenshot protection; C-34 and C-35 own CI gates and cross-stack scenarios.

## Scope and non-goals

**In scope**

- The scan session: start, stop, bounded timeout, cancellation, and at-most-one result.
- Input sources: the live camera and a still image selected by the holder, through the same pipeline.
- Scanner input validation: image byte size, image dimensions, the accepted still-image set, absence of a symbol, multiple symbols in one frame or image, and untrusted metadata.
- Extraction of exactly one complete byte sequence and its delivery to the C-16 codec without transformation.
- The explicit inputs of the pipeline: `now`, the chain ID, the verifying contract, and the expected community carried only for the proposal type, each required per path as WALLETQR-072 states.
- Classification of a decoded ceremony envelope by its decoded signature count, the verification state it carries, and the denial of any implicit verdict.
- Invocation of the C-16 codec and, for a three-signature ceremony envelope, of the C-10 verification surface, with every owner denial surfaced unchanged.
- The replay eligibility of each path and the denial of any implicit protocol acceptance.
- `ValidationUnavailable` when a required input or the verification surface is not available.
- The scanner-level replay record: key, scope, retention, content, reset, capacity, and its relation to C-10.
- Denial of malformed input at the scanner without a partial payload and without a validation-bypassing retry.
- Scanner error codes, their precedence, and their separation from C-16, C-10, and protocol errors.
- Security and privacy constraints: no keys, no secrets, no network, no chain writes, no payload persistence, no telemetry.
- Invariants, deterministic examples, and the planned test map for `WALLETQR`.

**Non-goals**

- The QR envelope, versions, type tags, flags, layout, payload length, checksum, size bounds, expiry, community scope, canonical forms, and codec: C-16. The module consumes that codec for encoding and decoding; C-22 adds no wire rule.
- The EIP-712 domain, the `RustPayload` envelope, the type hash, the payload hash, signature validity, nonce, deadline, and protocol replay: C-10. A partial ceremony value asserts none of them.
- The `CommunityConfig` fields and semantics: C-11. The proposal action payload: C-15. The domain types, canonical forms, `Result`, and typed errors: C-13.
- Key generation, derivation, custody, unlock, and signing: C-21.
- The ceremony, payment, governance, membership, and proposal flows: C-24 through C-28 and C-31.
- Android permissions, screens, accessibility, screenshot protection, and release: C-29.
- The scanner library, the camera API, the image decoder, the module format, storage layout, and code.
- The WalletConnect versus QR-handoff decision; it remains open.
- Ingestion, the read model, the public API, the relayer, funding, the dashboard, and E2E scenarios: C-17 through C-20, C-30, and C-35.
- Protocol math, rust, supply, tallies, and previews.
- New QR payload types, on-chain events, protocol errors, or payload types outside the C-16 v1 set.
- Secrets, private keys, mnemonics, signed transactions, and production data.
- Chunking, multi-part QR, sequence assembly, compression, OCR, and remote QR fetch by URL.

## Actors and permissions

| Actor | Allowed | Denied |
|---|---|---|
| Wallet holder | Present a QR to the camera or select a still image; cancel a session | Supply raw envelope bytes, bypass the pipeline, select among several symbols, or supply the pipeline inputs |
| Wallet QR scanner | Start and stop a session; detect one symbol; extract its bytes; apply the scanner input rules; invoke C-16; deliver a partial ceremony value for a count of `0`, `1`, or `2` without invoking C-10 and without touching the replay store; invoke the C-10 surface for a count of `3`; check and record the scanner replay record for an eligible envelope; return one typed result or failure | Encode a payload; define the wire format; validate signatures, nonces, deadlines, domain rules, or signer sets itself; present a partial value as a verdict; read a chain; access keys; render UI |
| Wallet flows | Supply `now`, the expected community when applicable, the chain ID, the verifying contract resolved from the payload type's C-10 declaration and the configured deployment, and a session timeout; consume the typed value with its verification state or the failure; collect partial ceremony values in successive sessions; own authorization and execution | Treat a partial ceremony value as verified; ask the scanner to skip or force the preflight; rely on an ambient clock or community; mutate scanner state |
| Android app | Start and stop a session; surface scanner feedback and permission state; render the result | Interpret the payload; re-validate it; implement scanner logic; decide permissions inside the scanner |
| C-16 codec | Encode and decode the v1 envelope; enforce version, type, flags, structure, canonical form, checksum, size, expiry, and community; return typed failures | Scan, keep replay state, or validate signatures, nonces, or deadlines |
| C-10 verification surface | Apply domain, digest, signature, nonce, and deadline rules; return typed C-10 failures | Be invoked for a partial ceremony value; scan; define the QR wire format; depend on scanner state |
| Scanner replay store | Hold bounded fingerprints with a timestamp, payload type, and community; deny a repeated envelope | Hold payloads, signatures, addresses, aliases, or key material; outlive a wallet reset |
| E2E | Drive a scanner session with fixtures and assert the typed result or failure | Implement scanner logic or reimplement a codec |

## State and data

`wallet/qr/` owns the scan session and the replay record. It owns no envelope field and no protocol state. The items below are inputs, transient values, or the bounded replay record.

| Item | Meaning |
|---|---|
| Scan session | The bounded interval in which the scanner accepts camera frames or one still image. It ends on the first result, a terminal failure, timeout, cancel, or an explicit stop. |
| Camera frame | One unit of camera input. It may contain zero, one, or several symbols. |
| Static image input | One still image selected by the holder, with bounded bytes and dimensions, validated by the same pipeline as a camera frame. |
| Accepted still-image set | The closed set of still-image formats the scanner declares. Membership is scanner configuration and must not change the extracted bytes. |
| Symbol | One detected QR code in a frame or image, with its decoded byte sequence. |
| Extracted byte sequence | The exact bytes of the one accepted symbol, delivered unchanged to C-16. |
| Pipeline inputs | The explicit `now` value, the chain ID, the verifying contract, and the expected community, which is present only for the proposal type and absent for the ceremony type; each is required per path as WALLETQR-072 states. |
| Deployment binding | The C-21 per-chain record that supplies the chain ID and the C-13 deployment. The C-10 declaration of a payload type names its verifying contract, whose address is resolved from that deployment. |
| C-16 result | The typed decoded ceremony or proposal value, or a C-16 failure, returned unchanged. |
| C-10 result | The typed C-10 success or denial for a three-signature ceremony envelope, returned unchanged. |
| Scan result | The single typed outcome of a session: a ceremony outcome, a proposal value, or a typed failure. |
| Ceremony outcome | The ceremony branch of the scan result: a partial ceremony value, a preflighted ceremony value, or a typed failure. |
| Verification state | The C-22-owned classification carried by a ceremony outcome: `unverified_partial` or `preflight_complete`. It is not a C-16 field and not a C-10 result. |
| Partial ceremony value | The decoded C-16 ceremony value delivered with `unverified_partial`. It carries no C-10 verdict and no signer-set, nonce, or deadline claim. |
| Preflighted ceremony value | The decoded C-16 ceremony value delivered with `preflight_complete` after one successful C-10 preflight. It asserts nothing about the chain-state checks that remain C-10's at authorization and execution. |
| Scanner error | A wallet failure owned by this spec; it is not a C-16 failure, a C-10 denial, or a protocol error. |
| Scanner replay record | The bounded local record of one eligible validated envelope as defined by WALLETQR-071: its fingerprint, timestamp, payload type, and community. |
| Replay retention window | The explicit bounded period during which a replay record denies the same envelope. |
| Replay capacity | The explicit bounded number of replay records the wallet holds. |

The scanner holds no other durable state. The image bytes, the frame, the symbol, and the extracted byte sequence are transient and are neither persisted nor logged.

A partial ceremony value is a delivered success, not a partially decoded value. WALLETQR-036 remains intact: no field is exposed before a complete successful decode, and `partial` refers to the signature count, never to the decode.

## Requirements

A requirement ID is stable. A row marked **Superseded by …; not binding** is retained only to preserve its ID and the meaning it had when accepted: it imposes no obligation, it is not a second rule for the same case, and only the row named as its replacement binds. Where an unmodified requirement cites a superseded ID, the citation is read as a citation to its replacement; that reading is editorial and changes no obligation. A behavioral change always creates a new ID under [Spec conventions](../README.md); no accepted ID is redefined in place.

### Input sources and trust

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| WALLETQR-001 | The scanner must accept a live camera feed as an input source. A session may read camera frames only after an explicit caller start; the scanner must not start or read the camera on its own. | A caller-started session receives frames; no frame is read before the start; loading the module starts no camera. | Planned unit test `test_walletqr_001_camera_source` (WALLETQR-001). |
| WALLETQR-002 | The scanner must accept one still image selected by the holder as an input source, in addition to the camera. A session is either a camera session or a still-image session; the source is fixed at start and must not change within the session. A still-image submission is single-shot: the session consumes exactly one image and ends with its result or a terminal failure. The scanner must not require the camera for this source and must not present the image source as a substitute for a permission policy. | A still-image session accepts one selected image and returns a result or a terminal failure without camera access; a second image is denied in that session; a camera frame is not accepted in a still-image session; the source exists independently of the camera. | Planned unit test `test_walletqr_002_static_image_source` (WALLETQR-002). |
| WALLETQR-003 | Both sources must use the same extraction and validation pipeline and must produce the same typed result or the same typed failure for the same envelope bytes and the same pipeline inputs. No source-specific validation branch, rule, or error code is allowed. | The same envelope through the camera and through an image yields equal results; a denial is equal across sources; no branch keyed by source exists. | Planned parity test `test_walletqr_003_source_parity` (WALLETQR-003). |
| WALLETQR-004 | Every symbol byte, image, filename, metadata value, and frame must be treated as untrusted until the pipeline succeeds. The scanner must deny by default, must not deliver or cache a field before a complete successful validation, and must not act on a partially decoded value. | Injected bytes and metadata never reach the caller; every failure returns no value; no partial field is exposed or stored. | Planned unit and negative test `test_walletqr_004_untrusted_input` (WALLETQR-004). |
| WALLETQR-005 | The scanner must accept exactly one symbol and one envelope per frame or image. It must not assemble, concatenate, join, sequence, or merge several symbols, and must define no multi-part, chunked, or compressed input path. A fragment of an envelope is denied by C-16 as malformed. | Two symbols are never combined; no assembly state exists; a fragment is denied by C-16; no chunking path exists. | Planned unit and negative test `test_walletqr_005_single_envelope` (WALLETQR-005). |
| WALLETQR-006 | A still image input must be at most a bounded maximum encoded byte size. An image above that bound must be denied with `ImageTooLarge` before any decode, format classification, or symbol detection. | An image at the bound is processed; one byte above the bound is `ImageTooLarge`; no decoder or detector runs for the oversized input. | Planned unit and boundary test `test_walletqr_006_image_bytes` (WALLETQR-006). |
| WALLETQR-007 | A still image input must be within bounded width, height, and total pixel count. An image above any of those bounds must be denied with `ImageTooLarge` before pixel decoding and before symbol detection, and must not be downscaled to fit. | An image at each bound is processed; one unit above any bound is `ImageTooLarge`; no downscale path exists; no detection runs. | Planned unit and boundary test `test_walletqr_007_image_dimensions` (WALLETQR-007). |
| WALLETQR-008 | The scanner must declare a closed set of accepted still-image formats. An input that is not a still image in that set, including an animated, multi-page, vector, or non-image input, must be denied with `UnsupportedImage` before symbol detection. Format membership must not change the extracted bytes. | A declared format is accepted; an animated or non-image input is `UnsupportedImage`; the accepted set is documented; the same pixels in two accepted formats yield equal bytes. | Planned unit and negative test `test_walletqr_008_image_formats` (WALLETQR-008). |
| WALLETQR-009 | Filename, path, EXIF, orientation tag, timestamps, MIME hints, source label, and any embedded image metadata must be ignored: they must not affect extraction, the extracted bytes, validation, or the outcome, and must not be persisted. Detection may use pixel values only. | Two images with identical pixels and different metadata yield equal results; a metadata-only change never changes allow or deny; no metadata value is stored or logged. | Planned unit and security test `test_walletqr_009_metadata_ignored` (WALLETQR-009). |
| WALLETQR-010 | The scanner must not fetch a QR payload from a URL or a remote source, must not read the clipboard, must not capture the screen, and must not apply OCR or text recognition. Every such path is denied. | A URL, clipboard request, screenshot capture, or OCR invocation is not reachable from the scanner; with those primitives stubbed to fail, behavior is unchanged. | Planned unit and security test `test_walletqr_010_no_remote_ocr_clipboard` (WALLETQR-010). |

### Scan session

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| WALLETQR-011 | A scanner instance must have at most one active session. A session begins only on an explicit caller start and ends on the first result, a terminal failure, timeout, cancel, or an explicit stop. A start while a session is active must be denied with `SessionAlreadyActive`. | One session is active at a time; a second start is denied; every terminal condition ends the session. | Planned unit test `test_walletqr_011_session_lifecycle` (WALLETQR-011). |
| WALLETQR-012 | A camera frame with no detected symbol must be ignored. It must produce no result, no error, and no replay record, and the session must continue until a terminal condition. This rule applies to camera frames only; a still image is single-shot and is governed by WALLETQR-035. | Empty camera frames produce nothing and do not end the session; no record is written; a still image never takes this path. | Planned unit test `test_walletqr_012_empty_frame` (WALLETQR-012). |
| WALLETQR-013 | A frame or image with more than one detected symbol must be denied with `MultipleQrCodes`. No symbol may be selected, no decoder may be invoked for any of them, and the denial must be terminal for the session. | Two symbols produce `MultipleQrCodes`; no payload is returned; no decoder result is selected; the session ends. | Planned unit and negative test `test_walletqr_013_multiple_codes` (WALLETQR-013). |
| WALLETQR-014 | Within one session, a repeated detection of the same symbol must not trigger a second pipeline evaluation. The session must evaluate each distinct symbol bytes value at most once. | Repeated frames of the same symbol produce one evaluation; two distinct symbols each produce at most one; no duplicate evaluation occurs. | Planned unit test `test_walletqr_014_debounce` (WALLETQR-014). |
| WALLETQR-015 | A session must use an explicit caller-supplied timeout within a bounded maximum. When the timeout expires, the session must end with `SessionTimedOut`, must return no payload, and must discard any later frame, image, or result. A missing or invalid timeout must be denied with `ValidationUnavailable`. | A session ends at its timeout with no payload; a frame after timeout is discarded; a missing or malformed timeout is `ValidationUnavailable`. | Planned unit and boundary test `test_walletqr_015_timeout` (WALLETQR-015). |
| WALLETQR-016 | A session must support an explicit cancel. Cancel must end the session with `ScanCancelled`, return no payload, and discard any result produced afterwards. A result must not be delivered after cancel returns. | Cancel before detection yields `ScanCancelled`; a result produced after cancel is discarded; no later delivery occurs. | Planned unit test `test_walletqr_016_cancel` (WALLETQR-016). |
| WALLETQR-017 | After the first typed result or the first terminal failure, the session must stop. No further frame or image may be evaluated in that session; a new evaluation requires a new session. | One result ends the session; a second result is impossible; a new evaluation requires a new session. | Planned unit test `test_walletqr_017_stop_conditions` (WALLETQR-017). |
| WALLETQR-018 | A failure must not be retried inside the session, and the scanner must not re-run validation with modified inputs, relaxed rules, a different payload type, or a partial envelope. Any new attempt must run the complete pipeline from extraction. | A failure ends the attempt; no automatic second evaluation occurs; a new attempt validates fully; no relaxed path exists. | Planned unit and negative test `test_walletqr_018_no_retry_bypass` (WALLETQR-018). |
| WALLETQR-019 | The scanner must report device and permission conditions as typed failures: `PermissionDenied` when the camera permission is absent, `CameraUnavailable` when no camera or camera session exists, and `CameraFailure` when the camera fails after start. It must run no payload pipeline and read no image in those cases. Permission policy and its UI remain C-29. | Each condition returns its own code; no pipeline runs; no image is read on a denied permission. | Planned unit test `test_walletqr_019_device_conditions` (WALLETQR-019). |
| WALLETQR-020 | Sessions must be isolated. No debounce entry, extracted bytes, result, or error from one session may affect another, except the wallet-scoped scanner replay record defined by WALLETQR-038 through WALLETQR-046. | Two consecutive sessions share no session state; only the replay record persists; a prior result is not reused. | Planned unit test `test_walletqr_020_session_isolation` (WALLETQR-020). |

### Validation pipeline

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| WALLETQR-021 | The scanner must extract exactly one complete byte sequence from the accepted symbol and deliver it unchanged. It must not trim, pad, truncate, re-encode, re-charset, case-fold, or otherwise normalize the bytes. | The delivered bytes equal the symbol bytes byte-for-byte; a payload with leading or trailing zero bytes is delivered unchanged; no transformation path exists. | Planned unit and golden-vector test `test_walletqr_021_exact_extraction` (WALLETQR-021). |
| WALLETQR-022 | The scanner must not apply its own envelope rules. Version, type tag, flags, structure, payload length, checksum, size, expiry, and community are C-16 rules; the scanner must forward the whole extraction and surface every C-16 denial unchanged. It must not truncate an oversized extraction. The image bounds of WALLETQR-006 and WALLETQR-007 apply to image input only. | A wrong checksum, version, type, or size is denied with the C-16 code; no scanner-side envelope rule exists; no truncation occurs; image bounds are not applied to envelope bytes. | Planned boundary test `test_walletqr_022_no_envelope_rules` (WALLETQR-022). |
| WALLETQR-023 | **Superseded by WALLETQR-072; not binding.** The pipeline must require `now`, the chain ID, and the verifying contract, and must carry an expected community that is present only for the proposal type. The scanner must pass the expected-community input to C-16 exactly as the caller supplied it: it must not add a value for a ceremony, must not drop a supplied value, and must not default or substitute one. C-16 owns whether a value is accepted: a proposal requires it, and a ceremony denies a supplied value with `InvalidExpectedCommunity`. | A proposal passes its expected community; a ceremony passes none and decodes; a ceremony supplied with a value carries it unchanged to C-16 and is denied with `InvalidExpectedCommunity`; no ambient or default value exists. | Planned unit test `test_walletqr_023_explicit_inputs` (WALLETQR-023). |
| WALLETQR-024 | The chain ID must come from the selected C-21 deployment binding, and the verifying contract must be the address declared by C-10 for the payload type, resolved from the C-13 deployment of that binding. Neither may come from the QR bytes, the image, the metadata, or another untrusted source, and the scanner must accept no value carried inside the envelope in place of them. | A value supplied by the envelope or metadata is not used; the binding and the C-10 declaration are used; the v1 envelope carries no chain ID; a conflicting untrusted value changes nothing. | Planned boundary test `test_walletqr_024_input_provenance` (WALLETQR-024). |
| WALLETQR-025 | **Superseded by WALLETQR-072; not binding.** When the chain ID, the verifying contract, the session timeout, or the C-10 verification surface is unavailable or invalid, the scanner must return `ValidationUnavailable` with no payload and must not guess, default, or continue with a partial input set. The `now` and expected-community inputs are passed to C-16, which owns their input failures. | A missing chain ID, verifying contract, timeout, or surface yields `ValidationUnavailable`; a malformed `now` or expected community yields the C-16 input failure; no partial pipeline runs; no default is applied. | Planned unit and negative test `test_walletqr_025_validation_unavailable` (WALLETQR-025). |
| WALLETQR-026 | For every extracted envelope, the scanner must invoke the C-16 decoder exactly once with the exact bytes, the explicit `now`, and the expected community exactly as the caller supplied it, without adding, dropping, or defaulting a value. It must return the typed C-16 value or failure unchanged and must not invoke a second decoder or a fallback decoder. | One decoder call per evaluation; a ceremony with no expected community decodes; a ceremony supplied with one yields C-16 `InvalidExpectedCommunity`; a proposal without one yields C-16 `InvalidExpectedCommunity`; no fallback or second decode occurs. | Planned unit and boundary test `test_walletqr_026_codec_invocation` (WALLETQR-026). |
| WALLETQR-027 | **Superseded by WALLETQR-073; not binding.** For a ceremony envelope, after a successful C-16 decode, the scanner must invoke the C-10 verification surface with the explicit `now`, the binding chain ID, the declared verifying contract, and the decoded C-10 fields, and must return the C-10 result unchanged. It must not compute the domain separator, the digest, the type hash, the payload hash, or signature recovery itself. | A valid ceremony passes through the surface; each C-10 denial is returned with its C-10 code; no local domain, digest, hash, or recovery implementation exists. | Planned boundary test `test_walletqr_027_c10_preflight` (WALLETQR-027). |
| WALLETQR-028 | For a proposal envelope, the scanner must return the typed C-16 payload and must not decode, validate, or interpret the C-15 action payload, and must not compare the transport action tag with the C-15 action. C-15, C-26, and C-31 own that comparison. | A proposal is returned without a C-15 call; a tag and payload mismatch is returned and denied later by the consumer; no C-15 code is produced by the scanner. | Planned boundary test `test_walletqr_028_proposal_no_semantics` (WALLETQR-028). |
| WALLETQR-029 | Every scanner evaluation must return the C-13 `Result` with one typed value or one typed failure. An expected denial must not be thrown, and a denial must return no partial value. | Each denial returns a failure discriminant; no exception is thrown; no partial value is returned; at most one result per session. | Planned unit test `test_walletqr_029_result_contract` (WALLETQR-029). |
| WALLETQR-030 | The scanner must report the first failure in the documented order in [Errors and events](#errors-and-events), must preserve the identity of every C-16 and C-10 code, and must classify failures by typed discriminant, never by message text, code substring, or locale. | Overlapping failures produce the earliest code; a C-16 or C-10 code equals its owner code; a changed message does not change classification; no string matching exists. | Planned unit and fuzz test `test_walletqr_030_error_precedence` (WALLETQR-030). |
| WALLETQR-031 | The pipeline must be deterministic. Equal extracted bytes, equal pipeline inputs, and equal replay state must produce an equal result. No ambient time, randomness, locale, machine state, or iteration order may affect the outcome. | Repeated evaluations are equal; stubbing clock, entropy, and locale changes nothing; the outcome is independent of image metadata and source. | Planned unit and property test `test_walletqr_031_determinism` (WALLETQR-031). |
| WALLETQR-032 | The scanner must not reimplement a C-16 or C-10 rule. It must contain no envelope parse, checksum, canonical form, type hash, payload hash, domain separator, digest, signature validation, nonce rule, or deadline rule of its own beyond invoking the owner surface. | A review finds no duplicate owner rule; removing the owner surface removes the capability rather than degrading to a local check; no copied constant or algorithm exists. | Planned review and boundary test `test_walletqr_032_no_reimplementation` (WALLETQR-032). |
| WALLETQR-069 | After a successful C-16 decode of a ceremony envelope whose decoded signature count is `0`, `1`, or `2`, the scanner must produce the partial ceremony value, must not invoke the C-10 verification surface, must not read or write the replay store, and must end the session with that one result. The count must be read from the decoded C-16 value and must not be re-parsed, re-counted, or inspected in the bytes or the image. The decoded C-16 value must be delivered unchanged. A partial ceremony value must never be produced from a failed decode, and the word `partial` refers to the signature count, never to a partially decoded envelope. | Counts `0`, `1`, and `2` each yield one partial ceremony value; the C-10 surface is replaced by a stub that fails on invocation and is never called; the replay store is replaced by a stub that fails on any access and is never accessed; the C-16 value is unchanged; the session ends at that result and delivers nothing further; an envelope with count `2` and a section one byte short yields the C-16 `InvalidSignatureSection` denial and no value; no field is exposed before the decode succeeds. | Planned unit and boundary test `test_walletqr_069_partial_ceremony_delivery` (WALLETQR-069). |
| WALLETQR-070 | Every ceremony outcome must be delivered inside the C-13 `Result` required by WALLETQR-029 as a value that carries exactly two components: the decoded C-16 ceremony value unchanged, and the verification state, with no field added to the C-16 value, no second result type, and no state a consumer must infer. C-13 owns the `Result` type under WALLETQR-056; C-22 defines only the success payload carried inside it, exactly as it already does for the proposal value. The C-16 value carried by a ceremony outcome is the value the decoder returns under WALLETQR-026, unchanged; the verification state is added by C-22 outside that value and alters no C-16 result. The state `unverified_partial` applies to a signature count of `0`, `1`, or `2` and must carry no C-10 result, consume no nonce, and assert nothing about nonce validity, deadline validity, verifying-contract code presence, nonce freshness, or signer-set validity. The state `preflight_complete` applies to a count of `3` whose C-10 preflight passed and must assert only that the offline C-10 preflight passed. The state must be the outcome's success discriminant, readable without inspecting the C-16 value or re-deriving the count. Neither state may be presented, typed, or rendered as a protocol acceptance, a C-10 verdict, or a validated envelope. | A partial outcome carries exactly the C-16 value and `unverified_partial` and exposes no C-10 discriminant; it consumes no nonce and leaves a used nonce and a far-future deadline both unresolved; a preflighted outcome carries exactly the C-16 value and `preflight_complete` and makes no code-presence or nonce-freshness claim; a consumer reads the state without parsing the config or counting signatures; C-22 declares no `Result` type of its own. | Planned unit and boundary test `test_walletqr_070_verification_state` (WALLETQR-070). |
| WALLETQR-072 | Every evaluation must require an explicit `now`, a valid session timeout, and the expected community exactly as the caller supplied it; the scanner must pass `now` and the expected community to C-16 unchanged, adding, dropping, and defaulting nothing, so that C-16 owns their input failures. A proposal envelope must additionally require the deployment-binding chain ID, and a ceremony envelope with a signature count of `3` must additionally require the deployment-binding chain ID, the declared verifying contract, and the C-10 verification surface. When a value required for the evaluation is unavailable or invalid the scanner must deny with `ValidationUnavailable`, deliver no value, and apply no default, guess, or partial input set. A ceremony envelope with a count of `0`, `1`, or `2` must not require the chain ID, the verifying contract, or the C-10 verification surface, and their absence must not deny, defer, or alter the partial outcome. | A partial envelope is delivered with the binding, chain ID, verifying contract, and C-10 surface all absent; a three-signature envelope under the same absence yields `ValidationUnavailable`; a proposal envelope behaves as before; a malformed `now` yields the C-16 input failure; the expected community is passed unchanged on every path; no default is applied. | Planned unit, boundary, and negative test `test_walletqr_072_required_inputs` (WALLETQR-072). |
| WALLETQR-073 | A ceremony envelope with a signature count of `3` must invoke the C-10 verification surface exactly once with the explicit `now`, the binding chain ID, the declared verifying contract, and the decoded C-10 fields, and must return the C-10 result unchanged. On success it must produce the preflighted ceremony value with the state `preflight_complete`. On any C-10 denial it must return that denial with its own code, deliver no ceremony value, and must not reclassify the envelope as partial. The scanner must not compute the domain separator, the digest, the type hash, the payload hash, or signature recovery. | A valid three-signature envelope yields `preflight_complete` after one invocation; `ExpiredPayload`, `InvalidDomain`, and `SignerSetMismatch` are returned with their own codes, with no value, and are never downgraded to partial; exactly one invocation occurs per evaluation; no local domain, digest, hash, or recovery implementation exists. | Planned unit, boundary, and negative test `test_walletqr_073_final_ceremony_preflight` (WALLETQR-073). |
| WALLETQR-076 | The scanner must expose no input, flag, preference, option, or session setting that skips, forces, defers, or alters the ceremony preflight. A caller request to skip or force the preflight must be denied with `ValidationUnavailable` and must deliver no value, for every ceremony signature count, including `0`, `1`, and `2`. | A skip or force request on a count of `0`, `1`, `2`, and `3` each yields `ValidationUnavailable` with no value; no such field exists in the input contract; a session without such a request behaves identically to today. | Planned unit and negative test `test_walletqr_076_preflight_override_denied` (WALLETQR-076). |

### Malformed input at the scanner

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| WALLETQR-033 | An extracted byte sequence that is not a valid v1 envelope must be denied with the C-16 failure for that input, returned unchanged. The scanner must return no partial payload and must not attempt a repair. | Each malformed fixture yields its C-16 code; no repair, padding, truncation, or reinterpretation occurs; no partial value is returned. | Planned fuzz and malformed-input test `test_walletqr_033_malformed_bytes` (WALLETQR-033). |
| WALLETQR-034 | A symbol whose bytes declare an unknown version, unknown type tag, unknown flags, or a non-canonical structure must be denied by C-16. The scanner must not reinterpret the bytes as another version, another type, or a legacy form, and must not fall back to a different parse. | Unknown version and type yield their C-16 codes; no legacy or fallback parse exists; no type is inferred from content. | Planned unit and negative test `test_walletqr_034_unknown_or_legacy` (WALLETQR-034). |
| WALLETQR-035 | A still image with no detected symbol must be denied with `NoQrCodeFound` and must end the session. A still-image submission is single-shot, so the empty-frame rule of WALLETQR-012 does not apply. The denial is a scanner error and must not be reported as a C-16 or C-10 failure. | A still image without a symbol yields `NoQrCodeFound` and ends the session; no decoder is invoked; the code is not a C-16 or C-10 code. | Planned unit test `test_walletqr_035_no_symbol` (WALLETQR-035). |
| WALLETQR-036 | No field, prefix, length, type tag, or partially decoded value may be exposed to the caller before a complete successful validation. A denial must expose only its typed failure code and the owner attribution. | No instrumentation observes a partial value; a denial carries only its code and owner; no debug or diagnostic path bypasses this rule. | Planned unit and security test `test_walletqr_036_no_partial_payload` (WALLETQR-036). |
| WALLETQR-037 | A successful result must not be reused across sessions or images. Every delivery requires a fresh evaluation of the bytes presented in that session; no cached payload may satisfy a later attempt. | A prior success does not satisfy a later session; a different image is evaluated from scratch; no result cache exists outside the session. | Planned unit test `test_walletqr_037_no_result_reuse` (WALLETQR-037). |

### Scanner replay record

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| WALLETQR-038 | The scanner must key a replay record by a collision-resistant fingerprint of the exact envelope bytes it validated. Two envelopes that differ in any byte must have different fingerprints, and the fingerprint algorithm must be stable for the wallet installation. | Identical bytes produce one key; a one-byte change produces a different key; the key is stable across restarts; the key is not the payload. | Planned unit and property test `test_walletqr_038_replay_key` (WALLETQR-038). |
| WALLETQR-039 | A replay record must be scoped to the wallet installation and to the payload type and community of the envelope. The ceremony type has no community, so its scope is the installation and the ceremony type. Two identical envelopes for different communities must be independent. | Different communities do not collide; the same envelope in one scope is one record; another installation does not share records. | Planned unit test `test_walletqr_039_replay_scope` (WALLETQR-039). |
| WALLETQR-040 | Replay records must expire after an explicit bounded retention window. A record older than the window must be discarded and must no longer deny its envelope. The wallet must define no unbounded retention. | A record inside the window denies; a record past the window does not; the window is explicit and bounded. | Planned unit and boundary test `test_walletqr_040_replay_retention` (WALLETQR-040). |
| WALLETQR-041 | **Superseded by WALLETQR-071; not binding.** When a validated envelope matches a live replay record, the scanner must deny it with `ReplayDetected` and return no payload. The check must run only after a successful C-16 decode and, for the ceremony, a successful C-10 result; a failed envelope must not create a record. | A repeated valid envelope is denied; a failed envelope is never recorded; the first successful delivery creates exactly one record; no payload is returned on duplication. | Planned unit and negative test `test_walletqr_041_replay_detection` (WALLETQR-041). |
| WALLETQR-042 | A replay record must contain only the fingerprint, the recording timestamp, the payload type, and the community. It must not contain the envelope, the payload, a signature, an address, an alias, an image, or any key material. | A stored record has exactly the four fields; a secret and payload scan finds none of the denied values; no image or envelope bytes are stored. | Planned unit and security test `test_walletqr_042_record_content` (WALLETQR-042). |
| WALLETQR-043 | Replay records must be cleared on a wallet reset, must not be included in a backup, and must not be restored onto another installation. A restore must not recreate a prior record set. | Reset removes every record; a backup contains none; a restore on another installation starts empty. | Planned unit and integration test `test_walletqr_043_replay_reset` (WALLETQR-043). |
| WALLETQR-044 | The scanner replay record must not replace C-10 replay. A reused nonce and an expired deadline remain C-10 denials surfaced unchanged, and `ReplayDetected` is a wallet error. Both a C-10 denial and a scanner denial may apply to the same envelope, and neither may be presented as the other. | A used nonce yields the C-10 code; a duplicated envelope yields `ReplayDetected`; the two codes are distinct and are never substituted; a C-10 denial is not recorded as replay. | Planned boundary test `test_walletqr_044_not_protocol_replay` (WALLETQR-044). |
| WALLETQR-045 | **Superseded by WALLETQR-074; not binding.** When the replay store cannot be read or written, the scanner must fail closed and deny with `ReplayUnavailable`. It must not deliver a payload on an unverified replay state. | A read or write failure yields `ReplayUnavailable`; no payload is delivered; no silent acceptance occurs. | Planned unit and failure-injection test `test_walletqr_045_replay_unavailable` (WALLETQR-045). |
| WALLETQR-046 | **Superseded by WALLETQR-074; not binding.** Replay storage must be bounded by the explicit capacity. When the capacity cannot accommodate a new record without evicting a record that is still within the retention window, the scanner must deny with `ReplayUnavailable` rather than evict and accept. | At capacity with live records the scanner denies; no live record is evicted to admit a new one; capacity is explicit and bounded. | Planned unit and boundary test `test_walletqr_046_replay_capacity` (WALLETQR-046). |
| WALLETQR-071 | A replay record must be created only for a proposal envelope that C-16 decoded successfully or for a ceremony envelope with a signature count of `3` whose C-10 preflight passed. For a ceremony envelope with a count of `0`, `1`, or `2` the scanner must not read, write, or consult the replay store, must create no record, and must never return `ReplayDetected` or `ReplayUnavailable`. A live record matching an eligible envelope must deny with `ReplayDetected` and return no value. Re-presenting the same partial ceremony envelope is allowed only by a new evaluation in a new session, under WALLETQR-014 and WALLETQR-017. | The same partial envelope presented in two successive sessions yields two partial outcomes and leaves no record; a second evaluation inside one session is still denied by WALLETQR-014; a duplicated three-signature envelope yields `ReplayDetected`; a stubbed failing replay store affects the proposal and three-signature paths with `ReplayUnavailable` and leaves the partial path unchanged. | Planned unit, boundary, and failure-injection test `test_walletqr_071_outcome_replay` (WALLETQR-071). |
| WALLETQR-074 | When a replay record must be read or written for an eligible envelope under WALLETQR-071 and the store cannot be read or written, the scanner must fail closed with `ReplayUnavailable` and deliver no value. When the capacity cannot accommodate a new record without evicting a record still within the retention window, the scanner must deny with `ReplayUnavailable` rather than evict and accept. Neither condition may be evaluated for a ceremony envelope with a count of `0`, `1`, or `2`, which neither reads nor writes the store and neither consumes capacity nor is denied by it. | A failing store on an eligible envelope yields `ReplayUnavailable` and no value; a failing store on a partial envelope changes nothing; a full capacity denies a new eligible record and evicts no live record; a partial envelope is neither recorded nor denied. | Planned unit and failure-injection test `test_walletqr_074_replay_limits` (WALLETQR-074). |

### Security and privacy

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| WALLETQR-047 | The scanner must not read, derive, hold, or use a private key, mnemonic, seed, unlock session, or signing capability, and must declare no dependency on the wallet key surface. | With the key surface absent, every scanner operation still works; no key type appears in the scanner API; no key access occurs. | Planned unit and boundary test `test_walletqr_047_no_keys` (WALLETQR-047). |
| WALLETQR-048 | The scanner must not sign, construct, submit, or broadcast a transaction, and must perform no chain write. | No transaction, signature, or submission path exists; no chain client is reachable; a scan produces no chain effect. | Planned unit and boundary test `test_walletqr_048_no_chain_write` (WALLETQR-048). |
| WALLETQR-049 | The scanner must perform no network access: no RPC, HTTP, DNS, or remote decode. With network primitives stubbed to fail, every scanner operation must behave identically. | Network stubs fail no test; no endpoint, client, or URL exists; offline scanning works. | Planned unit and security test `test_walletqr_049_no_network` (WALLETQR-049). |
| WALLETQR-050 | The scanner must not log, emit telemetry, or write to a crash report any payload bytes, signature, address, alias, community ID, image content, or key material. Without an approved ADR, it must emit no analytics event. | A planted payload, address, and alias are absent from logs, crashes, and analytics; the module has no telemetry dependency. | Planned unit and security test `test_walletqr_050_no_logging` (WALLETQR-050). |
| WALLETQR-051 | The scanner must not persist the image, the frame, the symbol, or the extracted byte sequence. Only the replay record fields of WALLETQR-042 may be stored. | Storage inspection finds only replay record fields; no image or payload bytes are written; no temporary persistence exists. | Planned unit and security test `test_walletqr_051_no_payload_persistence` (WALLETQR-051). |
| WALLETQR-052 | The scanner must not capture the screen, read an overlay, or extract payload fields from an accessibility tree, and must not present a scanned payload as trusted before validation. | No screenshot, overlay, or accessibility extraction path exists; an unvalidated payload is never exposed as trusted. | Planned unit and security test `test_walletqr_052_no_capture` (WALLETQR-052). |

### Boundaries

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| WALLETQR-053 | C-16 must own the QR envelope, the two v1 payload types, the canonical wire encoding, the checksum, the size bounds, the expiry, the community scope, and strict parsing. C-22 must consume the codec and must not define, reimplement, or extend an envelope encoder or decoder. | No envelope definition, parser, or encoder exists in C-22; every envelope denial is a C-16 code; C-22 produces no wire bytes. | Planned boundary test `test_walletqr_053_c16_boundary` (WALLETQR-053). |
| WALLETQR-054 | C-10 must own the EIP-712 domain, the envelope, the type hash, the payload hash, signature validity, nonce, deadline, and protocol replay. C-22 must apply those rules through the C-10 surface and must not redefine, relax, or resolve a chain-state check itself; the verifying-contract code check and the used-nonce check remain with C-10 at authorization and execution. | A review finds no redefined C-10 rule; chain-state checks are not simulated; a C-10 denial is returned unchanged; the scanner claims no protocol acceptance. | Planned boundary test `test_walletqr_054_c10_boundary` (WALLETQR-054). |
| WALLETQR-055 | C-11 must own the `CommunityConfig` fields and rules, and C-15 must own the proposal action payload and its validation. C-22 must not validate, decode, or reinterpret either, and must not verify that the transport action tag matches the C-15 action. | No C-11 or C-15 rule exists in C-22; a semantically invalid config or action is still delivered; the tag comparison is absent. | Planned boundary test `test_walletqr_055_config_and_action_boundary` (WALLETQR-055). |
| WALLETQR-056 | C-13 must own the domain types, the canonical forms, `Result`, and the typed errors. C-22 must consume them and must not redefine, hand-write, or deep-import them. | No duplicate domain type or result type exists; imports use the package entry point; the canonical community and `now` forms are C-13 forms. | Planned boundary test `test_walletqr_056_c13_boundary` (WALLETQR-056). |
| WALLETQR-057 | **Superseded by WALLETQR-075; not binding.** C-21 must own the deployment binding, the chain client, and the finality inputs, and C-10 must declare the verifying contract of each payload type. C-22 must receive the chain ID from the binding and the verifying contract address from the C-13 deployment, and must not derive an address, read a chain, or hold a binding of its own. | No address is derived; no chain client exists in C-22; a missing binding yields `ValidationUnavailable`; the supplied values are used unchanged. | Planned boundary test `test_walletqr_057_c21_boundary` (WALLETQR-057). |
| WALLETQR-058 | C-24, C-25, C-27, and C-31 must own the ceremony, payment, membership, and dashboard proposal flows, their state, and their UX. C-22 must define no flow state, screen, selection, or intent; it must define no payment payload and must not select the dashboard-to-wallet channel. The WalletConnect versus QR-handoff decision remains open. | No flow state or screen exists in C-22; no payment payload type is defined; the channel is not selected; a flow request resolves to its owner. | Planned boundary test `test_walletqr_058_flow_boundary` (WALLETQR-058). |
| WALLETQR-059 | C-29 must own the Android permissions, screens, feedback, accessibility, and screenshot protection. C-22 must report `PermissionDenied` and the other device conditions as typed outcomes and must not request a permission, render feedback, or define an accessibility rule. | No permission request or UI element exists in C-22; the scanner reports the condition only; screenshot policy is absent. | Planned boundary test `test_walletqr_059_c29_boundary` (WALLETQR-059). |
| WALLETQR-060 | C-34 must own the CI gates and C-35 the cross-stack scenarios. C-22 must state its test obligations and must define no workflow, job, gate configuration, or E2E scenario. | The spec states obligations only; no CI configuration exists; no E2E scenario is defined. | Planned boundary test `test_walletqr_060_ci_and_e2e_boundary` (WALLETQR-060). |
| WALLETQR-061 | C-22 must add no QR payload type, on-chain event, protocol error, or protocol behavior, and must not change the C-16 v1 payload set. Payment and membership invitation remain outside C-16 v1. | The payload set is unchanged; no event or protocol error is introduced; a payment or invitation scan has no path. | Planned boundary test `test_walletqr_061_no_new_payloads` (WALLETQR-061). |
| WALLETQR-062 | C-22 must not define, reimplement, or extend a QR encoder or a QR renderer, and must add no encoding rule. The module produces QR bytes only through the C-16 codec, which it exposes for encoding and decoding; presentation is C-29's. | No encoder or renderer is defined in C-22; encoding resolves to the C-16 codec that the module consumes; a request to render resolves to C-29; no C-22 requirement produces wire bytes. | Planned boundary test `test_walletqr_062_no_encoding` (WALLETQR-062). |
| WALLETQR-075 | C-21 must own the deployment binding, the chain client, and the finality inputs, and C-10 must declare the verifying contract of each payload type. When WALLETQR-072 requires them, C-22 must receive the chain ID from the binding and the verifying contract address from the C-13 deployment, and must not derive an address, read a chain, or hold a binding of its own. A ceremony envelope with a count of `0`, `1`, or `2` receives neither value and must not be denied for their absence. | No address is derived and no chain client exists in C-22; a missing binding yields `ValidationUnavailable` only where WALLETQR-072 requires it; a partial envelope is delivered with no binding; the supplied values are used unchanged where required. | Planned boundary test `test_walletqr_075_c21_binding_scope` (WALLETQR-075). |

### Versioning and test obligations

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| WALLETQR-063 | The scanner must be tested with golden byte vectors and symbol images shared with C-16, and every scanner test must run without a live camera, a network call, or a real image decoder dependency at the unit level. | The golden corpus is shared; unit tests pass with camera and network stubs failing; a fixture image reproduces its bytes deterministically. | Planned golden and unit test `test_walletqr_063_golden_corpus` (WALLETQR-063). |
| WALLETQR-064 | The scanner must have fuzz and malformed-input coverage for extraction, bounds, multiple symbols, metadata, and every C-16 failure surfaced by the pipeline. | A fuzz suite runs on malformed bytes and images; every surfaced C-16 code has at least one fixture; no crash or untyped failure occurs. | Planned fuzz test `test_walletqr_064_fuzz_malformed` (WALLETQR-064). |
| WALLETQR-065 | The replay record must have persistence, retention, capacity, reset, and restore coverage, and the tests must verify that no payload or signature is stored. | Each replay requirement has a test; a storage inspection finds no payload or signature; reset and restore are verified. | Planned unit and integration test `test_walletqr_065_replay_suite` (WALLETQR-065). |
| WALLETQR-066 | The scanner must have explicit tests for offline operation, absent network, absent key access, absent logging, absent telemetry, and absent payload persistence. | Each absence is asserted with a failing stub or a storage and log inspection; no test requires a live service. | Planned unit and security test `test_walletqr_066_absent_surfaces` (WALLETQR-066). |
| WALLETQR-067 | A change to a C-16 envelope version or a C-10 rule must require a C-22 review and test update in the same change. C-22 must define no wire format or protocol rule of its own and must not pin a version independently. | The scanner consumes the C-16 version from the codec; a version change without a C-22 test update fails review; no duplicated version constant exists. | Planned review and boundary test `test_walletqr_067_version_alignment` (WALLETQR-067). |
| WALLETQR-068 | Every requirement in this spec must map to at least one planned test that cites its `WALLETQR` ID, and no test may be reported as passing before the module exists. | The requirement and test inventories match; every ID appears in a test name; no row claims a passing test. | Planned review test `test_walletqr_068_test_inventory` (WALLETQR-068). |

## Errors and events

### Scanner errors

The codes below are wallet errors owned by this spec. They are not C-16 failures, C-10 denials, contract errors, or protocol errors, and they must never be renamed to or confused with an owner code.

| Error | Raised when | State after denial |
|---|---|---|
| `SessionAlreadyActive` | A start is requested while a session is active. | The active session continues; no second session exists. |
| `PermissionDenied` | The camera permission required by the caller is absent. | No frame is read, no image is read, no pipeline runs. |
| `CameraUnavailable` | No camera or no camera session exists. | No frame is read; no pipeline runs. |
| `CameraFailure` | The camera fails after start. | The session ends; no payload. |
| `ScanCancelled` | The caller cancels the session. | The session ends; later results are discarded. |
| `SessionTimedOut` | The session reaches its timeout. | The session ends; later frames and results are discarded. |
| `ImageTooLarge` | A still image exceeds the byte, width, height, or pixel bound. | No format classification, decode, or detection runs; no payload. |
| `UnsupportedImage` | The input is not a still image in the accepted set. | No detection runs; no payload. |
| `NoQrCodeFound` | A still image submitted as the session input contains no symbol. | No decode runs; no payload; the session ends; no replay record. |
| `MultipleQrCodes` | A frame or image contains more than one symbol. | No symbol is selected; no decoder result is used; the session ends. |
| `ValidationUnavailable` | An input that WALLETQR-072 requires for this evaluation is unavailable or invalid: the session timeout, `now`, or the expected community, and, for a proposal envelope or a three-signature ceremony envelope, the chain ID, the verifying contract, or the C-10 verification surface; also a request that WALLETQR-076 denies. | No payload; no default, guess, or partial pipeline; a partial ceremony envelope is unaffected by an absent chain ID, verifying contract, or C-10 surface. |
| `ReplayDetected` | An envelope eligible under WALLETQR-071 matches a live replay record. | No payload; the existing record is unchanged; a partial ceremony value is never eligible. |
| `ReplayUnavailable` | For an envelope eligible under WALLETQR-071, the replay store cannot be read or written, or cannot admit a record without evicting a live one. | No payload; the scanner fails closed; never raised for a partial ceremony value. |

### Surfaced owner errors

The scanner returns the following failures with their owner identity and code, without wrapping, renaming, translating, or replacing them. Their meanings, order, and conditions are defined once by their owner and are not restated here.

| Owner | Code family | Rule |
|---|---|---|
| C-16 | `InvalidNow`, `InvalidExpectedCommunity`, `PayloadTooLarge`, `MalformedEnvelope`, `UnsupportedQrVersion`, `UnknownQrPayloadType`, `UnknownFlags`, `InvalidChecksum`, `InvalidExpiry`, `ExpiredQrPayload`, `InvalidCommunity`, `MalformedPayload`, `InvalidUtf8`, `PayloadTypeMismatch`, `PayloadHashMismatch`, `DeadlineOutOfRange`, `DeadlineExpiryMismatch`, `InvalidSignatureSection`, `InvalidActionType` | Defined by [C-16](../C-16-sdk-qr-payloads/spec.md) and its decode precedence. C-22 adds no code and removes none. The encode-only C-16 failures are not reachable from a scan. |
| C-10 | `InvalidDomain`, `InvalidPayloadType`, `InvalidDeadline`, `ExpiredPayload`, `InvalidPayloadHash`, `InvalidSignatureFormat`, `InvalidSignature`, `ZeroSigner`, `DuplicateSigner`, `SignerSetMismatch`, `NonceAlreadyUsed`, `UnsupportedPayloadType`, `InvalidPayload` | Defined by [C-10](../C-10-shared-signed-payloads/spec.md) and its denial precedence. C-22 adds no code and removes none. |

### Precedence

When more than one scanner condition fails, the scanner reports the first failing check in this order. The C-16 order and the C-10 order are the owners' orders and are not restated.

1. `ScanCancelled` and `SessionTimedOut` for an ended session.
2. `SessionAlreadyActive` for a start during an active session.
3. `PermissionDenied`, `CameraUnavailable`, and `CameraFailure`, in that order.
4. `ImageTooLarge` for the encoded byte bound, then `UnsupportedImage`, then `ImageTooLarge` for the width, height, or pixel bound.
5. `NoQrCodeFound` for a still image, and `MultipleQrCodes`.
6. `ValidationUnavailable` for an input that WALLETQR-072 requires for this evaluation, and for a request that WALLETQR-076 denies.
7. The C-16 decode order defined by C-16.
8. Ceremony count classification under WALLETQR-069. This step is a success branch, not a denial: a count of `0`, `1`, or `2` ends the attempt with the partial ceremony value here, and steps 9 and 10 are never reached.
9. The C-10 denial order defined by C-10, for a ceremony envelope with a count of `3` only.
10. `ReplayDetected` and `ReplayUnavailable`, only where WALLETQR-071 permits a replay check, that is, after a proposal decode or a successful three-signature ceremony preflight.

A denial returns no payload, mutates no session state beyond ending the attempt, and emits nothing. A success branch returns its value and ends the attempt. The scanner never classifies a failure by message text or by an error-name substring.

### Events

C-22 emits no event and defines no on-chain event. A successful scan emits nothing. A denial emits nothing. User feedback and accessibility announcements are C-29.

## Invariants

1. **Untrusted input.** Camera frames, still images, symbols, bytes, and metadata are hostile until the pipeline succeeds; every failure is deny-by-default. See WALLETQR-004, WALLETQR-033, and WALLETQR-036.
2. **One envelope.** Exactly one symbol and one complete envelope are accepted; no assembly, chunking, compression, or multi-part path exists. See WALLETQR-005 and WALLETQR-021.
3. **Explicit inputs.** `now`, the expected community (proposal only), the session timeout, and, where a C-10 preflight is due, the chain ID and the verifying contract are explicit; the scanner never adds, drops, or defaults the expected community; the chain ID and the verifying contract come from the deployment binding and the C-10 declaration, never from the scanned bytes. See WALLETQR-024, WALLETQR-072, and WALLETQR-075.
4. **One owner per rule.** C-16 owns the wire format, C-10 owns signed-payload validity, C-11 and C-15 own their payload semantics, C-13 owns the types, and C-22 owns the session, the input contract, the replay record, and the delivery. See WALLETQR-032 and WALLETQR-053 through WALLETQR-062.
5. **Preflight, not authority.** The scanner returns typed values with an explicit verification state and owner denials; it never claims protocol acceptance and never resolves a chain-state check; a partial ceremony value carries no verdict at all. See WALLETQR-070, WALLETQR-073, and WALLETQR-054.
6. **Bounded replay.** The replay record is local, bounded in time and capacity, keyed by the envelope fingerprint, scoped to the installation, and cleared on reset; it applies only to an envelope eligible under WALLETQR-071 and never replaces C-10 replay. See WALLETQR-038 through WALLETQR-040, WALLETQR-042 through WALLETQR-044, WALLETQR-071, and WALLETQR-074.
7. **One result per session.** A session ends at its first result or terminal failure; no retry, reuse, or late delivery exists. See WALLETQR-011 through WALLETQR-018 and WALLETQR-037.
8. **No secrets, no chain, no network.** The scanner holds no key, performs no chain write, opens no connection, and persists no payload. See WALLETQR-047 through WALLETQR-052.
9. **Determinism.** Equal bytes, inputs, and replay state produce an equal result, and replay state exists only where WALLETQR-071 permits a check; metadata and source never change the outcome. See WALLETQR-003, WALLETQR-009, and WALLETQR-031.
10. **Fail closed.** An unavailable required input, surface, or replay store denies; it never degrades to a permissive path. See WALLETQR-072, WALLETQR-074, and WALLETQR-076.
11. **No downgrade.** A ceremony envelope with three signatures is governed only by WALLETQR-073. A C-10 denial is never reclassified as a partial delivery, and no input, flag, or path can make an envelope partial to avoid a denial. See WALLETQR-073 and WALLETQR-076.

## Deterministic examples

Notation: bytes are hexadecimal. `t0` is a Unix-second timestamp and `now` is the explicit pipeline input. `C1` is `0x1111111111111111111111111111111111111111` and `C2` is `0x2222222222222222222222222222222222222222`. `CHAIN` is the chain ID from the deployment binding and `VC` is the verifying contract from the same binding. The valid proposal envelope of [C-16 Example 2](../C-16-sdk-qr-payloads/spec.md#example-2-valid-proposal-envelope-exact-bytes) is reused as the fixture; its bytes are pinned by C-16 and are not restated as a C-22 rule. The scanner-specific inputs are stated for each example.

### Example 1: camera frame, valid proposal

Inputs: one frame with one symbol encoding the C-16 Example 2 envelope; `now = 1767225600`; expected community `C1`; `CHAIN = 10`; `VC` from the binding.

Expected result: the session returns the typed proposal value of C-16 with the action type and action payload bytes unchanged; exactly one result is delivered; no replay record existed before and one record is created with the fingerprint, `1767225600`, the proposal type, and `C1`.

### Example 2: still image, valid proposal

Inputs: the same envelope bytes as Example 1, as pixels in an accepted still image, selected by the holder; the same pipeline inputs.

Expected result: the result equals Example 1. The source does not appear in the result, the denial, or the record. See WALLETQR-003.

### Example 3: malformed bytes

Inputs: one symbol encoding `0x0100` (two bytes); `now = 1767225600`; a valid expected community.

Expected result: `MalformedEnvelope`, returned unchanged from C-16. No payload, no replay record.

### Example 4: multiple symbols

Inputs: one frame containing two distinct symbols, one of them valid.

Expected result: `MultipleQrCodes`. Neither symbol is selected; no decoder result is used; the session ends. See WALLETQR-013.

### Example 5: expired envelope

Inputs: the Example 1 envelope whose expiry is `1767225600`; `now = 1767225601`.

Expected result: `ExpiredQrPayload`, returned unchanged from C-16. No payload, no replay record.

### Example 6: wrong community

Inputs: the Example 1 envelope for `C1`; expected community `C2`.

Expected result: `InvalidCommunity`, returned unchanged from C-16. No payload.

### Example 7: wrong chain

Inputs: a valid ceremony envelope signed for domain chain `10`; the binding supplies `CHAIN = 11` and the ceremony verifying contract.

Expected result: `InvalidDomain`, returned unchanged from C-10 after a successful C-16 decode. The scanner performs no local domain computation and offers no retry with a different chain. See WALLETQR-073.

### Example 8: invalid signature

Inputs: a valid ceremony envelope whose signature has a high `s` value; the correct binding inputs.

Expected result: `InvalidSignature`, returned unchanged from C-10. No payload, no replay record.

### Example 9: replay

Inputs: Example 1 scanned successfully; then the same envelope scanned again inside the retention window.

Expected result: the first scan delivers the proposal and records it; the second scan returns `ReplayDetected` with no payload and leaves the record unchanged. See WALLETQR-071.

### Example 10: timeout

Inputs: a camera session with an explicit timeout, frames with no symbol until the timeout expires, then one valid frame.

Expected result: the empty frames are ignored and the session continues; at the timeout it ends with `SessionTimedOut` and no payload; the late frame is discarded and produces no result. See WALLETQR-012 and WALLETQR-015.

### Example 11: cancel

Inputs: a started session; the caller cancels before any symbol is detected; a valid symbol is presented afterwards.

Expected result: `ScanCancelled`, no payload; the later symbol is discarded. See WALLETQR-016.

### Example 12: permission denied

Inputs: a camera start while the camera permission is absent.

Expected result: `PermissionDenied`; no frame is read, no image is read, and no pipeline runs. Permission presentation and the request flow are C-29. See WALLETQR-019.

### Example 13: camera unavailable

Inputs: a camera start on a device or emulator with no camera.

Expected result: `CameraUnavailable`; no pipeline runs. A camera that fails after start yields `CameraFailure`. See WALLETQR-019.

### Example 14: oversized image

Inputs: a still image whose pixel count exceeds the bound; the QR symbol is fully visible.

Expected result: `ImageTooLarge` before pixel decoding and detection. The image is not downscaled and no payload is returned. See WALLETQR-007.

### Example 15: metadata ignored

Inputs: two images with identical pixels for the Example 1 envelope; one has a foreign filename, EXIF orientation, a capture timestamp, and a misleading MIME hint.

Expected result: both yield the Example 1 result; the metadata changes nothing, appears nowhere, and is not persisted. See WALLETQR-009.

### Example 16: no symbol

Inputs: a still image with text and no QR symbol, submitted as the single session input.

Expected result: `NoQrCodeFound`; the session ends; no decoder runs; no replay record. A camera frame with no symbol follows the different rule of Example 10 and is ignored. See WALLETQR-035.

### Example 17: unsupported image

Inputs: an animated image or a non-image input.

Expected result: `UnsupportedImage` before detection; no payload. See WALLETQR-008.

### Example 18: missing pipeline input

Inputs: a ceremony scan of an envelope carrying three signatures, with no configured deployment binding, so the chain ID and verifying contract are unavailable.

Expected result: `ValidationUnavailable` after extraction and before the C-10 call; no payload; the scanner does not guess a chain or a verifying contract. See WALLETQR-072.

### Example 19: replay store unavailable

Inputs: the Example 1 envelope with a replay store that fails on read.

Expected result: `ReplayUnavailable`; no payload is delivered even though the envelope is otherwise valid. See WALLETQR-074.

### Example 20: proposal tag mismatch

Inputs: a proposal envelope whose transport tag is `0x01` and whose C-15 bytes decode to the remove-member action.

Expected result: the scanner returns the typed proposal payload of C-16 without a consistency check. C-26 or C-31 decodes the C-15 action and denies the mismatch with its own code. See WALLETQR-028.

### Example 21: ceremony with a supplied expected community

Inputs: a valid ceremony envelope; the pipeline inputs include an expected community value.

Expected result: `InvalidExpectedCommunity`, returned unchanged from C-16. The scanner does not drop the value to force a success and does not treat it as absent. The same ceremony with the expected community absent decodes and, because it carries three signatures, proceeds to the C-10 preflight. See WALLETQR-026 and WALLETQR-072.

### Example 22: partial ceremony, zero signatures

Inputs: a ceremony envelope with signature count `0`; `now = 1767225600`; a valid timeout; no expected community; no deployment binding and no C-10 surface.

Expected result: the partial ceremony value with `unverified_partial`; no C-10 invocation; no replay access; the session ends at that result. See WALLETQR-069, WALLETQR-072, and WALLETQR-075.

### Example 23: partial ceremony, one and two signatures, successive sessions

Inputs: the fixture ceremony envelope with count `1` scanned in one session; later, in a new session, the same envelope with count `2`.

Expected result: each session yields a partial ceremony value with `unverified_partial`; no replay record is written; the second session is not denied by the replay store. See WALLETQR-071.

### Example 24: partial ceremony with a failing replay store

Inputs: a ceremony envelope with count `2`; a replay store that fails on any access.

Expected result: the partial ceremony value with `unverified_partial`; no `ReplayUnavailable`; the store is never accessed. See WALLETQR-071 and WALLETQR-074.

### Example 25: three-signature ceremony with a failing replay store

Inputs: a valid three-signature ceremony envelope; a replay store that fails on read.

Expected result: `ReplayUnavailable`; no value; the scanner fails closed. See WALLETQR-074.

### Example 26: expired three-signature ceremony

Inputs: a three-signature ceremony envelope whose `deadline` is below `now`; the correct binding inputs.

Expected result: `ExpiredPayload`, returned unchanged from C-10; no ceremony value; the envelope is never reclassified as partial. See WALLETQR-073.

### Example 27: caller requests to skip the preflight

Inputs: a ceremony envelope with count `2`; the caller requests to skip or to force the preflight.

Expected result: `ValidationUnavailable`; no value; the same holds for counts `0`, `1`, and `3`. See WALLETQR-076.

### Example 28: the same partial symbol twice in one session

Inputs: one camera session presenting the count-2 symbol twice.

Expected result: one evaluation and one partial ceremony value; the repeated detection produces nothing and writes no record, under WALLETQR-014. See WALLETQR-014 and WALLETQR-071.

## Open decisions

No blocking open decision remains for C-22. The two input sources, the session rules, the pipeline boundary, the replay record, the error surface, and the no-symbol behavior are fixed by Q-184 through Q-190 and the amendments recorded with them. The partial ceremony delivery is fixed by Q-197 and WALLETQR-069 through WALLETQR-076; it adds no open decision.

Implementation choices that do not change behavior remain with the workspace instructions and [`architecture/decisions.md`](../../architecture/decisions.md): the QR scanner library, the camera API, the image decoder, the module format, the storage medium and serialization of the replay record, the fingerprint algorithm, the concrete accepted still-image formats, the concrete image bounds, the timeout and retention values, the capacity value, and the package manager. Those choices must not change the extraction, the typed results, the failure codes, the precedence, or the replay semantics.

The dashboard-to-wallet connection remains open between WalletConnect and a QR handoff. C-22 defines the wallet QR side when that channel is used and does not select it.

## Test map

All tests are planned; no `wallet/qr/` module exists yet. The Test column in the requirements tables is the authoritative mapping from each requirement to at least one test. The suites below summarize the coverage.

| Suite | Planned tests | Requirements |
|---|---|---|
| Input sources and trust | `test_walletqr_001_camera_source`, `test_walletqr_002_static_image_source`, `test_walletqr_003_source_parity`, `test_walletqr_004_untrusted_input`, `test_walletqr_005_single_envelope`, `test_walletqr_006_image_bytes`, `test_walletqr_007_image_dimensions`, `test_walletqr_008_image_formats`, `test_walletqr_009_metadata_ignored`, `test_walletqr_010_no_remote_ocr_clipboard` | WALLETQR-001–WALLETQR-010 |
| Scan session | `test_walletqr_011_session_lifecycle`, `test_walletqr_012_empty_frame`, `test_walletqr_013_multiple_codes`, `test_walletqr_014_debounce`, `test_walletqr_015_timeout`, `test_walletqr_016_cancel`, `test_walletqr_017_stop_conditions`, `test_walletqr_018_no_retry_bypass`, `test_walletqr_019_device_conditions`, `test_walletqr_020_session_isolation` | WALLETQR-011–WALLETQR-020 |
| Validation pipeline | `test_walletqr_021_exact_extraction`, `test_walletqr_022_no_envelope_rules`, `test_walletqr_023_explicit_inputs`, `test_walletqr_024_input_provenance`, `test_walletqr_025_validation_unavailable`, `test_walletqr_026_codec_invocation`, `test_walletqr_027_c10_preflight`, `test_walletqr_028_proposal_no_semantics`, `test_walletqr_029_result_contract`, `test_walletqr_030_error_precedence`, `test_walletqr_031_determinism`, `test_walletqr_032_no_reimplementation` | WALLETQR-021–WALLETQR-032 |
| Ceremony outcome classification | `test_walletqr_069_partial_ceremony_delivery`, `test_walletqr_070_verification_state`, `test_walletqr_072_required_inputs`, `test_walletqr_073_final_ceremony_preflight`, `test_walletqr_076_preflight_override_denied` | WALLETQR-069–WALLETQR-070, WALLETQR-072–WALLETQR-073, WALLETQR-076 |
| Malformed input | `test_walletqr_033_malformed_bytes`, `test_walletqr_034_unknown_or_legacy`, `test_walletqr_035_no_symbol`, `test_walletqr_036_no_partial_payload`, `test_walletqr_037_no_result_reuse` | WALLETQR-033–WALLETQR-037 |
| Scanner replay record | `test_walletqr_038_replay_key`, `test_walletqr_039_replay_scope`, `test_walletqr_040_replay_retention`, `test_walletqr_041_replay_detection`, `test_walletqr_042_record_content`, `test_walletqr_043_replay_reset`, `test_walletqr_044_not_protocol_replay`, `test_walletqr_045_replay_unavailable`, `test_walletqr_046_replay_capacity`, `test_walletqr_071_outcome_replay`, `test_walletqr_074_replay_limits` | WALLETQR-038–WALLETQR-046, WALLETQR-071, WALLETQR-074 |
| Security and privacy | `test_walletqr_047_no_keys`, `test_walletqr_048_no_chain_write`, `test_walletqr_049_no_network`, `test_walletqr_050_no_logging`, `test_walletqr_051_no_payload_persistence`, `test_walletqr_052_no_capture` | WALLETQR-047–WALLETQR-052 |
| Boundaries | `test_walletqr_053_c16_boundary`, `test_walletqr_054_c10_boundary`, `test_walletqr_055_config_and_action_boundary`, `test_walletqr_056_c13_boundary`, `test_walletqr_057_c21_boundary`, `test_walletqr_058_flow_boundary`, `test_walletqr_059_c29_boundary`, `test_walletqr_060_ci_and_e2e_boundary`, `test_walletqr_061_no_new_payloads`, `test_walletqr_062_no_encoding`, `test_walletqr_075_c21_binding_scope` | WALLETQR-053–WALLETQR-062, WALLETQR-075 |
| Versioning and test obligations | `test_walletqr_063_golden_corpus`, `test_walletqr_064_fuzz_malformed`, `test_walletqr_065_replay_suite`, `test_walletqr_066_absent_surfaces`, `test_walletqr_067_version_alignment`, `test_walletqr_068_test_inventory` | WALLETQR-063–WALLETQR-068 |

No test is claimed as passing. The module and the test workspace do not exist yet; every row is a planned test. The golden corpus is shared with C-16, and the fuzz, malformed-input, replay, and absence suites run in CI under C-34.

## References

- [Spec conventions](../README.md)
- [Docs constitution](../../constitution.md)
- [Capability map](../capability-map.md) (C-22)
- [Glossary](../../glossary.md)
- [Clarification log](../../clarification-log.md) (Q-184–Q-190, Q-197)
- [`wallet/qr/constitution.md`](../../../wallet/qr/constitution.md)
- [`wallet/AGENTS.md`](../../../wallet/AGENTS.md)
- [QR payloads](../C-16-sdk-qr-payloads/spec.md) (C-16, accepted)
- [Signed payloads](../C-10-shared-signed-payloads/spec.md) (C-10, accepted)
- [Factory community creation](../C-11-factory-community-creation/spec.md) (C-11, accepted)
- [Proposal builders, validators, and canonical action payloads](../C-15-sdk-proposals-builders/spec.md) (C-15, accepted)
- [SDK core bindings](../C-13-sdk-core-bindings/spec.md) (C-13, accepted)
- [Wallet core keys and signing](../C-21-wallet-core-keys-and-signing/spec.md) (C-21, accepted)
- [Client architecture](../../architecture/clients.md) (§8.1)
- [Key flows](../../architecture/flows.md)
- [Security and trust boundaries](../../architecture/security.md)
- [Architecture decisions](../../architecture/decisions.md)
- [Root `AGENTS.md`](../../../AGENTS.md)
