# Public API reads

**Status:** accepted
**Area:** API
**Requirement IDs:** API-001–API-072
**Last updated:** 2026-12-08

## Context

C-19 owns the public, read-only API over the read model defined by C-18. C-18 stores the entities, fields, keys, provenance, finality marks, and freshness outputs; C-19 maps them to versioned HTTP resources, exposes them, and defines pagination, errors, rate limits, health, and cache behavior. The chain remains the source of truth, Postgres holds the reconstructable read model, and the API is a cache of a cache that never writes protocol state.

C-01–C-12 own every protocol event, field, effect, error, bound, and calculation. C-13 owns the generated bindings, domain types, canonical address and hash forms, and version identity. C-17 owns ingestion, finality computation, lag, and rebuild. C-30 owns dashboard views, labels, charts, SEO, accessibility, and presentation. C-32, C-33, C-34, and C-35 own the local stack, deployment artifacts, CI gates, and cross-stack scenarios.

This spec defines the public interface and its behavior. It does not define ingestion, read-model entities, protocol math, presentation, write paths, or implementation choices.

## Scope and non-goals

In scope:

- The public read-only REST/JSON interface under `/v1`.
- The public resource set, exposed fields, filters, order, and cursor pagination.
- The freshness envelope, provisional labeling, and the denial of stale-as-live.
- The public error envelope, stable codes, and transport statuses.
- Strict path and query validation, unknown-field denial, and parameterized SQL.
- Read-only behavior, rate limits, health, readiness, cache, and safe logs.
- `/v1` versioning, additive compatibility, breaking-change versioning, and deprecation.
- Boundaries with C-17, C-18, C-30, C-01–C-13, and C-32–C-35.
- Invariants, deterministic examples, and the API test map.

Out of scope:

- Ingestion, decoding, event identity, reorgs, finality, lag, and rebuild; C-17.
- Read-model entities, fields, provenance, freshness storage, and schema; C-18.
- Protocol events, effects, errors, bounds, and math; C-01–C-12.
- Dashboard views, labels, charts, SEO, accessibility, and presentation; C-30.
- Tokenomics previews; C-14. The API computes no rust or supply value.
- Write routes, signatures, proposals, payments, invitations, and transactions.
- Wallet, relayer, keys, custody, and on-chain writes.
- REST versus GraphQL as a closed architecture decision; this spec fixes REST.
- The HTTP framework, rate-limit provider, Postgres schema, migrations, runtime, module format, package manager, and code.
- New on-chain events, protocol errors, or payload types.
- Chunking, compression, CDN, and presentation-data retention.

## Actors and permissions

| Actor | Allowed | Denied |
|---|---|---|
| Public client or dashboard | Read every documented `/v1` resource; supply a cursor and documented filters | Writing; reading private data; unbounded or offset queries; constructing cursors |
| API service | Read Postgres; compose the freshness envelope from stored records; serve JSON; maintain a rebuildable cache | Writing Postgres or chain state; signing; holding keys; recomputing protocol math; inventing values; logging private data |
| Indexer | Write the read model and freshness records | Depending on the API; delegating protocol authority to it |
| Postgres | Supply stored rows, provenance, finality marks, and freshness | Acting as the source of truth |
| Chain | Supply authoritative state | Delegating authority to the API or the read model |
| E2E | Seed a local read model; exercise the API; compare responses with the contract | Treating the API as a source of truth; editing rows to force a pass |
| Operator | Configure rate limits, health, readiness, and cache; inspect logs and metrics | Editing protocol rows; changing served values by hand |

## State and data

The API is stateless except for a rebuildable cache. It serves one deployment identity. The chain ID is part of that deployment context, is exposed in the freshness envelope, and is never a path segment. A community identifier in a path is the canonical community address.

### Encoding

This subsection summarizes; the cited requirement is authoritative.

- JSON only, `application/json; charset=utf-8` (API-007).
- All value-bearing integers, including amounts, approved values, counts, identifiers, block numbers, timestamps, lags, spend indexes, window indexes, thresholds, and member counts, are canonical unsigned decimal strings (API-024).
- Addresses and hashes are canonical lowercase `0x` hex strings; enumerations are the closed sets of C-01–C-12 (API-025).
- `alias` is a string when present and `null` when absent; `null` for `alias` means absent, not unavailable (API-012).
- An unavailable freshness output is an availability object, never a numeric sentinel (API-030).

### Community-scoped responses

A community-scoped response is `/v1/communities/{communityId}` or any path under `/v1/communities/{communityId}/`, including its subresources and filtered lists. `/v1/communities`, `/v1/genesis-gas`, `/v1/genesis-gas/activity`, `/v1/freshness`, `/v1/health`, and `/v1/readiness` are not community-scoped. Only community-scoped responses carry `lastAffectingBlock` and `lastAffectingBlockHash` (API-040, API-044).

### Health and readiness payloads

`GET /v1/health` returns `data: {"status":"ok"}`. `GET /v1/readiness` returns `data: {"status":"ready"}` on `200`; a `503` response uses the `unavailable` error envelope and has no `data` member (API-057, API-058).

### Response envelopes

A data response:

```json
{
  "data": {},
  "freshness": {}
}
```

A list response adds `page`:

```json
{
  "data": [],
  "page": { "nextCursor": null },
  "freshness": {}
}
```

An error response:

```json
{
  "error": { "code": "not_found", "status": 404, "message": "resource not found", "details": [] },
  "freshness": {}
}
```

`details` is omitted or empty when there is no field-level detail; a `validation_error` carries one entry per rejected field (API-048).

`GET /v1/freshness` carries the envelope as its payload and has no `data` member. Health carries `data` plus the envelope. Readiness carries `data` plus the envelope on `200`; on `503` it uses the error envelope and has no `data` member (API-057, API-058).

### Freshness envelope

The envelope (API-040) contains:

| Field | Meaning |
|---|---|
| `chainId` | Deployment chain ID, canonical decimal string; always present and not a freshness output |
| `indexedBlockHeight` | C-18 indexed head, availability object |
| `finalizedBlockHeight` | C-18 finalized head, availability object |
| `provisionalBlockHeight` | C-18 provisional head, availability object |
| `ingestionLag` | C-18 ingestion lag, availability object |
| `finalityLag` | C-18 finality lag, availability object |
| `freshnessTimestamp` | C-18 freshness timestamp, availability object |
| `projectionTimestamp` | C-18 projection timestamp, availability object |
| `provisional` | Boolean; true when served data may include a provisional row, false when no data rows are served |
| `lastAffectingBlock` | Community-scoped responses only; availability object |
| `lastAffectingBlockHash` | Community-scoped responses only; availability object |

An availability object is `{"status":"available","value":<canonical>}` or `{"status":"unavailable"}`. An unavailable output has no value (API-030, API-045).

### Resource catalog

