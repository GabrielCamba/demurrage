# Wallet QR Constitution

These principles are non-negotiable for everything under `wallet/qr/`.

1. **Scanned data is untrusted.** Every QR payload is treated as hostile until its schema, version, and checksum are validated.
2. **Minimal stack.** Kotlin Multiplatform + Kotest; no additional dependency without an approved ADR. The QR scanner library, the camera API, and the image decoder remain open decisions until an ADR resolves them.
3. **Pure protocol layer.** The module encodes and decodes payloads through the C-16 codec only; it performs no chain writes, key access, or UI decisions.
4. **Strict validation.** Every payload is validated before use: version, structure, size, checksum, expiry, and community by the C-16 codec; domain, signature, nonce, and deadline by the C-10 verification surface; scanner replay by C-22. The module applies those rules by delegation and does not restate them. Unknown fields and trailing bytes are denied.
5. **Canonical encoding.** The same payload produces identical QR bytes through the C-16 codec, and signatures verify over the C-10 canonical signed bytes, not over the QR envelope, using the shared vectors.
6. **No secrets.** QR payloads contain public data only; mnemonics, private keys, and signed transactions are denied.
7. **Bounded size.** Every payload type has a maximum size that fits the supported QR version; oversized payloads are denied.
8. **Replay-safe.** A signed ceremony payload carries a C-10 nonce and deadline, and every QR envelope carries a bounded expiry; expired payloads and reused nonces are denied. The scanner replay record is an additional wallet denial and does not replace C-10.
9. **Every path is tested.** Golden vectors, round-trip, fuzz, malformed-input, and static camera-image tests run in CI and cross-check against `sdk-qr`.
10. **Versioned package.** Semantic versioning is mandatory; a breaking payload change requires a major version and a spec update.
