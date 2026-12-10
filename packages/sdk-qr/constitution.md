# SDK QR Constitution

These principles are non-negotiable for everything under `packages/sdk-qr/`.

1. **Versioned payloads.** Every QR payload carries a version; unknown versions are denied by parsers.
2. **Minimal stack.** TypeScript + one QR encoding dependency + Vitest; no additional dependency without an approved ADR.
3. **Pure codec.** Encode and decode only; no network, chain client, storage, UI, or clock access.
4. **Canonical encoding.** Field order and byte encoding are deterministic; the same input produces byte-identical payloads and signatures verify over those bytes.
5. **Bounded size.** Every payload type has a maximum size that fits the supported QR version; oversized payloads are denied.
6. **Spec traceability.** Every payload type and field cites its requirement ID in TSDoc.
7. **Strict parsing.** Unknown fields, trailing bytes, wrong community ID, and expired deadlines are denied; permissive parsing is denied.
8. **No secrets.** Payloads contain public data only; private keys, mnemonics, and signed transactions are denied.
9. **Golden vectors.** Every payload type has golden test vectors; round-trip, fuzz, and malformed-input tests run in CI, shared with the wallet.
10. **Versioned package.** Semantic versioning is mandatory; a breaking payload change requires a major version and a spec update.