| Resource | `GET` path | C-18 entity | Order | Filters | Requirements |
|---|---|---|---|---|---|
| Communities | `/v1/communities` | Community | Registry index ascending | None | API-009 |
| Community detail | `/v1/communities/{communityId}` | Community, per-community freshness | None | None | API-010 |
| Configuration | `/v1/communities/{communityId}/configuration` | Configuration value | Parameter identifier ascending | None | API-011 |
| Members | `/v1/communities/{communityId}/members` | Member | Address ascending | `status`, `address` | API-012 |
| Supply | `/v1/communities/{communityId}/supply` | Supply | None | None | API-013 |
| Proposals | `/v1/communities/{communityId}/proposals` | Proposal | Event-derived descending | `status`, `creator` | API-014 |
| Proposal detail | `/v1/communities/{communityId}/proposals/{proposalId}` | Proposal | None | None | API-015 |
| Votes | `/v1/communities/{communityId}/proposals/{proposalId}/votes` | Vote | Event-derived descending | None | API-016 |
| Treasury | `/v1/communities/{communityId}/treasury` | Treasury | None | None | API-017 |
| Treasury spends | `/v1/communities/{communityId}/treasury/spends` | Treasury spend | Event-derived descending | None | API-018 |
| Funding | `/v1/communities/{communityId}/funding` | Funding pool | None | None | API-019 |
| Funding activity | `/v1/communities/{communityId}/funding/activity` | Funding activity | Event-derived descending | None | API-020 |
| Funding allowlist | `/v1/communities/{communityId}/funding/allowlist` | Relayer allowlist entry | Address ascending | None | API-021 |
| Genesis gas | `/v1/genesis-gas` | Genesis gas pool | None | None | API-022 |
| Genesis gas activity | `/v1/genesis-gas/activity` | Genesis gas activity | Event-derived descending | None | API-023 |
| Global freshness | `/v1/freshness` | Freshness, global | None | None | API-039 |
| Health | `/v1/health` | Freshness, global | None | None | API-057 |
| Readiness | `/v1/readiness` | Freshness, global | None | None | API-058 |

### Exposed fields

Each resource exposes only the stored C-18 fields for its entity, plus the envelope (API-026).

| Resource | Fields |
|---|---|
| Community | `registryIndex`, `communityId` (community address), `configHash`, `creator`, `membershipAddress`, `treasuryAddress`, `governanceAddress`, `fundingAddress`, `name`, `symbol`, `decimals`, `provenance` |
| Configuration | `parameterIdentifier`, `value`, `provenance` |
| Member | `address`, `alias`, `status`, `approvedValue`, `provenance` |
| Supply | `totalSupply`, `exactSupply`, `supplyTarget`, `difference`, `uncollectedRustEscrow`, `provenance` |
| Proposal | `proposalId`, `creator`, `actionType`, typed action fields, `memberCount`, `threshold`, `requiredYesCount`, `creationTimestamp`, `endTimestamp`, `tally` (`yes`, `no`, `abstain`), `status`, `passageResult`, `executed`, `provenance` |
| Vote | `proposalId`, `voter`, `choice`, `provenance` |
| Treasury | `accountedBalance`, `rustExempt`, `provenance` |
| Treasury spend | `spendIndex`, `proposalId`, `recipient`, `amount`, `resultingAccountedBalance`, `provenance` |
| Funding | `accountedBalance`, `perTransactionCap`, `perMemberLimit`, `rateLimitPeriod`, `windowAnchor`, `windowIndex`, `provenance` |
| Funding activity | Stored event fields, including deposit, charge, and reconciliation fields and the charge key; `provenance` |
| Allowlist | `relayerAddress`, `provenance` |
| Genesis gas | `amount`, `owner`, `pendingOwner`, `renounced`, `provenance` |
| Genesis gas activity | Stored event fields, including the remaining native balance reported by an allocation; `provenance` |

Provenance carries `chainId`, `blockNumber`, `blockHash`, `transactionHash`, `transactionIndex`, `logIndex`, `blockTimestamp`, `finality`, and `indexedAt` (API-028).

## Requirements

### Interface, versioning, and contract

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| API-001 | The public interface must be REST over HTTP with JSON representations, resource-oriented paths, and a single API version segment `/v1`. It must not expose an RPC-style action endpoint, a GraphQL endpoint, or a second API style. | Every public capability is a documented `GET /v1/...` resource; no `/graphql`, RPC, or action route exists; the contract declares JSON media types. | Planned contract test `test_api_001_rest_json_v1` (API-001). |
| API-002 | One API deployment must serve exactly one deployment identity: one chain ID and one factory deployment. The chain ID must be exposed in the freshness envelope and must not be a path segment. A community identifier in a path must be the canonical community address. | A request resolves only communities of the deployed chain; a community from another chain returns `not_found`; no path contains a chain ID; every envelope carries the deployment chain ID. | Planned boundary test `test_api_002_deployment_scope` (API-002). |
| API-003 | Every endpoint, query parameter, filter, and response field must map to an `API-NNN` requirement. Ad-hoc endpoints, undocumented parameters, and fields without a mapped requirement are denied. | The contract inventory maps every element to an API ID; an endpoint or field without a mapping fails review; a fixture undocumented field fails the contract test. | Planned boundary test `test_api_003_traceability` (API-003). |
| API-004 | When implemented, the service must publish an OpenAPI document that is the machine-readable contract for `/v1` and must conform to it. An undocumented path, method, parameter, or response field is denied. The document is an implementation deliverable; this spec does not require it to exist at acceptance. | The document validates against the OpenAPI schema; the implemented service passes schema conformance in both directions; an undocumented path or field fails. | Planned contract test `test_api_004_openapi_conformance` (API-004). |
| API-005 | All routes must live under `/v1`. An additive, non-breaking change is allowed within `/v1` only when it has an API requirement and does not rename, remove, or retype an existing field. A breaking change requires a new major version and a documented deprecation window. | An additive optional field passes; a rename, removal, or type change without a new major version fails; every route has the `/v1` prefix. | Planned versioning test `test_api_005_additive_and_breaking` (API-005). |
| API-006 | A deprecated resource or field must be marked in the contract and announced with `Deprecation` and `Sunset` response headers for the documented window before removal in the next major version. Removal before the window ends is denied. | A deprecated field carries both headers and a contract deprecation marker; requests during the window succeed; removal before the window fails the change check. | Planned deprecation test `test_api_006_deprecation_window` (API-006). |
| API-007 | A successful response must be a JSON object with `freshness`; a data resource adds `data`, and a list adds `page`. `GET /v1/freshness` carries only `freshness`. An error response must be a JSON object with `error` and `freshness`. The media type must be `application/json; charset=utf-8`; HTML, XML, and alternate envelope shapes are denied. | Every success and error fixture validates against its envelope schema; a response missing `freshness` or using another shape fails; the content type is exact. | Planned contract test `test_api_007_envelopes` (API-007). |

