# Factory Constitution

These principles are non-negotiable for everything under `contracts/factory/`.

1. **Three-party ceremony.** Deployment requires three distinct addresses with valid EIP-712 signatures over the same config hash, nonce, and deadline; the creator is a UX role only.
2. **Minimal stack.** Solidity + Foundry + pinned OpenZeppelin; every external function cites its requirement ID in NatSpec.
3. **Replay-safe.** The ceremony payload includes chain ID, factory address, nonce, and deadline; used nonces are permanently denied.
4. **Atomic deployment.** The factory deploys and wires the token, membership, treasury, governance, and funding registration in one transaction; any failure reverts the whole deployment.
5. **One community per config.** The community address is derived from the config hash and salt; the same ceremony cannot create two communities.
6. **No admin after deployment.** The factory has no owner or upgrade admin and cannot mint, spend, vote, or change a deployed community.
7. **Immutable initial config.** The deployment config fixes the name, symbol, rust parameters, the three signers' aliases and approved values, governance parameters, funding sponsorship limits, and the initial relayer allowlist. Name and symbol never change; other parameters change only through the community’s governance where allowed. The three signers are the only initial members.
8. **Append-only registry.** The factory emits `CommunityCreated` and stores an append-only community list; no entry can be deleted or modified.
9. **Every path is tested.** Unit, fuzz, and invariant tests cover duplicate signatures, replay, expired deadlines, wrong chain ID, atomic rollback, deterministic addresses, and unauthorized calls.
10. **On-chain, append-only truth.** Deployment records and events are authoritative on-chain; storage layout is documented and append-only; no upgrade admin; indexers are caches.
11. **Genesis allocation is bounded and optional.** The factory requests `min(owner-set amount, pool balance)` from the protocol-level genesis gas treasury for the new community's funding pool; a zero pool balance skips the transfer and deployment continues. The factory keeps no ongoing control, and the concrete minimum, initial, and maximum values are deployment inputs, not protocol constants.
