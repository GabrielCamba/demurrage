# Public dashboard views

**Status:** accepted
**Area:** `DASHBOARD`
**Requirement IDs:** DASHBOARD-001–DASHBOARD-093
**Last updated:** 2026-12-09

## Context

C-30 owns the public, read-only presentation layer of `apps/dashboard/`: the landing page and community directory, the community detail page, the read-only proposal views, and the protocol status page. The dashboard renders community data so that members and outsiders can decide whether to join, how a community is doing, and what its governance is doing, without a login and without a wallet.

C-19 owns the public API: resources, routes, fields, encodings, cursor pagination, the freshness envelope, error codes, and rate limits. C-30 consumes that interface and defines no part of it. C-18 owns the read model, C-17 owns ingestion and finality, and C-01–C-12 own every protocol rule and value. C-14 owns pure rust and supply previews. C-13 owns generated bindings, domain types, and the canonical forms of addresses and hashes. C-31 owns the proposal form, the decoded preview before signing, wallet connection, and the signing handoff. C-35 owns cross-stack scenarios.

The chain stays the source of truth, the read model and the API are rebuildable caches, and the dashboard is a cache of a cache that never writes. This spec defines what the dashboard shows, how it labels freshness, how it formats values, and how it stays shareable, crawlable, accessible, and translatable. It does not define protocol behavior, API behavior, ingestion, wallet behavior, or an implementation choice that `apps/dashboard/AGENTS.md` leaves open.

### View map

```mermaid
flowchart LR
    V[Visitor] --> L["/ landing + directory"]
    V --> C["/communities/{communityId}"]
    V --> P["/communities/{communityId}/proposals/{proposalId}"]
    V --> S["/status"]
    L --> A1["GET /v1/communities"]
    C --> A2["GET /v1/communities/{communityId}"]
    C --> A3[".../configuration, .../supply, .../members"]
    C --> A4[".../proposals, .../treasury, .../treasury/spends"]
    C --> A5[".../funding"]
    P --> A6[".../proposals/{proposalId}, .../votes"]
    S --> A7["GET /v1/freshness, /v1/health, /v1/readiness"]
    S --> A8["GET /v1/genesis-gas, /v1/genesis-gas/activity"]
```

Every arrow is a read. There is no arrow from the dashboard to a wallet, a node, or a write path.

## Scope and non-goals

**In scope**

- The landing page and the community directory over `GET /v1/communities`.
- The community detail page and its sections: identity and summary, supply, rust parameters, members and aliases, proposals, treasury and spends, funding, participation, and freshness.
- Read-only proposal list and detail, including the tally, the passage result, the executed flag, and the votes table, exactly as C-19 serves them.
- Read-only treasury, funding, and genesis gas presentation.
- Freshness labelling on every view, chart, and table, including provisional, stale, and unavailable states.
- Empty, loading, error, rate-limited, and unavailable states, and `invalid_cursor` recovery.
- The closed chart set and the table rules, including the accessible data-table alternative of each chart.
- Display formatting of base-unit amounts, rust-unit amounts, percentages, addresses, timestamps, identifiers, and counts.
- Stable, shareable URLs; metadata, OpenGraph, canonical, sitemap, robots, and indexability.
- Accessibility to WCAG 2.1 AA, localization to English and Spanish, and the presentation test plan.
- Boundaries with C-06, C-08, C-09, C-11, C-13, C-14, C-18, C-19, C-31, and C-35.

**Non-goals**

- API routes, query parameters, fields, cursors, encodings, error codes, rate limits, and the freshness envelope; C-19.
- Ingestion, reorg handling, finality, and lag; C-17. Read-model entities and freshness storage; C-18.
- Rust, supply, tally, passage, execution, and accounting rules; C-01–C-09. Tokenomics previews; C-14.
- The proposal form, the decoded preview before signing, wallet connection, the signing handoff, and submission; C-31.
- Any on-chain write, signature, key, transaction, or server-side mutation.
- Private views, authenticated views, member-only views, and any per-wallet view.
- Cross-stack end-to-end scenarios, fixtures, and the smoke and full suites; C-35.
- Deployment artifacts, hosting, the local stack, and CI gate configuration; C-32, C-33, and C-34.
- The choice of router and rendering strategy, wallet connection channel, generated API client, i18n library and workflow, hosting target, chart library, and accessibility testing library.
- Analytics, telemetry, pixels, and third-party error reporting.

## Actors and permissions

| Actor | Allowed | Denied |
|---|---|---|
| Visitor (member or outsider) | Read every public view without login; navigate, paginate, refresh, switch language, read the data-table alternative of a chart | Writing; signing; connecting a wallet in C-30; seeing any private, per-wallet, or authenticated view |
| Member | The same read access as a visitor | Any additional view or write from C-30; membership grants no dashboard privilege |
| Dashboard | Request documented C-19 resources; render served values; compute display-derived values under DASHBOARD-023 and format them; keep a previous response as a stale snapshot | Writing protocol state; signing; holding a key; reading the chain, the read model, a database, or a service source; deriving protocol values; inventing a field, a route, a cursor, or a freshness value |
| API (C-19) | Serve resources and the freshness envelope | Being redefined, extended, or bypassed by the dashboard |
| Wallet and proposal flow (C-31, C-21) | Receive a visitor who leaves the dashboard for a write flow | Being embedded, driven, or substituted by C-30 |
| E2E (C-35) | Drive the views against a seeded indexer; reuse the dashboard test hooks | Treating a rendered value as a source of truth; editing fixtures to force a pass |

## State and data

The dashboard holds no durable state and no protocol state. Its state is a set of read results keyed by view and resource, each carrying the freshness envelope of the response that produced it, plus the presentation state of the current visit. The glossary defines public view, freshness caption, stale snapshot, and display-derived value; the rows below state what the dashboard holds for each.

| Item | Meaning |
|---|---|
| Public view | One of the four page types in DASHBOARD-001. It renders C-19 data and offers no write control. |
| View response | The C-19 response a view renders, together with its freshness envelope (API-040). It is the only source of a displayed value and of that value's freshness. |
| Freshness caption | The per-chart and per-table label that carries the indexed block height, the freshness timestamp, and the provisional, stale, or unavailable state of the response that produced that chart or table. |
| Page freshness summary | The page-level summary of the latest view responses, carrying the chain ID, the indexed block height, the freshness timestamp, and the provisional flag. |
| Stale snapshot | A previously loaded view response, retained after a refresh failed, displayed with its own block height and timestamp and never relabelled with a newer head. |
| Display-derived value | A value the dashboard computes for display from fields of a single served row using integer arithmetic, such as the per-proposal participation value of DASHBOARD-023. It is never a protocol value, never authoritative, and never used to derive a served value. |
| Display formatter | A pure function that turns a canonical served value and the active locale into presentation text. It never changes, rounds up, or reinterprets the value. |
| Test hook | A locale-independent attribute that names the `DASHBOARD-NNN` requirement a view or control verifies, used by Playwright and C-35 without replacing the accessible name. |

### View sources

Each view declares its source resources. A resource not listed for a view is not requested by that view.

| View | C-19 resources | Charts | C-14 previews |
|---|---|---|---|
| Landing and directory (`/`) | `/v1/communities` | None | None |
| Community detail (`/communities/{communityId}`) | `/v1/communities/{communityId}`, `/configuration`, `/supply`, `/members`, `/proposals`, `/treasury`, `/treasury/spends`, `/funding` | Supply composition | None |
| Proposal detail (`/communities/{communityId}/proposals/{proposalId}`) | `/proposals/{proposalId}`, `/votes` | Proposal tally | None |
| Status (`/status`) | `/v1/freshness`, `/v1/health`, `/v1/readiness`, `/v1/genesis-gas`, `/v1/genesis-gas/activity` | None | None |

