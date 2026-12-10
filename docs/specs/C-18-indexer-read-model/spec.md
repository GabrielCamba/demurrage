# Indexer read model

**Status:** accepted
**Area:** INDEXER
**Requirement IDs:** INDEXER-070–INDEXER-160
**Last updated:** 2026-12-08

## Context

C-18 owns the logical read model that the indexer writes and the API serves. The chain is the source of truth; every read-model row is a reconstructable cache derived from canonical chain events. C-17 owns ingestion: it reads the chain, decodes events with the C-13 bindings, orders and keys them, commits blocks atomically, handles reorgs and finality, replays deterministically, and exposes the ingestion records, checkpoints, finality marks, and lag inputs. C-18 consumes those outputs and defines the entities, fields, keys, relations, provenance, freshness storage, and indexed schema built on top of them.

C-01–C-12 own the protocol events, their fields, their effects, their errors, their bounds, and every protocol calculation. C-13 owns the generated ABIs, event types, canonical addresses, domain types, and versioning. C-19 owns the public API: routes, queries, pagination, errors, rate limits, and public representations. C-30 owns the dashboard presentation. C-32, C-33, C-34, and C-35 own the local stack, deployment artifacts, CI gates, and cross-stack scenarios.

This spec defines what the read model contains and how each row is attributed, marked final or provisional, kept reorg-safe, projected deterministically, ordered, versioned, and bounded against its consumers. It does not define ingestion, protocol behavior, API routes, presentation, physical database design, or implementation choices.

## Scope and non-goals

In scope:

- The logical read model: entities, fields, keys, relations, provenance, freshness, and indexed schema.
- The v1 entity catalog: community and registry, member, account, balance, rust, allowance, supply, treasury, funding, proposal, vote, execution, configuration, genesis gas, and freshness and provenance metadata.
- Row-level provenance and the global and per-community freshness records.
- Final and provisional rows, and reorg-safe attribution and rollback.
- Deterministic derived values that cite their owner requirement.
- Stable keys and canonical ordering that C-19 needs for lists and pagination, without defining pagination.
- Logical schema versioning, additive change, forward-only migration, and deterministic rebuild.
- Boundaries with C-17, C-19, C-30, C-01–C-13, and C-32–C-35.
- Invariants, deterministic examples, and the INDEXER test map for the read model.

Out of scope:

- Ingestion, decoding, event identity, idempotency, reorgs, finality computation, lag, and rebuild as a mechanism; see C-17.
- Event names, fields, effects, errors, bounds, precedence, and protocol math; see C-01–C-12.
- API routes, resources, JSON, pagination, errors, rate limits, and public behavior; see C-19.
- Dashboard views, labels, charts, SEO, accessibility, and presentation; see C-30.
- DDL, Postgres column types, indexes, table or column names, concrete migrations, and code.
- Indexer framework, module format, runtime, package manager, manifests, and scaffolds.
- Wallet, relayer, keys, signing, and on-chain writes.
- New on-chain events, protocol errors, or payload types.
- Chunking, compression, API caching, CDN, and presentation-data retention.

## Actors and permissions

| Actor | Allowed | Denied |
|---|---|---|
| Indexer | Write and migrate the read model inside the C-17 block batch; recompute derived values and marks from canonical records; project time-dependent values at the indexed head timestamp | Writing outside a committed block batch; holding keys; signing; writing chain state; inventing protocol state; editing rows by hand |
| Operator | Configure deployment inputs and finality settings; trigger a rebuild; inspect freshness and reorg records; run forward-only migrations | Inserting, updating, or deleting derived rows; choosing a value; changing provenance; rewriting history |
| API | Read every entity, key, ordering, and freshness record | Writing the read model; recomputing protocol math; inventing a value that is not stored |
| Dashboard | Read the API | Reading Postgres; writing protocol state |
| E2E | Seed and read a local read model; compare it with a snapshot | Treating the read model as a source of truth; editing rows to force a pass |
| Chain | Supply authoritative blocks and logs | Delegating authority to the read model |

## State and data

This spec defines logical data, not tables or columns. Each entity is a logical row set with the stated key, fields, relations, and source. Physical schema and migrations belong to `services/indexer/`; every physical table and column maps to a requirement in this spec.

### Entity catalog

| Entity | Purpose | Key | Source owner | Derived values | History |
|---|---|---|---|---|---|
| Read-model metadata | Record the deployment identity and the logical schema version used to write the row set | Deployment identity | C-17 deployment identity; this spec | Schema version | One row per version applied |
| Community | One community and its registry entry | Chain ID and community address | C-11 `CommunityCreated` | None | None |
| Member | Current membership record of one address | Community and address | C-04 `MemberActivated`, `MemberValueChanged`, `MemberRemoved`; C-11 initial registration | Alias presence and value, status, approved value | One row per membership event |
| Account | One address's token state | Community and address | C-01, C-02, C-03 token events | Exact balance, rust remainder, settlement timestamp, projected visible balance | None |
| Allowance | One allowance owner and spender pair | Community, owner, spender | C-02 `Approval` | Stored amount, checkpoint, projected decayed allowance | None |
| Supply | One community's supply state | Community | C-01, C-03, C-05 | Total supply, exact supply, supply target, difference, uncollected rust escrow | None |
| Rust rate checkpoint | Ordered rust rate history | Community and event identity | C-01 `RustRateChanged`; C-11 initial rate | Rate in `1e-18` units | One row per checkpoint |
| Treasury | Treasury-specific accounting state | Community | C-06 `TreasurySpend`, `TreasurySynced` | Accounted balance; rust-exempt status from C-11 | None; see Treasury spend and Treasury sync |
| Treasury spend | One successful treasury outflow | Community, proposal ID | C-06 `TreasurySpend` and C-02 `Transfer` | Resulting accounted balance, spend index | One row per spend |
| Treasury sync | One reconciliation that changed the accounted balance | Community, provenance of the sync event | C-06 `TreasurySynced` | Previous and new accounted balance, observed spendable balance | One row per reconciling sync |
| Used proposal identifier | One proposal ID consumed by a treasury spend | Community, proposal ID | C-06 `TreasurySpend` | None | One row per used ID |
| Funding pool | One community's native-gas accounting and configuration | Community | C-07 `NativeDeposit`, `SponsorshipCharged`, `FundingReconciled`; C-11 registration; C-09 events | Accounted balance, cap, member limit, period, window anchor and index | Deposits, charges, reconciliations |
| Funding usage | One member's charges in one window | Community, member, window anchor and index | C-07 `SponsorshipCharged` | Usage amount, used charge keys | One row per window |
| Proposal | One governance proposal and its fixed creation data | Community, proposal ID | C-08 `ProposalCreated` | Tally, passage result, status, executed flag | None |
| Vote | One recorded vote | Community, proposal ID, voter | C-08 `VoteCast` | Choice | One row per vote |
| Execution | One successful execution | Community, proposal ID | C-08 `ProposalExecuted` | Executor, executing block | One row per execution |
| Configuration value | One governance, token, or funding parameter | Community, parameter identifier | C-11 initial configuration; C-09 configuration events | Current absolute value | One row per change |
| Configuration change | One applied configuration change | Community, parameter identifier, provenance | C-09 `GovernanceConfigurationChanged`, `FundingConfigurationChanged`, `RelayerAllowlistChanged`; C-01 `RustRateChanged` | Previous and new value, effective timestamp | One row per change |
| Relayer allowlist entry | One allowed relayer | Community, relayer address | C-11 initial allowlist; C-09 `RelayerAllowlistChanged` | Present or absent | One row per applied change |
| Genesis gas pool | Event-derived genesis gas state | Deployment identity | C-12 events; C-33 inputs only as verification | Amount, owner, pending owner, renounced flag | Deposits, allocations, amount and ownership changes |
| Genesis gas activity | One genesis gas deposit, allocation, or owner action | Deployment identity and provenance | C-12 events | Allocation amount and the remaining native balance reported by the allocation event | One row per event |
| Freshness, global | Read-model freshness for the deployment | Deployment identity | C-17 ingestion outputs | Heads, lags, freshness and projection timestamps, availability | None; one current row updated in place |
| Freshness, per community | Read-model freshness scoped to one community | Community | C-17 ingestion outputs plus community activity | Last affecting block for the community and its timestamp; heads and timestamps referenced from the global row | None; one current row updated in place |
| Reorg record | Operational record of one C-17 reorg | Deployment identity and common-ancestor provenance | C-17 reorg record | Common ancestor, orphaned blocks, replacement head, depth | One row per reorg, retained under the C-17 window |

### Field rules

- Addresses and hashes use the canonical C-13 form. Enumerations come from the closed sets in C-01–C-12; this spec defines no new enumeration value.
- Token amounts, native amounts, rust units, approved values, counts, timestamps, and identifiers are exact integers in the source width. `number`, floating point, truncation, and rounding are denied for value-bearing fields.
- Time-dependent values are projected at the projection timestamp, defined as the block timestamp of the indexed head. The timestamp is stored once in the global freshness record, and a projected value is valid only at it; projected values are never presented as live values.
- `indexed at` is the ingestion time recorded when the row was written. It is operational metadata and is excluded from the deterministic rebuild comparison.
- Provenance is embedded in every derived row: chain ID, block number, block hash, transaction hash, transaction index, log index, block timestamp, finality status, and indexed at.

