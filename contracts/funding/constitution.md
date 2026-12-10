# Funding Constitution

These principles are non-negotiable for everything under `contracts/funding/`.

1. **Membership-gated sponsorship.** Only active members of the community can have gas sponsored; non-members pay their own gas.
2. **Minimal stack.** Solidity + Foundry + pinned OpenZeppelin; every external function cites its requirement ID in NatSpec.
3. **Per-community budgets.** Each community has separate accounting; one community cannot spend another community’s budget.
4. **Allowed relayers only.** Only relayers allowed by the community’s governance can consume budget; all other callers are denied.
5. **Bounded sponsorship.** Per-transaction cap, per-member rate limit, and per-community budget are enforced; overages and empty budgets deny sponsorship. A denied sponsorship does not block the member from submitting a self-paid transaction.
6. **Native gas only.** The pool holds the chain’s native coin for gas; it does not custody the community token or rust.
7. **Every movement is accounted.** Deposits and sponsorships emit events; accounted balance equals deposits minus sponsored fees; unsolicited transfers are reconciled. Any address may deposit native gas into a community budget; the pool never holds the community token.
8. **No protocol logic.** Funding does not mint, burn, vote, or manage membership; it only accounts for gas budgets and authorizes relayers.
9. **Every path is tested.** Unit, fuzz, access-control, and invariant tests cover non-member denial, cross-community spend denial, over-budget denial, relayer replay, and accounting conservation.
10. **On-chain, append-only truth.** Budgets and sponsorship history are authoritative on-chain; storage layout is documented and append-only; no upgrade admin; indexers are caches.
11. **Community-configured limits.** The ceremony config sets the per-transaction cap, per-member rate limit, rate-limit period, and initial relayer allowlist; governance may change them later. There are no universal defaults. Amounts must be positive and the period greater than zero. An empty allowlist is allowed and denies sponsorship until governance adds a relayer.
