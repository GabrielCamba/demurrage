# Architecture decisions

[Previous: Reliability and observability](./operations.md) · [Architecture index](./README.md)

This page records architecture-relevant decision status. The canonical open-decision list lives in the root `AGENTS.md` and each workspace `AGENTS.md`; accepted ADRs live under [`docs/adr/`](../adr/README.md).

## 13.1 Locked decisions

| Decision | Architectural consequence | Source |
|---|---|---|
| EVM-compatible stack | Solidity and Foundry; TypeScript SDK/services; Kotlin wallet | Root `AGENTS.md` |
| Per-community treasury | Each community has its own treasury; the treasury is rust-exempt | Root `AGENTS.md` |
| Gas split | Members are sponsored; outsiders pay their own gas | Root `AGENTS.md` |
| One member, one vote | Voting power comes from membership, not token balance | Root `AGENTS.md` |
| One rust sink | Rust accrues only to the community treasury; treasury outflows are separate proposal-bound spending | Root `AGENTS.md` |
| No cross-community exchange | Wallet may hold many communities; the protocol does not swap, bridge, or convert. External AMMs are outside the protocol | Root `AGENTS.md` |
| Immutable deployment | No upgrade admin; new versions require a migration spec and ADR | Root `AGENTS.md` |

## 13.2 Resolved for v1

These decisions are resolved for v1 but are not locked; the relevant spec states them normatively. See the [clarification log](../clarification-log.md) for the question trail.

| Area | Decision | Affects |
|---|---|---|
| Rust accrual | Continuous accrual with continuous compounding at an annual nominal rate; default 10%, editable in the ceremony; non-negative with 0% allowed; governance may change it; one year is 365 days = 31,536,000 seconds | Token, `RustMath`, SDK tokenomics |
| Rust rate change | New rate applies immediately at execution; the old rate governs up to the execution timestamp and the new rate after; no retroactive effect | Token, `RustMath`, SDK tokenomics |
| Rust rounding | Full-precision accrual; the exact balance decays by the full accrued rust; whole base units go to the treasury; the fractional part goes to a protocol-level uncollected-rust escrow; the visible balance is the exact balance rounded down | Token, `RustMath`, SDK tokenomics |
| Rust remainder transfer | The rust remainder follows the balance; on a partial transfer it is split proportionally to the transferred amount; the rounding residue stays with the sender; the sum of sender and recipient rust remainders is conserved | Token, `RustMath`, SDK tokenomics |
| Uncollected rust | The fractional part of accrued rust is held in a protocol-level escrow and transferred to the treasury when it reaches whole base units; it is a pending transfer, not a rust sink | Token, treasury, `RustMath`, SDK tokenomics |
| Rust settlement trigger | Anyone may settle any account at any time; settlement is idempotent and realizes only the rust owed | Token, treasury, `RustMath`, SDK tokenomics, indexer |
| Rust settlement on credit | Every credit settles the recipient first; the sender is also settled; rust-exempt accounts are not settled | Token, treasury, membership, `RustMath`, SDK tokenomics |
| Rust precision | Annual rate in units of `1e-18`; exact balances and uncollected rust in units of `1e-18` of a base unit; final results round down | Token, `RustMath`, SDK tokenomics, governance, factory |
| Rust events | `RustSettled` and `RustEscrowPaid` plus a standard `Transfer` from the account to the treasury for a whole-base-unit rust credit; an escrow payout is not an account credit and emits `RustEscrowPaid` only | Token, indexer, API, wallet, dashboard |
| Token decimals | Fixed 18 decimals; the base unit is the smallest unit for transfers, mint, burn, and visible balances; exact rust accounting uses `1e-18` of a base unit | Token, SDK tokenomics, wallet, dashboard |
| Allowance decay | An allowance is a base-unit amount with a checkpoint; it decays with the same rate history as an exact balance, the allowance query returns the decayed value rounded down, and a value-moving delegated spend reduces and re-bases the remainder at the spend timestamp; self and zero delegated transfers do not consume or re-base it; there is no infinite allowance and no narrower numeric domain for allowances; stored changes emit `Approval`, continuous decay does not | Token, `RustMath`, SDK tokenomics, indexer, API, wallet, dashboard |
| Burn rounding | Socialized shortfalls use largest-remainder allocation when balances cover them: integer shares plus remaining units to the largest fractional remainders, ties by ascending address | Membership, token |
| Burn cap | If the shortfall exceeds all positive balances, every positive balance is burned and the unburned remainder is forgiven; the removal or value reduction still executes | Membership, token, treasury |
| Peg/oracle | No on-chain peg or oracle; no price target, price feed, or mint/redeem at a fixed price; reference prices are social conventions outside the protocol | Token, SDK tokenomics, dashboard |
| Migration | No built-in migration in v1; a new version is a separate deployment; moving state requires a future migration spec and ADR | Contracts, infra, wallet, SDK |
| Approval and quorum | Default 50% of active members at the snapshot, configurable higher or lower; abstain is recorded but neutral; no separate quorum | Governance, SDK proposals |
| Removal and value reduction | Burn the approved value or reduction from the member first; socialize any shortfall proportionally across all positive spendable balances, including the treasury; if balances are insufficient, burn all available and forgive the remainder; use the value in force at execution | Membership, token, treasury |
| Treasury spends | Any non-zero recipient, including non-members | Treasury, governance |
| Funding | Any address may deposit native gas; a denied sponsorship falls back to a self-paid transaction; the per-transaction cap, per-member limit, limit period, and optional initial relayer allowlist are set in the ceremony and changeable by governance, with no universal defaults | Funding, relayer, wallet, factory |
| Genesis gas | Protocol-level permissionless native-gas pool; the factory requests and the genesis gas treasury transfers `min(owner-set amount, pool balance)` to a new community's funding pool; a single owner sets the amount within an immutable range and cannot withdraw or redirect; concrete minimum, initial, and maximum values are deployment inputs, not protocol constants | Factory, funding, deployment |
| Genesis gas ownership | Two-step transfer; the new owner must accept; renouncement fixes the amount at its current value | Factory, funding, deployment |
| Relayer mechanism | EIP-712 meta-transaction with a per-community trusted-forwarder intent consumer; ERC-4337 is not selected for v1 (ADR-0003 and C-20 accepted) | Relayer, funding, token, governance, factory, SDK, wallet |
| Initial members | The three ceremony signers are the only initial members; each has an alias and approved value in the config | Factory, membership, wallet, SDK QR |
| Governance defaults | Voting duration 7 days; each active member may create 2 proposals per rolling 7-day window; 24-hour cooldown after creating a proposal | Governance, SDK proposals |
| Governance parameter bounds | Approval 1%–100%; duration 1 hour–30 days; proposal limit 1–20 per member per rolling window; window 1 hour–30 days; cooldown 0–7 days; rust rate ≥ 0% with no maximum | Governance, SDK proposals, token |
| API style | REST/JSON over HTTP, read-only resources under `/v1`, cursor pagination, a typed error envelope, and an OpenAPI contract; GraphQL is denied for v1 (C-19 accepted) | API, dashboard |

