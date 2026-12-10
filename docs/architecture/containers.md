# Containers

[Previous: Context](./context.md) · [Architecture index](./README.md) · [Next: On-chain architecture](./onchain.md)

This page maps the system's logical containers and the allowed communication paths between them. A container is a deployable unit or a shared library boundary, not a folder.

## 5.1 Containers

| Container | Kind | Responsibility | Durable state |
|---|---|---|---|
| Factory | On-chain contract | Verify the three-party ceremony; deploy and wire community contracts; append-only registry | Community registry |
| Genesis gas treasury | On-chain contract | Protocol-level native-gas pool; receives permissionless deposits; transfers a bounded allocation to a new community's funding pool | Pool balance, amount, owner |
| Community contracts | On-chain contracts | Token, membership, treasury, governance | Community state |
| Intent consumer | On-chain contract | Per-community trusted forwarder; validates relay intents, owns the nonce registry, forwards allowed calls | Nonce registry |
| Funding | On-chain contract | Per-community native-gas budgets and relayer allowlist enforcement | Budgets and sponsorship history |
| Wallet | Kotlin Multiplatform app | Keys, signing, QR, flows, multi-community state | Keys in secure storage; UX cache |
| Dashboard | Next.js app | Public read views and proposal previews | None |
| SDK | TypeScript packages | Generated bindings, tokenomics, QR codecs, proposal builders | None |
| Indexer | TypeScript service | Decode chain events into Postgres | Postgres read model |
| API | TypeScript service | Read-only HTTP or GraphQL API over Postgres | None (read-only) |
| Relayer | TypeScript service | Validate and submit sponsored member transactions | Idempotency records |
| Infra | Scripts and compose | Local stack, deploys, artifacts, CI support | Deployment artifacts |

## 5.2 Container diagram

RPC transport is omitted for clarity. Every chain interaction in the diagram goes through an RPC endpoint.

```mermaid
flowchart TB
    subgraph Clients
        Wallet[Wallet<br/>KMP + Compose]
        Dashboard[Dashboard<br/>Next.js]
    end

    subgraph Shared[Shared libraries]
        SDK[SDK packages<br/>sdk-core, sdk-tokenomics,<br/>sdk-qr, sdk-proposals]
    end

    subgraph Offchain[Off-chain services]
        Indexer[Indexer]
        API[Read-only API]
        Relayer[Relayer]
        DB[(Postgres)]
    end

    subgraph Onchain[On-chain protocol]
        Factory[Factory]
        Genesis[Genesis gas treasury]
        Community[Community contracts<br/>token, membership,<br/>treasury, governance]
        Consumer[Intent consumer]
        Funding[Funding]
    end

    Wallet --> SDK
    Dashboard --> SDK
    Wallet -->|signed transactions| Factory
    Wallet -->|signed transactions| Community
    Factory -->|draw genesis allocation| Genesis
    Genesis -->|transfer allocation| Funding
    Factory -->|register budget| Funding
    Factory -->|deploy and wire| Consumer
    Relayer -->|sponsored submission| Consumer
    Consumer -->|forwarded call| Community
    Dashboard -->|reads| API
    Dashboard -->|read-only chain reads| Community
    Dashboard -->|write intent| Wallet
    Wallet -->|signed intent| Relayer
    Relayer -->|sponsored transactions| Community
    Relayer -->|budget preflight| Funding
    Indexer -->|events| Factory
    Indexer -->|events| Community
    Indexer -->|events| Funding
    Indexer --> DB
    API --> DB
```

## 5.3 Communication rules

- Wallet to chain: reads and signed transactions; keys never leave the device.
- Factory to genesis gas treasury: draw the bounded allocation for a new community.
- Genesis gas treasury to funding: transfer native gas only; it never holds community tokens.
- Protocol owner to genesis gas treasury: set the amount within the immutable range; no withdrawal or redirection.
- Wallet to relayer: signed intent; the relayer submits only allowed targets.
- Dashboard to API: reads. Dashboard to wallet: write intent. The dashboard never signs.
- Indexer to chain: read-only. Indexer to Postgres: writes.
- API to Postgres: read-only.
- Relayer to chain: sponsored submission to the intent consumer. Consumer to community: one forwarded allowed call resolved to the member. Relayer to funding: budget preflight.
- No service imports another service's source; no client reads another client's state.
- The chain is the only source of protocol truth.

## References

- [Context](./context.md)
- [On-chain architecture](./onchain.md)
- [Off-chain architecture](./offchain.md)
- [Client architecture](./clients.md)
- [Root `AGENTS.md`](../../AGENTS.md)
