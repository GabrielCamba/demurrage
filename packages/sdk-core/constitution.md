# SDK Core Constitution

These principles are non-negotiable for everything under `packages/sdk-core/`.

1. **Generated bindings only.** Contract ABIs and types are generated from `contracts/shared`; hand-written contract bindings are denied.
2. **Minimal stack.** TypeScript + viem + abitype + Vitest; no additional runtime dependency without an approved ADR.
3. **Platform-neutral core.** No React, DOM, Android, Kotlin, database, or network side effects; core is pure TypeScript.
4. **Spec traceability.** Every exported function and type cites its requirement ID in TSDoc.
5. **Addresses come from artifacts.** Deployment addresses are read from generated artifacts; hardcoded addresses are allowed only in local test fixtures.
6. **BigInt for value.** All token amounts, member values, rust math, and timestamps use `bigint`; `number` is denied for value-bearing fields.
7. **Typed errors.** Contract reverts are decoded into typed results; string matching on error messages is denied.
8. **Stateless package.** SDK core owns no database, cache, or file persistence; callers own all state.
9. **Every export is tested.** Each exported function has unit tests; ABI golden tests compare generated bindings against contract artifacts; unit tests make no live network calls.
10. **Versioned contract.** Semantic versioning is mandatory; a breaking ABI or type change requires a major version and a spec update.