### Field classes

Every value-bearing field belongs to exactly one class. The class fixes what may change after the row is first written.

| Class | Meaning | Permitted change |
|---|---|---|
| Event-derived field | A value fixed by the event that established the row, such as a creation field, an event amount, an approved value, a tally increment, a proposal's fixed creation values, a stored allowance amount and checkpoint, a settlement timestamp, or a provenance field | Changes only when a later event establishes a new value, or when a reorg rollback restores or removes the row; never changes because time passes |
| Projected field | A value computed at the projection timestamp under the owner rule, such as a visible balance, a decayed allowance, a projected treasury credit, a projected escrow, a derived proposal status, or a supply target derived from current member rows | Recomputed at every projection timestamp under INDEXER-152; the stored value is always the value at the recorded projection timestamp |
| Operational field | A value used to operate the read model, such as `indexed at`, a reorg record, or an availability state | May change on write or recomputation; excluded from the deterministic rebuild comparison where INDEXER-118 says so |

The entity catalog's current rows are updated in place under INDEXER-154. A current row keeps its key for its whole life; a history row is appended and never edited. A field whose class is not stated is denied.

### Field classification by entity

Every catalog entity is listed. A field that is not listed in its entity is denied under INDEXER-072.

| Entity | Event-derived fields | Projected fields | Operational fields |
|---|---|---|---|
| Read-model metadata | Deployment identity, schema version | None | Version application record |
| Community | Registry index, community address, module addresses, config hash, creator, name, symbol, decimals | None | Provenance |
| Member | Address, alias presence and value, status, approved value; a history row carries the event fields, including the previous and new value where the event reports them | None | Provenance |
| Account | Exact balance at the settlement timestamp, rust remainder, settlement timestamp | Visible balance, spendable balance | Provenance |
| Allowance | Stored amount, checkpoint | Decayed allowance | Provenance |
| Supply | Total supply, exact supply, stored escrow, supply target, difference | None | Provenance |
| Rust rate checkpoint | Rate, effective timestamp | None | Provenance |
| Treasury | Rust-exempt status, accounted balance | None | Provenance |
| Treasury spend | Spend index, proposal identifier, recipient, amount, resulting accounted balance | None | Provenance |
| Treasury sync | Previous accounted balance, new accounted balance, observed spendable balance | None | Provenance |
| Used proposal identifier | Proposal identifier, including zero | None | Provenance |
| Funding pool | Accounted balance, per-transaction cap, per-member rate limit, rate-limit period, window anchor, window index | None | Provenance |
| Funding usage | Member, window anchor, window index, usage amount, used charge keys | None | Provenance |
| Proposal | Creator, action type and typed action fields, member count, threshold, required yes count, creation timestamp, end timestamp, tally, executed flag | Status, passage result | Provenance |
| Vote | Voter, choice | None | Provenance |
| Execution | Executor | None | Provenance |
| Configuration value | Parameter identifier, current absolute value | None | Provenance |
| Configuration change | Parameter identifier, previous value, new value, effective timestamp | None | Provenance |
| Relayer allowlist entry | Relayer address, presence | None | Provenance |
| Genesis gas pool | Amount, owner, pending owner, renounced flag | None | Provenance |
| Genesis gas activity | Event fields, including the allocation amount and the remaining native balance the event reports | None | Provenance |
| Freshness, global | None | None | Heads, lags, freshness timestamp, projection timestamp, availability states |
| Freshness, per community | None | None | Last affecting block number, block hash, block timestamp, community reference |
| Reorg record | None | None | Deployment identity, common ancestor, orphaned blocks, replacement head, depth |

Accounted balances are event-derived: they change only through a deposit, spend, sync, charge, or reconciliation, never by the passage of time. A projected field is a view of the owner rule at the projection timestamp; it never moves value to the treasury or the escrow, because only a settlement event does that. The projection timestamp is stored once in the global freshness record; a projected field is valid only at that timestamp.

## Requirements

### Schema contract and entity catalog

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| INDEXER-070 | The read model must be a derived, reconstructable cache of chain state. Every row must be reconstructable from the C-17 canonical ingestion records and block records, and no off-chain source, operator input, API input, or current chain balance may create protocol state in it. | Dropping the read model and replaying from the replay origin reproduces every row; injecting a row with no chain source changes no served state after a rebuild; the rebuilt state matches the stored snapshot. | Planned rebuild test `test_indexer_070_derived_cache` (INDEXER-070). |
| INDEXER-071 | The read model must contain exactly the entities in the entity catalog and must not contain an entity outside it. A new entity requires a new or amended requirement in this spec and an approved change under INDEXER-141. | A schema review lists only catalog entities; a fixture entity outside the catalog fails validation; no consumer needs an entity that the catalog lacks. | Planned boundary and schema test `test_indexer_071_closed_catalog` (INDEXER-071). |
| INDEXER-072 | Every entity and every field must map to at least one requirement ID in this spec. Ad-hoc entities, ad-hoc fields, and fields without a mapped requirement are denied. | The field inventory maps each entity and field to an ID; a fixture unmapped field fails validation; a review finds no ad-hoc field. | Planned schema test `test_indexer_072_field_traceability` (INDEXER-072). |
| INDEXER-073 | Each entity must have exactly the key stated in the catalog, unique within its stated scope. A key must not be reused for different content, and a duplicate key is denied. | A duplicate key is rejected; the same key with different content fails; the key is identical after a rebuild for the same chain input. | Planned unit and invariant test `test_indexer_073_stable_keys` (INDEXER-073). |
| INDEXER-074 | Referential integrity must hold: a row that names a community, member, proposal, spend, funding pool, configuration parameter, or execution must reference an existing row of that entity. An orphan row is denied. Integrity must be evaluated over the whole atomic block batch before commit, so a parent materialized later in the same batch satisfies an earlier child row. | A child row whose parent is absent from the batch is rejected; a parent created later in the same batch satisfies the child; after a rollback no row references a removed parent; the check passes on every committed batch. | Planned invariant test `test_indexer_074_referential_integrity` (INDEXER-074). |
| INDEXER-075 | Value-bearing fields must preserve exact integers: token amounts, native amounts, rust units, approved values, counts, timestamps, and identifiers. `number`, floating point, truncation, rounding, and a narrower type are denied for these fields. | A maximum `uint256` value round-trips exactly; a `number` value is rejected by validation; no stored value is rounded or truncated. | Planned unit and boundary test `test_indexer_075_exact_integers` (INDEXER-075). |
| INDEXER-076 | Addresses, hashes, enumerations, and timestamps must use the canonical C-13 forms and the closed enumeration sets of C-01–C-12. Display formatting, checksum casing, localized text, and a new enumeration value are denied in the read model. | Canonical values are stored unchanged; a mixed-case address, a display label, or an unknown enumeration value is rejected; no field stores presentation text. | Planned boundary test `test_indexer_076_canonical_forms` (INDEXER-076). |

### Community and registry

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| INDEXER-077 | A community row must be created only from a `CommunityCreated` event emitted by the configured factory, and must record the registry index, community address, config hash, creator, membership, treasury, governance and funding addresses, name, symbol, and provenance. A shaped log from another address must create no row. | One row per creation with every field; a `CommunityCreated`-shaped log from an unrelated address creates nothing; no community is synthesized from an off-chain list. | Planned integration test `test_indexer_077_community_row` (INDEXER-077). |
| INDEXER-078 | A community row's module addresses, config hash, creator, index, name, and symbol must be immutable after creation. A conflicting re-registration must be an operational failure that follows the C-17 registration-conflict halt, and the read model must not keep the first or last registration. | A re-registration with different module addresses halts ingestion; the existing row is unchanged; no second row is created. | Planned failure test `test_indexer_078_immutable_community` (INDEXER-078). |
| INDEXER-079 | No entity row may exist for a community address that has no community row. The read model must not synthesize a community from a module address, a name, a symbol, or an event that precedes discovery. | A row naming an unregistered community is rejected; a module address alone creates no community; no committed batch writes a community-scoped row without the community row in the same or an earlier batch. | Planned invariant test `test_indexer_079_known_community` (INDEXER-079). |
| INDEXER-080 | The community row must store the immutable token metadata fixed at creation: name, symbol, and `decimals` equal to 18. There must be no update path, and a metadata change that has no defined event must never appear. | Name, symbol, and 18 decimals match the creation event; no operation or event changes them; a rebuild reproduces them. | Planned integration test `test_indexer_080_token_metadata` (INDEXER-080). |

