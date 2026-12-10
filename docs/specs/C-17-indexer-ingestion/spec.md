# Indexer ingestion

**Status:** accepted
**Area:** INDEXER
**Requirement IDs:** INDEXER-001–INDEXER-069
**Last updated:** 2026-12-08

## Context

C-17 owns event ingestion for the Demurrage protocol. The chain is the source of truth; the indexer is a reconstructable cache. Postgres is the only durable store; the indexer owns writes to it, and the API is read-only. C-01–C-12 define the protocol events, their fields, their effects, their errors, and their order. C-13 provides the generated ABIs and event types. C-18 owns the read model, its entities, fields, provenance, freshness storage, and schema. C-19 owns the public API. C-32, C-33, C-34, and C-35 own the local stack, deployment artifacts, CI gates, and cross-stack scenarios.

This spec defines how the indexer reads a configured EVM chain, discovers the protocol contracts, decodes every protocol event, orders and keys it, commits it exactly once, handles reorgs and finality, replays deterministically, and exposes operational lag and failure signals. It does not define protocol behavior, read-model entities, API routes, or implementation choices.

## Scope and non-goals

In scope:

- The chain source, deployment inputs, and community discovery.
- Decoding of all C-01–C-12 events with C-13 bindings.
- Event identity, consensus order, exactly-once ingestion, and atomic block commit.
- Checkpoint, replay, reorg handling, finality, and deterministic rebuild.
- Ingestion lag, finality lag, heads, and freshness inputs.
- Operational failures, retries, halts, alerts, and visibility.
- Boundaries with C-01–C-13, C-18, C-19, C-32, C-33, C-34, and C-35.

Out of scope:

- Read-model entities, fields, provenance, freshness storage, and schema; C-18.
- API routes, pagination, HTTP or GraphQL errors, rate limits, and public responses; C-19.
- Event names, fields, effects, errors, bounds, precedence, and protocol math; C-01–C-12.
- Balances, supply, rust, votes, membership, and totals derived by C-18 from C-01–C-12.
- Indexer framework, Postgres schema, migrations, runtime, module format, package manager, and code.
- Presentation, dashboard, wallet, UI, labels, and localization.
- On-chain writes, keys, signing, relaying, and custody.
- Deployment, artifacts, local stack, CI configuration, and E2E scenarios; C-32–C-35.
- The chain's reorg policy; only the indexer's behavior is defined.
- Chunking, compression, API caching, CDN, and presentation-data retention.
- New on-chain events, protocol errors, or payload types.

## Actors and permissions

| Actor | Allowed | Denied |
|---|---|---|
| Indexer | Read chain headers and logs through an RPC endpoint; write Postgres; commit checkpoints; expose operational signals | Holding keys; signing; writing chain state; deciding protocol outcomes; editing rows by hand |
| RPC endpoint | Transport chain headers and logs | Being trusted; supplying protocol state; choosing a reorg branch; bypassing verification |
| Operator | Configure deployment inputs, finality depth, and retained reorg window; trigger a rebuild; inspect signals; acknowledge alerts | Editing, inserting, or deleting ingestion records or projections; changing protocol state |
| API | Read the indexer database and the ingestion freshness outputs | Writing Postgres; mutating ingestion state |
| Chain | Authoritative source of headers, logs, and finality | Delegating authority to an off-chain source |
| Protocol contracts | Emit the C-01–C-12 events | Being inferred from names, symbols, or off-chain lists |

## State and data

This spec defines logical data, not tables or columns. Physical schema and migrations belong to `services/indexer/`; read-model entities and their fields belong to C-18.

- **Deployment identity:** chain ID, factory address, genesis gas treasury address, replay origin, ABI version, finality depth, and retained reorg window.
- **Block record:** block number, block hash, parent hash, and block timestamp, one per indexed block, including a block with no protocol events.
- **Ingestion record:** chain, block, transaction, and log identity; emitting contract address; raw log; decoded event name and fields; ABI version; transfer classification for a token `Transfer`.
- **Canonical state:** each ingestion record is canonical or non-canonical; only canonical records contribute to projections, heads, and exactly-once.
- **Ingestion checkpoint:** last committed block identity and the deployment identity used for that commit.
- **Finality marks:** final or provisional for each block and each record, derived from the indexed head, the finalized head, and the finality depth.
- **Reorg record:** common ancestor, orphaned block numbers and hashes, replacement chain and replacement head, and reorg depth.
- **Ingestion outputs:** chain head, indexed head, provisional head, finalized head, ingestion lag, finality lag, and freshness timestamp, each with an explicit available or unavailable state.

### Event coverage

C-17 decodes every event in this table. The owner column cites the normative definition; this spec does not restate fields or effects.

| Event | Owner requirement | Emitting protocol contract |
|---|---|---|
| `RustRateChanged` | C-01 TOKEN-030; C-09 GOVERNANCE-073 | Token |
| `RustSettled` | C-01 TOKEN-030 | Token |
| `RustEscrowPaid` | C-01 TOKEN-030 | Token |
| `Transfer` (settlement credit) | C-01 TOKEN-030 | Token |
| `Transfer` (ERC-20 principal) | C-02 TOKEN-061 | Token |
| `Approval` | C-02 TOKEN-061 | Token |
| `Transfer` (mint) | C-03 TOKEN-082 | Token |
| `Transfer` (burn) | C-03 TOKEN-083 | Token |
| `Mint` | C-03 TOKEN-082 | Token |
| `Burn` | C-03 TOKEN-083 | Token |
| `BurnAllocated` | C-03 TOKEN-083 | Token |
| `MemberActivated` | C-04 MEMBERSHIP-030 | Membership |
| `MemberValueChanged` | C-04 MEMBERSHIP-031 | Membership |
| `MemberRemoved` | C-04 MEMBERSHIP-032 | Membership |
| `TreasurySpend` | C-06 TREASURY-030 | Treasury |
| `TreasurySynced` | C-06 TREASURY-030 | Treasury |
| `Transfer` (treasury spend) | C-06 TREASURY-018 | Token |
| `NativeDeposit` | C-07 FUNDING-033 | Funding |
| `SponsorshipCharged` | C-07 FUNDING-033 | Funding |
| `FundingReconciled` | C-07 FUNDING-033 | Funding |
| `ProposalCreated` | C-08 GOVERNANCE-012 | Governance |
| `VoteCast` | C-08 GOVERNANCE-022 | Governance |
| `ProposalExecuted` | C-08 GOVERNANCE-035 | Governance |
| `GovernanceConfigurationChanged` | C-09 GOVERNANCE-084 | Governance |
| `FundingConfigurationChanged` | C-09 GOVERNANCE-084 | Funding |
| `RelayerAllowlistChanged` | C-09 GOVERNANCE-084 | Funding |
| `CommunityCreated` | C-11 FACTORY-035 | Factory |
| `GenesisGasDeposited` | C-12 FACTORY-053 | Genesis gas treasury |
| `GenesisAllocation` | C-12 FACTORY-073 | Genesis gas treasury |
| `GenesisGasAmountChanged` | C-12 FACTORY-059 | Genesis gas treasury |
| `GenesisGasOwnerNominated` | C-12 FACTORY-066 | Genesis gas treasury |
| `GenesisGasOwnershipTransferred` | C-12 FACTORY-067 | Genesis gas treasury |
| `GenesisGasOwnershipRenounced` | C-12 FACTORY-069 | Genesis gas treasury |

