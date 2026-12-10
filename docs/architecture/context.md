# Context

[Architecture index](./README.md) · [Next: Containers](./containers.md)

This page defines the system boundary: who uses Demurrage, which external systems it depends on, what v1 excludes, and which architectural drivers shape the rest of the design.

## 3.1 System context

Demurrage is an EVM protocol for community currencies whose value decays over time — a charge the protocol calls "rust". "demurrage" is the protocol name and "rust" is the coin concept, not the Rust programming language; the implementation is Solidity on an EVM chain. Each community is an independent deployment with its own token, membership registry, treasury, governance, and gas funding budget. A shared factory creates communities through a three-party QR ceremony and draws from a protocol-level genesis gas treasury to bootstrap each new community's funding pool. Members use an Android wallet. A public dashboard reads community data. An indexer/API serves indexed data, and a relayer sponsors gas for members.

## 3.2 Actors

| Actor | Description | Rights |
|---|---|---|
| Community member | Active membership in one or more communities | Vote, propose, hold tokens, receive gas sponsorship |
| Outsider | Wallet holder invited by a member | Hold and transfer community tokens; no governance rights |
| Dashboard visitor | Member or outsider reading public data | Read public community data; no login required |
| Relayer operator | Runs the gas relayer | Submit allowed sponsored transactions; no custody |
| Community creator | One of the three ceremony signers | UX role only; no permanent admin; also an initial member |
| Protocol owner | Single address that controls the genesis gas amount | Set the amount within an immutable range; transfer ownership in two steps; renounce; no withdrawal or community administration |

## 3.3 External systems

| System | Role |
|---|---|
| EVM chain | Authoritative protocol state |
| RPC endpoint | Transport to the chain; untrusted transport |
| Postgres | Indexer/API read model; reconstructable cache |
| WalletConnect or QR handoff | Dashboard-to-wallet signing channel (open decision) |
| QR camera/scanner | Offline payload exchange for ceremony and payments |

## 3.4 Context diagram

```mermaid
flowchart LR
    Member[Community member]
    Outsider[Outsider]
    Visitor[Dashboard visitor]
    RelayerOp[Relayer operator]

    Wallet[Android wallet<br/>Kotlin Multiplatform]
    Dashboard[Public dashboard<br/>Next.js]
    Relayer[Gas relayer]
    Indexer[Indexer]
    API[Read-only API]
    DB[(Postgres)]
    RPC[RPC endpoint]
    Chain[EVM chain<br/>Demurrage contracts]

    Member --> Wallet
    Outsider --> Wallet
    Visitor --> Dashboard
    RelayerOp --> Relayer

    Wallet -->|reads and signed transactions| RPC
    Dashboard -->|reads| API
    Dashboard -->|public reads| RPC
    Dashboard -->|write intent| Wallet
    Wallet -->|signed intent| Relayer
    Relayer -->|sponsored transactions| RPC
    Indexer -->|events and state| RPC
    Indexer --> DB
    API --> DB
    RPC --> Chain
```

## 3.5 Non-goals for v1

- No cross-community exchange, swap, bridge, or conversion at the protocol level. External AMM pools are outside the protocol and are not enabled or guaranteed by it.
- No on-chain peg or oracle. The protocol has no price target, price feed, or mint/redeem at a fixed price; reference prices are social conventions outside the protocol.
- No upgrade admin, proxy upgrade path, or built-in migration in v1. A new version is a separate deployment; moving state requires a future migration spec and ADR.
- No protocol-level administration of deployed communities. The protocol owner only sets the genesis gas amount within an immutable range.
- No alternative rust sinks at accrual. Treasury outflows are proposal-bound spending, not alternative rust sinks.
- No token-weighted voting.
- No custodial service or server-side signing.
- No iOS app; Android ships first.
- No production data in local or E2E environments.

## 4. Architectural drivers

| Driver | Architectural consequence | Binding source |
|---|---|---|
| EVM compatibility | Protocol state lives in Solidity contracts; clients use generated ABIs | Root `AGENTS.md` |
| Immutable deployment | No upgrade admin; storage and ABI choices are permanent; changes need a new version and a migration | Root `AGENTS.md`, contract constitutions |
| Community independence | One deployment per community; per-community funding; no cross-community protocol exchange | Root `AGENTS.md`, `contracts/factory/constitution.md` |
| Rust to treasury | rust settles to the community treasury; the treasury is rust-exempt | Root `AGENTS.md`, `contracts/token/constitution.md`, `contracts/treasury/constitution.md` |
| One member, one vote | Governance reads membership snapshots, never token balances | `contracts/governance/constitution.md` |
| Gas split | Members are sponsored by a per-community funding pool; outsiders pay their own gas | Root `AGENTS.md`, `contracts/funding/constitution.md` |
| Offline-first ceremony | QR exchange works without network; keys stay on device | `wallet/qr/constitution.md`, `wallet/flows/constitution.md` |
| Public transparency | Dashboard and API expose public data without login | `apps/dashboard/constitution.md`, `services/api/constitution.md` |
| Spec-first | ABIs are generated; protocol logic is not duplicated in clients or services | Root `AGENTS.md`, package and service constitutions |
| Cache-safe off-chain data | Postgres is reconstructable; chain is authoritative | `services/indexer/constitution.md`, `services/api/constitution.md` |

## References

- [Architecture index](./README.md)
- [Glossary](../glossary.md)
- [Docs constitution](../constitution.md)
- [Overview](../overview.md)
- [Root `AGENTS.md`](../../AGENTS.md)