### Member

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| INDEXER-081 | The member entity must hold one current row per community and address, keyed by address, with the alias presence and value, the active or inactive status, the current approved member value, and provenance. The address is the identity; the alias is never a key. | An active and an inactive record expose the expected fields; two rows for one address are rejected; an alias resolves to at most one address through the member entity. | Planned unit test `test_indexer_081_member_row` (INDEXER-081). |
| INDEXER-082 | Member state must be derived from the C-04 membership events and the C-11 initial registration. An add of a non-member creates one active row; a rejoin updates the existing row and creates no second row; a removal sets the row inactive with a zero current approved value and a retained alias. | An add creates one row; a rejoin updates the same key; a removal leaves one inactive row with value zero and the alias retained; the row count never grows on rejoin. | Planned integration test `test_indexer_082_member_transitions` (INDEXER-082). |
| INDEXER-083 | The community must store the active member count and the total active approved member value, and both must equal the count and the sum of the member rows whose status is active. An inactive member contributes zero. | After each add, rejoin, value change, and removal, the stored count and total equal the active rows; a mismatch is an operational failure at commit. | Planned invariant test `test_indexer_083_active_aggregates` (INDEXER-083). |
| INDEXER-084 | Every membership event must create one append-only history row carrying the event's fields, including the previous and new approved value where the event carries them, and the addresses the event reports. A later event must add a row and must not rewrite a prior history row. | A value change creates one history row with the previous and new value; a rejoin adds an activation row and no removal row; a prior row is unchanged by later events. | Planned history test `test_indexer_084_member_history` (INDEXER-084). |

### Account, balance, rust, and allowance

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| INDEXER-085 | The account entity must hold one row per community and address, created by the first event that changes that address's balance. A recorded row must store exactly the exact balance at its settlement timestamp, the settlement timestamp, the rust remainder, the projected visible balance, the projected spendable balance, and provenance. An address with no row denotes a zero balance. | An unseen address has no row and reads as zero; the first balance-affecting event creates one row; the stored field list matches this requirement; a duplicate row is rejected. | Planned unit test `test_indexer_085_account_row` (INDEXER-085). |
| INDEXER-086 | Time-dependent values, including the visible balance, the spendable balance, the decayed allowance, and the proposal status and passage result, must be recomputed at the projection timestamp, which is the block timestamp of the indexed head, and stored under that single timestamp. A projection is a view of the owner rule: it must not change any event-derived field, credit the treasury, change the escrow, or change total supply. Every account, allowance, and proposal uses the same global projection timestamp. | Two rebuilds with the same head produce the same projected values; a later head recomputes them without changing event-derived fields; a projection never creates a treasury credit or an escrow change; every projected field is valid at the stored global projection timestamp. | Planned deterministic test `test_indexer_086_projection_timestamp` (INDEXER-086). |
| INDEXER-087 | The account and supply entities must store the rust state derived from C-01 events: the rust remainder per account, the uncollected rust escrow per community, and the ordered rate checkpoints. The read model must not invent a rate checkpoint or an escrow value that no event supports. | A settlement updates the exact balance, settlement timestamp, remainder, treasury credit, and escrow from the event; the escrow stays below one base unit after a payout; no checkpoint exists without a rate event or the creation rate. | Planned integration test `test_indexer_087_rust_state` (INDEXER-087). |
| INDEXER-088 | The allowance entity must hold one row per community, owner, and spender, with the stored base-unit amount, its checkpoint, the projected decayed allowance, and provenance. A zero allowance is allowed as a row, no allowance value may be treated as an infinite sentinel, and the projected decayed value must follow C-02. | An approval creates or updates one row; a maximum-value allowance is stored as a finite value; a query-time projection decays the value; a self or zero delegated spend leaves the stored amount and checkpoint unchanged. | Planned unit test `test_indexer_088_allowance_row` (INDEXER-088). |
| INDEXER-089 | Balance and allowance rows must change only through the C-01, C-02, and C-03 events and their defined settlements. A burn must not change an allowance row, a plain transfer must not change an allowance row, and a transfer, mint, or burn must change only the accounts its event and settlement affect. | A burn leaves every allowance row unchanged; a plain transfer leaves allowances unchanged; only the event's counterparties and settlement parties change; no other mutation path exists. | Planned invariant test `test_indexer_089_balance_mutation_paths` (INDEXER-089). |
| INDEXER-090 | The treasury address and every other holder must use the same account entity. The read model must not keep a second token-balance truth for the treasury, the funding pool, or the factory, and the treasury entity must not duplicate a spendable balance. | The treasury has exactly one account row; the treasury entity exposes no second balance; a rebuild reproduces the same balance from the same events. | Planned invariant test `test_indexer_090_single_balance_truth` (INDEXER-090). |

### Supply

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| INDEXER-091 | Total supply must be derived from the C-03 mint and burn events and stored in base units. It must not be derived from the sum of stored balances, and a transfer must not change it. | A mint increases and a burn decreases total supply by exactly the event amount; a transfer leaves it unchanged; the stored value matches the latest event. | Planned unit test `test_indexer_091_total_supply` (INDEXER-091). |
| INDEXER-092 | Exact supply conservation must hold over event-derived state after every commit: total supply times `10^18` must equal the sum of the stored exact balances plus the stored uncollected rust escrow under C-01 TOKEN-033. Projected values are excluded from the check, and their sum is allowed to be below total supply while rust is pending settlement. A mismatch at commit is an operational failure. | The invariant holds after transfers, settlements, mints, and burns; an injected mismatch stops the commit; a projection does not change the result; the check runs on every commit. | Planned invariant test `test_indexer_092_exact_supply` (INDEXER-092). |
| INDEXER-093 | The supply target must equal the sum of active approved member values and must equal the aggregate stored under INDEXER-083. The read model must store the supply target and the difference between total supply and the supply target. | The target equals the active total after each transition; the difference is zero without forgiveness and equals the forgiven sum after a capped burn; no other value is stored as the target. | Planned invariant test `test_indexer_093_supply_target` (INDEXER-093). |
| INDEXER-094 | The read model must not keep a surplus accumulator or a community-level forgiven amount. A forgiven amount may be stored only as a field of the burn event history row that reports it, and a later mint must not offset it. | No community-level row stores forgiveness; a capped burn stores the forgiven amount only on its event row; a later mint increases total supply without reading that field. | Planned boundary test `test_indexer_094_no_surplus_accumulator` (INDEXER-094). |

### Treasury

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| INDEXER-095 | The treasury entity must store the C-06 accounting state: the accounted balance and the rust-exempt status fixed at creation. It must not duplicate the spendable or exact balance, which are the treasury address's account row, and it must not store any other asset. | Accounted balance matches the latest `TreasurySpend` or reconciling `TreasurySynced`; the treasury has no second balance field; no native or foreign-token value appears. | Planned integration test `test_indexer_095_treasury_state` (INDEXER-095). |
| INDEXER-096 | Every successful treasury spend must create one append-only spend row keyed by community and proposal identifier, carrying the spend index in success order, the recipient, the amount in base units, the resulting accounted balance, and provenance. | A spend creates one row with every field; the index follows success order; a denied spend creates no row; a row is never rewritten. | Planned event test `test_indexer_096_spend_row` (INDEXER-096). |
| INDEXER-097 | The used proposal identifier entity must contain one row per proposal identifier spent by a treasury, unique per community. The identifier has no reserved value, so zero is stored like any other, and a duplicate is denied. | A spend records its identifier including zero; a second row for the same identifier is rejected; the set survives a rebuild. | Planned unit and boundary test `test_indexer_097_used_proposal_ids` (INDEXER-097). |
| INDEXER-098 | The accounted balance must change only through a successful `TreasurySpend` and a `TreasurySynced` that reports a difference. A reconciling sync must create one history row under INDEXER-151, a no-op sync must create no row and change no value, and an inbound transfer, rust credit, escrow payout, burn debit, or factory action must not change it. | A spend and a reconciling sync change the value and each creates its history row; a no-op sync creates nothing; an unsolicited transfer changes the account row but not the accounted balance. | Planned invariant test `test_indexer_098_accounted_paths` (INDEXER-098). |

### Funding

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| INDEXER-099 | The funding pool entity must store the native-gas accounting state and configuration derived from C-07 and C-09: the accounted balance, per-transaction cap, per-member rate limit, rate-limit period, window anchor, and window index. It must not store the actual native balance, which is chain state and is not derivable from events alone. | Accounted balance and configuration match the events; no actual-native-balance field exists; a forced native entry creates no read-model value. | Planned boundary test `test_indexer_099_funding_state` (INDEXER-099). |
| INDEXER-100 | Funding usage must be stored per community, member, window anchor, and window index, equal to the sum of that member's successful sponsorship charges in that window. A charge executed after a period change must be recorded under the new anchor and window index, and a period change alone must create no usage row. The read model must not recompute usage from the current configuration. | Two charges in one window sum in one row; a charge after a period change starts a row under the new anchor; a period change alone creates no row; a prior window row is unchanged; a charge in another community does not affect the row. | Planned integration test `test_indexer_100_funding_usage` (INDEXER-100). |
| INDEXER-101 | Every positive native deposit, successful sponsorship charge, and reconciling FundingReconciled event must create one append-only funding activity row carrying the event's fields, including the charge key, window anchor, and window index. A zero deposit, a no-op reconciliation, and a denied charge must create no row. | Each positive event creates one row with its fields; zero and no-op events create nothing; a denied charge leaves no row; used charge keys are queryable from the rows. | Planned event test `test_indexer_101_funding_activity` (INDEXER-101). |
| INDEXER-102 | The read model must not store a withdrawal, budget reservation, pending sponsorship, expiry, or preflight state, and must not represent funding as a token balance. | No such entity or field exists; a preflight creates no row; funding values never appear in a token-amount field. | Planned boundary test `test_indexer_102_no_funding_reservation` (INDEXER-102). |

