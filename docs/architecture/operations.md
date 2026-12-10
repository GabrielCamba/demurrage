# Reliability and observability

[Previous: Security and trust boundaries](./security.md) · [Architecture index](./README.md) · [Next: Architecture decisions](./decisions.md)

Reliability work makes freshness, gaps, and failures visible. Silent failure is denied in every workspace.

## 12.1 Service expectations

- **Indexer**: exactly-once ingestion, reorg handling, deterministic rebuild, and visible lag.
- **API**: health and readiness endpoints, freshness metadata, rate limits, and structured logs.
- **Relayer**: idempotency records, bounded retries, budget preflight, structured logs, and alerts.
- **Infra**: health checks, logs, a chain explorer, and smoke tests.
- **E2E**: failure artifacts include screenshots, traces, logs, and chain state.

## 12.2 Signals

| Signal | Why it matters |
|---|---|
| Indexed block height and timestamp | Lets clients label data as fresh or provisional |
| Indexer lag and reorg events | Detects stale or rolled-back data |
| API error rate and latency | Detects read-path degradation |
| Relayer submission failures and budget denials | Detects sponsorship failures and exhausted budgets |
| Contract events and transaction receipts | Confirm authoritative state changes |
| Local stack health | Keeps development and E2E failures visible |

## 12.3 Failure handling

- A failed indexer replay or migration is stopped, reported, and retried only after the cause is understood.
- A stale API response is labeled with its indexed block height and timestamp; it is never presented as live.
- A denied sponsorship returns a typed error; the relayer does not retry an invalid intent.
- A chain reorg rolls back affected rows before new data is served as final.
- A failed deployment reverts atomically or fails the pipeline; partial production deployments are denied.

## References

- [Off-chain architecture](./offchain.md)
- [Deployment and runtime](./deployment.md)
- [`services/AGENTS.md`](../../services/AGENTS.md)
- [`infra/AGENTS.md`](../../infra/AGENTS.md)
