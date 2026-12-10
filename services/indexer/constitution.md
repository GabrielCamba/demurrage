# Indexer Constitution

These principles are non-negotiable for everything under `services/indexer/`.

1. **Chain is truth.** Indexed rows are a cache; every row is reconstructable from chain events; no off-chain source can create protocol state.
2. **Minimal stack.** TypeScript + viem/Ponder + Postgres + Vitest; no additional runtime dependency without an approved ADR.
3. **Exactly-once ingestion.** Events are keyed by `(chainId, txHash, logIndex)`; reprocessing is idempotent and duplicate rows are denied by unique constraints.
4. **Reorg-safe.** Block hash and parent are stored; reorgs roll back affected rows; data above the configured finality depth is marked provisional.
5. **Schema from spec.** Every table and column maps to a requirement ID in `docs/`; ad-hoc fields are denied.
6. **Derived data is reproducible.** Balances, supply, participation, and rust totals are computed from events; manual edits are denied.
7. **Forward-only persistence.** Postgres is the only durable store; caches must be rebuildable; migrations are versioned and forward-only; destructive changes require an ADR and backup.
8. **No protocol logic.** The indexer does not decide votes, rust amounts, or membership; it reads chain events and state with read-only access and holds no private keys.
9. **Every path is tested.** Event decoders have unit tests; Anvil integration tests cover full lifecycle, reorgs, and idempotency; unit tests make no live network calls.
10. **Deterministic rebuild.** Dropping the database and replaying from genesis produces an identical state; CI verifies the rebuild against a stored snapshot.