### Proposal, vote, and execution

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| INDEXER-103 | The proposal entity must store one row per community and proposal identifier with the fields fixed by `ProposalCreated`: creator, action type, decoded action fields, member count `N`, threshold percentage, required yes count, creation timestamp, end timestamp, and provenance. | Each field equals the creation event; a second row for the identifier is rejected; the action appears as typed fields. | Planned event test `test_indexer_103_proposal_row` (INDEXER-103). |
| INDEXER-104 | The proposal status and passage result must be derived under C-08 and stored as projected fields at the projection timestamp, together with the stored tally, the executed flag, and the fixed creation values. They must not be editable independently and must never contradict those fields, and a status change caused only by time must update the projected fields without creating a new proposal row. | A proposal reads `voting` before its end and `approved` or `rejected` at its end with no new row; an executed proposal reads `executed`; the passage result remains `approved`; no stored status contradicts the stored tally or timestamps. | Planned unit and boundary test `test_indexer_104_derived_status` (INDEXER-104). |
| INDEXER-105 | Every successful vote must create one immutable row keyed by community, proposal identifier, and voter, carrying the choice. A second row for the same pair is denied, and a vote is never changed or removed. | Each vote creates one row; a repeated vote creates no second row; a choice is immutable across later events and rebuilds. | Planned unit test `test_indexer_105_vote_rows` (INDEXER-105). |
| INDEXER-106 | Every successful execution must create at most one execution row per proposal, carrying the executor and the executing block provenance. A denied or reverted execution must create no row, and a second successful execution is impossible. | One row per executed proposal; a reverted attempt leaves none; a duplicate is rejected. | Planned integration test `test_indexer_106_execution_row` (INDEXER-106). |
| INDEXER-107 | The proposal action must be stored as the typed C-09 fields only: target address, alias, approved value, recipient, amount, parameter identifier, scalar value, allowlist operation, or relayer address as the action type requires. Free text, a description, arbitrary calldata, an arbitrary call target, and a selector are denied. | Each action type stores exactly its fields; a free-text or calldata field is absent and rejected; no proposal row carries presentation text. | Planned boundary test `test_indexer_107_typed_action` (INDEXER-107). |
| INDEXER-108 | The member count `N`, threshold percentage, required yes count, creation timestamp, end timestamp, and tally must be stored as the values fixed at creation and updated only by valid votes. They must not be recomputed from the current membership or the current configuration. | A later join, removal, or configuration change leaves them unchanged; the tally counts yes, no, and abstain from the vote rows; a rebuild reproduces the fixed values. | Planned invariant test `test_indexer_108_fixed_proposal_values` (INDEXER-108). |

### Configuration

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| INDEXER-109 | The configuration value entity must hold exactly one current row per community and parameter identifier in the closed C-09 set, with the current absolute value and provenance. It must hold no row for a name, symbol, decimals, module address, protocol owner, or genesis gas amount. | Each C-09 identifier has one row; the initial values come from creation; an unknown identifier is rejected; no metadata field appears as a configuration parameter. | Planned unit and boundary test `test_indexer_109_configuration_values` (INDEXER-109). |
| INDEXER-110 | Every applied configuration change, including a governance scalar change, a funding scalar change, a relayer allowlist add or remove, and a rust rate change, must create one append-only history row carrying the parameter identifier, the previous value, the new value, the effective timestamp, and provenance. A same-value change must create a row, and no change row may be rewritten. Two events at different log positions are distinct rows even when they carry the same values or the same effective timestamp, and the read model must not deduplicate them. | A change creates one row with previous and new values; a same-value change creates a row with equal values; two identical-looking events create two rows; subsequent changes add rows and preserve earlier ones. | Planned event test `test_indexer_110_configuration_history` (INDEXER-110). |
| INDEXER-111 | The rust rate history must be stored as one checkpoint row per creation rate and per `RustRateChanged` event, keyed by the event identity, and the relayer allowlist must be stored as one row per entry applied from creation and every allowlist change. Two rate checkpoints that share an effective timestamp must remain distinct rows and must not be merged, and the current rate must be the checkpoint last in canonical order. The rates must be exact integers in `1e-18` units, and the allowlist must have no duplicate or zero entry. | Each rate event adds a checkpoint; two events with the same effective timestamp produce two rows ordered by consensus order; the current rate is the last checkpoint in canonical order; each allowlist add and remove applies to the entry set; a zero or duplicate entry is rejected. | Planned integration test `test_indexer_111_rate_and_allowlist` (INDEXER-111). |

### Genesis gas

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| INDEXER-112 | The genesis gas pool entity must store the amount, owner, pending owner, and renounced flag that C-12 events report. It must not store a current native balance, a native balance derived from events, or a value that only a C-33 deployment input establishes and no event reports, including the immutable minimum and maximum. A row may be absent before the first C-12 event, and absence must not be served as zero. | Values match the events; no current-native-balance field exists; minimum and maximum are not stored; before the first event no row is served and absence is not zero. | Planned boundary test `test_indexer_112_genesis_state` (INDEXER-112). |
| INDEXER-113 | Every genesis gas deposit, allocation, amount change, nomination, acceptance, and renunciation must create one append-only activity row with the event's fields and provenance, including the remaining native balance that the allocation event reports, which is an event field and not a stored balance of the pool. An allocation row must reference the community and funding pool it credits. | Each event creates one row with its fields; the allocation row carries the reported remaining balance; an allocation references its community and funding row; no row exists without an event. | Planned event test `test_indexer_113_genesis_activity` (INDEXER-113). |
| INDEXER-114 | Genesis gas values must be derived only from C-12 events and the C-11 creation request. The read model must not implement or expose a protocol-owner decision, must not choose an allocation amount, and must not allocate to a community without a matching creation. | No owner-action path exists; the allocation amount equals the reported event amount; an allocation without a creation is rejected. | Planned boundary test `test_indexer_114_genesis_boundary` (INDEXER-114). |

### Provenance

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| INDEXER-115 | Every derived row must carry the complete provenance: chain ID, block number, block hash, transaction hash, transaction index, log index, block timestamp, finality status, and indexed at. A row missing any field is denied. | Each row carries all nine fields; a fixture missing one field fails validation; the values equal the source ingestion record. | Planned unit test `test_indexer_115_row_provenance` (INDEXER-115). |
| INDEXER-116 | Rows whose source is a creation, configuration, or operational event must carry that event's provenance. A field established without a distinct event, such as the fixed token decimals, must be attributed to the creating event that established it. No entity row may exist without provenance. | A configuration row carries its change event's provenance; the decimals field is attributed to the creation event; a row without provenance is rejected. | Planned unit test `test_indexer_116_attribution` (INDEXER-116). |
| INDEXER-117 | Every row must carry exactly the finality status that C-17 assigns to its block: final when the block is at or below the finalized head, otherwise provisional. C-18 must not compute finality from a different rule, and a third value is denied. | A row's mark equals the C-17 status for its block; a commit and a reorg update it; no other status is stored. | Planned finality test `test_indexer_117_finality_marks` (INDEXER-117). |
| INDEXER-118 | `indexed at` must be operational metadata: it must be excluded from the deterministic rebuild comparison and must not affect any key, order, derived value, mark, or freshness output. | Two runs with different ingestion times produce identical rows under the comparison; changing `indexed at` changes no derived value or order. | Planned deterministic test `test_indexer_118_indexed_at` (INDEXER-118). |