The protocol-owner role is bounded to the genesis gas amount and does not administer deployed communities. It introduces a protocol-level privileged role; ADR-0001 records the accepted decision.

## 13.3 Open decisions

The canonical open-decision list lives in the root `AGENTS.md` and each workspace `AGENTS.md`. The table below highlights architecture-relevant items.

| Area | Open decision | Affects |
|---|---|---|
| Factory | Exact wiring matrix and funding registration flow | Factory, deployment |
| Indexer | Ponder versus a custom viem indexer | Indexer scaffold |
| Chain | Target EVM L2 and RPC provider | Infra, deployment |
| Wallet connection | WalletConnect versus custom QR handoff | Wallet, dashboard |
| Wallet security | Platform secure-storage abstraction for future iOS support | Wallet core |
| QR scanner | ML Kit versus ZXing | Wallet QR scaffold |
| Hosting | Production hosting and orchestration target | Infra |
| Secrets | Secret manager and production key custody | Infra, relayer |
| API operations | Authentication and rate-limit provider | API |
| Database | Migration tool | Indexer, API |
| Local chain | Anvil versus another EVM devnet | Infra |
| Artifacts | Deployment artifact schema and versioning | Infra, SDK |

## 13.4 Change process

- An architecture change that alters a binding rule requires a spec update, an ADR, and explicit approval.
- ADRs are append-only; an accepted ADR is never edited. A change requires a new superseding ADR.
- This page links to decisions; it does not replace the ADR or the spec.
- Locked decisions require explicit user approval to change.
- A decision that is still open remains a non-goal for implementation until a spec resolves it.

## References

- [Root `AGENTS.md`](../../AGENTS.md)
- [Clarification log](../clarification-log.md)
- [ADR convention](../adr/README.md)
- [Spec convention](../specs/README.md)
- [Security and trust boundaries](./security.md)
