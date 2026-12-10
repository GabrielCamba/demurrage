# On-chain architecture

[Previous: Containers](./containers.md) · [Architecture index](./README.md) · [Next: Off-chain architecture](./offchain.md)

This page maps the Solidity modules, their dependency direction, the per-community topology, authority boundaries, and the accounting model. Binding rules remain in the contract constitutions and the normative specs.

## 6.1 Module map

| Module | Responsibility | State |
|---|---|---|
| `shared` | Interfaces, types, errors, events, EIP-712 helpers, `RustMath` | None |
| `token` | ERC-20 balances, supply, demurrage settlement | Balances, supply, rust accounting |
| `membership` | Members, aliases, approved member values, active status | Membership state |
| `treasury` | Holds the community token; proposal-bound spends | Token balance, spend history |
| `governance` | Proposals, votes, snapshots, thresholds, execution | Proposals, votes, config |
| `factory` | Three-party ceremony; deploy and wire; per-community intent consumer; registry | Community registry; intent-consumer mapping |
| `funding` | Per-community native-gas budgets; relayer allowlist | Budgets, sponsorship history |

The genesis gas treasury is a protocol-level contract outside the per-community module set; its contract placement is open, and C-12 defines its deployment and allocation wiring.

## 6.2 Dependency direction

Arrows point from a dependency to the module that uses it. Solid arrows are concrete imports; dashed arrows are calls through `shared` interfaces.

```mermaid
flowchart TB
    Shared[shared]
    Token[token]
    Membership[membership]
    Treasury[treasury]
    Governance[governance]
    Funding[funding]
    Factory[factory]

    Shared --> Token
    Shared --> Membership
    Shared --> Treasury
    Shared --> Governance
    Shared --> Funding
    Shared --> Factory
    Factory --> Token
    Factory --> Membership
    Factory --> Treasury
    Factory --> Governance
    Factory --> Funding
    Governance -.->|shared interfaces| Membership
    Governance -.->|shared interfaces| Treasury
    Membership -.->|shared interface| Token
    Treasury -.->|shared interface| Token
```

## 6.3 Per-community topology

The factory spec defines the required authorization outcomes; function-level wiring and role assignments are implementation choices. The diagram shows the target shape.

```mermaid
flowchart LR
    Factory[Factory]
    subgraph Community[One community]
        Token[Token]
        Membership[Membership]
        Treasury[Treasury]
        Governance[Governance]
    end
    Funding[Funding budget]
    Genesis[Genesis gas treasury]

    Factory -->|deploy and wire| Token
    Factory -->|deploy and wire| Membership
    Factory -->|deploy and wire| Treasury
    Factory -->|deploy and wire| Governance
    Factory -->|register| Funding
    Factory -->|draw allocation| Genesis
    Genesis -->|transfer allocation| Funding
    Governance -->|membership mutations| Membership
    Governance -->|treasury spends| Treasury
    Membership -->|authorized mint or burn| Token
    Treasury -->|holds| Token
```

### Genesis gas treasury

A protocol-level genesis gas treasury sits outside the per-community contracts. It holds native gas only, accepts deposits from any address, and transfers `min(owner-set amount, balance)` to a new community's funding pool when the factory creates the community. A single protocol owner sets the amount within an immutable range, cannot withdraw or redirect, and may transfer ownership in two steps or renounce; renouncing fixes the amount. The concrete minimum, initial, and maximum values are deployment inputs, not protocol constants.

Its contract placement remains open; C-12 defines the deployment and allocation wiring.

## 6.4 Authority matrix

The matrix summarizes the binding constitutions. The factory spec defines the required authorization outcomes; function-level wiring and role assignments are implementation choices.

| Caller | Allowed | Denied |
|---|---|---|
| Factory | Deploy and wire a community; deploy the per-community intent consumer and wire it as the token and governance trusted forwarder; write exactly the three initial members during creation; register its funding budget; draw the genesis gas allocation; perform the initial supply step defined by the factory spec | Post-deployment mutation; arbitrary mint; spend; vote |
| Governance | Execute passed proposals that mutate membership, spend treasury, or change allowed configuration | Arbitrary calldata; spending funding directly; bypassing proposal rules |
| Membership | Mint or burn through the token interface for governance-approved supply changes | Treasury spends; votes; arbitrary token transfers |
| Treasury | Hold and transfer the community token for passed proposals | Mint or burn; rust math; membership changes |
| Funding | Account native-gas budgets; enforce the governance-set relayer allowlist | Custody community tokens; mint or burn; vote |
| Genesis gas treasury | Hold native gas; transfer the bounded allocation to a new community's funding pool at factory request | Custody community tokens; mint or burn; vote; arbitrary transfers |
| Protocol owner | Set the genesis gas amount within the immutable range; transfer ownership in two steps; renounce | Withdrawing pool funds; redirecting allocations; mutating deployed communities; arbitrary calls |
| Relayer | Submit allowed sponsored transactions after validation | User funds; arbitrary targets; protocol decisions |
| Any address | Read state; execute a passed proposal; permissionless treasury sync; deposit native gas into a funding pool or the genesis gas treasury | Mutations without authorization |