### Freshness

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| INDEXER-119 | The global freshness record must store the indexed head, finalized head, provisional head, ingestion lag, finality lag, freshness timestamp, projection timestamp, and an explicit logical availability state for every output, using the C-17 values without recomputation. The availability state is stored and is not inferred from a numeric value. | Every output carries its availability state; an available output carries its value; the values equal the C-17 outputs; the freshness timestamp is the indexed head block timestamp; the projection timestamp equals it. | Planned integration test `test_indexer_119_global_freshness` (INDEXER-119). |
| INDEXER-120 | The per-community freshness record must store only the last committed block that affected the community, its block hash, and that block's timestamp, and the community key. It must not store a copy of any global head, lag, freshness timestamp, or projection timestamp; a read composes the per-community record with the single global freshness record. A block affects a community when it contains an ingestion record emitted by one of the community's protocol addresses, the community's creation event, or a genesis allocation that credits the community's funding pool. A community with no affecting block must report unavailable after a rollback as well. | An affecting block advances the record; an unrelated or empty block does not; a genesis allocation advances it; no global value is duplicated; a read composes both records; a rollback restores the prior affecting block or unavailable. | Planned integration test `test_indexer_120_community_freshness` (INDEXER-120). |
| INDEXER-121 | An unavailable freshness output must be distinct from zero and from every block number. A sentinel zero, a negative value, and a fabricated timestamp are denied. | Before the first commit, every output that C-17 marks unavailable is stored as unavailable; it is never stored as zero; a sentinel is rejected. | Planned boundary test `test_indexer_121_unavailable` (INDEXER-121). |
| INDEXER-122 | The freshness records must be part of the same atomic block commit that C-17 INDEXER-024 defines, written with the block batch they describe. They must never be ahead of the committed rows, and after an ingestion halt they must remain at the last committed checkpoint. | A failed batch leaves freshness unchanged; a successful batch advances it atomically with its rows; a halt serves the checkpoint freshness and no later value. | Planned invariant test `test_indexer_122_freshness_atomic` (INDEXER-122). |
| INDEXER-123 | This spec must store freshness only. It must define no API representation, cache header, response field name, route, or display format for freshness; C-19 exposes it and C-30 presents it. | The spec contains no route, response field, cache header, or display format; the stored values are complete for C-19 to expose. | Planned boundary test `test_indexer_123_freshness_boundary` (INDEXER-123). |

### Finality and provisional rows

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| INDEXER-124 | Finality marks must equal the C-17 status for the row's block and must not be computed from a chain-specific finality tag, a block-confirmations heuristic, or a per-community rule. C-18 must not introduce a second finality rule. | Two deployments with different depths produce marks that match C-17; no chain tag is read; no second rule exists. | Planned finality test `test_indexer_124_marks_from_heads` (INDEXER-124). |
| INDEXER-125 | Provisional rows must be stored once and served with their provisional mark. They must not be hidden, deleted, duplicated into a separate provisional copy, or presented as final. | A provisional row is readable and marked; no duplicate provisional copy exists; a final and a provisional row are distinguishable by their stored mark. | Planned unit test `test_indexer_125_provisional_rows` (INDEXER-125). |
| INDEXER-126 | A finality depth change must recompute the marks under C-17 INDEXER-069 without changing any row content, key, or provenance. The recomputation must not trigger or require a projection recomputation, because the indexed head and the projection timestamp do not change; if projected fields are recomputed anyway, the values must be identical. A recomputation that contradicts a recorded finality violation or a non-canonical record must halt. | A depth increase and decrease update marks only; row content and projected values are unchanged; a contradictory recomputation halts. | Planned finality test `test_indexer_126_recompute_marks` (INDEXER-126). |

### Reorg safety

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| INDEXER-127 | A C-17 reorg rollback must restore every affected read-model row to its state at the common ancestor or remove it, atomically. After the rollback, every projected field must be recomputed at the common ancestor's block timestamp before any replacement block is applied, and no projection from a removed head may remain served. A partial rollback is denied. | After a rollback every row equals its ancestor value and every projected field is valid at the ancestor timestamp; removed rows are absent; no projection from the old head is served; a rebuild from the ancestor matches. | Planned reorg test `test_indexer_127_rollback_rows` (INDEXER-127). |
| INDEXER-128 | After a rollback no read-model row may reference a block that is no longer canonical. Every row's provenance must resolve to a canonical block record, and an orphan row is an operational failure. A rollback that removes a community's creation must remove the community row, every row scoped to that community, and its per-community freshness row, so no community survives whose creation is not canonical. | A rolled-back block leaves no referencing row; the integrity check detects an orphan; a rolled-back creation leaves no community-scoped row or community freshness row; a replacement block's rows reference the replacement hash. | Planned invariant test `test_indexer_128_no_orphans` (INDEXER-128). |
| INDEXER-129 | A reorg record must be stored as an operational entity in the catalog under INDEXER-159 and must not appear as a protocol entity, a community history row, or a served protocol value. | The reorg record is inspectable; it creates no protocol row; no entity outside the catalog represents it. | Planned boundary test `test_indexer_129_reorg_metadata` (INDEXER-129). |
| INDEXER-130 | Replacement blocks must create new rows with the replacement block's provenance. A rolled-back row must never become canonical again, and a re-included event with the same identity must be represented by the new row. | Replacement rows carry the replacement hash; the old row is absent or non-canonical; a re-included key appears once under the new provenance. | Planned reorg test `test_indexer_130_replacement_rows` (INDEXER-130). |

### Derived values

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| INDEXER-131 | Every derived value must be a deterministic function of canonical C-17 ingestion records and the block records only. The read model must not read the current chain state, a wall clock, a run identifier, a host name, or an ingestion time, and must not use a non-deterministic iteration order. | With current-state reads and ambient time disabled, the rebuild matches the snapshot; two runs produce identical derived values; an unordered iteration cannot change a value. | Planned deterministic test `test_indexer_131_derived_inputs` (INDEXER-131). |
| INDEXER-132 | Every derived value and every derived entity must cite the owner requirement of C-01–C-12 that defines it. This spec must not define a new formula, a new precedence, a new bound, or a new protocol error. | The mapping lists an owner for every derived value; a derived value without an owner fails review; no formula or bound appears in this spec. | Planned boundary test `test_indexer_132_owner_citation` (INDEXER-132). |
| INDEXER-133 | A derived row must not be inserted, updated, or deleted by hand. A correction must be a replay or a rebuild, and an operator write outside a migration must be denied. | No manual write path exists; a rebuild corrects a fixture corruption; an operator update attempt is rejected. | Planned access-control test `test_indexer_133_no_manual_edits` (INDEXER-133). |
| INDEXER-134 | The read model must store every value C-19 needs. The API must not recompute a stored value, and a required value that is not stored is a C-18 gap to be specified here, not an API calculation. | Every API-served value traces to a stored row and requirement; no API computation reproduces a formula; a missing value fails review. | Planned boundary test `test_indexer_134_no_api_math` (INDEXER-134). |

### Keys and ordering

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| INDEXER-135 | The canonical order must be block number, then transaction index, then log index. Rows that share one log must use a documented deterministic sub-order based on the entity kind or a fixed field set, and the order must not depend on RPC response order, arrival time, transaction hash, address, or insertion time. | A shuffled RPC response yields the canonical order; two rows sharing a log have a stable documented order; the order is identical after a rebuild. | Planned ordering test `test_indexer_135_canonical_order` (INDEXER-135). |
| INDEXER-136 | Every key must be stable across rebuilds for the same chain input and must be derivable from chain position or a reported event identifier rather than a non-deterministic counter. | Two rebuilds produce the same keys; a key derived from insertion order fails the comparison; a proposal identifier equals the event's reported identifier. | Planned deterministic test `test_indexer_136_key_stability` (INDEXER-136). |
| INDEXER-137 | History rows must be append-only: a later event adds a row, and a prior history row must not be edited or deleted except by a reorg rollback under INDEXER-127. | A later event leaves earlier rows unchanged; a delete outside a rollback is rejected; a rollback removes only affected rows. | Planned invariant test `test_indexer_137_history_append_only` (INDEXER-137). |
| INDEXER-138 | The read-model schema must contain no API-shaped field: no route or resource name, cursor, page size, response envelope, HTTP status, presentation label, chart, or locale field. C-18 provides keys and order; C-19 defines pagination. | A schema review finds no API-shaped field; the ordering is sufficient for a cursor without storing one; no label or chart field exists. | Planned boundary test `test_indexer_138_no_api_shape` (INDEXER-138). |

### Schema evolution

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| INDEXER-139 | The logical schema version must be stored in read-model metadata together with the deployment identity. Every row set must be attributable to one version, and a rebuild must record the version it used. | The metadata names the version and deployment; a rebuild records the same version for the same input; a row set without a version is rejected. | Planned schema test `test_indexer_139_schema_version` (INDEXER-139). |
| INDEXER-140 | An additive change, such as a new entity, a new optional field, or a new history row type, must be allowed through a forward-only migration that preserves existing rows and does not rewrite history destructively. | An additive migration preserves every existing row and derived value; a migration that rewrites history is denied; the version advances once. | Planned migration test `test_indexer_140_additive_change` (INDEXER-140). |
| INDEXER-141 | A breaking change to an entity, field, key, or derived value requires a new or amended requirement in this spec, an ADR when it changes a locked decision, and a C-19 update before it is applied. A destructive migration requires an ADR and a backup. | A breaking change without the spec and C-19 update is denied; a destructive migration without an ADR and backup is denied; the approved change is versioned. | Planned boundary test `test_indexer_141_breaking_change` (INDEXER-141). |
| INDEXER-142 | A rebuild from the replay origin must reproduce identical event-derived fields, keys, finality marks, freshness outputs, schema version, and projected values at the same projection timestamp. CI must compare it with a stored snapshot; C-17 INDEXER-043 and INDEXER-046 define the rebuild and the snapshot obligation, and C-34 owns the gate configuration. The comparison must exclude `indexed at` under INDEXER-118. | The rebuild matches the snapshot; a tampered row, value, key, mark, or freshness fails; the comparison records and uses one projection timestamp; the `indexed at` difference is ignored. | Planned rebuild and CI test `test_indexer_142_rebuild_snapshot` (INDEXER-142). |