C-05 defines no new event; it fixes the order between C-04 membership events and C-03 supply events. C-10 defines no event. C-11 creation also emits the membership, token, funding, and genesis events owned by C-04, C-02, C-03, C-07, and C-12; those rows are the same events, not additional ones.

Boundary observation: C-11 FACTORY-035 refers to a funding registration event under C-07, but C-07 defines no registration event. C-17 covers only the events defined by C-01–C-12 and invents none. If C-07 and C-11 intend a distinct event, the owner spec must define it; C-17 does not. Adding any event to this table requires an owner definition and a C-13 binding before the event is decoded, under INDEXER-062.

## Requirements

### Source, deployment inputs, and discovery

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| INDEXER-001 | The indexer must treat the configured chain as the only source of protocol state and must not derive protocol state from an off-chain source, including operator input, API input, cached artifacts, or another service. | With no chain events, no protocol record or projection exists; injecting an off-chain record changes no protocol state; replaying the chain restores the state. | Planned integration test `test_indexer_001_chain_is_truth` (INDEXER-001). |
| INDEXER-002 | The indexer must obtain the chain ID, factory address, genesis gas treasury address, replay origin, and ABI version from the C-33 deployment artifact for the deployment it serves, and must not contain a hardcoded deployment address, chain ID, or ABI version outside a local test fixture. | A fixture artifact supplies every value; a source scan finds no hardcoded deployment literal; a missing or mismatched artifact stops startup. | Planned unit and repository test `test_indexer_002_deployment_inputs` (INDEXER-002). |
| INDEXER-003 | The replay origin must be the configured start block and must be the earliest block the deployment can contain protocol events. The indexer must not persist a block below the replay origin into the production store. A verification replay may read and decode blocks below the origin only under INDEXER-028, into a disposable verification target, and must not change production records, projections, heads, or checkpoint. A verification replay from an earlier block, including chain genesis, must produce the same protocol state as a replay from the origin. Origin validation and first-block continuity follow INDEXER-066. | Normal ingestion below the origin persists nothing; a verification replay below the origin leaves production state unchanged and matches the origin replay; an origin of `0` starts at chain genesis; the origin is validated under INDEXER-066. | Planned integration and replay test `test_indexer_003_replay_origin` (INDEXER-003). |
| INDEXER-004 | The indexer must discover each community only from a `CommunityCreated` event emitted by the configured factory. It must register the community address, the membership address, the treasury address, the governance address, and the funding address carried by that event as the protocol addresses for that community. It must not use a hardcoded community list, a name, a symbol, or an address supplied by an off-chain source. | A creation registers every module address; a `CommunityCreated`-shaped log from another address registers nothing; no hardcoded community is recognized. | Planned integration test `test_indexer_004_community_discovery` (INDEXER-004). |
| INDEXER-005 | Within each block, the indexer must complete a discovery pass over the configured factory's `CommunityCreated` events before decoding that block's protocol logs, so that module addresses created and used earlier in the same transaction are known. The discovery pass must not create protocol state, reorder persisted events, or change the consensus order fixed by INDEXER-018. If a block or transaction contains more than one `CommunityCreated` event, the pass must register every distinct community in log order. A repeated community address with different module addresses, or a second event for the same address that is not the same event under INDEXER-022, is an operational consistency failure that stops the batch and commits no partial registration; the indexer must not keep only the first or last registration. | A creation block whose membership and mint logs precede `CommunityCreated` decodes every log; multiple distinct creations register in log order; a conflicting re-registration halts; the persisted order is unchanged; the pass alone creates no record. | Planned integration test `test_indexer_005_creation_prepass` (INDEXER-005). |

### Decoding and coverage

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| INDEXER-006 | The indexer must decode every event in the event coverage table from the protocol contract addresses for every indexed block. It must not omit an event because no current projection uses it. | A fixture containing every covered event decodes all of them; removing a projection does not remove its ingestion record. | Planned decoder test `test_indexer_006_full_coverage` (INDEXER-006). |
| INDEXER-007 | Event decoding must use the generated bindings and event types from C-13 and must not use a hand-written ABI, a hand-written topic list, a copied ABI, or an import from `contracts/` source. | A source scan finds no hand-written ABI or `contracts/` import; regenerating the bindings from a changed artifact changes the decoder input. | Planned unit and boundary test `test_indexer_007_generated_bindings` (INDEXER-007). |
| INDEXER-008 | Decoding must be strict: the log's emitting address must be a registered protocol address for the deployment, `topic0` must match exactly one event in the C-13 binding for that contract, and the indexed and data fields must decode completely as the declared types. Partial decoding, coercion, defaulting, and accepting trailing data are denied. | An exact log decodes; trailing bytes, a short payload, or a coercible value returns a decode failure and commits nothing. | Planned decoder test `test_indexer_008_strict_decoding` (INDEXER-008). |
| INDEXER-009 | A log emitted by a registered protocol contract whose `topic0` does not match any event in that contract's C-13 binding must be a decode failure. It must not be ignored, guessed, or recorded as an unknown event. | An unknown topic from the token stops the batch; no record is committed. | Planned decoder and failure test `test_indexer_009_unknown_topic` (INDEXER-009). |
| INDEXER-010 | A log emitted by a registered protocol contract whose `topic0` matches a binding event but whose indexed or data fields do not decode completely must be a decode failure. No partial record is allowed. | A truncated or malformed payload stops the batch; no partial record is committed. | Planned decoder and failure test `test_indexer_010_undecodable_data` (INDEXER-010). |
| INDEXER-011 | A log emitted by an address that is not a registered protocol address for the deployment must be ignored and must create no ingestion record, projection, or state, even when its `topic0` matches a protocol event or its fields decode. | An unrelated contract emitting a `Transfer`-shaped log creates nothing; only registered addresses produce records. | Planned decoder test `test_indexer_011_unrelated_logs_ignored` (INDEXER-011). |
| INDEXER-012 | Each ingestion record must carry the deployment identity, block number, block hash, parent hash, block timestamp, transaction hash, transaction index, log index, emitting address, raw log, decoded event name, decoded fields, and ABI version, plus the transfer classification for a token `Transfer`. The identity and decoded content must be immutable after commit; only the canonicality defined by INDEXER-067 may change during a reorg rollback, or the record may be removed. A correction to decoded content requires a rebuild, never an update. | Every field is present; a content update is denied; a reorg may remove the record or change only its canonicality; a rebuild is the only content-correction path. | Planned unit test `test_indexer_012_record_envelope` (INDEXER-012). |
| INDEXER-013 | Decoded integer values, including token base units, rust units, native amounts, timestamps, and identifiers, must be preserved as exact integers in the full ABI width. The indexer must not use floating point, a JavaScript `number`, truncation, rounding, or a narrower type for a value-bearing field. | The maximum `uint256` value round-trips exactly; a `number` input fails type checking; no value is rounded. | Planned unit and boundary test `test_indexer_013_exact_integers` (INDEXER-013). |
| INDEXER-014 | Every ingestion record and every checkpoint must record the ABI version of the C-13 bindings used for decoding. A record decoded with an ABI version different from the deployment's declared ABI version must not be committed; the mismatch is an operational failure. | Matching versions commit; a mismatch stops the batch; no partial record or checkpoint advance. | Planned unit and failure test `test_indexer_014_abi_version` (INDEXER-014). |
| INDEXER-015 | A `Transfer` emitted by a community token must receive exactly one transfer classification. A token event is a log emitted by the community token, and log positions are compared by log index within the transaction. The classification is: `mint` when the sender is the zero address; otherwise `burn` when the recipient is the zero address; otherwise `settlement-credit` when the transfer value is positive, the sender is a non-zero account, the recipient is the treasury, and the transfer is the token event with the lowest log index greater than the log index of a C-01 `RustSettled` for that account in the same transaction whose treasury credit equals the transfer value; otherwise `treasury-spend` when the sender is the treasury, the recipient is a non-zero address other than the treasury, and the transfer is the token event with the highest log index below the log index of a C-06 `TreasurySpend` in the same transaction with the same recipient and amount, and no other token event lies between them; otherwise `ordinary-transfer`. Logs from other contracts do not affect token-event adjacency. Each `RustSettled` and each `TreasurySpend` matches at most one `Transfer`, and each `Transfer` matches at most one owner event; when several candidates match, they are paired in ascending log order, and a repeated equal value matches the earliest unmatched pair. A zero-value transfer that is not a mint or a burn is `ordinary-transfer`. The classification must not change the decoded fields, create a second event, or assign a protocol effect. | Fixtures for mint, burn, settlement credit, treasury spend, and ordinary transfer each produce exactly one label; a zero transfer is ordinary unless it is a mint or burn; multiple equal candidates pair in log order; interleaved non-token logs do not change adjacency; a plain transfer to the treasury is ordinary; no second record is created. | Planned decoder and event test `test_indexer_015_transfer_classification` (INDEXER-015). |