### Public resources

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| API-008 | The public resource set must be exactly the resources in the resource catalog. A resource outside the catalog is denied. | A request to an unlisted path returns `not_found`; the route inventory equals the catalog; no allowance, individual account, or wallet resource exists. | Planned boundary test `test_api_008_closed_resource_set` (API-008). |
| API-009 | `GET /v1/communities` must list community rows ordered by registry index ascending, paginated by cursor, exposing the community fields and no others. | Two communities return in registry-index order; the field set matches; the returned cursor continues without gaps. | Planned integration test `test_api_009_communities_list` (API-009). |
| API-010 | `GET /v1/communities/{communityId}` must return one community by canonical community address, or `not_found` when no community row exists, and must include the community-scoped freshness. | A known address returns the community and its community freshness; an unknown or module address returns `not_found`; a non-canonical address returns `validation_error`. | Planned integration test `test_api_010_community_detail` (API-010). |
| API-011 | `GET /v1/communities/{communityId}/configuration` must return the current configuration value rows, one per C-09 parameter identifier, ordered by parameter identifier ascending. | Each current C-09 identifier appears once with its stored value; an identifier with no row is absent; ordering is deterministic. | Planned integration test `test_api_011_configuration` (API-011). |
| API-012 | `GET /v1/communities/{communityId}/members` must list current member rows paginated by cursor, ordered by address ascending, with optional `status` and `address` filters. Each row must expose `alias` as a string when present and `null` when absent; `null` means absent and never unavailable. | Active and inactive members appear with stored fields; an alias-bearing row returns the string; an alias-absent row returns `null`; the `status` filter returns only matching rows; the `address` filter returns at most one row; ordering is ascending address. | Planned integration test `test_api_012_members_list` (API-012). |
| API-013 | `GET /v1/communities/{communityId}/supply` must return total supply, exact supply, supply target, difference, and uncollected rust escrow, in exact integer form. | The values equal the stored supply row; a transfer does not change them; no derived or display value is added. | Planned integration test `test_api_013_supply` (API-013). |
| API-014 | `GET /v1/communities/{communityId}/proposals` must list proposal rows paginated by cursor in event-derived order, with optional `status` and `creator` filters. | Newest creation appears first; filters return only matching proposals; each item exposes the proposal field set and no vote list. | Planned integration test `test_api_014_proposals_list` (API-014). |
| API-015 | `GET /v1/communities/{communityId}/proposals/{proposalId}` must return one proposal by canonical proposal identifier, or `not_found`, exposing the fixed creation fields, typed action fields, tally, derived status, passage result, and executed flag. | A known identifier returns every stored field; identifier `0` is a value and is not treated as absent; an unknown identifier returns `not_found`; a malformed identifier returns `validation_error`. | Planned integration test `test_api_015_proposal_detail` (API-015). |
| API-016 | `GET /v1/communities/{communityId}/proposals/{proposalId}/votes` must list vote rows for that proposal paginated by cursor in event-derived order. It must return `not_found` when the proposal does not exist in the addressed community, including a proposal identifier that exists only in another community. | Votes appear once each with voter and choice; a vote for another proposal is absent; an absent or cross-community proposal returns `not_found`; ordering is deterministic. | Planned integration test `test_api_016_votes_list` (API-016). |
| API-017 | `GET /v1/communities/{communityId}/treasury` must return the accounted balance and rust-exempt status. It must not expose a second token balance or a native balance. | The accounted balance equals the stored row; no spendable or exact balance field appears; the rust-exempt value is the creation value. | Planned integration test `test_api_017_treasury` (API-017). |
| API-018 | `GET /v1/communities/{communityId}/treasury/spends` must list spend rows paginated by cursor in event-derived order, with spend index, proposal identifier, recipient, amount, and resulting accounted balance. | Each spend appears once; ordering is newest-first by provenance; a used proposal identifier zero is exposed as a value. | Planned integration test `test_api_018_spends_list` (API-018). |
| API-019 | `GET /v1/communities/{communityId}/funding` must return the accounted balance, per-transaction cap, per-member rate limit, rate-limit period, window anchor, and window index. It must not expose an actual native balance. | The values equal the stored row; no native-balance field appears; a funding value is never serialized as a token amount. | Planned integration test `test_api_019_funding` (API-019). |
| API-020 | `GET /v1/communities/{communityId}/funding/activity` must list funding activity rows paginated by cursor in event-derived order, carrying stored event fields, including deposit, charge, and reconciliation fields and the charge key. | Each deposit, charge, and reconciling event appears once; a zero deposit or no-op reconciliation is absent; ordering is deterministic. | Planned integration test `test_api_020_funding_activity` (API-020). |
| API-021 | `GET /v1/communities/{communityId}/funding/allowlist` must list the current allowed relayer entries paginated by cursor, ordered by relayer address ascending. | Present entries appear once in ascending address order; a removed entry is absent; the list is bounded and paginated. | Planned integration test `test_api_021_allowlist` (API-021). |
| API-022 | `GET /v1/genesis-gas` must return the genesis gas pool row (amount, owner, pending owner, renounced flag) for the deployment, or `not_found` when no C-12 event has established a row. Absence must not be served as zero. | A populated pool returns every stored field; before the first event the resource returns `not_found`; no zero-filled row is served. | Planned integration and boundary test `test_api_022_genesis_gas` (API-022). |
| API-023 | `GET /v1/genesis-gas/activity` must list genesis gas activity rows paginated by cursor in event-derived order, carrying stored event fields, including the remaining native balance reported by an allocation. It must return `not_found` when the genesis gas pool row is absent, matching API-022. | Deposits, allocations, and owner actions appear once; an empty history returns an empty bounded page; with no pool row the resource returns `not_found`; ordering is deterministic. | Planned integration test `test_api_023_genesis_activity` (API-023). |