### Boundaries

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| INDEXER-143 | C-17 must own ingestion, the block and ingestion records, checkpoints, finality computation, lag inputs, reorg resolution, and rebuild as a mechanism. C-18 must consume those outputs and must not redefine, duplicate, or replace them. | The spec defines no ingestion, checkpoint, reorg algorithm, or finality formula; the freshness values come from C-17; a review finds only consumption. | Planned boundary test `test_indexer_143_ingestion_boundary` (INDEXER-143). |
| INDEXER-144 | C-19 must own routes, resources, query parameters, pagination, cursors, errors, rate limits, caching, and public representations. C-18 must provide entities, fields, stable keys, canonical order, and freshness without defining any of them. | The spec contains no route, cursor, page size, error envelope, or representation; C-19 can build its resources from the catalog and order. | Planned boundary test `test_indexer_144_api_boundary` (INDEXER-144). |
| INDEXER-145 | C-30 must own dashboard views, labels, charts, SEO, accessibility, and layout. C-18 must not define a presentation field, a label, a chart series, or a display rule. | No presentation field or label appears; the read model supplies values and provenance only; C-30 needs no read-model change. | Planned boundary test `test_indexer_145_dashboard_boundary` (INDEXER-145). |
| INDEXER-146 | C-01–C-12 must own every event, field, effect, error, bound, precedence, and protocol calculation. C-18 must project them, cite the owner, and must not redefine a rule or define a new one. | Every projected field cites an owner; no event or error is redefined or added; a value with no owner fails review. | Planned boundary test `test_indexer_146_protocol_boundary` (INDEXER-146). |
| INDEXER-147 | C-13 must own the generated ABIs, event types, canonical address and hash forms, domain types, and version identity. C-18 must use them and must not hand-write a binding, an address form, or a type projection. | A source review finds no hand-written binding or alternate address form; the canonical forms match C-13; the ABI version is carried from C-17. | Planned boundary test `test_indexer_147_sdk_boundary` (INDEXER-147). |
| INDEXER-148 | C-32 must own the local stack, C-33 the deployment artifacts and schema-version inputs, C-34 the CI gates, and C-35 the cross-stack scenarios. C-18 must not define a stack, a deployment step, a CI configuration, or an E2E scenario. | The spec contains no stack, deployment step, CI configuration, or E2E scenario; the deployment identity and schema version are inputs; the CI snapshot obligation is delegated to C-34. | Planned boundary test `test_indexer_148_infra_boundary` (INDEXER-148). |

### Security and operations

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| INDEXER-149 | The read model must be written by an indexer that holds no key, signs nothing, writes no chain state, and emits no on-chain event. C-18 must define no protocol error; a read-model failure is an operational failure. | No key, signature, or on-chain write path exists; no protocol error is defined; a failure halts or rejects the batch. | Planned security and boundary test `test_indexer_149_no_keys_or_writes` (INDEXER-149). |
| INDEXER-150 | The read model and its logs must contain no secret, private key, mnemonic, API key, RPC credential, or production data. Wallet addresses, member aliases, and proposal content are public read-model data but must not be copied into structured logs or telemetry without an approved ADR. | A log and secret scan finds no prohibited value; public data may be stored in the read model; a fixture prohibited value in a log is rejected. | Planned security test `test_indexer_150_data_hygiene` (INDEXER-150). |

### Clarified edge cases

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| INDEXER-151 | Every `TreasurySynced` event that changes the accounted balance must create one append-only treasury sync row keyed by the community and the event identity of block number, transaction hash, and log index, carrying the previous accounted balance, the new accounted balance, the observed spendable balance, and provenance. A no-op sync must create no row. | A reconciling sync creates one row with the three values; a no-op sync creates none; an immediate second sync on the same state creates none. | Planned event test `test_indexer_151_treasury_sync_row` (INDEXER-151). |
| INDEXER-152 | On every committed block that advances the indexed head, the read model must recompute every projected field for every entity that has one, at the new projection timestamp, in the same atomic block batch. A batch that cannot complete the recomputation must not commit, and the read model must never serve a projected field computed at an older timestamp while reporting a newer head. | A block with no events in a community still advances that community's projected balances; every projected field carries the new timestamp; a failed recomputation commits nothing; no mixed projection timestamps are served. | Planned integration test `test_indexer_152_projection_recompute` (INDEXER-152). |
| INDEXER-153 | Every value-bearing field must have the class stated for it in the field classification table, and a field that is not listed for its entity is denied. An event-derived field changes only when a later event establishes a new value or a reorg restores or removes the row; a projected field may change only by recomputation at a new projection timestamp; an operational field changes only on write or recomputation. A write that changes a field outside its class is denied. | Every catalog field has a class; an unlisted field is rejected; a recomputation never changes a settlement timestamp or a stored allowance amount; a later event changes an event-derived field; a write that violates the class is rejected. | Planned invariant test `test_indexer_153_field_classes` (INDEXER-153). |
| INDEXER-154 | A current row must be updated in place and keep its key for its whole life. When several events in one block affect the same current row, the row must equal the result of applying them in consensus order, must carry the provenance of the last affecting event, and must not expose an intermediate state; each affecting event still creates its own history row where the catalog defines one. | Two transfers in one block leave the final balance and the later event's provenance; history rows exist for both events; no intermediate balance is served; the key is unchanged. | Planned integration test `test_indexer_154_current_rows` (INDEXER-154). |
| INDEXER-155 | A value that only a C-33 deployment input establishes, and that no C-12 event reports, must not be stored as read-model state. A deployment input may be used only to verify an event-reported value. Verification must run at ingestion startup and at every rebuild before any row is served, and again when the first event reporting that value commits; a mismatch must stop startup or reject the batch, and must not be resolved by preferring the input or the event silently. | The immutable minimum and maximum are not stored; a matching event is accepted; a mismatch stops startup or rejects the batch at the reporting event; the input never overwrites an event value. | Planned boundary test `test_indexer_155_deployment_inputs` (INDEXER-155). |
| INDEXER-156 | Every freshness output must carry an explicit availability discriminant: available with its value, or unavailable with no value. The state must be stored, not inferred from a numeric value; unavailable must not be encoded as zero, a negative number, a block number, or an empty value, and an available output must always carry its value. | Before the first commit, outputs are unavailable and not zero; an available output carries a value; an unavailable output has no value; a sentinel encoding is rejected. | Planned boundary test `test_indexer_156_availability_state` (INDEXER-156). |
| INDEXER-157 | An identifier whose owner rule defines no reserved or sentinel value must be stored as a value, including zero. Proposal identifiers, vote keys, treasury spend proposal identifiers, and funding charge keys must not treat zero as absent, invalid, or a null marker. | A proposal with identifier zero, a vote on it, a spend with identifier zero, and a charge with a zero key are stored and served; no component treats zero as missing. | Planned boundary test `test_indexer_157_zero_identifiers` (INDEXER-157). |
| INDEXER-158 | When a projection input is outside the owner rule's domain, including a projection timestamp earlier than a settlement timestamp, or when a projected computation would exceed the owner's numeric domain, the result must be an operational failure. The read model must not clamp, wrap, round, or store a substituted value, and the batch must not commit. | A settlement timestamp after the projection timestamp stops the batch; a projected overflow stops the batch; no wrapped or clamped value is stored. | Planned failure and boundary test `test_indexer_158_projection_domain` (INDEXER-158). |
| INDEXER-159 | The reorg record must be keyed by the deployment identity, the common-ancestor block number and hash, and the replacement head block number and hash, must be unique per reorg, and must carry the common ancestor, the orphaned block numbers and hashes, the replacement chain head, and the depth that C-17 reports. It must be retained for at least the C-17 retained reorg window and must never be served as protocol state. | One row per reorg with the C-17 fields; a duplicate key is rejected; the row is retained for the window; it appears in no protocol entity or community history. | Planned reorg test `test_indexer_159_reorg_record` (INDEXER-159). |
| INDEXER-160 | Where a C-01–C-12 event reports a previous value or owner, that reported value must equal the value the read model holds at that point. A mismatch is an operational failure: the batch must be rejected, the held value must not be overwritten, and the read model must not invent a predecessor or substitute a zero. When the read model holds no value for the subject, the event may establish the new value without a predecessor comparison. | An event whose reported previous value differs from the held value rejects the batch; a matching event applies; with no held value the event establishes the new value; no predecessor is invented. | Planned invariant test `test_indexer_160_predecessor_consistency` (INDEXER-160). |

## Errors and events

C-18 defines no on-chain event and no protocol error. Its failures are operational and leave the last committed read model as the served state. The following failure classes are the read-model operational surface; their names are not protocol errors and must not be returned to protocol consumers as contract errors.

