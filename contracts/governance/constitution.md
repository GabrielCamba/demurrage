# Governance Constitution

These principles are non-negotiable for everything under `contracts/governance/`.

1. **One member, one vote.** Voting power comes from active membership, not token balance; holding more tokens never increases votes.
2. **Minimal stack.** Solidity + Foundry + pinned OpenZeppelin; every external function cites its requirement ID in NatSpec.
3. **Snapshot voting.** Each proposal fixes the member set and approval threshold at creation; later joins, removals, or value changes do not affect it.
4. **Allowed proposal types only.** Only add member, change member value, remove member, spend treasury, and change configuration can execute; all other types are denied; no arbitrary calldata.
5. **Approval is of all active members.** A proposal passes only when yes votes reach the configured percentage of active members at snapshot, not merely a majority of voters; the default is 50%. Abstain is recorded but does not count toward the threshold, and v1 has no separate quorum.
6. **Bounded proposals.** The default voting duration is 7 days; each active member may create at most 2 proposals in any rolling 7-day window and must wait 24 hours after creating a proposal before creating another; these bounds are enforced on-chain and no proposal can bypass them.
7. **Permissionless, idempotent execution.** Once passed, anyone can execute; each proposal executes at most once; execution calls only allowed module interfaces; all other targets are denied.
8. **No hidden admin.** Governance has no owner or emergency executor; only passed proposals can mutate membership, treasury, or token parameters.
9. **Every path is tested.** Unit, fuzz, and invariant tests cover snapshot correctness, threshold math, abstain neutrality, no-quorum behavior, rate limits, double execution, early execution, and unauthorized calls.
10. **On-chain, append-only truth.** Proposals, votes, and executions are authoritative on-chain; storage layout is documented and append-only; no upgrade admin; indexers are caches.
11. **Bounded configuration.** Approval threshold is 1%–100%; voting duration is 1 hour–30 days; each active member may create 1–20 proposals per rolling window; the window is 1 hour–30 days; cooldown is 0–7 days; the rust rate is non-negative with no maximum. Defaults are 50%, 7 days, 2, 7 days, 24 hours, and 10% respectively. Values outside a range are denied.