### Fields and encoding

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| API-024 | Every value-bearing integer must be serialized as a canonical unsigned decimal string: digits only, no sign, no leading zero unless the value is `"0"`, no separator, no exponent, and no fractional part. A JSON number, float, or lossy encoding is denied. | A maximum-width value round-trips exactly; `0` serializes as `"0"`; `01`, `1.0`, `1e18`, and a JSON number fail the contract test. | Planned contract test `test_api_024_exact_integers` (API-024). |
| API-025 | Addresses and hashes must use the canonical C-13 form: lowercase `0x`-prefixed 40 or 64 hex digits. Enumerations must use the closed sets of C-01–C-12. Display formatting, checksum casing, localized text, and a new enumeration value are denied. | Canonical values pass; mixed-case, truncated, or uppercase-prefixed values fail; an unknown enum value fails. | Planned contract test `test_api_025_canonical_forms` (API-025). |
| API-026 | Each resource must expose exactly the C-18 stored fields stated for its entity, plus the envelope. It must not expose a computed field, a presentation label, a chart series, or a field without a C-18 source. | A field inventory maps each response field to a C-18 entity field; an extra or missing field fails; no label or chart field exists. | Planned boundary test `test_api_026_field_sets` (API-026). |
| API-027 | The community identifier must be the community address; `name` and `symbol` must be treated as labels, not identifiers. An operation must not resolve a community by name or symbol. | A lookup uses the address; two communities with the same name or symbol remain distinct; a name or symbol parameter is denied. | Planned boundary test `test_api_027_community_identity` (API-027). |
| API-028 | Every row that carries C-18 provenance must expose a `provenance` object with chain ID, block number, block hash, transaction hash, transaction index, log index, block timestamp, finality status, and indexed-at value. A row missing a stored provenance field is denied. | Each exposed row carries all nine fields; a fixture missing one fails; the values equal the stored row. | Planned contract test `test_api_028_provenance` (API-028). |
| API-029 | Each exposed row's finality must be exactly `final` or `provisional`, equal to the stored C-18 mark. A third value or a client-side derivation is denied. | A final row reads `final`; a provisional row reads `provisional`; no other value passes. | Planned finality test `test_api_029_row_finality` (API-029). |
| API-030 | An unavailable value must be represented by `{"status":"unavailable"}` with no value, and an available value by `{"status":"available","value":<canonical>}`. Zero, a negative number, an empty string, and `null` as a stand-in for unavailable are denied. | Before the first commit, every freshness output is `unavailable` and never `"0"`; an available output carries its value; a sentinel fails. | Planned boundary test `test_api_030_availability` (API-030). |

### Pagination, order, and filters

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| API-031 | Every list resource must use cursor pagination. Offset pagination, page-number pagination, a total-count field, and an unbounded list are denied. An `offset`, `page`, or `total` parameter is an unknown parameter and is rejected. | A list without `limit` returns at most the default page; `offset`, `page`, and `total` each fail with `validation_error`; no response contains a total count. | Planned boundary test `test_api_031_cursor_only` (API-031). |
| API-032 | A list request must accept an optional `limit` as a canonical unsigned decimal string of one to three digits with no sign, no leading zero, and no whitespace; the accepted range is 1 to 100 inclusive. The default is 25. A `limit` outside the range, non-canonical, zero, negative, empty, or present without a value is denied with `validation_error`. | `limit=1`, `limit=100`, and the default pass; `0`, `101`, `-1`, `1.5`, `01`, `+1`, ` 1`, `limit=`, and a bare `limit` fail; the returned item count never exceeds `limit`. | Planned boundary test `test_api_032_page_size` (API-032). |
| API-033 | A cursor must be an opaque server-issued token. A client must not be required to parse or construct it. A malformed, tampered, truncated, or foreign cursor must be denied with `invalid_cursor`. | A returned cursor resumes the list; a modified or random cursor returns `invalid_cursor`; the response contains no internal order columns. | Planned negative test `test_api_033_cursor_opaque` (API-033). |
| API-034 | A cursor must be bound to the resource, filters, order, deployment, logical schema version, and indexed head that produced it. Reusing it with a different resource, filter, order, schema version, or after the indexed head changes in either direction must be denied with `invalid_cursor`. A cursor is issued only when the indexed head is available; the first available head is a change from the unavailable state and invalidates any cursor issued earlier. | A cursor from the members list fails on proposals; a cursor from `status=active` fails on `status=inactive`; a cursor issued at head `200` fails at head `201`; a cursor issued before the first head fails once a head exists; a matching request resumes. | Planned negative test `test_api_034_cursor_binding` (API-034). |
| API-035 | List order must be stable and documented: event-derived lists use descending provenance order (block number, transaction index, log index, then the entity sub-order); keyed directories use their stated ascending key. Order must not depend on insertion time, RPC order, or transaction hash. | Two identical requests return the same order; a rebuild returns the same order; a shuffled source does not change it. | Planned ordering test `test_api_035_stable_order` (API-035). |
| API-036 | A list response must include `page.nextCursor` only when more items exist; it must be `null` when the current page is the last. A cursor is valid only while the indexed head and schema version match the values it was issued at; after either changes, including from unavailable to the first available head, the request returns `invalid_cursor` and the client restarts from the first page. Within that validity window, pagination must not duplicate or skip an item. | A two-page list returns all items exactly once; the last page has `nextCursor: null`; a page request after the head advances or first becomes available returns `invalid_cursor`; no duplicate or missing item appears within one head. | Planned pagination test `test_api_036_page_continuity` (API-036). |
| API-037 | Directory order must be: communities by registry index ascending, members and allowlist by unsigned 160-bit address ascending, and configuration by parameter identifier ascending, compared as the byte-wise ascending UTF-8 encoding of the identifier. | Fixtures with shuffled input return the stated order; addresses compare by numeric value, not by string case; parameter identifiers compare by UTF-8 bytes, not by locale. | Planned ordering test `test_api_037_directory_order` (API-037). |
| API-038 | Only documented filters are allowed: members accept `status` (`active` or `inactive`) and `address`; proposals accept `status` (`voting`, `approved`, `rejected`, or `executed`) and `creator`. An unknown filter, an unknown enumeration value, or a repeated query parameter is denied. Parameter names and values are matched exactly, with no case folding and no whitespace trimming. A filter over a projected field, including proposal status, must be evaluated at the served `projectionTimestamp`; if `projectionTimestamp` is unavailable, the request is denied with `503 unavailable` under API-059 and no filter is evaluated. | Each documented filter returns only matching rows; a proposal status filter matches the status at the envelope projection timestamp; with an unavailable projection timestamp the request returns `503`; an unknown filter or value fails with `validation_error`; `status=active&status=active` and `status=active&status=inactive` both fail with reason `duplicate_parameter`; `status=Active` and `status=%20active` fail. | Planned validation test `test_api_038_filters` (API-038). |

