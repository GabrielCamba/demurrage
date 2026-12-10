# SDK Proposals Constitution

These principles are non-negotiable for everything under `packages/sdk-proposals/`.

1. **Typed builders only.** Each allowed proposal type has its own builder; arbitrary calldata construction is denied.
2. **Minimal stack.** TypeScript + viem + abitype + Vitest; no additional dependency without an approved ADR.
3. **Pure package.** No network, storage, UI, chain client, or clock access; it only builds and validates proposal data.
4. **Spec traceability.** Every builder and validator cites its requirement ID in TSDoc.
5. **Canonical encoding.** Proposal payloads are ABI-encoded deterministically; the same inputs produce identical calldata.
6. **Strict validation.** Wrong proposal type, malformed payload shape, zero address, zero amount, unknown configuration parameter, out-of-range configuration value, and invalid configuration form are denied before encoding. Alias presence or content, target active status, and a proposal deadline are not validated by this package; C-09 owns the static payload rules, and C-04 owns alias and active status at execution.
7. **Snapshot-aware.** Validators require the member snapshot and threshold used by governance; live-membership assumptions are denied.
8. **BigInt values.** Amounts, thresholds, durations, and timestamps use `bigint`; `number` and floating point are denied.
9. **Golden tests.** Every proposal type has golden calldata vectors; unit, fuzz, malformed-input tests run in CI and cross-check against Solidity.
10. **Versioned package.** Semantic versioning is mandatory; a breaking proposal type or payload change requires a major version and a spec update.