### Event identity and order

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| INDEXER-016 | For every indexed block, the indexer must store one block record with the block number, block hash, parent hash, and block timestamp under INDEXER-065. The parent hash of block `n + 1` must equal the block hash recorded for block `n`; a mismatch is handled by INDEXER-032. | A block record is stored for every block; a parent mismatch starts the reorg path. | Planned integration test `test_indexer_016_block_identity` (INDEXER-016). |
| INDEXER-017 | Each ingestion record must carry the event identity `(chainId, txHash, txIndex, logIndex)` together with the block number and block hash. The event identity must be unique among canonical records for the deployment. | Canonical identities are unique; a duplicate key is detected before a second canonical record is created. | Planned unit test `test_indexer_017_event_identity` (INDEXER-017). |
| INDEXER-018 | Persisted records must be ordered by block number, then transaction index, then log index, which is the consensus order and preserves the C-09 action-event order and the C-11 creation order. The indexer must not reorder events within a block, merge events, split an event, or impose an order from RPC response order, arrival time, hash order, or address order. | A shuffled RPC response is persisted in consensus order; the C-09 and C-11 orders are preserved; no event is merged or split. | Planned ordering test `test_indexer_018_consensus_order` (INDEXER-018). |
| INDEXER-019 | The indexer must not begin the batch for block `n + 1` before the batch for block `n` is committed, and must not use concurrency, batching, or parallelism that can change the consensus order or expose a later block before an earlier one. | No later block is visible before an earlier one; a crash exposes only a committed prefix. | Planned integration and invariant test `test_indexer_019_sequential_blocks` (INDEXER-019). |
| INDEXER-020 | The time of an event must be the block timestamp of its block. Ingestion time, wall-clock time, retry time, and operator time must not change any derived state, ordering, or classification. | The same logs ingested at different times produce the same state and order. | Planned deterministic test `test_indexer_020_block_timestamp` (INDEXER-020). |

### Exactly-once and atomic commit

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| INDEXER-021 | The key `(chainId, txHash, logIndex)` must be unique among canonical ingestion records under INDEXER-067, and the durable store must enforce the uniqueness. | A second canonical record with the same key is rejected; the store enforces the constraint. | Planned unit and invariant test `test_indexer_021_unique_key` (INDEXER-021). |
| INDEXER-022 | Reprocessing an event with the same key and identical canonical content must be a no-op: it must not create a second record, apply a second effect, advance the checkpoint, or emit a duplicate operational event. | Replaying an identical event leaves the record count and checkpoint unchanged; no second effect appears. | Planned idempotency test `test_indexer_022_identical_duplicate` (INDEXER-022). |
| INDEXER-023 | Reprocessing an event with the same key but different canonical content while the original record is canonical under INDEXER-067 must be a hard duplicate conflict that stops the current batch. The conflict check applies only to canonical records; after a reorg rollback removes the record or marks it non-canonical, the same key may be committed again with the replacement block's content. | A conflicting duplicate stops the batch and leaves the original intact; after rollback, the same key commits with the replacement content. | Planned idempotency and reorg test `test_indexer_023_duplicate_conflict` (INDEXER-023). |
| INDEXER-024 | A block batch must be atomic: the block record, all ingestion records, all projection effects, and the checkpoint advance for the block must commit together or not at all. A partial block must never be visible. | An injected failure mid-batch exposes no block record, no ingestion record, no projection effect, and no checkpoint advance; a successful batch exposes all. | Planned integration and invariant test `test_indexer_024_atomic_block` (INDEXER-024). |
| INDEXER-025 | The checkpoint must advance only after the block batch commits. It must never point to a block whose records or projections are not committed, and it must never move backwards except through a reorg rollback. | A failure before commit leaves the checkpoint unchanged; a successful commit advances it; only a reorg moves it back. | Planned integration test `test_indexer_025_checkpoint_after_commit` (INDEXER-025). |
| INDEXER-026 | Projection application must be idempotent: applying the same committed record once or more than once must produce the same projection state, and a retry must not double-count a mint, burn, transfer, vote, spend, deposit, charge, or reconciliation. | Reapplying a committed record leaves every projection value unchanged; no amount is counted twice. | Planned idempotency test `test_indexer_026_idempotent_projections` (INDEXER-026). |

### Checkpoint, replay, and empty blocks

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| INDEXER-027 | The checkpoint must record the last committed block number, block hash, parent hash, block timestamp, chain ID, replay origin, ABI version, finality depth, and retained reorg window. It must be self-consistent: the recorded block hash and parent hash must match the recorded block identity. | Every field is present; an inconsistent checkpoint is rejected at startup. | Planned unit test `test_indexer_027_checkpoint_contents` (INDEXER-027). |
| INDEXER-028 | Replay must be allowed from the replay origin or from a committed checkpoint into the production store and must process every block in ascending order with no gap. A verification replay from an earlier block must run against a disposable verification target, must not advance the production checkpoint, and must be discarded after comparison. A replay from the replay origin and a replay from a checkpoint must produce identical protocol state. | Production replays produce the same records, projections, and heads; a verification replay from an earlier block matches without changing production; a gap stops replay. | Planned replay test `test_indexer_028_replay_paths` (INDEXER-028). |
| INDEXER-029 | A replay from a checkpoint must start at the next block after the checkpoint, and that block's parent hash must equal the checkpoint block hash. A mismatch is a reorg or corruption and must be handled by the reorg path, not by skipping the block. | A matching parent continues; a mismatch enters the reorg path or halts; no block is skipped. | Planned replay and reorg test `test_indexer_029_resume_parent` (INDEXER-029). |
| INDEXER-030 | A reorg rollback must reset the checkpoint to the common ancestor before any replacement block is applied. The checkpoint must never remain at an orphaned block. | After rollback, the checkpoint equals the ancestor; no checkpoint points to an orphan. | Planned reorg test `test_indexer_030_checkpoint_rollback` (INDEXER-030). |
| INDEXER-031 | A block with no protocol events must still be committed as one block record under INDEXER-065 and must advance the checkpoint. It must have zero ingestion records, must not be skipped, batched across a gap, or omitted from the indexed head, and must participate in parent checks and rebuild. | An empty block stores one block record and zero ingestion records, advances the checkpoint and the indexed head, and is present after a rebuild; no block is skipped. | Planned integration test `test_indexer_031_empty_block` (INDEXER-031). |