### Freshness

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| API-039 | Every response, including every error response, health, readiness, and `GET /v1/freshness`, must include the freshness envelope defined in API-040. A response without it is denied. | Every fixture response validates with `freshness`; an error response carries it; `/v1/freshness` returns the envelope as its payload. | Planned contract test `test_api_039_freshness_present` (API-039). |
| API-040 | The envelope must expose `chainId`, `provisional`, and the freshness outputs `indexedBlockHeight`, `finalizedBlockHeight`, `provisionalBlockHeight`, `ingestionLag`, `finalityLag`, `freshnessTimestamp`, and `projectionTimestamp`; each freshness output is an availability object and `provisional` is a boolean. `chainId` is deployment identity metadata and is not a freshness output: it is always present as a canonical decimal string, uses no availability object, and remains present when every freshness output is unavailable. The freshness outputs also include the community-scoped `lastAffectingBlock` and `lastAffectingBlockHash`. A community-scoped response, meaning `/v1/communities/{communityId}` or any path under `/v1/communities/{communityId}/`, must add `lastAffectingBlock` and `lastAffectingBlockHash`; no other resource carries those two fields. | Every field is present; `chainId` is a canonical decimal string in every response, including degraded and health responses; on data and readiness responses the freshness values equal the stored record; health reports every freshness output unavailable; a community detail or subresource adds the community fields; a community list or genesis response does not; no field is missing or renamed. | Planned contract test `test_api_040_envelope_fields` (API-040). |
| API-041 | The envelope `provisional` flag must be true exactly when the served data may include a provisional row, and every such row must carry `provenance.finality: "provisional"`. A provisional row must never be served without its mark. When no data rows are served, including health and an error response, `provisional` must be `false`. | With the indexed head above the finalized head, `provisional` is true and provisional rows are marked; with every served row final, it is false; health and error responses are false; an unmarked provisional row fails. | Planned finality test `test_api_041_provisional_flag` (API-041). |
| API-042 | Provisional, stale, or lagging data must never be presented as final or live. The API must not return a `live`, `final`, or equivalent claim for provisional data; it must expose the true heads, marks, and lag. | A provisional response carries `provisional: true` and no live or final claim; a stale response exposes its lag; a scan for a live claim finds none. | Planned boundary test `test_api_042_no_stale_as_live` (API-042). |
| API-043 | For a data or readiness response, freshness values must be read from the C-18 freshness record and must not be recomputed by the API. Finality, lag, projection, and heads must not be derived from the chain, a wall clock, or the API's own state. Health is the only exception: it does not read the record and reports every freshness output as unavailable under API-057. | The envelope equals the stored record on data and readiness responses; with chain access disabled the values are unchanged; health reports every freshness output unavailable without a store read; no formula exists in the API. | Planned boundary test `test_api_043_no_freshness_math` (API-043). |
| API-044 | A community-scoped response must compose the per-community freshness record with the single global record: it must expose the community's last affecting block and hash and must not duplicate or override the global heads, lags, or timestamps. When the stored per-community record says no affecting block, including after a rollback, both community fields must be `unavailable` and the response must remain a `200` data response. | A community response carries the community block and the global heads; no duplicated global value is returned; a community with no affecting block returns `200` with both fields unavailable and no error. | Planned composition test `test_api_044_community_freshness` (API-044). |
| API-045 | Freshness outputs are independently available or unavailable; a partially available record is allowed and must expose each output's own state without filling a missing output. `chainId` is not a freshness output and is always present. Before the first committed block, every freshness output must be unavailable and must not be zero. When no block is final, `finalizedBlockHeight` and `finalityLag` must be unavailable, and when no indexed block is provisional, `provisionalBlockHeight` must be unavailable. | The lifecycle fixtures return the availability state for each output; a partially available record preserves the unavailable outputs; `chainId` remains a canonical string in every state; unavailable is never encoded as zero. | Planned lifecycle test `test_api_045_freshness_states` (API-045). |

### Errors

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| API-046 | An error response must be a JSON object `{"error":{"code","status","message","details"?},"freshness":{...}}`. `code` and `status` are mandatory; `message` is a stable, public, non-sensitive string; `details` is an optional array of `{field, reason}`. | Every error validates against the schema; a missing code or status fails; no error uses a bare string body. | Planned contract test `test_api_046_error_envelope` (API-046). |
| API-047 | The public error code set must be exactly `validation_error`, `invalid_cursor`, `not_found`, `method_not_allowed`, `rate_limited`, `unavailable`, and `internal_error`, mapped to HTTP `400`, `400`, `404`, `405`, `429`, `503`, and `500` respectively. A code outside the set is denied. | Each condition returns its code and status; an unknown code fails the contract test; no condition returns a second code. | Planned contract test `test_api_047_error_codes` (API-047). |
| API-048 | A `validation_error` must name the offending field and a reason, must deny an unknown parameter or field, and must not echo the raw rejected value, whether or not it is sensitive. A schema, type, range, or canonical-form failure is a `validation_error`. | An unknown parameter, bad limit, uppercase address, and malformed proposal identifier each return `validation_error` with the field name; the raw value is absent. | Planned validation test `test_api_048_validation_errors` (API-048). |
| API-049 | `not_found` must be returned for an unknown community on any community-scoped path, an unknown proposal, an absent genesis gas pool, and an unknown path, and must not reveal whether a similarly named resource exists. A normal absence is `not_found` with an available envelope; `unavailable` is reserved for a read model or freshness that cannot be read (API-059). When the read fails, the API must not attempt a `not_found` determination: it returns `503 unavailable` before any existence claim. | An unknown community on a detail or subresource returns `not_found` before any subresource lookup; unknown and well-formed identifiers return `not_found` with an available envelope; with an unreadable read model the API returns `503` and never a guessed `not_found`; no internal identifier is disclosed. | Planned negative test `test_api_049_not_found` (API-049). |
| API-050 | Any method other than `GET` must be denied with `method_not_allowed`, and the request must cause no state change. A write-shaped path must not create, update, or delete anything. | `POST`, `PUT`, `PATCH`, and `DELETE` on a documented resource return `405`; a seeded database is unchanged; no signing or submission occurs. | Planned read-only test `test_api_050_method_denied` (API-050). |
| API-051 | An error must not expose SQL text, table or column names, stack traces, file paths, internal hostnames, upstream RPC details, secret values, private wallet data, or a raw rejected input. Public chain identifiers such as addresses, hashes, proposal identifiers, and enumerations may appear only in successful payloads and provenance, not in an error message. An opaque `requestId` may be returned for correlation and must not encode wallet addresses, aliases, or proposal content. | Error fixtures contain only the allowed fields and no raw rejected input; a forced database failure leaks no SQL or stack; the request ID decodes to no protocol data. | Planned security test `test_api_051_no_internal_leak` (API-051). |

### Read-only behavior

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| API-052 | The API must serve reads only: `GET` is the only allowed method, and the service must not write Postgres or chain state, sign a transaction, hold a key, or produce a side effect. Postgres must be its only data source; it must not read the chain or import the indexer or relayer source. A read must be idempotent. | A surface review finds only `GET`; the service holds no key and imports no other service's source; two identical requests produce the same result and no write; the database role is read-only. | Planned security test `test_api_052_read_only` (API-052). |
| API-053 | Public reads must require no authentication, session, cookie, or API key. A request must not be denied for lacking credentials. A credential header such as `Authorization` or `Cookie` must be ignored: it must not identify the client, change the result, enter a cache key, or be logged. A supplied credential must not change the public result, and an unknown header must not affect behavior. | Anonymous requests succeed; a request with or without credentials returns the same data and cache key; a credential value never appears in a response or log; no login flow exists. | Planned access-control test `test_api_053_public_reads` (API-053). |
| API-054 | The API must not reimplement any C-01–C-12 calculation and must not serve a C-14 preview. Rust, supply, tallies, status, passage, and accounted balances must be read from C-18 stored values. | A source review finds no formula; values equal stored rows; no preview endpoint exists; disabling SDK tokenomics changes no response. | Planned boundary test `test_api_054_no_protocol_math` (API-054). |

