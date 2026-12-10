# Membership Constitution

These principles are non-negotiable for everything under `contracts/membership/`.

1. **Governance-only mutations after creation.** Only the governance contract can add, remove, or change a member after community creation; there is no owner or admin bypass. The factory writes exactly the three initial members during the atomic creation defined by the factory spec; that initialization is not a post-creation mutation.
2. **Minimal stack.** Solidity + Foundry + pinned OpenZeppelin; every external function cites its requirement ID in NatSpec.
3. **Address is identity.** One address can hold at most one membership per community; aliases are optional, unique labels, never the key.
4. **Approved value is explicit.** Every active member has an explicit approved value; the sum of active values is the community’s target circulating supply.
5. **Membership is the supply source.** Membership is the source of truth for approved values; the token mints or burns only to match governance-approved changes, including removal and value-reduction burns.
6. **Snapshots protect votes.** Governance reads a membership snapshot fixed at proposal creation; later joins, removals, or value changes do not alter an active proposal. The approved value used by a removal or value reduction is the value in force at execution.
7. **Removal is status plus an authorized burn.** Removed members are marked inactive, cannot vote, and remain queryable for history. Removal burns the member's approved value through the token interface; the token spec defines the proportional shortfall rule. A balance above the approved value remains with the removed member as an outsider.
8. **No token or treasury logic.** Membership does not hold balances, move rust, or spend funds; it calls the token interface only for authorized mint/burn.
9. **Every mutation is tested.** Each state-changing function has unit, fuzz, and access-control tests; invariants assert unique addresses, unique aliases, correct active-value totals, and correct removal and value-reduction burn requests.
10. **On-chain, append-only truth.** Membership state and events are authoritative; storage layout is documented and append-only; no upgrade admin; indexers are caches.
11. **Insufficient balances cap the burn, not the decision.** If a removal or value-reduction shortfall exceeds all positive spendable balances, the token burns every available balance and forgives the remainder; membership still applies the status or value change.