### Reorg handling

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| INDEXER-032 | The indexer must detect a reorg when a fetched block's parent hash differs from the stored hash of the previous block, when the chain returns a different hash for an already indexed block number, when the observed chain head is below the indexed head, or when a block number decreases across observations. It must not accept the replacement block as a normal extension. Detection triggers the reorg evaluation order of INDEXER-068. | A parent mismatch, a changed stored hash, a head below the indexed head, or a decreasing block number triggers the reorg path; no replacement is appended as normal. | Planned reorg test `test_indexer_032_detect_reorg` (INDEXER-032). |
| INDEXER-033 | To resolve a reorg, the indexer must find the highest common ancestor within the retained reorg window by comparing stored block hashes with the replacement chain, under the evaluation order of INDEXER-068. The retained reorg window must be at least the finality depth. | A two-block reorg finds the ancestor; a window smaller than the finality depth is rejected as invalid configuration; no ancestor triggers INDEXER-037; the order follows INDEXER-068. | Planned reorg and configuration test `test_indexer_033_common_ancestor` (INDEXER-033). |
| INDEXER-034 | Rollback must restore every block record, every ingestion record, and every derived projection above the common ancestor to the state at that ancestor, atomically, by removing the orphaned records or marking ingestion records non-canonical. Reversing the affected records or rebuilding the affected projections from the surviving records are both allowed; a partial rollback is denied. | After rollback, every projection equals its ancestor value, no orphan ingestion record is canonical, and no orphan block record remains; a partial rollback is detected and denied. | Planned reorg and invariant test `test_indexer_034_rollback` (INDEXER-034). |
| INDEXER-035 | After rollback, the indexer must reapply the replacement canonical blocks in ascending order under the same decoding, identity, ordering, idempotency, and finality rules. The replacement chain may contain different events, the same transactions at different log indices, or the same keys with different block content. | Replacement blocks reapply in order; a re-included key commits after rollback; the final state matches the replacement chain. | Planned reorg test `test_indexer_035_reapply` (INDEXER-035). |
| INDEXER-036 | A log whose `removed` flag is true must never be committed as canonical. It must be treated as evidence of a reorg and must not create, update, or roll back state by itself; the canonical replacement is determined by block-hash comparison. | A removed log creates no record and changes no state; the canonical replacement is committed only through the reorg path. | Planned reorg and decoder test `test_indexer_036_removed_logs` (INDEXER-036). |
| INDEXER-037 | A reorg that cannot be resolved within the retained reorg window, or that affects the replay origin block, must be treated as a critical failure: ingestion must halt, an alert must be raised, and recovery must require a rebuild from the replay origin after the operator reviews the origin configuration. The indexer must never silently accept the replacement chain, discard records, or continue from an arbitrary block. | A deeper-than-window reorg or an origin reorg halts and alerts; no record is silently discarded; recovery rebuilds from the origin. | Planned reorg and failure test `test_indexer_037_deep_reorg` (INDEXER-037). |
| INDEXER-038 | Every reorg must be recorded and visible with the common ancestor's number and hash, the orphaned block numbers and hashes, the replacement chain and replacement head, and the reorg depth. The record must be operational metadata and must not change protocol state. | The reorg record contains every field; it is visible; it creates no protocol record or projection. | Planned reorg and observability test `test_indexer_038_reorg_record` (INDEXER-038). |

### Finality and heads

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| INDEXER-039 | The finality depth must be a positive integer configured per chain as a deployment input. It must not be a universal protocol constant, a hardcoded value, or a value inferred from a specific chain's RPC extension. | Two deployments use different depths; no universal constant exists; a missing, zero, or negative depth stops startup. | Planned configuration test `test_indexer_039_finality_depth` (INDEXER-039). |
| INDEXER-040 | The finalized head must be the greatest block number `f` such that `f <= indexed head - finality depth` and `f >= replay origin`. If no such block exists, no block is final, and the finalized head is unavailable under INDEXER-064, not zero. | With origin `100`, depth `4`, and indexed head `108`, the finalized head is `104`; with indexed head `102`, no block is final and the finalized head is unavailable. | Planned boundary test `test_indexer_040_finalized_head` (INDEXER-040). |
| INDEXER-041 | The indexed head must be the highest committed block number. The provisional head must be the highest indexed block number that is provisional under INDEXER-040; if the finalized head is unavailable, every indexed block is provisional, so the provisional head equals the indexed head. If no indexed block is provisional, the provisional head is unavailable under INDEXER-064. A record in a block at or below the finalized head must be marked final; a record above it must be marked provisional. The marks must be updated on every commit and reorg. | The heads and marks match the boundary; a commit above finality is provisional; a reorg updates the marks; with no final block the provisional head equals the indexed head. | Planned finality and integration test `test_indexer_041_finality_marks` (INDEXER-041). |
| INDEXER-042 | A reorg that would change a record at or below the finalized head must be treated as a critical failure: ingestion must halt, an alert must be raised, and recovery must require a rebuild. Final data must never be rolled back silently, even when the reorg is within the retained reorg window. The evaluation order is INDEXER-068. A finality depth change must be applied only under INDEXER-069, recorded with the deployment identity, and must not be applied retroactively to an in-flight batch. | A reorg touching a final record halts and alerts before any rollback; a depth change is recorded; an in-flight batch keeps its configured depth. | Planned finality and reorg test `test_indexer_042_finality_violation` (INDEXER-042). |

### Deterministic rebuild

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| INDEXER-043 | Dropping the derived state and replaying from the replay origin must produce an identical protocol state: the same block records, the same ingestion records, the same canonical state, the same projection values, the same event order, and the same heads for the same chain input. | A rebuild produces identical block records, ingestion records, canonical state, projections, order, and heads; a difference fails the comparison. | Planned deterministic rebuild test `test_indexer_043_rebuild_identical` (INDEXER-043). |
| INDEXER-044 | Rebuild and replay must not read the current chain state to reconstruct history, including current balances, current membership, current proposals, or the current head for a historical block. They must use only the block headers and logs at or below the block being reconstructed, plus the deployment inputs. | With current-state reads disabled, the rebuild succeeds and matches the snapshot; no current value is consulted for history. | Planned deterministic rebuild test `test_indexer_044_no_current_state` (INDEXER-044). |
| INDEXER-045 | Operational metadata, including run identifiers, ingestion timestamps, retry counts, alert timestamps, host names, and log buffers, must be excluded from protocol state and from the deterministic rebuild snapshot. | Two runs with different metadata produce the same snapshot; metadata differences are ignored by the comparison. | Planned deterministic rebuild test `test_indexer_045_operational_metadata` (INDEXER-045). |
| INDEXER-046 | CI must compare a rebuild from the replay origin against a stored snapshot for a fixed chain fixture. A difference in any block record, ingestion record, canonical state, projection value, order, or head must fail the check; C-34 owns the gate configuration. | The stored snapshot matches; a tampered block record, ingestion record, canonical state, projection, order, or head fails the check. | Planned CI and deterministic rebuild test `test_indexer_046_ci_snapshot` (INDEXER-046). |