### Rate limits, health, cache, and logs

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| API-055 | A rate limit must apply per client, identified by IP, to every public data resource. Health and readiness are excluded: they must not consume quota and must not include rate-limit headers. Every other response, limited or not, must include `RateLimit-Limit`, `RateLimit-Remaining`, and `RateLimit-Reset`. The limit must not be bypassable by omitting credentials. | Exceeding the limit returns `429`; a non-limited data response carries the three headers; health and readiness do not consume quota and carry no rate-limit headers; repeated anonymous requests are limited; no credential bypass exists. | Planned rate-limit test `test_api_055_rate_limit` (API-055). |
| API-056 | A rate-limited response must include `Retry-After` and the rate-limit headers, must not read or mutate data, and must use the `rate_limited` error envelope. If the freshness record cannot be read, every freshness output in the 429 envelope must be `unavailable`, `chainId` must remain present, and `provisional` must be `false` under API-059. | The 429 response carries the headers and code; the database is not queried; a retry after the window succeeds; an unreadable freshness record yields an all-unavailable envelope with `chainId` present. | Planned rate-limit test `test_api_056_rate_limit_headers` (API-056). |
| API-057 | `GET /v1/health` must report liveness with HTTP `200` and `data: {"status":"ok"}` while the process serves HTTP. It must not query Postgres. It must include the freshness envelope, and because health does not read the read model, every freshness output in that envelope must be `unavailable`, `provisional` must be `false`, and `chainId` must remain present; it must not claim readiness or fabricate a head. | A running service returns `200` with the ok payload; with Postgres stopped it still returns `200`; the envelope is present with every freshness output unavailable, `provisional` false, and `chainId` present; no readiness claim appears. | Planned health test `test_api_057_health` (API-057). |
| API-058 | `GET /v1/readiness` must return `200` with `data: {"status":"ready"}` only when Postgres is readable and the global freshness record is available; otherwise it must return `503` with the `unavailable` error envelope and no `data` member, and `provisional` must be `false`. Readiness must not depend on chain-head freshness beyond the stored record. | A reachable store with a committed block returns `200` with the ready payload; an unreachable store or absent freshness returns `503` with no fabricated head and `provisional` false; an indexer halt with a committed record stays ready and exposes lag. | Planned readiness test `test_api_058_readiness` (API-058). |
| API-059 | Under load, database failure, or an unreadable freshness record, the API must serve only data whose freshness it can state. It must return `503 unavailable` or a response whose envelope records the current indexed head; it must never serve data from a different head or present stale data as live. When the freshness record cannot be read, every freshness output in the envelope must be `unavailable`, `chainId` must remain present, and `provisional` must be `false`; a fabricated or cached freshness value is denied. A normal absence is `not_found`, not `unavailable`. | With the database down, data resources return `503 unavailable` with every freshness output unavailable and `chainId` present; a cached response is served only at the current indexed head with its true envelope; a normal absent resource returns `not_found` with an available envelope. | Planned failure test `test_api_059_degradation` (API-059). |
| API-060 | A cache must be rebuildable from Postgres and must never be a source of truth. Deleting the cache must change no served value after a rebuild. | Dropping the cache and rebuilding reproduces every response; a cache-only value that no stored row supports fails. | Planned cache test `test_api_060_cache_rebuildable` (API-060). |
| API-061 | A cached response must carry the freshness envelope at which it was built and must not be relabeled with a newer head. It must be invalidated or rejected when the stored indexed head changes or the schema version changes. A cache key must be derived only from the deployment, resource, path parameters, documented query parameters, order, cursor, logical schema version, and indexed head; it must not include credentials or irrelevant request headers such as `User-Agent`, `Accept-Encoding`, or `Authorization`. | A response built at head `200` is not served as head `201`; advancing the head invalidates it; a schema-version change invalidates it; changing `User-Agent`, `Accept-Encoding`, or `Authorization` yields the same cache key. | Planned cache test `test_api_061_cache_freshness` (API-061). |
| API-062 | Structured logs must record the route template, the sorted query parameter names, status, latency, rate-limit outcome, and request ID. Query parameter names are sorted by byte-wise ascending UTF-8 encoding, the same comparison as API-037. Logs must not record resolved path values, query values, wallet addresses, aliases, proposal content, cursors, secrets, or private data without an approved ADR. The route template must keep parameter placeholders unexpanded, such as `/v1/communities/:communityId/members`. | A member-address query logs only the parameter name `address`, never the value; a cursor value never appears; parameter names appear in byte-wise ascending order; the route template is unexpanded; the required fields are present. | Planned security test `test_api_062_safe_logs` (API-062). |

### Validation and security

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| API-063 | Every path and query parameter must be validated against a schema before any store access. Unknown parameters and fields are denied. `communityId` must be a canonical C-13 address; `proposalId` must be a canonical unsigned decimal string of at most 78 digits with a value at most `2^256 - 1`; `limit` must be a canonical decimal string of one to three digits; filters must use closed enumerations. Parameter names and values are matched exactly, with no case folding, whitespace trimming, or path normalization; a trailing slash, a duplicate slash, and an equivalent percent-encoding are not normalized. | Each malformed parameter returns `validation_error` before a query; a 79-digit proposal identifier, `+1`, `01`, and a whitespace-padded value fail; a trailing slash, a duplicate slash, or a percent-encoded equivalent returns `not_found`; no invalid request reaches Postgres. | Planned validation test `test_api_063_strict_input` (API-063). |
| API-064 | Every SQL statement must be parameterized. String interpolation, concatenation, or formatting of request values into SQL is denied. | A source review finds only bound parameters; an injection-shaped value returns `validation_error` or `not_found` and does not alter the query; no interpolated statement exists. | Planned security test `test_api_064_parameterized_sql` (API-064). |
| API-065 | The API must expose only public chain data: community configuration, member address, alias, status, approved value, supply, proposals, votes, treasury, funding, genesis gas, and freshness. Keys, mnemonics, signed payloads, wallet-private data, secrets, and production credentials are denied. | A response inventory contains only public fields; a secret scan finds none in responses, config, or logs; no wallet-private field exists. | Planned security test `test_api_065_public_data_only` (API-065). |
| API-066 | A `GET` that declares a non-zero `Content-Length` or uses a chunked transfer encoding with a body must be denied with `validation_error` before any store read. Header names are matched case-insensitively. A `Content-Length` that is not exactly `0` or a canonical positive decimal, a negative value, disagreeing duplicate values, or the simultaneous presence of `Content-Length` and `Transfer-Encoding: chunked` is denied. The API must not parse or read the body; an absent body or `Content-Length: 0` without chunked encoding is allowed. | A GET with a non-zero or invalid `Content-Length`, disagreeing duplicates, or chunked plus `Content-Length` returns `validation_error`; header-name casing does not change the result; the body is not parsed; a GET with no body or `Content-Length: 0` succeeds. | Planned validation test `test_api_066_no_request_body` (API-066). |