| Failure class | Condition | State after failure |
|---|---|---|
| Unmapped entity or field | An entity or field has no requirement ID, or an entity is outside the catalog. | The batch is rejected; no partial row set is committed. |
| Missing or duplicate key | An entity row lacks its key, or two rows share a key in the same scope. | The batch is rejected; the existing row is intact. |
| Referential orphan | A row names a community, member, proposal, spend, funding pool, parameter, or execution that does not exist. | The batch is rejected; no orphan is committed. |
| Incomplete provenance | A derived row lacks one or more provenance fields. | The batch is rejected; the row is not written. |
| Prohibited numeric value | A value uses `number`, floating point, a truncated or narrowed type, or a rounded amount. | The batch is rejected; no value is coerced. |
| Projection or conservation mismatch | A projected value disagrees with the owner rule, or exact supply conservation fails at the projection timestamp. | The batch is rejected; no partially projected community is served. |
| Finality mark contradiction | A mark contradicts the heads, a recorded finality violation, or a non-canonical record. | Ingestion halts under C-17; the existing marks are served unchanged. |
| Reorg rollback residue | A rolled-back block leaves a referencing row, or a partial rollback is detected. | The batch is rejected or the rebuild is required; no partial state is served. |
| Schema drift | A row set or migration does not match the recorded logical schema version, or a breaking change lacks its spec and C-19 update. | The migration or write stops; the previous version remains served. |
| Manual edit | A derived row would be inserted, updated, or deleted outside a migration or rollback. | The operation is denied; the row is unchanged. |
| API-shaped field | A proposed field is a route, cursor, page size, response envelope, status, label, chart, or locale field. | The schema change is denied; C-19 owns the field. |

The read model emits no operational event that a protocol consumer can observe as a chain log. Freshness, reorg metadata, and halt state are operational signals exposed through the stored freshness and reorg records, not protocol events.

## Invariants

1. **Chain truth.** Every row traces to a canonical C-17 ingestion record or block record, and no off-chain source creates protocol state. See INDEXER-070 and INDEXER-079.
2. **Closed catalog.** Only the entities and fields in this spec exist, and each maps to a requirement ID. See INDEXER-071 and INDEXER-072.
3. **Single balance truth.** Each address has one account row, and the treasury entity stores no second token balance. See INDEXER-090.
4. **Exact values.** Value-bearing fields are exact integers in the source width, and time-dependent values carry their projection timestamp. See INDEXER-075, INDEXER-076, and INDEXER-086.
5. **Conservation.** Total supply times `10^18` equals the stored exact balances plus the stored uncollected rust escrow after every commit; projected values are excluded and may sum below total supply while rust is pending settlement. See INDEXER-092.
6. **Target identity.** The supply target equals the sum of active approved member values and the stored active total. See INDEXER-083 and INDEXER-093.
7. **Complete provenance.** Every derived row carries all nine provenance fields, and finality is exactly final or provisional. See INDEXER-115 through INDEXER-117.
8. **Freshness totality.** Every freshness output has a value or an explicit unavailable state, unavailable is never zero, and freshness is written atomically with its block. See INDEXER-119 through INDEXER-122.
9. **Reorg safety.** A rollback restores or removes every affected row atomically and leaves no orphan, and replacement blocks create new rows. See INDEXER-127 through INDEXER-130.
10. **Determinism.** Derived values depend only on canonical records and block records, and a rebuild reproduces every row, value, key, mark, and freshness output. See INDEXER-131 and INDEXER-142.
11. **Owner authority.** Every derived value cites C-01–C-12, and no formula, bound, precedence, or error is defined here. See INDEXER-132 and INDEXER-146.
12. **No manual state.** Derived rows are corrected only by replay or rebuild. See INDEXER-133.
13. **API independence.** The schema contains no API-shaped field, and the API serves stored values without recomputation. See INDEXER-134 and INDEXER-138.
14. **Versioned evolution.** The schema is versioned, additive changes are forward-only, and a breaking change needs this spec, a C-19 update, and an ADR when a locked decision changes. See INDEXER-139 through INDEXER-141.
15. **No keys or writes.** The read model is written by a keyless, read-only indexer and emits no on-chain event or protocol error. See INDEXER-149.
16. **Field classes.** Every value-bearing field belongs to exactly one class, and an update that crosses its class is denied. See INDEXER-153.
17. **Current-row identity.** A current row is updated in place, keeps its key, and reflects the consensus-last event without exposing an intermediate state. See INDEXER-154.
18. **Availability and identity.** An unavailable output has no value and is not a sentinel, and an identifier whose owner defines no reserved value is stored as a value, including zero. See INDEXER-156 and INDEXER-157.
19. **Predecessor consistency.** An event that reports a previous value must agree with the held value; a mismatch is an operational failure and never rewrites state. See INDEXER-160.

## Deterministic examples

Hash notation follows C-17: `H(n)` is the 32-byte value `0x` followed by 62 zero hex digits and the two-digit lowercase hexadecimal block number `n`; `T(n)` is the same form for a transaction hash; a primed value such as `H(102')` is a distinct replacement-block hash. All examples use chain ID `31337`, replay origin `100`, finality depth `4`, and retained reorg window `64`. Base units are abbreviated `bu` and rust units `ru`; `1 bu = 10^18 ru`. Addresses `A1`, `A2`, `A3`, `A4`, `O` are distinct holder addresses; `MEM`, `TR`, `GOV`, `FND`, and `GEN` are the membership, treasury, governance, funding, and genesis gas addresses; `C` is the community address and community ID. Examples are independent fixtures unless one refers to another.

### Example 1: creation rows, provenance, and provisional marks

Inputs: block `200` has hash `H(200)`, parent `H(199)`, timestamp `2000`, one transaction `T(20)` at index `0`, and logs in this order: `0`, `1`, `2` are `MemberActivated` for `A1` with alias `alice` and `100 bu`, `A2` with `bob` and `200 bu`, and `A3` with `carol` and `300 bu`; `3` through `8` carry the initial mint events for `A1`, `A2`, and `A3` in ascending address order; `9` is `NativeDeposit(FND, 5000, 5000)`; `10` is `GenesisAllocation(FND, 5000, 0)`; `11` is `CommunityCreated(index 0, C, configHash, creator A1, MEM, TR, GOV, FND, "Example", "EX")`. The indexed head is `200` and the chain head is `200`.

Expected result: one community row with index `0`, community `C`, the four module addresses, name `Example`, symbol `EX`, and provenance block `200`, hash `H(200)`, transaction `T(20)`, log `11`. Three active member rows with the configured aliases and values; the active member count is `3` and the total active approved value is `600 bu`. Three account rows with exact balances `100`, `200`, and `300` tokens, zero rust remainder, and settlement timestamp `2000`. The supply row has total supply `600 bu`, exact supply `600 × 10^18 ru`, target `600 bu`, difference `0`, and escrow `0`. The treasury entity has accounted balance `0` and its account row has balance `0`. The funding pool has accounted balance `5000` native units, cap, member limit, and period from the creation config, and window anchor `0`. The genesis gas pool activity records the allocation of `5000` with remaining `0`. The finalized head is `196`, so block `200` is above it and every row from block `200` is provisional. The global freshness record has indexed head `200`, finalized head `196`, provisional head `200`, ingestion lag `0`, finality lag `4`, and freshness and projection timestamps `2000`. The community row carries the provenance of the creation event at log `11`, yet rows from logs `0` through `10` reference it: the C-17 discovery pass identifies the community before decoding, and referential integrity is evaluated over the whole atomic batch under INDEXER-074, so the intra-batch log order creates no orphan.

### Example 2: member history and aggregates

Inputs: from Example 1, block `210` has hash `H(210)` and one `MemberValueChanged` for `A2` from `200 bu` to `150 bu`; block `211` has hash `H(211)` and one `MemberRemoved` for `A3` reporting `300 bu`. Each removal and value change executes its C-05 burn against balances that cover it. The indexed head is `211`.

Expected result: the `A2` member row has approved value `150 bu` and provenance block `210`; the `A3` member row is inactive with current value `0 bu`, alias `carol` retained, and provenance block `211`. The active member count is `2` and the total active approved value is `250 bu`. Total supply and supply target are `250 bu` and the difference is `0`, because the value change burned `50 bu` and the removal burned `300 bu`. Member history rows exist for the value change, with previous `200 bu` and new `150 bu`, and for the removal, reporting `300 bu`; the three activation rows from Example 1 are unchanged. Every row from blocks `210` and `211` is provisional because the indexed head `211` is above the finalized head `207`.

### Example 3: rust projection at the indexed head

Inputs: from the state of Example 1, the rust rate is `10%` (`10^17` in `1e-18` units) with one checkpoint at the creation timestamp `2000`. `A1` has exact balance `100` tokens at settlement timestamp `2000`, and no later event affects `A1`, the treasury, or the escrow. The indexed head is block `300` with hash `H(300)` and timestamp `31538000`, exactly `31536000` seconds after creation. Chain head equals indexed head.