### Lag and freshness

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| INDEXER-047 | The ingestion lag must be the chain head minus the indexed head, in blocks, and must be non-negative. It must be unavailable, not zero, before the first committed block. A chain head below the indexed head must trigger the reorg path under INDEXER-032, not produce a negative lag; until the reorg resolves, the ingestion lag is unavailable. | A chain head of `110` and an indexed head of `108` give an ingestion lag of `2`; before the first commit the lag is unavailable, not `0`; a chain head below the indexed head triggers INDEXER-032 and the lag is unavailable until resolution. | Planned unit and integration test `test_indexer_047_ingestion_lag` (INDEXER-047). |
| INDEXER-048 | The finality lag must be the chain head minus the finalized head, in blocks, and must be non-negative. It must be unavailable, not zero, when no block is final. A chain head below the finalized head must be treated as a finality violation under INDEXER-042, not as a negative lag; until recovery, the finality lag is unavailable. | A chain head of `110` and a finalized head of `104` give a finality lag of `6`; with no final block the lag is unavailable, not `0`; a chain head below the finalized head is a finality violation and the lag is unavailable until recovery. | Planned unit and boundary test `test_indexer_048_finality_lag` (INDEXER-048). |
| INDEXER-049 | The indexer must expose the chain head, indexed head, provisional head, finalized head, ingestion lag, finality lag, and freshness timestamp as ingestion outputs with the availability states defined by INDEXER-064. The freshness timestamp must be the block timestamp of the indexed head, not the ingestion time. C-18 stores these outputs and C-19 exposes them; C-17 defines no API response or representation. | Every output is present with an available or unavailable state; the timestamp equals the indexed head block timestamp when available; the spec defines no route or representation. | Planned integration and boundary test `test_indexer_049_freshness_inputs` (INDEXER-049). |

### Failures, retries, and observability

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| INDEXER-050 | The RPC endpoint must be treated as untrusted. For every block after the first block validated under INDEXER-066, the indexer must verify the chain ID, that the block number increases by exactly one, that each parent hash matches the stored previous block hash, that each log's block number and block hash match its block, and that the transaction hash and log index are consistent. The indexer must also reject a decreasing block number or a chain head below the indexed head under INDEXER-032. A response that fails a check must not be committed. | A wrong chain ID, a gap, a parent mismatch, a decreasing block number, a head below the indexed head, or a mismatched log identity commits nothing. | Planned integration and security test `test_indexer_050_untrusted_rpc` (INDEXER-050). |
| INDEXER-051 | A gap in the block sequence, including a missing block, an unreadable block, or a block number that is not the next number, must stop ingestion at the last committed checkpoint. The indexer must not skip the gap, fill it from another source, or advance the checkpoint. | A gap stops ingestion; the checkpoint is unchanged; no other source fills it. | Planned failure test `test_indexer_051_block_gap` (INDEXER-051). |
| INDEXER-052 | A parent-hash mismatch must enter the reorg path. If no common ancestor is found within the retained reorg window, or the replacement chain is inconsistent, ingestion must halt under INDEXER-037. The indexer must not choose a branch by block height, timestamp, or RPC order. | A mismatch enters the reorg path; no ancestor halts; no branch is chosen by height, time, or response order. | Planned reorg and failure test `test_indexer_052_parent_mismatch` (INDEXER-052). |
| INDEXER-053 | A decode failure under INDEXER-009 or INDEXER-010 must stop the current batch, leave the checkpoint at the last committed block, raise an alert, and commit no record from the failed block. The indexer must not skip the log, store a partial record, or continue with later logs. | A decode failure halts the batch; no record from the block is committed; an alert is raised. | Planned failure test `test_indexer_053_decode_failure` (INDEXER-053). |
| INDEXER-054 | A duplicate conflict under INDEXER-023 must stop the current batch, leave the checkpoint unchanged, raise an alert, and commit no record from the failed batch. The indexer must not overwrite, delete, or last-write-win the existing record. | A conflict halts; the existing record is intact; no overwrite occurs. | Planned failure test `test_indexer_054_duplicate_conflict` (INDEXER-054). |
| INDEXER-055 | A persistence failure must roll back the current block batch, leave the checkpoint at the last committed block, and make no partial record or projection visible. A retry is allowed only after the cause is understood; the retry must re-run the same block from a clean batch. | An injected persistence failure exposes no partial block; the checkpoint is unchanged; a clean retry succeeds. | Planned failure and invariant test `test_indexer_055_persistence_failure` (INDEXER-055). |
| INDEXER-056 | When ingestion halts, the last committed checkpoint must remain the served state, with its heads and freshness unchanged. No partial block, speculative record, or uncommitted projection may be served. Recovery must use a bounded retry or a rebuild; a halt must not auto-advance. | A halt leaves the served state at the checkpoint; no partial data is served; recovery is retry or rebuild. | Planned failure and integration test `test_indexer_056_halt_state` (INDEXER-056). |
| INDEXER-057 | Ingestion must expose operational signals for the chain head, chain-head staleness, indexed head, provisional head, finalized head, ingestion lag, finality lag, last committed block, halt state, decode failures, duplicate conflicts, persistence failures, and reorgs. A reorg must be visible and must not be silent. | Every signal is exposed; a reorg is visible; chain-head staleness is visible; no failure is silent. | Planned observability test `test_indexer_057_signals` (INDEXER-057). |
| INDEXER-058 | Structured logs must not contain wallet addresses, member aliases, proposal content, signed payloads, private keys, mnemonics, API keys, RPC credentials, or production data without an approved ADR. Logs may contain chain ID, block number, block hash, transaction hash, protocol contract address, event name, counts, and operational identifiers. | A log scan finds no prohibited value; allowed fields appear; a fixture prohibited value is rejected. | Planned security test `test_indexer_058_log_hygiene` (INDEXER-058). |
| INDEXER-059 | Operational recovery must not edit, insert, or delete ingestion records or projections by hand. The operator is allowed to configure the deployment inputs and finality settings, trigger a rebuild, inspect signals, and acknowledge alerts; a manual state change is denied. Ingestion failures are operational failures, not protocol errors. | No manual state path exists; a rebuild is the only correction path; no protocol error is defined. | Planned access-control and boundary test `test_indexer_059_no_manual_edits` (INDEXER-059). |