### Boundaries

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| API-067 | C-18 must own the read-model entities, fields, keys, provenance, finality marks, and freshness storage. C-19 must read and map them and must not add an entity or field, recompute a value, or invent provenance. A value C-19 needs that C-18 lacks is a C-18 gap, not an API calculation. | Every served value traces to a C-18 row and requirement; no API-side field or formula exists; a missing value blocks the API change. | Planned boundary test `test_api_067_read_model_boundary` (API-067). |
| API-068 | C-30 (planned capability `C-30-dashboard-community-views/spec.md`) must own dashboard views, labels, charts, SEO, accessibility, and layout. C-19 must not define a presentation field, a label, a chart series, a display rule, or a page layout. | No presentation field or label exists in the API; C-30 consumes the resources; a chart or label request maps to C-30. | Planned boundary test `test_api_068_dashboard_boundary` (API-068). |
| API-069 | C-01–C-12 must own every protocol event, effect, error, bound, precedence, and calculation. C-19 must not define a protocol event or protocol error, and must not compute rust, supply, tallies, status, passage, or accounted balances. | The spec defines no event or protocol error; served values are stored values; a formula review finds none. | Planned boundary test `test_api_069_protocol_boundary` (API-069). |
| API-070 | C-13 must own the generated bindings, domain types, canonical address and hash forms, and version identity. C-19 must use those forms and must not hand-write a binding or define an alternate address form. | Response forms match C-13; no hand-written binding exists; a non-canonical form fails. | Planned boundary test `test_api_070_sdk_boundary` (API-070). |
| API-071 | C-17 must own ingestion, finality computation, lag, and rebuild. C-19 must expose the stored freshness outputs and must not recompute finality, lag, or projections. | The envelope equals the stored record; no ingestion or finality algorithm exists in the API; a C-17 change is consumed, not duplicated. | Planned boundary test `test_api_071_ingestion_boundary` (API-071). |
| API-072 | C-32 (local stack), C-33 (deployment artifacts and addresses), C-34 (CI gates), and C-35 (cross-stack scenarios) must own their areas as planned capabilities. C-19 must not define a stack, a deployment step, a CI configuration, or an E2E scenario. | The spec contains no stack, deployment step, CI configuration, or E2E scenario; the OpenAPI conformance gate is delegated to C-34. | Planned boundary test `test_api_072_infra_boundary` (API-072). |

## Errors and events

The API defines no on-chain event and no protocol error. API-047 fixes the closed code set and the transport status mapping; the condition for each code is defined only by the requirement that raises it. The raising requirements are `validation_error` (API-048, API-063, API-066), `invalid_cursor` (API-033, API-034, API-036), `not_found` (API-049), `method_not_allowed` (API-050, API-052), `rate_limited` (API-055, API-056), `unavailable` (API-058, API-059), and `internal_error` (API-051).

A read-model or database failure is an operational failure, not a protocol error. The API emits no event that a protocol consumer can observe as a chain log.

## Invariants

1. **Read-only.** The API serves `GET` only and never writes, signs, holds keys, or produces a side effect. See API-050 and API-052.
2. **Single source.** Every served value comes from the C-18 read model; the cache is rebuildable and never authoritative. See API-026, API-060, and API-067.
3. **Freshness totality.** Every response carries the envelope, `chainId` is always present, and every freshness output is either available with a value or explicitly unavailable. See API-039, API-040, and API-045.
4. **Provisional honesty.** Provisional data is always marked and never presented as final or live. See API-029, API-041, and API-042.
5. **Bounded queries.** Every list uses an opaque cursor and a bounded page size; offset, page-number, and total-count queries are denied. See API-031 through API-036.
6. **Stable contract.** All routes are under `/v1`, the OpenAPI document is the contract, and a breaking change requires a new major version and a deprecation window. See API-004 through API-006.
7. **Stable errors.** The public error set is closed and stable, and no internal detail leaks. See API-046, API-047, and API-051.
8. **Traceability.** Every endpoint, parameter, filter, and field maps to an API requirement and a C-18 source. See API-003 and API-026.
9. **No protocol math.** The API computes no rust, supply, tally, status, passage, or accounted balance. See API-054 and API-069.
10. **Privacy.** Only public chain data is served, and logs exclude wallet addresses, aliases, proposal content, and secrets. See API-062 and API-065.

## Deterministic examples

Addresses use the canonical lowercase form. `C1` is `0x00000000000000000000000000000000000000c1`, `C2` is `0x00000000000000000000000000000000000000c2`, `A1` is `0x00000000000000000000000000000000000000a1`, `A2` is `0x00000000000000000000000000000000000000a2`, and `A3` is `0x00000000000000000000000000000000000000a3`. All examples use chain ID `31337`, replay origin `100`, finality depth `4`, and base units. Amounts are canonical decimal strings.

### Example 1: community list with freshness

Input: indexed head `200`, chain head `200`, finalized head `196`, freshness and projection timestamps `2000`; two communities with registry indexes `0` and `1` for `C1` and `C2`; `GET /v1/communities` with no `limit`.

Expected result: HTTP `200`; `data` is `[C1, C2]` in registry-index order; each item carries `registryIndex`, `communityId`, `configHash`, `creator`, the four module addresses, `name`, `symbol`, `decimals` `"18"`, and `provenance`; `page.nextCursor` is `null` because two items are below the default page of `25`; `freshness.indexedBlockHeight` is `{"status":"available","value":"200"}`, `finalizedBlockHeight` is `"196"`, `provisionalBlockHeight` is `"200"`, `ingestionLag` is `"0"`, `finalityLag` is `"4"`, `freshnessTimestamp` and `projectionTimestamp` are `"2000"`, and `provisional` is `true`. No `data` field is computed.

### Example 2: member pagination and row marks

Input: from Example 1, active members `A1` with alias `alice` and `100`, `A2` with `bob` and `200`, and `A3` with `carol` and `300`, all created at block `200`; `GET /v1/communities/C1/members?limit=2`.