## 6.5 Rust settlement

The token owns demurrage accounting. Rust accrues continuously with continuous compounding at an annual nominal rate; one year is 365 days = 31,536,000 seconds; the default is 10%, the ceremony may set another non-negative value, and governance may change it. A rate change applies immediately at execution: the old rate governs up to the execution timestamp and the new rate after it; there is no retroactive effect. A transfer settles the sender's rust at the current timestamp before value moves, so there is no separate claim transaction. Anyone may settle any account at any time; settlement is idempotent and realizes only the rust owed. Every operation that increases a balance settles the recipient first; the sender is also settled; rust-exempt accounts are not settled. The rust charge credits the community treasury, and the treasury address is rust-exempt. Rust is computed at full precision. The exact balance decays by the full accrued rust; whole base units are transferred to the treasury, and the fractional part is held in a protocol-level uncollected-rust escrow until it reaches whole base units. The rust remainder follows the balance, so transferring cannot shed rust; on a partial transfer, it is split proportionally to the transferred amount, and the rounding residue stays with the sender. The visible balance is the exact balance rounded down. The rate is expressed in units of `1e-18`; exact balances and uncollected rust use `1e-18` of a base unit; final results round down to that precision. Settlement emits `RustSettled` and a standard `Transfer` from the account to the treasury for the whole-base-unit credit; escrow payouts emit `RustEscrowPaid`; rate changes emit `RustRateChanged`.

No operation creates or destroys tokens except authorized mint or burn; supply invariants are tested across transfers, rust settlement, time, removal burns, and value-change burns. Removal and value-reduction burns consume the member's balance first; any shortfall is socialized proportionally across all positive spendable balances, including the treasury. Socialized burns use integer shares plus the largest fractional remainders, with ties broken by ascending address, when the shortfall can be covered. If the shortfall exceeds all positive balances, every positive balance is burned and the unburned remainder is forgiven; the membership change still completes.

V1 has no on-chain peg or oracle: the token has no price target, price feed, or mint/redeem at a fixed price. The tokenomics SDK mirrors `RustMath` for previews only; chain state remains authoritative.

## 6.6 Immutability and storage

- No upgrade admin and no proxy admin.
- V1 contracts include no migration function or migration admin; a new version is a separate deployment and requires a future migration spec and ADR.
- The factory may use EIP-1167 clones; implementations are immutable.
- Storage layout is documented before deployment and kept append-only across versions.
- A new version requires a migration spec, an ADR, and explicit user approval.
- ABIs and deployment addresses are versioned artifacts.

## 6.7 Treasury and funding accounting

- Treasury outflows reference a passed proposal ID; duplicate proposal IDs are denied. A permissionless `sync` reconciles unsolicited token transfers and socialized burns that include the treasury so `accountedBalance` tracks the token balance.
- Funding deposits and sponsorships emit events; accounted balance equals deposits minus sponsored fees. Unsolicited native transfers are reconciled. Any address may deposit native gas into a community budget, and the pool never holds the community token. A denied sponsorship does not block a self-paid transaction. The ceremony config sets the per-transaction cap, per-member limit, rate-limit period, and initial relayer allowlist; governance may change them, and there are no universal defaults. An empty initial allowlist denies sponsorship until governance adds a relayer.
- The genesis gas treasury holds native gas only; deposits are permissionless. A factory allocation transfers `min(amount, balance)` to the new community's funding pool; a zero balance leaves the community without a genesis allocation. The owner cannot withdraw.

## References

- [Containers](./containers.md)
- [Off-chain architecture](./offchain.md)
- [`contracts/shared/constitution.md`](../../contracts/shared/constitution.md)
- [`contracts/token/constitution.md`](../../contracts/token/constitution.md)
- [`contracts/membership/constitution.md`](../../contracts/membership/constitution.md)
- [`contracts/treasury/constitution.md`](../../contracts/treasury/constitution.md)
- [`contracts/governance/constitution.md`](../../contracts/governance/constitution.md)
- [`contracts/factory/constitution.md`](../../contracts/factory/constitution.md)
- [`contracts/funding/constitution.md`](../../contracts/funding/constitution.md)