### Boundaries

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| INDEXER-060 | C-17 must not define a read-model entity, field, provenance rule, freshness storage, table, column, index, or migration. It requires that every projection be idempotent and reconstructable under INDEXER-026 and INDEXER-043; C-18 owns the entities, fields, provenance, freshness storage, and schema. | The spec contains no read-model entity, field, schema, index, or migration; a review finds the projection obligations only. | Planned boundary test `test_indexer_060_read_model_boundary` (INDEXER-060). |
| INDEXER-061 | C-17 must not define an API route, query, pagination rule, HTTP or GraphQL error, rate limit, cache, or public response. It defines the lag and freshness inputs under INDEXER-047–INDEXER-049; C-19 owns their exposure. | No route, cursor, error envelope, rate limit, or public response appears; only ingestion inputs are defined. | Planned boundary test `test_indexer_061_api_boundary` (INDEXER-061). |
| INDEXER-062 | C-17 must not redefine an event name, field, effect, error, limit, precedence, or protocol calculation from C-01–C-12, and must not define a new on-chain event or protocol error. It consumes the generated ABIs and event types from C-13 and must not import `contracts/` source or hand-write a binding. Adding an event to the coverage table requires an owner definition in C-01–C-12 and a C-13 binding, plus a new or amended INDEXER requirement and test; C-17 must not decode an undefined event or silently widen coverage. | The coverage table cites owners; no event or error is redefined; no `contracts/` import exists; a fixture event without an owner definition is rejected. | Planned boundary test `test_indexer_062_protocol_boundary` (INDEXER-062). |
| INDEXER-063 | C-17 must not define the stack, indexer framework, Postgres schema, migration tool, runtime, module format, package manager, deployment, local stack, CI configuration, or E2E scenario. C-32 owns the local stack, C-33 the deployment artifacts, C-34 the CI gates, and C-35 the E2E scenarios; the indexer holds no key, signs nothing, writes no chain state, and emits no on-chain event. | No stack, framework, schema, or CI configuration appears; the indexer performs no write, signature, or on-chain event. | Planned boundary and security test `test_indexer_063_stack_boundary` (INDEXER-063). |
| INDEXER-064 | Ingestion outputs must be total and unambiguous in every lifecycle state. `chain head` must be the highest block number successfully observed from the chain; it is unavailable until the first successful observation and otherwise remains the last observed value until a newer observation, with a separate operational signal when the observation may be stale. `indexed head` must be unavailable until the first block batch commits and otherwise the highest committed block number. `finalized head` must be the block number from INDEXER-040 when one exists; otherwise no block is final and the finalized head is unavailable, not zero. `provisional head` must be the highest indexed block number that is provisional; it is unavailable before the first commit and when no indexed block is provisional, and with a positive finality depth it equals the indexed head after every commit. `freshness timestamp` must be the block timestamp of the indexed head and is unavailable before the first commit. `ingestion lag` and `finality lag` follow INDEXER-047 and INDEXER-048. Unavailable is distinct from zero and from every block number; C-18 and C-19 choose its representation. If the indexed head equals the finalized head, no indexed block is provisional and the provisional head is unavailable; with a positive finality depth this state is not reachable and is an invalid configuration or implementation defect. | A lifecycle table covering before the first observation, before the first commit, after the first commit with no final block, with a final block, and with indexed head equal to finalized head returns the defined value or unavailable state for every output; unavailable is never reported as zero. | Planned lifecycle and boundary test `test_indexer_064_output_states` (INDEXER-064). |
| INDEXER-065 | Every indexed block must have exactly one block record with block number, block hash, parent hash, and block timestamp, including a block with no protocol events. The block record must be committed atomically with the block's ingestion records and checkpoint under INDEXER-024; an empty block has one block record, zero ingestion records, and advances the checkpoint. The block record is the persisted block identity used by parent checks, replay, rebuild, and queries. A missing or duplicate block record is an operational failure. | An empty block stores one block record and zero ingestion records; a missing or duplicate block record halts; replay and rebuild reproduce the block record. | Planned integration and invariant test `test_indexer_065_block_record` (INDEXER-065). |
| INDEXER-066 | The first block of a normal ingestion must be the replay origin or the block after a committed checkpoint. A verification replay under INDEXER-028 may start at an earlier block, including chain genesis, and must apply the same first-block validation in its disposable target. For the first block of any run, the indexer must verify that the block exists; if its number `n` is greater than zero, it must fetch the parent header by block number `n - 1`, verify that the returned header has number `n - 1`, and verify that `parentHash(block n)` equals `hash(header n - 1)`; it must halt if the parent is unavailable, has the wrong number, or does not match. If `n` is zero, there is no parent. The indexer must not require a stored predecessor for the first block. The origin must also be validated as the earliest block: no event from the configured factory or genesis gas treasury may exist below the origin; if one exists, the origin is invalid and startup stops. For every later block, INDEXER-050 applies. | Origin zero and origin greater than zero both validate without a stored predecessor; the parent is fetched by number `n - 1`, not by the block's own hash; a wrong parent number, an unavailable parent, a mismatch, or a factory or genesis event below the origin halts startup; the first later block uses INDEXER-050. | Planned origin and integration test `test_indexer_066_origin_continuity` (INDEXER-066). |
| INDEXER-067 | An ingestion record must be canonical or non-canonical. Only canonical records contribute to projections, checkpoints, heads, and exactly-once; a non-canonical record is retained for audit and is never served as current state. The exactly-once key must be unique among canonical records. A reorg may remove a record or change it from canonical to non-canonical; no other mutation is allowed. A record must never change from non-canonical to canonical; a replacement block creates a new record with the same key and a new block hash after the old record is non-canonical. | A canonical record contributes; a non-canonical record does not; a second canonical key is rejected; a reorg marks or removes; a non-canonical record never becomes canonical. | Planned unit and invariant test `test_indexer_067_canonical_state` (INDEXER-067). |
| INDEXER-068 | Reorg resolution must be read-only until the finality check passes. Starting at `min(indexed head, replacement head)`, the indexer must walk backward block by block, comparing each replacement header hash with the stored canonical hash, until a hash matches or the retained reorg window is exhausted. The matching block is the candidate common ancestor, and the block after it is the lowest affected block; the replacement chain is identified for this evaluation when the candidate ancestor is found or the window is exhausted. If no stored block matches within the window, stop under INDEXER-037; if the walk reaches the replay origin and the origin block also differs, treat the reorg as an origin reorg under INDEXER-037 or INDEXER-042, whichever applies. If `lowest affected <= finalized head`, stop with a finality violation under INDEXER-042 before any rollback. A reorg whose ancestor equals the finalized head has `lowest affected = finalized head + 1`, affects only provisional blocks, and is allowed. Otherwise roll back to the ancestor and reapply. | A reorg touching finality halts before rollback; a reorg with ancestor equal to the finalized head proceeds; no stored block matches within the window halts; an origin reorg is critical; the ancestor search starts at `min(indexed head, replacement head)` and is observable in tests. | Planned reorg and finality test `test_indexer_068_reorg_order` (INDEXER-068). |
| INDEXER-069 | A finality depth change must be applied only as a deployment configuration change, recorded with the deployment identity. On startup after a change, before ingesting new blocks, the indexer must recompute final and provisional marks for every canonical indexed block from the checkpoint and the new depth under INDEXER-040 and INDEXER-041. Recomputation may turn a final block provisional or a provisional block final; the change must be visible, must not roll back data, and must not create a reorg. An in-flight batch keeps the depth it started with. A recomputation that would contradict a recorded finality violation or a non-canonical record is an operational failure. | A depth increase and a depth decrease both recompute marks from the checkpoint without a reorg; the change is visible; an in-flight batch keeps its depth; a contradictory recomputation halts. | Planned finality and configuration test `test_indexer_069_finality_recompute` (INDEXER-069). |

## Errors and events

C-17 defines no on-chain event and no protocol error. Its failures are operational and stop ingestion at the last committed checkpoint. The following failure classes are the operational surface; their names are not protocol errors and must not be returned to protocol consumers as contract errors.

