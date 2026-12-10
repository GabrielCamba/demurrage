# SDK Tokenomics Constitution

These principles are non-negotiable for everything under `packages/sdk-tokenomics/`.

1. **Mirror Solidity exactly.** Every formula, rounding rule, and boundary matches `RustMath`; any divergence is a release blocker.
2. **Minimal stack.** TypeScript + `bigint` + Vitest; no decimal or math library without an approved ADR.
3. **Pure functions only.** No network, storage, UI, chain client, or clock access; inputs and outputs are explicit.
4. **BigInt everywhere.** Token amounts, rates, periods, and timestamps use `bigint`; `number` and floating point are denied for value-bearing math.
5. **Spec traceability.** Every exported function cites its requirement ID in TSDoc.
6. **Explicit rounding.** Rounding direction is named and tested; implicit truncation or floating-point coercion is denied.
7. **Time is a parameter.** Functions accept timestamps and periods as arguments; `Date.now()` and ambient time are denied inside the package.
8. **No hidden defaults.** Rust rates, periods, supply, and treasury exemptions are parameters; community-specific values are never hardcoded.
9. **Differential and property tests.** Shared vectors run against Solidity and TypeScript; fuzz and property tests cover conservation, monotonicity, and boundary periods.
10. **Versioned formulas.** Semantic versioning is mandatory; any formula or rounding change requires a major version, a spec update, and an ADR.
