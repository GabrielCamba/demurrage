# Treasury Constitution

These principles are non-negotiable for everything under `contracts/treasury/`.

1. **Governance-only spending.** Only the governance contract can move funds; there is no owner, admin, or emergency withdrawal path.
2. **Minimal stack.** Solidity + Foundry + pinned OpenZeppelin; every external function cites its requirement ID in NatSpec.
3. **Proposal-bound spends.** Every outflow references a passed proposal ID; the treasury records it and rejects zero-address, zero-amount, or duplicate proposal IDs.
4. **One asset in v1.** The treasury holds only the community token in v1; supporting native coin or other ERC-20s requires a spec change and ADR.
5. **No protocol logic.** Treasury does not calculate rust, mint, burn, vote, or manage membership; it only holds and transfers the community token.
6. **Rust-exempt registration.** The treasury address is registered as rust-exempt in the token; integration tests assert its balance is unchanged by demurrage.
7. **Every movement is accounted.** Every treasury-initiated inflow or outflow emits an event; a permissionless `sync` reconciles unsolicited token transfers and socialized burns that include the treasury, so `accountedBalance` tracks the actual token balance.
8. **Safe transfers.** Spending follows checks-effects-interactions and uses a reentrancy guard; a failed transfer reverts the whole spend.
9. **Every path is tested.** Unit, fuzz, access-control, and invariant tests cover unauthorized spends, duplicate proposal IDs, zero values, and balance conservation.
10. **On-chain, append-only truth.** Treasury balance and spend history are authoritative on-chain; storage layout is documented and append-only; no upgrade admin; indexers are caches.