| Failure class | Condition | State after failure |
|---|---|---|
| Invalid deployment configuration | A required C-33 input is missing or inconsistent; the chain ID, ABI version, finality depth, or retained reorg window is invalid. | Startup stops; no block is ingested. |
| Invalid replay origin | The origin block is missing, has the wrong number, has an unavailable or mismatched parent, or a factory or genesis event exists below the origin. | Startup stops; no block is ingested. |
| Chain identity mismatch | The RPC reports a chain ID different from the deployment. | No block is committed; an alert is raised. |
| Block gap | A block is missing, unreadable, or not the next block number. | Ingestion stops at the last checkpoint; no skip. |
| Parent mismatch | A block's parent hash differs from the stored previous hash. | The reorg path runs; if unresolved, ingestion halts. |
| Decode failure | A registered contract emits an unknown topic or undecodable data. | The batch stops; no record from the block is committed; an alert is raised. |
| Duplicate conflict | The same canonical key arrives with different canonical content. | The batch stops; the existing record is intact; an alert is raised. |
| Community registration conflict | A repeated community address has different module addresses, or a second event for the same address is not the same event. | The batch stops; no partial registration is committed; an alert is raised. |
| Persistence failure | The durable store fails during a batch. | The batch rolls back; the checkpoint is unchanged. |
| Reorg outside the retained window | No common ancestor is found within the retained reorg window. | Ingestion halts; an alert is raised; a rebuild is required. |
| Finality violation | A reorg would change a record at or below the finalized head. | Ingestion halts before rollback; an alert is raised; a rebuild is required. |
| Canonical state violation | A non-canonical record would become canonical, or a second canonical record would share a key. | The batch stops; no canonical change is committed; an alert is raised. |
| Finality recomputation conflict | A finality depth change would contradict a recorded finality violation or a non-canonical record. | Startup stops; no mark is changed. |

Operational signals such as a halt, a reorg record, and a lag value are not on-chain events. The indexer emits no event that a protocol consumer can observe as a chain log.

## Invariants

1. **Chain truth.** Every ingestion record and projection traces to a chain header or log; no off-chain source creates protocol state. See INDEXER-001 and INDEXER-011.
2. **Exactly-once.** Each `(chainId, txHash, logIndex)` has at most one canonical effect, an identical replay has no second effect, and only canonical records contribute. See INDEXER-021–INDEXER-026 and INDEXER-067.
3. **Consensus order.** Records are ordered by block, transaction, and log index, and no concurrency changes that order. See INDEXER-018 and INDEXER-019.
4. **Atomic block.** A block's block record, ingestion records, projection effects, and checkpoint commit together or not at all. See INDEXER-024, INDEXER-025, and INDEXER-065.
5. **Reorg safety.** A reorg rolls back to a common ancestor, reapplies the replacement chain, and never treats a removed log as canonical. See INDEXER-032–INDEXER-036 and INDEXER-068.
6. **Finality safety.** Final data is not silently rolled back; a reorg that touches it is a critical failure. See INDEXER-041, INDEXER-042, and INDEXER-068.
7. **Determinism.** The same headers and logs produce the same block records, records, and projections, independent of wall clock, run metadata, or current chain state. See INDEXER-043–INDEXER-045.
8. **Coverage completeness.** Every event defined by C-01–C-12 is decoded, and no event is invented. See INDEXER-006 and INDEXER-062.
9. **No protocol logic.** C-17 does not decide votes, rust, supply, membership, treasury, or funding outcomes. See INDEXER-060–INDEXER-062.
10. **No manual state.** Ingestion records and projections are never edited by hand; recovery is retry or rebuild. See INDEXER-059.
11. **No keys or writes.** The indexer holds no key, signs nothing, writes no chain state, and emits no on-chain event. See INDEXER-063.
12. **Traceability.** Every record and checkpoint names the deployment identity and ABI version used. See INDEXER-012, INDEXER-014, and INDEXER-027.
13. **Visibility.** Reorgs, halts, decode failures, duplicate conflicts, and lag are visible. See INDEXER-057.
14. **Boundary.** C-18 owns the read model and C-19 the API; C-17 defines ingestion only. See INDEXER-060 and INDEXER-061.
15. **Output totality.** Every ingestion output has a defined value or an explicit unavailable state in every lifecycle state; unavailable is never zero. See INDEXER-064.
16. **Origin validity.** The first ingested block is the configured origin or the block after a checkpoint, and its continuity is validated without a stored predecessor. See INDEXER-066.

## Deterministic examples

Hash notation: `H(n)` is the 32-byte value `0x` followed by 62 zero hex digits and the two-digit lowercase hexadecimal block number `n`. `T(n)` is the same form for a transaction hash. A primed value such as `H(102')` is a distinct replacement-block hash in the same notation. All examples use chain ID `31337`, replay origin `100`, finality depth `4`, and retained reorg window `64`. Examples are independent fixtures unless one explicitly refers to another.

### Example 1: order, empty blocks, and checkpoint

Inputs: block `100` has hash `H(100)`, parent `H(99)`, timestamp `1000`, and no logs. Block `101` has hash `H(101)`, parent `H(100)`, timestamp `1012`, and one transaction `T(1)` at index `0` with log `0` = token `Transfer(A, B, 5)` and log `1` = token `Approval(A, C, 7)`. Block `102` has hash `H(102)`, parent `H(101)`, timestamp `1024`, and no logs. Chain head is `102`.

Expected result: records are persisted in the order `(101, T(1), 0)` then `(101, T(1), 1)`; block `102` advances the checkpoint and the indexed head to `102`; the finalized head is unavailable because `102 - 4 = 98` is below `100`; every indexed block is provisional, so the provisional head is `102`; the ingestion lag is `0`; the finality lag is unavailable.

### Example 2: creation discovery before decoding

Inputs: block `200` has hash `H(200)`, parent `H(199)`, and one transaction `T(2)` at index `0` with logs in this order: `0`, `1`, `2` = three `MemberActivated` events from the new membership contract; `3` = mint `Transfer` from the zero address; `4` = `Mint`; `5` = `NativeDeposit` from the funding contract; `6` = `GenesisAllocation` from the genesis gas treasury; `7` = `CommunityCreated` from the factory carrying the community, membership, treasury, governance, and funding addresses.

Expected result: the discovery pass reads log `7` first and registers the five addresses; decoding then runs in log order `0` through `7`; the persisted order is unchanged; the pass itself creates no record; the checkpoint advances to `200`. Without the discovery pass, logs `0` through `6` would come from addresses not yet registered and would be ignored. If a second distinct creation appears in the same block, the pass registers it in log order; if the same community address is registered again with different module addresses, the block halts under INDEXER-053 and nothing from the block is committed.

### Example 3: identical duplicate and conflicting duplicate

Inputs: event `E` has key `(31337, T(3), 2)` and canonical content `P` at block `101` hash `H(101)`. A replay supplies the same key and `P`.

Expected result: the replay is a no-op; the record count stays `1`; the checkpoint does not advance; no second effect appears.

Inputs: the same key `(31337, T(3), 2)` arrives with block hash `H(102)` and content `P'`, while the record at `H(101)` is still canonical.

Expected result: a duplicate conflict stops the batch; the original record is unchanged; no record from the conflicting batch is committed; an alert is raised.

### Example 4: two-block reorg and re-inclusion

