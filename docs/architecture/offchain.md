# Off-chain architecture

[Previous: On-chain architecture](./onchain.md) · [Architecture index](./README.md) · [Next: Client architecture](./clients.md)

This page covers the indexer, API, relayer, and the persistence and freshness model. Chain state is authoritative; every off-chain copy is derived.

## 7.1 Indexer

```mermaid
flowchart LR
    RPC[RPC] --> Decode[Decode and validate events]
    Decode --> Keys[Key by chainId, txHash, logIndex]
    Keys --> Upsert[Idempotent upsert]
    Upsert --> PG[(Postgres)]
    Reorg[Reorg detector] --> Rollback[Roll back affected rows]
    Rollback --> PG
    Replay[Genesis replay] --> Decode
```

- The chain is truth; every row is reconstructable.
- Ingestion is exactly-once, keyed by `(chainId, txHash, logIndex)`.
- Reorgs roll back affected rows; data above finality is provisional.
- Every table and column maps to a requirement ID; ad-hoc fields are denied.
- The indexer holds no keys and makes no protocol decisions.
- A deterministic rebuild from genesis is verified in CI.

## 7.2 API

- Read-only; no writes, no signing keys.
- Routes live under `/v1`; breaking changes require a new major version.
- List endpoints use cursor pagination and a maximum page size.
- Parameters are schema-validated; SQL is parameterized.
- Every response exposes the indexed block height and freshness timestamp.
- Governance and rust math are never reimplemented in the API.
- REST versus GraphQL is an open decision.

## 7.3 Relayer

The submission sequence is shown in [Key flows](./flows.md#95-gas-sponsorship).

- No custody; the relayer holds only its operational gas key.
- Only active members are sponsored; non-members and inactive members are denied.
- Only allowed contract and function selectors are relayed.
- Submissions are idempotent by user-operation hash; retries are bounded.
- Every submission preflights the community budget and gas cap.
- The selected mechanism is an EIP-712 meta-transaction with a per-community trusted-forwarder intent consumer; ERC-4337 is not selected for v1. See accepted ADR-0003 and C-20.

## 7.4 Persistence and freshness

| Data | Authoritative source | Cache or derived copy |
|---|---|---|
| Community config | Chain | Indexer, API, dashboard |
| Token balances and supply | Chain | Indexer, API, dashboard |
| Membership | Chain | Indexer, API, dashboard |
| Proposals and votes | Chain | Indexer, API, dashboard |
| Treasury balance and spends | Chain | Indexer, API, dashboard |
| Funding budgets | Chain | Indexer, API, relayer preflight |
| Gas sponsorship records | Chain and relayer idempotency store | API if exposed |
| Deployment addresses | Chain deployment records and factory registry | `infra/` artifacts, SDK, services, dashboard |
| Wallet keys | Wallet secure storage | Never indexed or served |
| Relayer key | Secret manager | Never indexed or served |

## References

- [On-chain architecture](./onchain.md)
- [Client architecture](./clients.md)
- [`services/indexer/constitution.md`](../../services/indexer/constitution.md)
- [`services/api/constitution.md`](../../services/api/constitution.md)
- [`services/relayer/constitution.md`](../../services/relayer/constitution.md)