No view consumes a C-14 preview in v1. The settlement, remainder-split, mint, and burn previews require inputs that C-19 does not expose, such as the rate history, the settlement timestamp, the escrow-before value, the treasury exact balance, and the numeric domain. Rendering a preview from substitute inputs presents a fabricated value, and rendering it as chain truth violates DASHBOARD-005 and DASHBOARD-006. C-14 remains a dependency as the owner of the only preview values the dashboard is allowed to present; the boundary is defined by DASHBOARD-092. The missing inputs are recorded under [Open decisions](#open-decisions).

### Freshness model

| Level | Shown | Source |
|---|---|---|
| Page | Chain ID, indexed block height, freshness timestamp, provisional flag | The envelope of the latest response the page loaded |
| Chart and table | Indexed block height, freshness timestamp, and provisional, stale, or unavailable state | The envelope of the response that produced that chart or table |
| Row | Provisional badge only | `provenance.finality` of that row (API-029, API-041) |

A freshness output that the API reports as unavailable is displayed with the localized word for unavailable. Zero, an empty value, a dash, and a null placeholder are denied as substitutes, because an unavailable output has no value (API-030, API-045).

### Configuration presentation map

The rust parameters section displays the configuration rows the API serves. C-09 owns every parameter identifier, type, unit, and bound; C-30 owns only the localized label and the rendering. The map is closed: it contains exactly the nine scalar parameters of C-09, and every other identifier is displayed by the unknown-identifier rule of DASHBOARD-018.

| Parameter identifier (C-09) | Label | Unit | Rendering |
|---|---|---|---|
| `governance.approval-threshold` | Approval threshold | Percentage points | Exact integer followed by `%` |
| `governance.voting-duration` | Voting duration | Seconds | Exact integer with the localized seconds unit |
| `governance.proposal-limit` | Proposal limit | Proposals per member per rolling window | Exact integer |
| `governance.rolling-window` | Rolling window | Seconds | Exact integer with the localized seconds unit |
| `governance.creation-cooldown` | Creation cooldown | Seconds | Exact integer with the localized seconds unit |
| `token.rust-rate` | Rust rate | `1e-18` of the annual nominal rate | Exact percentage by integer division by `10^16`, trailing zeros removed, followed by `%` |
| `funding.per-transaction-cap` | Per-transaction cap | Native base units | Exact integer with the localized native-base-unit label |
| `funding.per-member-rate-limit` | Per-member rate limit | Native base units | Exact integer with the localized native-base-unit label |
| `funding.rate-limit-period` | Rate-limit period | Seconds | Exact integer with the localized seconds unit |

`funding.relayer-allowlist` is a set parameter rather than a scalar, so it is not in the scalar map: a configuration row carrying it is displayed with its raw identifier and raw value under the unknown-identifier rule. The labels are user-facing strings and must exist in both locales (DASHBOARD-076).

## Requirements

### Ownership, sources, and boundaries

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| DASHBOARD-001 | C-30 must own exactly four public view types: the landing page and community directory at `/`, the community detail page at `/communities/{communityId}`, the read-only proposal detail page at `/communities/{communityId}/proposals/{proposalId}`, and the protocol status page at `/status`. Any other page type is denied. | The route inventory contains exactly the four view types and no other public page; a request to another path renders the not-found state; no private, authenticated, per-wallet, or per-member page exists. | Planned routing test `test_dashboard_001_closed_view_set` (DASHBOARD-001). |
| DASHBOARD-002 | C-19 must be the only source of public data. The dashboard must not read the chain, an RPC endpoint, a contract, the indexer read model, a database, or a service source, and must not carry an RPC endpoint in the client bundle. | A source and network review finds requests only to the documented `/v1` resources; with no RPC configured the views still render from the API; no chain client, contract binding call, database client, or service import exists. | Planned boundary test `test_dashboard_002_api_only_source` (DASHBOARD-002). |
| DASHBOARD-003 | The dashboard must be read-only. It must not write protocol state, sign, submit a transaction, hold a key, or expose a route handler, server action, or API route that mutates protocol or application state. | A surface review finds no signing, submission, key handling, or mutating handler; every request the views issue is a documented `GET`; no cookie, session, or server-side record is written. | Planned boundary test `test_dashboard_003_read_only` (DASHBOARD-003). |
| DASHBOARD-004 | The proposal form, the decoded preview before signing, wallet connection, the signing handoff, and submission belong to C-31 and must not be implemented in C-30. C-30 must not connect a wallet, request a signature, or render a control that starts a write flow. | No view renders a proposal form, a preview-before-signing surface, a connect-wallet control, or a submit control; a write action is only reachable by leaving the dashboard for a C-31 flow, if any. | Planned boundary test `test_dashboard_004_no_write_flow` (DASHBOARD-004). |
| DASHBOARD-005 | C-30 must not render a C-14 tokenomics preview in v1, because C-19 exposes none of the required preview inputs. A preview must never be presented as chain truth, and a value computed from substitute inputs is denied. C-14 remains the owner of the only preview values the dashboard is allowed to present, and DASHBOARD-092 fixes that boundary. | No view renders a preview value, a preview label, or a preview chart; a review of the views finds no settlement, remainder-split, mint, or burn preview surface; the missing inputs are listed under Open decisions. | Planned boundary test `test_dashboard_005_no_preview` (DASHBOARD-005). |
| DASHBOARD-006 | C-30 must not compute or derive a protocol value. Supply target, total supply, exact supply, difference, uncollected rust escrow, tally, status, passage result, executed flag, accounted balance, and rust parameters must be displayed only as served by C-19. | A source review finds no rust, supply, tally, passage, status, execution, or accounting formula; every displayed protocol value equals the served value; removing a served field makes the view show it as missing rather than computing it. | Planned boundary test `test_dashboard_006_no_protocol_math` (DASHBOARD-006). |
| DASHBOARD-007 | C-18 owns the read model and C-17 owns ingestion. C-30 must consume only the C-19 interface and must not depend on read-model entities, table names, cursors, or freshness storage. | The dependency graph contains no read-model, indexer, or database import; no view depends on an entity name or a stored cursor format; the fields consumed are the documented API fields. | Planned boundary test `test_dashboard_007_read_model_boundary` (DASHBOARD-007). |
| DASHBOARD-008 | C-06, C-08, C-09, and C-11 own the meaning of treasury, proposal, configuration, and community data. C-30 must display those values with presentation labels only and must not restate, extend, or reinterpret a rule, a bound, a status definition, or an effect. | A review finds no protocol rule in the spec or the views; every label maps to a served enumeration or parameter identifier; an unknown value is shown verbatim rather than interpreted. | Planned boundary test `test_dashboard_008_meaning_boundary` (DASHBOARD-008). |
| DASHBOARD-009 | API response types must come from the generated API client or generated contract types derived from the C-19 contract; hand-written response types and hand-written contract bindings are denied. C-13 domain types and parsers are allowed for validation and for value carrying, but must not be used to open a connection. | The repository contains no hand-written response type or binding; a fixture hand-written response type fails the check; the generated artifacts are the only declared source of API and contract shapes. | Planned boundary test `test_dashboard_009_generated_types` (DASHBOARD-009). |
| DASHBOARD-010 | C-35 must own cross-stack scenarios and fixtures, and C-32, C-33, and C-34 must own the local stack, deployment artifacts, and CI gates. C-30 must define only its own presentation tests, consume a seeded API, and define no deployment step, fixture schema, or pipeline. | The spec contains no stack, deployment, fixture-schema, or CI-gate definition; the presentation tests run against a seeded API and reuse C-35 fixtures when available. | Planned boundary test `test_dashboard_010_infra_boundary` (DASHBOARD-010). |
| DASHBOARD-011 | Every public view must be readable without login, session, cookie, or API key. Private data must not be rendered: no key material, no signed payload, no wallet-private value, and no field the API marks non-public. | Every view renders for an anonymous request; no view redirects to a login; a rendered-field inventory contains only public C-19 fields; a scan finds no key material or wallet-private value. | Planned access test `test_dashboard_011_public_reads` (DASHBOARD-011). |
| DASHBOARD-012 | C-30 must not include analytics, telemetry, advertising pixels, session recording, or third-party error reporting, and must not load a third-party script in v1. Any future analytics requires an approved ADR and a spec that defines it. | The built bundle loads no third-party origin; a network capture of every view shows requests only to the application origin and the API origin; no analytics identifier or event exists. | Planned security test `test_dashboard_012_no_telemetry` (DASHBOARD-012). |

### Pages and content

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| DASHBOARD-013 | The landing page must present the community mission, a short explanation of how the protocol works, the community directory, and an informational call to action for creating or joining a community. The call to action must not connect a wallet, start a ceremony, or imply that the dashboard performs the creation. | The landing page renders the mission, the explanation, the directory, and the informational call to action; the call to action performs no write and no wallet connection; a static-content review finds no proposal form or signing surface. | Planned Playwright test `test_dashboard_013_landing` (DASHBOARD-013). |
| DASHBOARD-014 | The directory must render the community list from `GET /v1/communities` in the order the API serves, using the documented default page size, with an explicit control that follows `page.nextCursor`. It must not re-sort, filter, search, or deduplicate the served rows, and it must not send an undocumented or repeated query parameter. | The first page shows the served rows in served order; the control continues with the returned cursor and appends without duplicates or gaps; no filter, search, or sort parameter is sent; a client-side reorder is absent. | Planned Playwright test `test_dashboard_014_directory_paging` (DASHBOARD-014). |
| DASHBOARD-015 | When the directory response has an empty `data` array and a `null` `nextCursor`, the page must render an explicit empty state that states that no community exists yet, shows the freshness summary of that response, and offers the informational creation call to action. An empty state must not be rendered as an error. | An empty seeded API renders the empty state with the freshness summary; no error code or retry prompt is shown; the creation call to action is present and performs no write. | Planned Playwright test `test_dashboard_015_directory_empty` (DASHBOARD-015). |
| DASHBOARD-016 | The community detail page must render exactly these sections for the addressed community: identity and summary from the community resource, supply, rust parameters, members, proposals, treasury and spends, funding, participation, and the freshness summary. A section whose resource failed must render its own unavailable or error state without hiding the other sections. | Each section renders from its declared resource; a forced failure of one resource renders only that section's state; no section is omitted and no undeclared section exists. | Planned Playwright test `test_dashboard_016_community_sections` (DASHBOARD-016). |
| DASHBOARD-017 | The supply section must display `totalSupply`, `exactSupply`, `supplyTarget`, `difference`, and `uncollectedRustEscrow` as served, each with its unit and with the freshness caption of the supply response. The dashboard must not display a distribution chart, must not sum approved values, and must not derive a supply figure. | The five served values appear with units and one freshness caption; no distribution chart exists; no sum or derived supply value is displayed; a changed served field changes only that field. | Planned unit and Playwright test `test_dashboard_017_supply_section` (DASHBOARD-017). |
| DASHBOARD-018 | The rust parameters section must display the configuration rows served by `GET /v1/communities/{communityId}/configuration`, using the closed presentation map in [Configuration presentation map](#configuration-presentation-map): an identifier in the map is displayed with its localized label, its unit, and its formatted value; any other identifier, including `funding.relayer-allowlist`, is displayed with its raw identifier and raw value under a neutral label and with no guessed unit. The map must not contradict the C-09 parameter definitions. | The nine mapped identifiers show their label, unit, and formatted value; `funding.relayer-allowlist` and an unknown identifier show the raw identifier and raw value; no row is hidden or mapped to another parameter; each mapped row cites its C-09 identifier. | Planned unit test `test_dashboard_018_configuration_labels` (DASHBOARD-018). |
| DASHBOARD-019 | The members table must display the served `address`, `alias`, `status`, and `approvedValue` for each member row, in the served order, with a freshness caption. An absent alias must be shown with an explicit localized "no alias" text; `null` must not be rendered as an empty cell or as the string "null". The dashboard must not display a total member count or any member-count-derived metric, because C-19 serves no member count. | Rows show the four fields; an alias-bearing row shows the alias; an alias-absent row shows the explicit text; no members total appears; ordering equals the served order. | Planned Playwright test `test_dashboard_019_members_table` (DASHBOARD-019). |
| DASHBOARD-020 | The proposals table on the community page must display, per served proposal row, the proposal identifier, the action type, the status, the creator, the end timestamp, and the executed flag, in the served order, with a freshness caption and a link to the proposal detail page. It must not display a passage result for a proposal whose status is still voting. | Each row shows the six fields and the detail link; the order equals the served order; a voting proposal shows no passage result; the link resolves to the proposal detail URL. | Planned Playwright test `test_dashboard_020_proposals_table` (DASHBOARD-020). |
| DASHBOARD-021 | The treasury section must display the served `accountedBalance` and `rustExempt` values and a spends table with `spendIndex`, `proposalId`, `recipient`, `amount`, and `resultingAccountedBalance`, each with a freshness caption. It must not display a native balance, a spend total, or a treasury balance the API does not serve. | The two treasury values and the five spend fields appear; a spend total and a native balance are absent; the freshness caption is present on both the values and the table. | Planned Playwright test `test_dashboard_021_treasury_section` (DASHBOARD-021). |
| DASHBOARD-022 | The funding section must display the served `accountedBalance`, `perTransactionCap`, `perMemberLimit`, `rateLimitPeriod`, `windowAnchor`, and `windowIndex`, each with its unit and with the funding freshness caption. Native amounts must be displayed as exact integers labelled as native base units. This applies regardless of any deployment or chain metadata available to the dashboard: in v1 the dashboard must not display a native coin symbol, must not convert native base units to a coin amount, and must not assume a decimal count. A coin-denominated display requires a new requirement. | Every funding field appears with its unit; a native amount renders as an exact integer with the native-base-unit label; no coin symbol, decimal conversion, or assumed decimals appear, including when deployment metadata is supplied to the test build. | Planned unit test `test_dashboard_022_funding_section` (DASHBOARD-022). |
| DASHBOARD-023 | The participation value of a proposal must be a display-derived value: `cast = yes + no + abstain` and `participation = floor(cast × 10000 / memberCount)`, rendered with two decimal digits as a percentage, computed with `bigint`. When `memberCount` is `"0"`, the participation value must be displayed as unavailable, never as zero percent. The value must be labelled as derived from the served tally and member count, and must never be used to derive the status, the passage result, or the executed flag. | `yes=3, no=1, abstain=1, memberCount=8` renders `62.50%`; `memberCount="0"` renders unavailable; the label states the derivation; changing the served passage result does not change the participation value; no floating-point operation occurs. | Planned unit test `test_dashboard_023_participation` (DASHBOARD-023). |
| DASHBOARD-024 | The status page must display the full C-19 freshness envelope from `GET /v1/freshness`, the health status from `GET /v1/health`, the readiness status from `GET /v1/readiness`, and the genesis gas summary with its activity table. It must explain that a health response reporting unavailable freshness outputs is expected and is not a degradation. | The envelope outputs appear with their availability state; health, readiness, genesis gas, and the activity table render; a health response with all outputs unavailable is labelled expected and not as a fault; a genesis gas `not_found` renders a "not established" state rather than zero. | Planned Playwright test `test_dashboard_024_status_page` (DASHBOARD-024). |

### Proposal views

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| DASHBOARD-025 | The proposal detail page must display the served proposal identifier, creator, action type, action fields, `memberCount`, `threshold`, `requiredYesCount`, `creationTimestamp`, `endTimestamp`, the tally, `status`, `passageResult`, and `executed`, with the proposal freshness caption. A `passageResult` reported as unavailable must be displayed as unavailable and must never be inferred, and an executed proposal must still display its served passage result. | Every served field appears; during voting the passage result is shown unavailable; after the end the served passage result appears; an executed proposal shows `executed` and its passage result; no value is inferred from the tally. | Planned Playwright test `test_dashboard_025_proposal_detail` (DASHBOARD-025). |
| DASHBOARD-026 | The action fields must be rendered according to the served `actionType`, using only the served typed fields and the localized label for that type. The dashboard must not decode calldata, must not derive an effect, and must render an action type outside the known set with the raw value in a neutral "unsupported action type" presentation. | Each supported action type renders its served fields with its label; no calldata is decoded and no effect category is shown; an unknown action type renders the neutral presentation with the raw value. | Planned unit and Playwright test `test_dashboard_026_action_rendering` (DASHBOARD-026). |
| DASHBOARD-027 | The votes table must display the served `voter` and `choice` for each vote row, in the served order, with a freshness caption. The dashboard must not resolve an alias for a voter, must not infer a vote, and must not display a vote total other than the tally the API serves. | Each vote row shows address and choice; no alias is resolved; the order equals the served order; the tally displayed equals the served tally and no additional total appears. | Planned Playwright test `test_dashboard_027_votes_table` (DASHBOARD-027). |
| DASHBOARD-028 | The proposal views must be read-only. They must not render a create, vote, execute, or connect-wallet control, must not pre-fill a draft, and must not start a C-31 flow automatically. | No control on either proposal view performs or starts a write; a control inventory finds no vote, execute, create, or connect-wallet action; no draft state is created. | Planned boundary test `test_dashboard_028_proposal_views_read_only` (DASHBOARD-028). |

### Freshness

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| DASHBOARD-029 | Every page must display a page freshness summary with the chain ID, the indexed block height, the freshness timestamp, and the provisional flag from the latest response it rendered, using the API availability objects without reinterpretation. | Each of the four view types shows all four values; an unavailable output shows the localized unavailable text; the chain ID is always present; the values match the response envelope. | Planned Playwright test `test_dashboard_029_page_freshness` (DASHBOARD-029). |
| DASHBOARD-030 | Every chart and every table must display a freshness caption carrying the indexed block height and the freshness timestamp of the response that produced it, plus the provisional, stale, or unavailable state. A chart or table without a caption is denied. | Every chart and table in every view has a caption with both values and the state; a fixture response with an unavailable timestamp renders the unavailable text; removing a caption fails the check. | Planned Playwright test `test_dashboard_030_freshness_caption` (DASHBOARD-030). |
| DASHBOARD-031 | An unavailable freshness output or value must be rendered with the localized word for unavailable. The dashboard must not render zero, an empty string, a dash, `n/a`, `--`, or a null placeholder in its place. | Every unavailable output in every view shows the localized word; a scan for numeric or dash placeholders in an unavailable position finds none; a zero is never displayed for an unavailable value. | Planned unit and Playwright test `test_dashboard_031_unavailable_rendering` (DASHBOARD-031). |
| DASHBOARD-032 | When the envelope `provisional` flag is true, the page must state that the displayed data is not fully final and that a provisional row is subject to reorg. Every row whose `provenance.finality` is provisional must carry a visible provisional badge; a final row must carry no finality badge. | A provisional response shows the page statement and badges exactly the provisional rows; a response with no provisional row shows neither the statement as a claim of provisional rows nor a finality badge; a final row has no badge. | Planned Playwright test `test_dashboard_032_provisional_marking` (DASHBOARD-032). |
| DASHBOARD-033 | When a refresh fails after a successful load, the dashboard must keep the previous response as a stale snapshot, label it stale, and show the block height and timestamp of that snapshot. It must not relabel the snapshot with a newer head, must not merge it with a partial new response, and must not hide the failure. | A failed refresh shows the stale label with the snapshot's own block and timestamp; a newer head in a later successful response replaces the snapshot and its caption; no mixed-head value appears. | Planned Playwright test `test_dashboard_033_stale_snapshot` (DASHBOARD-033). |
| DASHBOARD-034 | The dashboard must not claim that data is live, real-time, current, or up to date, and must not tick, animate, or recompute a served value over time. A relative-time phrase is denied as a substitute for the absolute block timestamp. | A text scan of every view finds no live, real-time, or up-to-date claim; no timer updates a served value; no relative-time phrase replaces the block timestamp. | Planned Playwright test `test_dashboard_034_no_live_claim` (DASHBOARD-034). |
| DASHBOARD-035 | Refresh must be explicit. The dashboard must not poll on an interval, open a websocket or server-sent event stream, or refetch on focus without a visitor action. | A network capture during an idle view shows no periodic request and no stream; refreshing requires the visible control; a focus event triggers no refetch. | Planned Playwright test `test_dashboard_035_explicit_refresh` (DASHBOARD-035). |
| DASHBOARD-036 | The dashboard must not synthesize, cache across deployments, or relabel a freshness value. A value that is not present in the response that produced the view must be shown unavailable rather than copied from another response or from a previous visit. | A response missing an output renders unavailable; a value from a prior response is never displayed against a newer response; a chain ID change is reflected and never masked. | Planned unit test `test_dashboard_036_no_freshness_fabrication` (DASHBOARD-036). |

### States and errors

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| DASHBOARD-037 | A loading state must not display a value, a zero, a placeholder number, or a skeleton shaped like data. It is allowed to show a neutral progress indicator and the section title. | During load no value, zero, or numeric placeholder is rendered; the progress indicator is present; a completed load replaces the indicator with the served values. | Planned Playwright test `test_dashboard_037_loading` (DASHBOARD-037). |
| DASHBOARD-038 | Each list and each optional section must define an explicit empty state distinct from loading, error, and unavailable, and must render it when the served list is empty. | An empty members list, proposals list, votes list, spends list, and genesis activity list each render their explicit empty state; an empty state is visually and semantically distinct from the error and loading states. | Planned Playwright test `test_dashboard_038_empty_states` (DASHBOARD-038). |
| DASHBOARD-039 | The dashboard must map every public error code to a distinct presentation: `not_found` renders a not-found state with a link back and the HTTP 404 status; `unavailable` renders an unavailable state with a manual retry and the HTTP 503 status; `rate_limited` renders a rate-limited message carrying the `Retry-After` value as static text and a manual retry; `invalid_cursor` follows DASHBOARD-040; `validation_error`, `method_not_allowed`, and `internal_error` render a generic error state showing the stable code. | Each code renders its documented state with the documented status; a code outside the set is not invented; the rate-limited state shows the header value and no countdown; the generic state shows the stable code. | Planned Playwright test `test_dashboard_039_error_mapping` (DASHBOARD-039). |
| DASHBOARD-040 | On `invalid_cursor`, the dashboard must restart the affected list from its first page once, automatically and without an error message. If the restarted request fails again with `invalid_cursor`, it must render the generic error state. | A first `invalid_cursor` restarts the list and shows the first page; a second consecutive `invalid_cursor` renders the generic error state; no partial page is rendered and no item is duplicated. | Planned Playwright test `test_dashboard_040_invalid_cursor` (DASHBOARD-040). |
| DASHBOARD-041 | A `not_found` response must render a not-found state that names the missing resource type, offers a link to the directory, and returns the HTTP 404 status. It must not render the generic error state and must not retry. | An unknown community or proposal renders the not-found state with the directory link and 404; no retry request is issued; the generic error state is absent. | Planned Playwright test `test_dashboard_041_not_found` (DASHBOARD-041). |
| DASHBOARD-042 | An `unavailable` response must render an unavailable state with a manual retry and the HTTP 503 status. When a stale snapshot exists, the state must show the stale snapshot with its own freshness rather than hiding it, and must not present it as current. | A 503 renders the unavailable state with 503; with a prior snapshot the stale data remains with its stale label; a retry is manual and the success path restores the current data. | Planned Playwright test `test_dashboard_042_unavailable` (DASHBOARD-042). |
| DASHBOARD-043 | A `rate_limited` response must render the rate-limited state, display the `Retry-After` value as static text, and offer a manual retry. The dashboard must not retry automatically and must not display a countdown that it computes. | A 429 renders the state with the header value as text; no automatic retry occurs; no timer or countdown is rendered; the manual retry succeeds after the window. | Planned Playwright test `test_dashboard_043_rate_limited` (DASHBOARD-043). |
| DASHBOARD-044 | An error presentation must show only the stable public code and a localized generic message. It must not display `error.details`, SQL, stack traces, internal hostnames, upstream details, a raw rejected value, or a request identifier. | Each error state shows the code and the localized message only; a scan finds no details array, stack, SQL, hostname, or raw value; no request identifier is rendered. | Planned security test `test_dashboard_044_no_error_detail` (DASHBOARD-044). |

### Charts and tables

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| DASHBOARD-045 | The chart set must be exactly two charts: the supply composition chart on the community page and the proposal tally chart on the proposal detail page. Any other chart is denied. | The rendered chart inventory contains exactly the two charts; no chart appears on the landing page, the status page, or the members, spends, votes, proposals, funding, or genesis activity tables. | Planned Playwright test `test_dashboard_045_closed_chart_set` (DASHBOARD-045). |
| DASHBOARD-046 | The supply composition chart must plot `totalSupply`, `supplyTarget`, and `difference` as three series, each taken from its served field, with the supply freshness caption. It must not compute a ratio, a percentage, or a fourth series. | Three series appear with the served values; a changed field changes only its series; no ratio, percentage, or computed series exists; the caption is present. | Planned unit and Playwright test `test_dashboard_046_supply_chart` (DASHBOARD-046). |
| DASHBOARD-047 | The proposal tally chart must plot the served `yes`, `no`, and `abstain` values as three series and mark the served `requiredYesCount` as a reference value. It must not color a bar as passing or failing, must not display a computed verdict, and must show the proposal freshness caption. | Three series and the reference marker appear with the served values; no pass or fail styling and no verdict text exist; the caption is present. | Planned unit and Playwright test `test_dashboard_047_tally_chart` (DASHBOARD-047). |
| DASHBOARD-048 | A paginated list must not be rendered as a chart, a trend, a series, or a total. The dashboard must not aggregate rows across pages, sum a paginated column, or plot a value against `provenance.blockTimestamp`. | A source and surface review finds no chart, trend, series, or total built from a paginated response; spends, votes, proposals, members, funding activity, and genesis activity appear only as tables. | Planned boundary test `test_dashboard_048_no_list_charts` (DASHBOARD-048). |
| DASHBOARD-049 | Every table must have a caption that names its source and freshness, column headers marked as headers with their scope, and rows in the served order. The dashboard must not offer client-side sorting, a page number, a page selector, or a total row count. | Each table has a caption and scoped headers; the row order equals the served order; no sort control, page number, page selector, or total count is rendered; pagination uses only the load-more control. | Planned Playwright test `test_dashboard_049_table_rules` (DASHBOARD-049). |

### Formatting

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| DASHBOARD-050 | C-30 must own every display formatter. Formatters must be pure functions that accept a canonical served value and the active locale and return presentation text; they must use `bigint` for value-bearing arithmetic and must not use `number`, floating point, or a decimal library. | The formatter inventory covers token amounts, rust-unit amounts, percentages, addresses, timestamps, identifiers, and counts; every formatter is pure and locale-parameterized; a `number` in a value-bearing formatter fails the type check. | Planned unit test `test_dashboard_050_formatter_ownership` (DASHBOARD-050). |
| DASHBOARD-051 | A base-unit token amount must be formatted by integer division by `10^18`, producing an exact decimal string with trailing zeros removed, then applying locale grouping to the integer part only. The exact value must be the default; a compact rendering is allowed only where DASHBOARD-052 permits it, must truncate and never round, and must never render a non-zero value as zero. | `"1000000000000000001"` renders `1.000000000000000001`; `"2500000000000000000"` renders `2.5`; `"0"` renders `0`; a compact rendering of a value below its precision renders the exact value instead of zero; no rounding up occurs. | Planned unit test `test_dashboard_051_token_amount` (DASHBOARD-051). |
| DASHBOARD-052 | A rust-unit value, including `exactSupply` and `uncollectedRustEscrow`, must be formatted by integer division by `10^36`, producing an exact decimal string with trailing zeros removed. A compact rendering is allowed to truncate to at most six fraction digits only when the truncated result is non-zero, and the exact value must remain available in the accessible name and in an exact-value control. | `"1250000000000000000000000000000000000000"` renders `1,250`; `"300000000000000000"` renders `0.0000000000000000003`; a compact rendering of that value shows the exact value rather than `0`; the exact value is reachable from the accessible name. | Planned unit test `test_dashboard_052_rust_units` (DASHBOARD-052). |
| DASHBOARD-053 | A percentage must be computed from `bigint` integers as `floor(numerator × 10000 / denominator)` and rendered with exactly two decimal digits. A zero denominator must render unavailable. The dashboard must not use a floating-point percentage. | `1` of `3` renders `33.33%`; `5` of `8` renders `62.50%`; a zero denominator renders unavailable; no floating-point operation occurs. | Planned unit test `test_dashboard_053_percentage` (DASHBOARD-053). |
| DASHBOARD-054 | An address must be displayed with its canonical lowercase form available in full, both in the accessible name and through a copy control. A visual truncation is allowed only when it is reversible and deterministic, and must never change the canonical value or the copy result. | The accessible name contains all 42 characters; the copy control yields the exact canonical address; a truncated rendering is deterministic and the full value remains reachable; an uppercase or shortened input is never produced by the formatter. | Planned unit test `test_dashboard_054_address` (DASHBOARD-054). |
| DASHBOARD-055 | A timestamp must be rendered from its Unix seconds value in the visitor's time zone using the active locale, always with an explicit zone label. When the rendering environment does not know the visitor's zone, the timestamp must be rendered in UTC with the literal label `UTC`. The dashboard must not render a bare local time without a zone label. | With the zone pinned to `Europe/Madrid` and locale `en-US`, `1700000000` renders `Nov 14, 2023, 11:13:20 PM GMT+1`; with zone `UTC`, the same value renders with the `UTC` label; no unlabeled time appears. | Planned unit test `test_dashboard_055_timestamp` (DASHBOARD-055). |
| DASHBOARD-056 | Identifiers, counts, block heights, and proposal identifiers must be rendered verbatim as canonical decimal strings with no locale grouping, thousands separator, padding, or abbreviation. | A proposal identifier `1234` renders `1234`; a block height renders ungrouped; no separator or abbreviation appears; the rendered string equals the served string. | Planned unit test `test_dashboard_056_identifiers` (DASHBOARD-056). |
| DASHBOARD-057 | Absence, unavailability, and an unknown enumeration value must be three distinct presentations. An absent optional field such as `alias` uses the explicit absent text; an availability object with status unavailable uses the unavailable text; an enumeration value outside the known set is rendered verbatim with a neutral label and never mapped to a known value. | An alias-absent row, an unavailable output, and an unknown status each render their distinct presentation; the unknown value appears verbatim; no unknown value is coerced to a known label. | Planned unit test `test_dashboard_057_absent_unavailable_unknown` (DASHBOARD-057). |

### SEO and sharing

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| DASHBOARD-058 | The dashboard URL scheme must be exactly `/`, `/communities/{communityId}`, `/communities/{communityId}/proposals/{proposalId}`, and `/status`, where `communityId` is the canonical lowercase community address and `proposalId` is the canonical unsigned decimal identifier. A URL segment must never be derived from a name, a symbol, a registry index, or another label. | Each route resolves with a canonical segment; a community URL uses the address; no name, symbol, or index appears in a URL; the four route patterns are the only public patterns. | Planned routing test `test_dashboard_058_url_scheme` (DASHBOARD-058). |
| DASHBOARD-059 | A non-canonical path segment, including an uppercase address, a checksum-cased address, a short or long address, or a proposal identifier with a leading zero, must render the not-found state with the HTTP 404 status. The dashboard must not normalize the segment, redirect it, or repair it. | Each non-canonical variant returns 404 with the not-found state; no redirect is issued; no normalized URL is generated. | Planned routing test `test_dashboard_059_noncanonical_url` (DASHBOARD-059). |
| DASHBOARD-060 | Every page must have a unique title and a description derived from the served community name, symbol, address, or proposal identifier. Metadata must not contain a volatile figure such as a supply value, a tally, a status, or a participation percentage. | Each page type has a non-empty unique title and description; two communities produce different titles; a scan of metadata finds no supply, tally, status, or percentage; a community whose name is absent still produces a deterministic title from the address. | Planned unit and Playwright test `test_dashboard_060_metadata` (DASHBOARD-060). |
| DASHBOARD-061 | Every page must declare an OpenGraph title, description, type, URL, site name, and image, and a Twitter card. The declared URL must be the canonical URL of the page. | Every page carries the seven OpenGraph properties and the Twitter card; the declared URL equals the canonical URL; a page missing a property fails the check. | Planned unit test `test_dashboard_061_opengraph` (DASHBOARD-061). |
| DASHBOARD-062 | The OpenGraph image must be stable per community or page and must not contain a served figure, a freshness value, a tally, or a timestamp. It must not be generated from data that changes with an indexed head. | The image is identical across two responses with different supply and tally values; a scan of the image source finds no served figure, timestamp, or freshness value. | Planned unit and visual test `test_dashboard_062_og_image` (DASHBOARD-062). |
| DASHBOARD-063 | Every page must declare a canonical link equal to its own canonical URL, and the declaration must not include a query string, a cursor, or a locale segment. | Each page declares its canonical URL; no cursor or query string appears; a paginated view declares the unpaginated canonical URL. | Planned unit test `test_dashboard_063_canonical_link` (DASHBOARD-063). |
| DASHBOARD-064 | The sitemap must list `/`, `/status`, and community pages obtained by paging `/v1/communities` up to the maximum of 20 pages fixed by DASHBOARD-090, and must not list proposal pages. | The sitemap contains the two static URLs and community URLs from the paged response; no proposal URL appears; the page count never exceeds 20; the sitemap is produced without error at the cap. | Planned unit test `test_dashboard_064_sitemap` (DASHBOARD-064). |
| DASHBOARD-065 | The robots directives must allow crawling of the four public page types and must not disallow a public view. A not-found state must not be indexable through its own 404 status, and an unavailable state must not be indexable through its 503 status. | The robots output allows the public paths and names the sitemap; a 404 and a 503 response carry their status and no indexable content claim; no public view is disallowed. | Planned unit test `test_dashboard_065_robots` (DASHBOARD-065). |
| DASHBOARD-066 | The primary content of every page, including values, tables, chart alternatives, and freshness captions, must be present in the HTML document without executing client JavaScript. Hydration must not change a displayed value without updating its freshness caption in the same update. | With JavaScript disabled, each page shows its content, its tables, its data-table alternatives, and its captions; with JavaScript enabled, a value that changes on hydration carries an updated caption; no value appears only after a client fetch. | Planned Playwright test `test_dashboard_066_crawlable_html` (DASHBOARD-066). |
| DASHBOARD-067 | The dashboard must not emit JSON-LD or another structured-data claim in v1, because no schema.org type describes a community without asserting a property the protocol does not guarantee. | Every page is free of JSON-LD script blocks and microdata claims; adding one fails the check. | Planned unit test `test_dashboard_067_no_structured_data` (DASHBOARD-067). |

### Accessibility

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| DASHBOARD-068 | Every public view must conform to WCAG 2.1 AA. | An automated audit of each view reports no serious or critical violation, and the manual checklist records a pass for each criterion in this section. | Planned accessibility test `test_dashboard_068_wcag_aa` (DASHBOARD-068). |
| DASHBOARD-069 | Every interactive element must be operable by keyboard alone, in a logical order, with a visible focus indicator. Each page must provide a skip link to the main content and must use landmarks and a heading hierarchy with one level-one heading. | Keyboard-only traversal reaches every control in visual order; focus is always visible; the skip link moves focus to the main landmark; landmarks and the heading hierarchy are present with one level-one heading. | Planned accessibility test `test_dashboard_069_keyboard` (DASHBOARD-069). |
| DASHBOARD-070 | Text must meet a 4.5:1 contrast ratio and interface components and graphical objects must meet 3:1, including chart series, focus indicators, and state labels. | A contrast audit of each view meets both ratios, including the chart series and the provisional badge. | Planned accessibility test `test_dashboard_070_contrast` (DASHBOARD-070). |
| DASHBOARD-071 | Every table must expose its caption as an accessible name and its header cells as headers with a scope, so that a screen reader announces the column of each cell. | A screen-reader traversal announces the caption and each header with its column; a table without a caption or a scoped header fails. | Planned accessibility test `test_dashboard_071_table_semantics` (DASHBOARD-071). |
| DASHBOARD-072 | Every chart must expose an accessible name that summarizes its series and must provide an equivalent data table built from the same served fields, reachable by keyboard. The data table is the chart's text alternative and must carry the same freshness caption. | Each chart has an accessible name and a reachable data table with the same series values and the same caption; a chart without an alternative fails; the alternative is operable by keyboard. | Planned accessibility test `test_dashboard_072_chart_alternative` (DASHBOARD-072). |
| DASHBOARD-073 | Motion must be reduced when the visitor requests it, interactive targets must be at least 44 by 44 CSS pixels, and the layout must remain usable at 200 percent zoom without loss of content or function. | With reduced motion requested no non-essential animation plays; each interactive target measures at least 44 by 44 CSS pixels; at 200 percent zoom all content and controls remain reachable. | Planned accessibility test `test_dashboard_073_motion_target_zoom` (DASHBOARD-073). |
| DASHBOARD-074 | A change of freshness, error, or loading state must be announced through a live region, and no information must be conveyed by color or position alone. Every state must carry a text label. | State changes are announced once each; every state has a text label; a grayscale rendering still distinguishes provisional, stale, unavailable, empty, and error states. | Planned accessibility test `test_dashboard_074_live_region` (DASHBOARD-074). |
| DASHBOARD-075 | An automated accessibility check must run in CI for every public view and must fail on serious or critical violations reported by the selected library. The library choice remains an open decision and must not be fixed by C-30. | The CI check covers the four views plus the error and empty states; a planted violation fails it; the spec does not name a library. | Planned accessibility test `test_dashboard_075_a11y_gate` (DASHBOARD-075). |

### Localization

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| DASHBOARD-076 | English and Spanish must ship complete, with key parity and no untranslated fallback left in either language. Every user-facing string must be externalized; a hardcoded user-facing string is denied. | Both locales contain the same key set; a source scan finds no hardcoded user-facing string; a missing key is detected by the key-parity check. | Planned unit test `test_dashboard_076_locale_parity` (DASHBOARD-076). |
| DASHBOARD-077 | The active locale must be the system locale when it is English or Spanish, otherwise a persisted manual selection, otherwise English. The manual selector must be reachable from the page chrome and must not change a loaded value, a freshness caption, or a pagination position. | An English or Spanish system locale selects that locale; another system locale with a persisted selection selects the persisted one; with neither, English is selected; switching locale keeps the same values, captions, and page. | Planned Playwright test `test_dashboard_077_locale_selection` (DASHBOARD-077). |
| DASHBOARD-078 | Dates, timestamps, numbers, percentages, and list separators must be formatted for the active locale, while canonical addresses, identifiers, and served enumeration values must not be localized or reformatted. | Switching locale changes separators and month names but not an address, a proposal identifier, or a served enumeration value; the same instant renders per DASHBOARD-055 in both locales. | Planned unit test `test_dashboard_078_locale_formatting` (DASHBOARD-078). |
| DASHBOARD-079 | A message with a count must use the locale plural rules through the message layer, and a sentence must not be assembled by concatenating translated fragments. | Count-bearing strings pass singular and plural cases in both locales; a scan finds no concatenated user-facing sentence; the selected framework, if any, is not fixed by C-30. | Planned unit test `test_dashboard_079_plurals` (DASHBOARD-079). |
| DASHBOARD-080 | Changing the locale must not change a value, a unit, a block height, a timestamp instant, an availability state, or an ordering. | A locale switch preserves every value and state; only the presentation text changes; no reordering occurs. | Planned Playwright test `test_dashboard_080_locale_invariance` (DASHBOARD-080). |

### Security and safety

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| DASHBOARD-081 | No secret, private key, mnemonic, API key, or production credential must enter the client bundle, the HTML, or a log. Only public environment values are allowed to reach the client, and they must be validated at startup. | A bundle and HTML scan finds no secret; only public environment values appear; an invalid public environment value fails startup with a clear message and no secret echo. | Planned security test `test_dashboard_081_no_secrets` (DASHBOARD-081). |
| DASHBOARD-082 | Every response must carry a Content-Security-Policy that denies third-party script, style, connect, frame, and image origins not required by the deployment, and that denies inline execution except through the deployment's chosen nonce or hash mechanism. The mechanism itself remains an implementation choice. | Each response carries the policy; a request to an unlisted origin is blocked; no analytics or advertising origin appears; the policy allows the application and API origins only. | Planned security test `test_dashboard_082_csp` (DASHBOARD-082). |
| DASHBOARD-083 | Every API-provided text value, including a community name, a symbol, an alias, and a typed action field, must be rendered as text and must never be interpreted as HTML, markdown, a URL, or a style. Unsanitized HTML injection is denied, and a URL-valued field must not become a link without an allow rule. | A fixture name or alias containing markup renders as literal text; no script executes; no field becomes a link or a style; the rendered text equals the served string. | Planned security test `test_dashboard_083_text_only` (DASHBOARD-083). |
| DASHBOARD-084 | Every served value must be validated against its documented shape before use. A response that fails validation, including a malformed address, a non-canonical decimal string, an unknown structure, or a missing envelope, must render the generic error state and must never be partially rendered or coerced. | Each malformed fixture renders the generic error state; no partial value appears; no coercion or default substitution occurs. | Planned unit test `test_dashboard_084_strict_response_validation` (DASHBOARD-084). |
| DASHBOARD-085 | The dashboard must not log, transmit, or persist an address, an alias, a proposal action, a vote, or a cursor outside the request that needs it. Client-side logs must contain no public wallet data. | A log capture after browsing every view contains no address, alias, action, vote, or cursor; no storage entry contains them; no request carries them to another origin. | Planned security test `test_dashboard_085_no_data_logging` (DASHBOARD-085). |

### Tests and traceability

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| DASHBOARD-086 | Every display formatter and every response validator must have unit tests covering zero, one base unit, the 36-decimal rust-unit case, the maximum `2^256 - 1`, 18 fraction digits, an unavailable value, and an unknown enumeration value. Unit tests must make no network or chain call. | The unit suite covers each listed case per formatter and validator; coverage reports every formatter and validator exercised; no network or chain call occurs. | Planned unit test `test_dashboard_086_unit_coverage` (DASHBOARD-086). |
| DASHBOARD-087 | Playwright must cover the landing page, the directory with pagination, the community detail sections, the proposal list and detail, the status page, and the empty, loading, not-found, unavailable, rate-limited, stale, and provisional states, against a seeded indexer and API. The dashboard must not run a competing cross-stack suite. | The Playwright suite covers every listed page and state; each test runs against the seeded API with no chain call; no second end-to-end suite exists in the workspace. | Planned Playwright test `test_dashboard_087_page_coverage` (DASHBOARD-087). |
| DASHBOARD-088 | Every view root, table, chart, and critical control must expose a stable test hook that names the `DASHBOARD-NNN` requirement it verifies, independent of copy and locale, without replacing the accessible name. | Each hook carries its requirement ID; a locale switch does not change a hook; the accessible name remains the primary semantics; every hook is selectable by C-35. | Planned Playwright test `test_dashboard_088_test_hooks` (DASHBOARD-088). |
| DASHBOARD-089 | Every fixture must be declared, deterministic, and non-authoritative, and must never be read from production. A test must not depend on the wall clock, a live chain, or network variance. | Fixtures are declared and deterministic; a fixture is never presented as chain truth; the tests pass with the network to non-fixture origins disabled and with a pinned clock and time zone. | Planned test `test_dashboard_089_deterministic_fixtures` (DASHBOARD-089). |

### Review clarifications

These requirements close the ambiguities raised in review. They refine DASHBOARD-018, DASHBOARD-022, DASHBOARD-064, DASHBOARD-084, and the C-14 dependency; they change no protocol rule and preserve the meaning of every earlier requirement, which is read together with this table.

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| DASHBOARD-090 | The sitemap page cap must be exactly 20 pages of `GET /v1/communities`, which is 500 community URLs at the default page size of 25. At the cap the sitemap must be produced from the communities fetched so far, must stop requesting, and must not fail, page further, or claim to list every community. | A seeded API with more than 500 communities produces a sitemap with the static URLs and at most 500 community URLs after exactly 20 page requests; no twenty-first request is issued; the sitemap is produced without error; no completeness claim appears. | Planned unit test `test_dashboard_090_sitemap_cap` (DASHBOARD-090). |
| DASHBOARD-091 | The charts must be rendered with the chart library fixed by the dashboard constitution, Recharts (`apps/dashboard/constitution.md`, principle 2). No additional chart, graph, or data-visualization dependency is allowed without an approved ADR. The chart library is not an open decision. | Both charts use Recharts; the dependency set contains no other chart or visualization package; adding one without an approved ADR fails the dependency check. | Planned boundary test `test_dashboard_091_chart_library` (DASHBOARD-091). |
| DASHBOARD-092 | C-30 must depend on C-14 only for the presentation of tokenomics previews. In v1 no view displays a preview, per DASHBOARD-005. Any future requirement that displays one must use a C-14 preview computed from its complete documented inputs, must label it as a preview, must never present it as chain truth, and must never substitute a dashboard computation for it. C-30 must not implement preview math. | The v1 view inventory displays no preview and names C-14 only as the owner of preview values; a review finds no preview computation in the dashboard; the spec states the labelling and input obligation for any future preview surface. | Planned boundary test `test_dashboard_092_preview_boundary` (DASHBOARD-092). |
| DASHBOARD-093 | A response that carries an additional field not declared by the generated contract derived from the C-19 interface must be accepted; the extra field must be ignored and must not be rendered. A missing declared field, a type mismatch, a non-canonical value, or a missing freshness envelope remains a validation failure under DASHBOARD-084. | A fixture with an extra additive field renders normally and the extra field never appears; a fixture missing a declared field renders the generic error state; a type mismatch and a missing envelope each render the generic error state. | Planned unit test `test_dashboard_093_extra_fields` (DASHBOARD-093). |

## Errors and events

The dashboard emits no on-chain event and produces no protocol error. It renders the public error codes of C-19 and maps each to one presentation:

| API code (HTTP) | Dashboard presentation | Retry |
|---|---|---|
| `not_found` (404) | Not-found state naming the resource type, with a link to the directory and the 404 status | None |
| `unavailable` (503) | Unavailable state with the 503 status, a manual retry, and the stale snapshot when one exists | Manual only |
| `rate_limited` (429) | Rate-limited state with the `Retry-After` value as static text and the 429 status | Manual only |
| `invalid_cursor` (400) | One silent restart from the first page; the generic error state if it fails again | Automatic once |
| `validation_error` (400) | Generic error state showing the stable code | None |
| `method_not_allowed` (405) | Generic error state showing the stable code | None |
| `internal_error` (500) | Generic error state showing the stable code | None |

A response that fails validation under DASHBOARD-084, including a response without an envelope, is rendered as the generic error state even when its transport status is a success. The dashboard never asks the API why a failure happened and never inspects a stack, a SQL message, or an internal detail.

## Invariants

1. **One source.** Every public value comes from a documented C-19 resource; no chain, read-model, database, or service read exists. See DASHBOARD-002 and DASHBOARD-007.
2. **Read-only.** No view writes, signs, holds a key, or starts a write flow. See DASHBOARD-003 and DASHBOARD-004.
3. **No derived protocol value.** Every protocol figure is displayed as served; the only computed display value is the participation percentage of DASHBOARD-023. See DASHBOARD-006.
4. **Freshness is per response.** Every chart, table, and page shows the block height and timestamp of the response that produced it, and never a value borrowed from another response. See DASHBOARD-029, DASHBOARD-030, and DASHBOARD-036.
5. **Provisional is marked.** Provisional data is always marked, and final data is never marked with a claim of liveness. See DASHBOARD-032 and DASHBOARD-034.
6. **Unavailable is a word.** An unavailable output is never zero, a dash, or an empty cell. See DASHBOARD-031.
7. **Exact money.** Base-unit and rust-unit amounts are formatted with integer arithmetic, exact by default, and a truncation never turns a non-zero value into zero. See DASHBOARD-051 and DASHBOARD-052.
8. **Stable identity.** A community is addressed by its canonical address and a proposal by its canonical identifier; a name, a symbol, and an index are labels. See DASHBOARD-058 and DASHBOARD-059.
9. **Shareable and crawlable.** Every page has a canonical URL, unique metadata, an OpenGraph image without figures, and its primary content in the HTML. See DASHBOARD-060 through DASHBOARD-066.
10. **Accessible and translated.** Every view meets WCAG 2.1 AA, every chart has a data-table alternative, and every string exists in English and Spanish. See DASHBOARD-068 through DASHBOARD-080.
11. **Text only.** No served text is interpreted as markup, a link, or a style. See DASHBOARD-083.
12. **No telemetry.** No third-party script, analytics event, or address-bearing log exists. See DASHBOARD-012 and DASHBOARD-085.

## Deterministic examples

The examples use chain ID `31337`, community `0x00000000000000000000000000000000000000c1`, member `0x00000000000000000000000000000000000000a1`, indexed head `200`, finalized head `196`, and freshness and projection timestamps `2000`. Amounts are canonical decimal strings. Locale is `en-US` unless stated.

### Example 1: directory pagination and empty state

Input: `GET /v1/communities` returns two communities with registry indexes `0` and `1`, `page.nextCursor` `null`, `provisional` `true`, and every freshness output available.

Expected: the landing page renders two directory rows in the served order, each linking to `/communities/{communityId}`, with the page freshness summary showing chain ID `31337`, indexed block height `200`, timestamp `2,000` as an instant, and the provisional statement because `provisional` is `true`. Because `nextCursor` is `null`, no load-more control is rendered. With `data: []` and `nextCursor: null`, the page renders the empty state, the same freshness summary, and the informational creation call to action, and no error.

### Example 2: supply section and both charts' freshness

Input: `GET /v1/communities/{C1}/supply` returns `totalSupply` `"1250000000000000000000"`, `supplyTarget` `"1250000000000000000000"`, `difference` `"0"`, `exactSupply` `"1250000000000000000000000000000000000000"`, `uncollectedRustEscrow` `"300000000000000000"`, `provisional` `true`.

Expected: the supply section shows `1,250`, `1,250`, `0`, `1,250`, and `0.0000000000000000003` respectively, each with its unit; the supply chart plots three series with values `1,250`, `1,250`, and `0`; the supply caption reads indexed block height `200` and the freshness timestamp, with the provisional state; the escrow value is never rendered as `0`, and its exact value is reachable from the accessible name.

### Example 3: rust parameter with an unknown identifier

Input: `GET .../configuration` returns `{"parameterIdentifier":"governance.approval-threshold","value":"50"}`, `{"parameterIdentifier":"token.rust-rate","value":"100000000000000000"}`, and `{"parameterIdentifier":"funding.relayer-allowlist","value":"0x00000000000000000000000000000000000000a1"}`.

Expected: the approval threshold renders the localized label `Approval threshold`, the unit percentage points, and `50%`. The rust rate renders the localized label `Rust rate`, the unit `1e-18` of the annual nominal rate, and `10%` from `100000000000000000 ÷ 10^16`. The allowlist is not a scalar and is outside the map, so its row renders the raw identifier `funding.relayer-allowlist` and the raw value under a neutral label, with no guessed unit and no entry list. No row is hidden, and no value is interpreted as another parameter.

### Example 4: proposal tally, participation, and an unavailable passage result

Input: `GET .../proposals/7` returns `status` `"voting"`, `tally` `{"yes":"3","no":"1","abstain":"1"}`, `memberCount` `"8"`, `threshold` `"50"`, `requiredYesCount` `"4"`, `passageResult` `{"status":"unavailable"}`, `executed` `false`.

Expected: the tally chart plots `3`, `1`, and `1` and marks `4` as the reference value; the participation value is `62.50%` and is labelled as derived from the served tally and member count; the passage result is shown as unavailable; `executed` is shown as false; no verdict such as "passing" or "will pass" appears.

### Example 5: provisional and final rows on one page

Input: the community response has `provisional` `true`; member `A1` was created at block `200` and member `A2` at block `190`; finalized head is `196`.

Expected: the page freshness summary states that the displayed data is not fully final and that a provisional row is subject to reorg; the `A1` row carries the provisional badge because block `200` is above finalized head `196`; the `A2` row carries no badge; the members table caption shows the indexed block height `200` and the freshness timestamp of the members response.

### Example 6: stale snapshot after a failed refresh

Input: a community page loaded at indexed head `200` with timestamp `2000`; the visitor presses refresh; the API returns `503 unavailable`.

Expected: the page renders the unavailable state with the 503 status and a manual retry; the previously loaded sections remain visible with the stale label and their own block height `200` and timestamp `2000`; no section is relabelled with a newer head; no value is blended with a partial response.

### Example 7: error mapping and cursor restart

Input: first, a members page request returns `invalid_cursor`; then the restarted request returns the first page; separately, a directory request returns `429` with `Retry-After: 30`.

Expected: the members table silently restarts once and renders the first page with no error message and no duplicate row. The directory renders the rate-limited state with `30` as static text, no countdown, and a manual retry; no second request is issued automatically.

### Example 8: formatting of a base-unit amount, an address, and a timestamp

Input: `approvedValue` `"1000000000000000001"`, address `0x00000000000000000000000000000000000000a1`, block timestamp `1700000000`, zone `Europe/Madrid`.

Expected: the amount renders `1.000000000000000001`; the address renders a deterministic truncated form whose accessible name and copy value are the full 42-character canonical address; the timestamp renders `Nov 14, 2023, 11:13:20 PM GMT+1`. With zone `UTC`, the same instant renders with the `UTC` label.

### Example 9: canonical and non-canonical URLs

Input: `/communities/0x00000000000000000000000000000000000000c1`; `/communities/0x00000000000000000000000000000000000000C1`; `/communities/{C1}/proposals/07`.

Expected: the first URL renders the community page. The second and third render the not-found state with the HTTP 404 status; no redirect, normalisation, or repaired URL is produced.

### Example 10: metadata without figures

Input: community `C1` has `name` `Demurrage Demo`, `symbol` `DMG`, `totalSupply` `"1250000000000000000000"`, and a proposal with `status` `"voting"`.

Expected: the community page title and description contain the community label and the canonical address and contain no supply figure and no proposal status; the OpenGraph image is the same for two responses whose supply differs; the canonical link is `/communities/0x00000000000000000000000000000000000000c1` with no query string.

## Open decisions

These items do not block the spec. They must be decided by an ADR or a later approved requirement, and C-30 must not pre-empt them. The chart library is not listed because the dashboard constitution fixes it and DASHBOARD-091 adopts it.

| Item | Why it stays open | Owner |
|---|---|---|
| Next.js router and rendering strategy | C-30 states crawlability, sharing, and freshness outcomes only; SSR, ISR, PPR, and CSR remain implementation choices. | `apps/dashboard/` |
| Wallet connection: WalletConnect versus QR handoff | C-30 connects no wallet; the decision belongs to C-31 and C-21. | `apps/dashboard/`, C-31 |
| Generated API client and its generator | C-19 fixes REST/JSON and an OpenAPI contract; the client and its generator remain implementation choices. DASHBOARD-009 requires generated types whichever is chosen. | `apps/dashboard/` |
| Internationalization library and translation workflow | English and Spanish, the selection order, the fallback, and the formatting rules are fixed; the library and the workflow are not. | `apps/dashboard/` |
| Accessibility testing library | DASHBOARD-075 requires an automated gate on every view; the library is not selected by C-30. | `apps/dashboard/` |
| Hosting and deployment target | CSP delivery, caching, and revalidation mechanics depend on it; C-30 states the required behavior only. | `infra/` |
| C-14 preview inputs are not exposed | No C-14 preview can be computed from the C-19 field set, because rate history, settlement timestamps, escrow-before values, treasury exact balances, and the numeric domain are absent. A future preview view needs a C-19 change or an approved second input source; until then DASHBOARD-005 denies previews and DASHBOARD-092 fixes the boundary. | C-14, C-19 owners |
| Native coin symbol and decimals | C-19 serves native amounts without a coin symbol or decimal count, so DASHBOARD-022 renders exact native base units regardless of any deployment metadata. A coin-denominated display needs a metadata source and a new requirement. | C-19 owner, C-33 |
| Proposal filters | C-19 documents `status` and `creator` filters for proposals; C-30 v1 sends no filter and shows every served row. A filtered view would be a new requirement. | `apps/dashboard/` |
| Cache revalidation policy | Only explicit refresh is allowed in v1; a documented revalidation policy would be a new requirement and requires the hosting decision. | `apps/dashboard/`, `infra/` |

## Test map

| Test family | Requirement IDs |
|---|---|
| Ownership, single source, read-only, boundaries, generated types, public access, no telemetry | DASHBOARD-001–DASHBOARD-012 |
| Landing, directory, empty state, community sections, supply, configuration, members, proposals, treasury, funding, participation, status | DASHBOARD-013–DASHBOARD-024 |
| Proposal detail, action rendering, votes, read-only proposal views | DASHBOARD-025–DASHBOARD-028 |
| Page freshness, captions, unavailable, provisional, stale, no live claim, explicit refresh, no fabrication | DASHBOARD-029–DASHBOARD-036 |
| Loading, empty, error mapping, cursor restart, not found, unavailable, rate limit, no error detail | DASHBOARD-037–DASHBOARD-044 |
| Closed chart set, supply chart, tally chart, no list charts, table rules | DASHBOARD-045–DASHBOARD-049 |
| Formatters: base units, rust units, percentages, addresses, timestamps, identifiers, absent and unknown values | DASHBOARD-050–DASHBOARD-057 |
| URL scheme, non-canonical URLs, metadata, OpenGraph, image, canonical, sitemap, robots, crawlable HTML, no structured data | DASHBOARD-058–DASHBOARD-067 |
| Accessibility: conformance, keyboard, contrast, tables, chart alternative, motion and zoom, live regions, CI gate | DASHBOARD-068–DASHBOARD-075 |
| Localization: parity, selection, formatting, plurals, invariance | DASHBOARD-076–DASHBOARD-080 |
| Security: secrets, CSP, text only, strict validation, no data logging | DASHBOARD-081–DASHBOARD-085 |
| Traceability: unit coverage, Playwright coverage, test hooks, deterministic fixtures | DASHBOARD-086–DASHBOARD-089 |
| Review clarifications: sitemap cap, chart library, C-14 preview boundary, extra fields | DASHBOARD-090–DASHBOARD-093 |

## References

- [Spec conventions](../README.md)
- [Capability map](../capability-map.md) — C-30, with C-14 and C-19 as dependencies
- [Glossary](../../glossary.md)
- [Clarification log](../../clarification-log.md)
- [Public API reads](../C-19-api-public-reads/spec.md) — C-19
- [Indexer read model](../C-18-indexer-read-model/spec.md) — C-18, consumed only through C-19
- [Tokenomics previews](../C-14-sdk-tokenomics-previews/spec.md) — C-14
- [SDK core bindings](../C-13-sdk-core-bindings/spec.md) — C-13, canonical forms and domain types
- [Treasury custody and spending](../C-06-treasury-custody-and-spending/spec.md) — C-06, meaning of treasury values
- [Governance proposals](../C-08-governance-proposals/spec.md) — C-08, meaning of status, tally, passage, and execution
- [Governance actions](../C-09-governance-actions/spec.md) — C-09, action types and configuration parameters
- [Factory community creation](../C-11-factory-community-creation/spec.md) — C-11, community registry entry
- [Dashboard constitution](../../../apps/dashboard/constitution.md)
- [Dashboard agent instructions](../../../apps/dashboard/AGENTS.md)
- [Client architecture](../../architecture/clients.md)
- [Key flows](../../architecture/flows.md)
- [Security and trust boundaries](../../architecture/security.md)
- [Architecture decisions](../../architecture/decisions.md)
