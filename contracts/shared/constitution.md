# Shared Contracts Constitution

These principles are non-negotiable for everything under `contracts/shared/`.

1. **Minimal stack.** Solidity + Foundry + pinned OpenZeppelin only; any new dependency requires an approved ADR.
2. **Stateless library.** No mutable storage, ownership, upgrade logic, or deployment code.
3. **Interfaces before implementations.** Every cross-contract call uses a `shared` interface; implementations import it, never the reverse.
4. **No policy.** Shared code provides types, errors, events, EIP-712 helpers, and pure math only; it never decides who may mint, spend, vote, or receive rust.
5. **Spec traceability.** Every external interface function and math function cites its requirement ID in NatSpec.
6. **One definition.** Each type, error, event, and constant is declared once in `shared`; other modules import it and never redeclare it.
7. **Every function is tested.** Every public function has a unit test; every `RustMath` function also has fuzz/invariant tests for overflow, rounding, and monotonicity.
8. **ABI stability.** A breaking change to a shared interface requires a major version bump and a spec update in the same PR.
9. **No hidden state.** Shared helpers are `pure` or `view`; no `delegatecall`, `selfdestruct`, or assembly without an approved ADR.
10. **ABIs are generated.** SDK bindings are generated from `shared` interfaces; hand-written contract bindings fail CI.