Inputs: the canonical chain has blocks `101`, `102`, and `103` with hashes `H(101)`, `H(102)`, and `H(103)` and checkpoint `103`. The replacement chain has block `102'` with hash `H(102')` and parent `H(101)`, then block `103'` with hash `H(103')` and parent `H(102')`. Transaction `T(4)` was at block `102`, log `1`; it reappears at block `102'`, log `1`.

Expected result: the common ancestor is block `101`; the finalized head is unavailable because `103 - 4 = 99` is below `100`, so the reorg does not touch final data; blocks `102` and `103` and their projections roll back; the checkpoint becomes `101`; blocks `102'` and `103'` reapply in order; `T(4)` commits again at `102'` log `1` because the old record was rolled back; the final checkpoint is `103'`; the reorg record reports ancestor `101`, orphaned `102` and `103`, replacement chain with head `103'`, and depth `2`.

### Example 5: finality boundary and lags

Inputs: indexed head `108`, chain head `110`, replay origin `100`, finality depth `4`.

Expected result: the finalized head is `104`; blocks `100` through `104` are final; blocks `105` through `108` are provisional; the provisional head is `108`; the ingestion lag is `2`; the finality lag is `6`; the freshness timestamp is the block timestamp of block `108`.

Inputs: indexed head `102`, chain head `110`, replay origin `100`, finality depth `4`.

Expected result: no block is final because `102 - 4 = 98` is below `100`; the provisional head is `102`; the ingestion lag is `8`; the finality lag is unavailable, not `0`.

### Example 6: deterministic rebuild

Inputs: the chain fixture from Example 1 is replayed from the replay origin `100` after dropping all derived state. The first run used run identifier `run-a` and ingestion time `2000`; the second uses `run-b` and ingestion time `3000`.

Expected result: both runs produce the same ingestion records, the same projection values, the same order, and the same heads; the CI snapshot matches; the run identifiers and ingestion times are excluded from the comparison.

### Example 7: transfer classification

Inputs: block `300` has one transaction with logs: `0` = `RustSettled` for account `A` with treasury credit `3`; `1` = `Transfer(A, treasury, 3)`; `2` = `RustEscrowPaid`; `3` = `Transfer(A, B, 10)`; `4` = `Transfer(treasury, D, 7)`; `5` = `TreasurySpend` with recipient `D` and amount `7`; `6` = `Transfer(A, treasury, 3)`; `7` = `Transfer(A, B, 0)`.

Expected result: log `1` is `settlement-credit`; log `3` is `ordinary-transfer`; log `4` is `treasury-spend`; log `6` is `ordinary-transfer` because the `RustSettled` at log `0` already matched log `1`; log `7` is `ordinary-transfer` because it is zero and neither a mint nor a burn; logs `0`, `2`, and `5` are not `Transfer` events and receive no transfer classification; each `Transfer` is recorded once with its decoded fields unchanged.

### Example 8: initial state and output availability

Inputs: replay origin `100`, finality depth `4`, retained reorg window `64`. The RPC has not yet returned a head. The indexer then observes chain head `100`; no block has committed. It then commits empty block `100` with timestamp `1000`; chain head remains `100`.

Expected result: before the first observation, chain head, indexed head, provisional head, finalized head, freshness timestamp, ingestion lag, and finality lag are unavailable. After observing chain head `100` but before the first commit, chain head is `100` and every other output remains unavailable; unavailable is not zero. After block `100` commits, the indexed head is `100`, the provisional head is `100`, the finalized head is unavailable because `100 - 4 = 96` is below `100`, the freshness timestamp is `1000`, the ingestion lag is `0`, and the finality lag is unavailable.

### Example 9: finality violation precedes rollback

Inputs: canonical blocks `100` through `110`, replay origin `100`, finality depth `4`. The finalized head is `106`. A replacement branch changes block `105` and later blocks, with common ancestor `104`, which is inside the retained reorg window. A second replacement branch changes block `107` and later blocks, with common ancestor `106`.

Expected result: the first branch has lowest affected block `105`, which is at or below the finalized head `106`; the indexer halts with a finality violation before any rollback, removes no record, and raises an alert; the common ancestor being inside the window does not override finality. The second branch has lowest affected block `107`, above the finalized head `106`; the ancestor equals the finalized head, the reorg affects only provisional blocks, and the indexer rolls back blocks `107` through `110` and reapplies the replacement branch.

## Open decisions

No item blocks C-17. The indexer framework, the Postgres schema and migration tool, the runtime and module format, and the package manager remain implementation choices under `services/indexer/`, C-18, and C-32/C-33; they are not decided here.

## Test map

| Test family | Requirement IDs |
|---|---|
| Deployment inputs, source, and discovery | INDEXER-001–INDEXER-005 |
| Decoding, coverage, and transfer classification | INDEXER-006–INDEXER-015 |
| Block and event identity, order, timestamp | INDEXER-016–INDEXER-020 |
| Exactly-once, atomic commit, and idempotent projections | INDEXER-021–INDEXER-026 |
| Checkpoint, replay, and empty blocks | INDEXER-027–INDEXER-031 |
| Reorg detection, rollback, reapply, and visibility | INDEXER-032–INDEXER-038 |
| Finality depth, heads, and final marks | INDEXER-039–INDEXER-042 |
| Deterministic rebuild and CI snapshot | INDEXER-043–INDEXER-046 |
| Lag and freshness inputs | INDEXER-047–INDEXER-049 |
| RPC verification, failures, retries, halts, and observability | INDEXER-050–INDEXER-057 |
| Log hygiene, manual-edit denial, and operational errors | INDEXER-058–INDEXER-059 |
| Output availability and lifecycle states | INDEXER-064 |
| Block record and empty blocks | INDEXER-065 |
| Origin continuity and validation | INDEXER-066 |
| Canonical and non-canonical records | INDEXER-067 |
| Reorg evaluation order and finality precedence | INDEXER-068 |
| Finality configuration change and recomputation | INDEXER-069 |
| Boundaries with C-18, C-19, C-01–C-13, and C-32–C-35 | INDEXER-060–INDEXER-063 |

## References

- [Spec conventions](../README.md)
- [Capability map](../capability-map.md) — C-17
- [Glossary](../../glossary.md)
- [Clarification log](../../clarification-log.md) — Q-151–Q-156
- [Token rust settlement](../C-01-token-rust/spec.md) — C-01
- [Token ERC-20](../C-02-token-erc20/spec.md) — C-02
- [Token supply](../C-03-token-supply/spec.md) — C-03
- [Membership registry](../C-04-membership-registry/spec.md) — C-04
- [Membership supply changes](../C-05-membership-supply-changes/spec.md) — C-05
- [Treasury custody and spending](../C-06-treasury-custody-and-spending/spec.md) — C-06
- [Funding sponsorship](../C-07-funding-sponsorship/spec.md) — C-07
- [Governance proposals](../C-08-governance-proposals/spec.md) — C-08
- [Governance actions](../C-09-governance-actions/spec.md) — C-09
- [Factory community creation](../C-11-factory-community-creation/spec.md) — C-11
- [Factory genesis gas](../C-12-factory-genesis-gas/spec.md) — C-12
- [SDK core bindings](../C-13-sdk-core-bindings/spec.md) — C-13
- [Off-chain architecture](../../architecture/offchain.md)
- [Reliability and observability](../../architecture/operations.md)
- [Security and trust boundaries](../../architecture/security.md)
- [`services/indexer/constitution.md`](../../../services/indexer/constitution.md)
- [`services/api/constitution.md`](../../../services/api/constitution.md)