Expected result: the first page returns `A1` then `A2` in ascending address order, each with `address`, `alias`, `status` `"active"`, `approvedValue`, and `provenance`; `page.nextCursor` is a non-empty opaque token because `A3` remains; sending that cursor returns `A3` and `page.nextCursor` `null`. Each row's `provenance.finality` is `"provisional"` because block `200` is above finalized head `196`, and the envelope `provisional` is `true`. The cursor is not parsed by the client and is not an offset.

### Example 3: proposal detail with a projected status

Input: indexed head `250`, finalized head `246`, projection timestamp `400000`; proposal `1` created at block `220` with `N` `2`, threshold `50`, required yes count `1`, creation timestamp `22000`, end timestamp `626800`, tally yes `1`, no `1`, abstain `0`, executed `false`; `GET /v1/communities/C1/proposals/1`.

Expected result: HTTP `200`; `proposalId` is `"1"`; `status` is `"voting"` because `400000` is below the end timestamp; `passageResult` is `{"status":"unavailable"}`; `executed` is `false`; `tally` is `{"yes":"1","no":"1","abstain":"0"}`; `provenance.finality` is `"final"` because block `220` is at or below finalized head `246`; the envelope `provisional` is `true` because head `250` is above the finalized head, so some served data may be provisional even though this row is final.

### Example 4: treasury spends in event-derived order

Input: two spends for `C1`: spend index `0` at block `402` with proposal identifier `7`, recipient `A1`, amount `120`, resulting accounted balance `380`; spend index `1` at block `410` with proposal identifier `9`, recipient `A2`, amount `30`, resulting accounted balance `350`; `GET /v1/communities/C1/treasury/spends?limit=1`.

Expected result: the first page returns the block `410` row first because event-derived lists are newest-first; `spendIndex` is `"1"`, `proposalId` is `"9"`, `amount` is `"30"`, `resultingAccountedBalance` is `"350"`; `page.nextCursor` is non-empty. The second page returns block `402` with `proposalId` `"7"` and `amount` `"120"`, then `nextCursor` `null`. Both rows are `final` when the finalized head is at or above `410`.

### Example 5: freshness lifecycle

Input: first, the RPC has not returned a head and no block has committed; `GET /v1/freshness`. Then block `100` with timestamp `1000` commits; `GET /v1/freshness` and `GET /v1/readiness` again.

Expected result: before the first commit, every freshness output is `{"status":"unavailable"}`, `chainId` is present as `"31337"`, `provisional` is `false`, and `GET /v1/readiness` returns `503` with `unavailable`. After block `100` commits, `indexedBlockHeight` is `"100"`, `provisionalBlockHeight` is `"100"`, `finalizedBlockHeight` is unavailable because `100 - 4 = 96` is below the origin, `ingestionLag` is `"0"`, `finalityLag` is unavailable, both timestamps are `"1000"`, and `GET /v1/readiness` returns `200`. No unavailable output is `"0"`.

### Example 6: validation error

Input: `GET /v1/communities/C1/members?status=active&offset=0`.

Expected result: HTTP `400`; `error.code` is `validation_error`, `error.status` is `400`, `error.message` names the unknown parameter `offset`, and `details` is `[{"field":"offset","reason":"unknown_parameter"}]`; the response includes `freshness`; no SQL, table name, or raw query appears. A request with an uppercase `communityId` returns `validation_error` for `communityId`; `limit=101`, `limit=`, and a bare `limit` return `validation_error` for `limit`; `status=active&status=active` returns `validation_error` with reason `duplicate_parameter`; and `status=%20active` returns `validation_error` because values are not trimmed.

### Example 7: rate limit

Input: a client exceeds its per-IP limit with its next `GET /v1/communities/C1/members`.

Expected result: HTTP `429`; `error.code` is `rate_limited` and `error.status` is `429`; `Retry-After`, `RateLimit-Limit`, `RateLimit-Remaining`, and `RateLimit-Reset` headers are present; the response includes `freshness`; no data is read, and the database is not queried. A retry after the window succeeds.

### Example 8: read-only denial

Input: `POST /v1/communities/C1/proposals`.

Expected result: HTTP `405`; `error.code` is `method_not_allowed` and `error.status` is `405`; the response includes `freshness`; no proposal is created, no membership or treasury state changes, and no signature or transaction is produced. The same denial applies to `PUT`, `PATCH`, and `DELETE`.

### Example 9: provisional data is not live

Input: chain head `210`, indexed head `205`, finalized head `201`; community `C1`'s last affecting block is `205`; a member created at block `205`; `GET /v1/communities/C1`.

Expected result: `freshness.indexedBlockHeight` is `"205"`, `finalizedBlockHeight` is `"201"`, `provisionalBlockHeight` is `"205"`, `ingestionLag` is `"5"`, `finalityLag` is `"9"`, `provisional` is `true`, `lastAffectingBlock` is `"205"`, and the member row's `provenance.finality` is `"provisional"`. The response contains no `live` or `final` claim, and the lag exposes that the data is behind the chain head.

## Open decisions

No item blocks C-19. The HTTP framework, the rate-limit provider, the OpenAPI generation and lint tooling, hosting, the runtime and module format, the package manager, and the concrete infrastructure remain implementation choices under `services/api/`, C-32, and C-33; they are not decided here. The OpenAPI document required by API-004 is an implementation deliverable and does not exist at acceptance. C-30, C-32, C-33, C-34, and C-35 are planned capabilities without a spec file yet; the boundaries in API-068 and API-072 name the planned owners, not existing artifacts. C-17's ingestion and C-30's presentation remain theirs.

## Test map

| Test family | Requirement IDs |
|---|---|
| Interface style, deployment scope, traceability, contract, versioning, envelopes | API-001–API-007 |
| Resource set and resources | API-008–API-023 |
| Fields, encoding, provenance, finality, availability | API-024–API-030 |
| Cursor pagination, page size, order, filters | API-031–API-038 |
| Freshness envelope, provisional labeling, community composition, lifecycle | API-039–API-045 |
| Error envelope, codes, validation, not found, read-only denial, no leak | API-046–API-051 |
| Read-only, public reads, no protocol math | API-052–API-054 |
| Rate limits, health, readiness, degradation, cache, logs | API-055–API-062 |
| Strict validation, parameterized SQL, public data, no body | API-063–API-066 |
| Boundaries with C-18, C-30, C-01–C-12, C-13, C-17, C-32–C-35 | API-067–API-072 |

## References

- [Spec conventions](../README.md)
- [Capability map](../capability-map.md) — C-18, C-19, C-30, C-32–C-35
- [Glossary](../../glossary.md)
- [Clarification log](../../clarification-log.md) — Q-163–Q-166
- [Indexer read model](../C-18-indexer-read-model/spec.md) — C-18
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
- [Architecture decisions](../../architecture/decisions.md)
- [`services/api/constitution.md`](../../../services/api/constitution.md)
- [`services/indexer/constitution.md`](../../../services/indexer/constitution.md)