Expected result: the account row for `A1` keeps its event-derived exact balance of `100` tokens at settlement timestamp `2000`, and its projected visible and spendable balance at projection timestamp `31538000` is `90483741803595957316 bu`. The treasury balance and the uncollected rust escrow are unchanged, because no settlement event occurred: the treasury receives no credit and the escrow stays `0`, and the projection must not move value. Total supply remains `600 bu`, and event-derived conservation holds: `600 × 10^18 ru` equals the stored exact balances plus the stored escrow. The projected visible balances of all holders sum below total supply by the rust that is pending settlement. A later indexed head recomputes the projected value and stores the new timestamp without changing the exact balance, the settlement timestamp, or the escrow. If a settlement event later occurs, it produces the C-01 treasury credit of `9516258196404042683 bu` and the escrow addition of `575094055356337900 ru` as event-derived values.

### Example 4: proposal, tally, status, and execution

Inputs: from Example 2, block `220` has hash `H(220)`, transaction `T(22)`, and one `ProposalCreated` for identifier `1`, creator `A1`, action add member `A4` with alias `dave` and `50 bu`, `N = 2`, threshold `50`, required yes count `1`, creation timestamp `22000`, end timestamp `626800`. Block `230` has one `VoteCast` for `1` by `A1` with yes. Block `240` has one `VoteCast` for `1` by `A2` with no. The indexed head is `250` with timestamp `400000`. Later, block `300` has timestamp `700000`, and block `301` has one successful execution of `1` by `O`.

Expected result at head `250`: the proposal row has creator `A1`, action type add member, target `A4`, alias `dave`, approved value `50 bu`, `N = 2`, threshold `50`, required yes count `1`, creation timestamp `22000`, end timestamp `626800`, and tally yes `1`, no `1`, abstain `0`. Because `400000` is below the end timestamp, the derived status is `voting` and no passage result is reported yet. Two immutable vote rows exist. At head `700000`: the derived status is `approved` because yes `1` is at least required yes `1`, and no new proposal row is created. At head after block `301`: the execution row names executor `O` and block `301`, the status is `executed`, the passage result remains `approved`, `A4` is active with `50 bu`, and total supply and target are `300 bu`. The required yes count remains `1` and is not recomputed for the current active count `3`.

### Example 5: treasury spend, sync, and funding charge

Inputs: from Example 2, block `400` has one ordinary `Transfer` of `500 bu` from outsider `O`, who holds `500 bu`, to `TR`; block `401` has one `TreasurySynced(0, 500, 500)`; block `402` has one successful spend with proposal identifier `7`, recipient `O`, amount `120 bu`, and resulting accounted balance `380 bu`; block `403` has `NativeDeposit(FND, 5000000, 5000000)`; block `404` has `SponsorshipCharged(K1, A1, R1, 300000, anchor 0, window 1, 4700000)`. The rust rate is `0`, and the indexed head is block `404`.

Expected result: the treasury account row has balance `380 bu` and no settlement change; the treasury entity has accounted balance `380 bu`. One spend row has index `0`, proposal identifier `7`, recipient `O`, amount `120 bu`, resulting accounted balance `380 bu`, and block `402` provenance. The used proposal identifier set contains `7`. One sync row under INDEXER-151 records previous `0`, new `500`, and observed `500`; the unsolicited transfer changed the account row but not the accounted balance until the sync. The funding pool has accounted balance `4700000` native units, the configured cap, member limit, and period, and no actual-native-balance field. One funding usage row exists for `A1`, window anchor `0`, window index `1`, with usage `300000`, and one charge activity row carries key `K1`. No read-model value exists for the funding pool's actual native balance.

### Example 6: reorg rollback and replacement rows

Inputs: the canonical chain has blocks `101`, `102`, and `103` with hashes `H(101)`, `H(102)`, and `H(103)` and checkpoint `103`. Block `103` contains a successful treasury spend with proposal identifier `8`, amount `40 bu`, which set the treasury accounted balance from `120 bu` to `80 bu`. The replacement chain has block `102'` with hash `H(102')` and parent `H(101)`, then block `103'` with hash `H(103')` and parent `H(102')`, and the spend is absent from the replacement.

Expected result: the common ancestor is block `101`; the finalized head is unavailable because `103 - 4 = 99` is below the origin, so the reorg touches no final data; blocks `102` and `103` and their rows roll back; the spend row for identifier `8` is removed, and identifier `8` is no longer in the used set; the treasury account and accounted balance return to their block `101` values of `120 bu`; no row references `H(102)` or `H(103)`. The checkpoint becomes `101`, and blocks `102'` and `103'` reapply in order, creating new rows with `H(102')` and `H(103')` provenance. The reorg record reports ancestor `101`, orphaned blocks `102` and `103`, replacement head `103'`, and depth `2`, and creates no protocol row. A re-included event with the same identity appears once, under the replacement provenance.

### Example 7: freshness lifecycle

Inputs: replay origin `100`, finality depth `4`, retained reorg window `64`. The RPC has not yet returned a head. The indexer then observes chain head `100`; no block has committed. It then commits empty block `100` with timestamp `1000`; chain head remains `100`.

Expected result: before the first observation, every freshness output is unavailable and none is stored as zero. After observing head `100` but before the first commit, only the chain head is available and every other output remains unavailable. After block `100` commits, the indexed head is `100`, the provisional head is `100`, the finalized head is unavailable because `100 - 4 = 96` is below the origin, the freshness and projection timestamps are `1000`, the ingestion lag is `0`, and the finality lag is unavailable. Each output carries its availability state, and the unavailable state is distinguishable from zero and from every block number. The empty block advances the global projection and freshness timestamp; because no community exists yet, no per-community record exists, and after a creation an empty or unrelated block advances the projections without advancing any community's last affecting block.

### Example 8: deterministic rebuild and operational metadata

Inputs: the fixture from Example 1 is replayed from the replay origin after dropping the read model. The first run uses run identifier `run-a` and writes `indexed at` `5000`; the second uses `run-b` and writes `indexed at` `6000`. Both runs project at the same indexed head and record the same schema version.

Expected result: both runs produce the same rows, keys, derived values, finality marks, freshness values, and schema version. The `indexed at` values differ and are excluded from the comparison under INDEXER-118. A change to a derived value, a key, a mark, or a freshness output fails the comparison, and C-34 owns the CI gate that enforces it.

## Open decisions

No item blocks C-18. The indexer framework, the physical Postgres schema and migration tool, the runtime and module format, the package manager, and the concrete deployment values remain implementation choices under `services/indexer/`, C-32, and C-33; they are not decided here. C-19's API style and C-30's presentation remain theirs.

## Test map

| Test family | Requirement IDs |
|---|---|
| Derived cache, closed catalog, traceability, keys, integrity, exact values, canonical forms | INDEXER-070–INDEXER-076 |
| Community and registry | INDEXER-077–INDEXER-080 |
| Member state and history | INDEXER-081–INDEXER-084 |
| Account, projection, rust, allowance, single balance truth | INDEXER-085–INDEXER-090 |
| Supply and conservation | INDEXER-091–INDEXER-094 |
| Treasury state, spends, used identifiers, accounting paths | INDEXER-095–INDEXER-098 |
| Funding state, usage, activity, no reservation | INDEXER-099–INDEXER-102 |
| Proposal, status, votes, execution, typed action, fixed values | INDEXER-103–INDEXER-108 |
| Configuration values, history, rate and allowlist | INDEXER-109–INDEXER-111 |
| Genesis gas state, activity, boundary | INDEXER-112–INDEXER-114 |
| Provenance and indexed at | INDEXER-115–INDEXER-118 |
| Freshness global and per community, unavailable, atomicity, boundary | INDEXER-119–INDEXER-123 |
| Finality marks, provisional rows, recomputation | INDEXER-124–INDEXER-126 |
| Reorg rollback, orphan freedom, metadata, replacement rows | INDEXER-127–INDEXER-130 |
| Derived inputs, owner citation, no manual edits, no API math | INDEXER-131–INDEXER-134 |
| Canonical order, key stability, append-only history, no API shape | INDEXER-135–INDEXER-138 |
| Schema version, additive and breaking change, rebuild snapshot | INDEXER-139–INDEXER-142 |
| Boundaries with C-17, C-19, C-30, C-01–C-13, C-32–C-35 | INDEXER-143–INDEXER-148 |
| Security and data hygiene | INDEXER-149–INDEXER-150 |
| Treasury sync, projection recompute, field classes, current rows, deployment inputs, availability, zero identifiers, projection domain, reorg record, predecessor consistency | INDEXER-151–INDEXER-160 |

## References

- [Spec conventions](../README.md)
- [Capability map](../capability-map.md) — C-17, C-18, C-19, C-30, C-32–C-35
- [Glossary](../../glossary.md)
- [Clarification log](../../clarification-log.md) — Q-151–Q-160
- [Indexer ingestion](../C-17-indexer-ingestion/spec.md) — C-17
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
- [Containers](../../architecture/containers.md)
- [Reliability and observability](../../architecture/operations.md)
- [Client architecture](../../architecture/clients.md)
- [`services/indexer/constitution.md`](../../../services/indexer/constitution.md)
- [`services/api/constitution.md`](../../../services/api/constitution.md)
