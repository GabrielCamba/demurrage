# Tokenomics previews

**Status:** accepted
**Area:** `SDKTOK`
**Requirement IDs:** SDKTOK-001–SDKTOK-075
**Last updated:** 2026-12-08

## Context

C-01 defines rust accrual, rate history, settlement, the rust remainder, the uncollected-rust escrow, and the treasury exemption. C-03 defines authorized mint and burn, the burn-account-first amount, socialized shortfalls, largest-remainder allocation, the ascending-address tie-break, the burn cap, and supply conservation.

C-14 mirrors those two specifications for pure client previews. C-01 and C-03 remain the only canonical definitions of the protocol rules; C-14 requirements cite their `TOKEN-NNN` IDs and define only the preview contract, the observable result, and the failure behavior. If a C-14 requirement and a C-01 or C-03 rule appear to differ, C-01 or C-03 wins and C-14 is corrected; no divergence is allowed. A preview is never authoritative. The chain is the only source of protocol truth.

### Canonical rule references

| C-14 area | Canonical rules |
|---|---|
| Rate and accrual | C-01 TOKEN-004, TOKEN-005, TOKEN-006 |
| Settlement, treasury credit, and escrow | C-01 TOKEN-007, TOKEN-008, TOKEN-009, TOKEN-010, TOKEN-011, TOKEN-013, TOKEN-027 |
| Rust remainder | C-01 TOKEN-018 |
| Mint | C-01 TOKEN-021; C-03 TOKEN-071, TOKEN-072, TOKEN-073 |
| Burn | C-03 TOKEN-074–TOKEN-090 |

C-14 states no rule that is not a projection of one of these canonical rules.

`packages/sdk-tokenomics/` is a standalone TypeScript package. It uses `bigint` only for value-bearing math, accepts explicit inputs, returns explicit outputs, and has no network, storage, UI, chain client, ambient clock, randomness, or other side effect. Consumers apply C-13 branded domain types at their own boundary; C-14 does not import them.

C-14 does not mirror C-02 allowance decay or C-05 supply-target and membership effects. Those rules remain in their own specifications. C-14 also does not define a deployment, an artifact schema, an event, a proposal encoding, a QR codec, a wallet flow, or a dashboard view.

## Scope and non-goals

**In scope**

- Pure rust previews that mirror C-01: continuous accrual and compounding, piecewise rate history, settlement, floor to one rust unit, treasury credit in base units, escrow addition and payout, rust remainder, proportional remainder split on transfer, treasury exemption, zero rate, and extreme decay.
- Pure supply previews that mirror C-03: mint effect on total and exact supply, burn-account-first, socialized shortfall, integer shares, largest fractional remainder, ascending-address tie-break, burn cap with forgiveness, and absence of a surplus accumulator.
- A fixed preview contract for each preview: inputs, outputs, units, and ordering.
- Explicit inputs and explicit output breakdowns with no hidden state and no community defaults.
- Exact fidelity with the on-chain result for accepted inputs under the deployment's documented numeric domain, including the final floor and atomic denial outside that domain.
- Typed preview failures for invalid inputs and projections of C-01 and C-03 protocol errors.
- Shared Solidity and TypeScript golden vectors, property tests, fuzz tests, invariants, and coverage of the public API and value-bearing branches.
- Semantic versioning of formulas and rounding rules.
- Boundaries with C-13, C-15, C-25, C-30, C-33, and C-34.

**Non-goals**

- The rules of C-01 and C-03. C-14 mirrors them and does not rewrite, extend, or make them authoritative.
- A composite transfer preview with settlement embedded. C-14 exposes settlement and remainder split separately; the caller composes a transfer preview.
- C-02 allowance decay and C-03/C-05 supply-target and membership effects.
- C-15 proposal builders and validators; C-16 QR codecs; C-25 wallet flows; C-30 dashboard views and charts.
- C-17 ingestion and reorgs; C-18 read model; C-19 API; C-20 relayer; C-21 keys and signing.
- C-33 artifact and manifest schema; C-34 CI gates. C-14 states the exactness obligation and C-34 enforces it.
- RPC, network, transport, chain client, file I/O, database, UI, ambient clock, randomness, storage, and side effects.
- Function names, module format, package manager, Node runtime, storage layout, and code.
- Concrete community values for rates, periods, supply, or treasury exemptions.
- On-chain events. Previews emit nothing.

## Actors and permissions

| Actor | Allowed | Denied |
|---|---|---|
| Caller | Provide every input explicitly, including rates, rate history, timestamps, settlement data, snapshot, numeric domain, and treasury address; read the complete output breakdown | Rely on a preview as authoritative; mutate chain state through a preview; omit a required input; pass a numeric domain other than the deployment's documented domain and claim fidelity |
| `sdk-tokenomics` | Compute pure C-01 and C-03 previews and return typed results | Read the chain, clock, storage, environment, or randomness; emit events; write, sign, submit, persist, or render; define protocol behavior |
| Consumer (wallet, dashboard, proposal flow, E2E) | Apply C-13 branded types at its boundary; compose settlement and remainder split into a transfer preview; display or compare preview values | Treat a preview as chain truth; use a preview to bypass a contract check or a wallet signature; assume C-14 validates spendable balance or allowances |
| Chain | Remain the authoritative source for all protocol state and results | Be replaced by a preview as a source of truth |

## State and data

| Item | Meaning |
|---|---|
| Preview input | The explicit values a caller supplies to one preview. It includes every rate, timestamp, balance, settlement timestamp, snapshot entry, treasury address, and numeric-domain bound the preview needs. |
| Rate history input | An ordered list of `(rate, effectiveTimestamp)` pairs that covers the interval from the settlement timestamp to the current timestamp. The C-01 rate is an integer in `1e-18` per year and is non-negative. |
| Settlement data | For an account in a preview that must settle it: its exact balance before settlement and its settlement timestamp. A non-exempt account with accrued rust must have this data; the treasury never needs settlement data. |
| Snapshot input | The set of `(address, spendable)` pairs at the start of a burn, or the per-account entries the burn preview uses to derive that set. Addresses are unique and compared as unsigned 160-bit integers; spendable balances are non-negative base-unit amounts. |
| Numeric domain input | The pair `{min, max}` of `bigint` values that the deployment documents for a token quantity. It is an explicit preview input, not a protocol constant and not a default. |
| Preview output | The complete breakdown of a mirrored result: exact and visible balances, decay, treasury credit, escrow addition and payout, rust remainder, shares, burned and forgiven amounts, the resulting supply, and the resulting treasury balances. |
| Preview failure | A discriminated value that reports an invalid input or a projected C-01/C-03 protocol failure. A preview failure is not a new protocol error. |
| Tokenomics preview | See [`docs/glossary.md`](../../glossary.md). |
| Stored state | None. A preview is a function of its inputs and owns no database, cache, file, key, or persistent value. |

### Preview contracts

The tables below define the minimum input and output fields for each preview. A preview must accept every listed input and must not require an unlisted input. It must return every listed output. Extra diagnostic fields are allowed only when they do not change the required semantics. Addresses use the canonical form in SDKTOK-020.

#### Settlement preview

| Field | Direction | Unit | Meaning |
|---|---|---|---|
| `account` | Input | Address | Account whose exact balance is settled. |
| `exactBalance` | Input | Rust units | Exact balance before settlement. |
| `settlementTimestamp` | Input | Seconds | Start of the accrual interval. |
| `currentTimestamp` | Input | Seconds | End of the accrual interval. |
| `rateHistory` | Input | `(rate, effectiveTimestamp)` list | Piecewise C-01 rate history covering the interval. |
| `escrowBeforeSettlement` | Input | Rust units | Uncollected rust before the settlement. |
| `treasuryAddress` | Input | Address | Rust-exempt treasury address. |
| `treasuryExactBalanceBefore` | Input | Rust units | Treasury exact balance before the settlement. |
| `numericDomain` | Input | `{min, max}` | Deployment numeric domain. |
| `newExactBalance` | Output | Rust units | Exact balance after settlement. |
| `visibleBalance` | Output | Base units | `floor(newExactBalance / 10^18)`. |
| `decay` | Output | Rust units | Exact rust removed by the settlement. |
| `treasuryCredit` | Output | Base units | Whole base units credited to the treasury. |
| `treasuryExactCredit` | Output | Rust units | `treasuryCredit * 10^18`. |
| `escrowAddition` | Output | Rust units | Fractional rust added to the escrow. |
| `escrowPayout` | Output | Base units | Whole base units paid from the escrow. |
| `escrowAfterPayout` | Output | Rust units | Escrow after addition and payout. |
| `rustRemainder` | Output | Rust units | `newExactBalance mod 10^18`. |
| `newSettlementTimestamp` | Output | Seconds | Timestamp C-01 writes after settlement. |
| `treasuryExactBalanceAfter` | Output | Rust units | Treasury exact balance after credit and payout. |
| `treasuryVisibleBalanceAfter` | Output | Base units | `floor(treasuryExactBalanceAfter / 10^18)`. |

#### Remainder split preview

| Field | Direction | Unit | Meaning |
|---|---|---|---|
| `senderAddress` | Input | Address | Sender address. |
| `senderExactBalance` | Input | Rust units | Sender exact balance after settlement. |
| `senderVisibleBalance` | Input | Base units | Sender visible balance after settlement, used as `B`. |
| `senderRustRemainder` | Input | Rust units | Sender rust remainder after settlement, used as `F`. |
| `recipientAddress` | Input | Address | Recipient address. |
| `recipientExactBalance` | Input | Rust units | Recipient exact balance after settlement. |
| `recipientVisibleBalance` | Input | Base units | Recipient visible balance after settlement. |
| `recipientRustRemainder` | Input | Rust units | Recipient rust remainder after settlement. |
| `transferAmount` | Input | Base units | Principal, used as `A`. |
| `numericDomain` | Input | `{min, max}` | Deployment numeric domain. |
| `movedRustRemainder` | Output | Rust units | Remainder moved to the recipient. |
| `senderExactBalanceAfter` | Output | Rust units | Sender exact balance after the split. |
| `senderVisibleBalanceAfter` | Output | Base units | Sender visible balance after the split. |
| `senderRustRemainderAfter` | Output | Rust units | Sender remainder after the split. |
| `recipientExactBalanceAfter` | Output | Rust units | Recipient exact balance after the split. |
| `recipientVisibleBalanceAfter` | Output | Base units | Recipient visible balance after the split. |
| `recipientRustRemainderAfter` | Output | Rust units | Recipient remainder after the split. |

#### Mint preview

| Field | Direction | Unit | Meaning |
|---|---|---|---|
| `totalSupplyBefore` | Input | Base units | Total supply before the mint. |
| `recipientAddress` | Input | Address | Mint recipient. |
| `recipientExactBalanceBefore` | Input | Rust units | Recipient exact balance before settlement and credit. |
| `recipientSettlementTimestamp` | Input | Seconds | Recipient settlement timestamp. |
| `currentTimestamp` | Input | Seconds | Timestamp of the mint. |
| `rateHistory` | Input | `(rate, effectiveTimestamp)` list | Piecewise C-01 rate history. |
| `escrowBeforeSettlement` | Input | Rust units | Uncollected rust before the recipient settlement. |
| `treasuryAddress` | Input | Address | Rust-exempt treasury address. |
| `treasuryExactBalanceBefore` | Input | Rust units | Treasury exact balance before the mint. |
| `mintAmount` | Input | Base units | Amount to mint. |
| `numericDomain` | Input | `{min, max}` | Deployment numeric domain. |
| `totalSupplyAfter` | Output | Base units | Total supply after the mint. |
| `exactSupplyBefore` | Output | Rust units | `totalSupplyBefore * 10^18`. |
| `exactSupplyAfter` | Output | Rust units | `totalSupplyAfter * 10^18`. |
| `recipientExactBalanceAfter` | Output | Rust units | Recipient exact balance after settlement and credit. |
| `recipientVisibleBalanceAfter` | Output | Base units | Recipient visible balance after the mint. |
| `recipientRustRemainderAfter` | Output | Rust units | Recipient remainder after the mint. |
| `settlement` | Output | Settlement breakdown or null | Recipient settlement; null when the recipient is the treasury. |
| `escrowAfterSettlement` | Output | Rust units | Escrow after the recipient settlement. |
| `treasuryExactBalanceAfter` | Output | Rust units | Treasury exact balance after the mint and any settlement credit. |
| `treasuryVisibleBalanceAfter` | Output | Base units | `floor(treasuryExactBalanceAfter / 10^18)`. |

#### Burn preview

| Field | Direction | Unit | Meaning |
|---|---|---|---|
| `totalSupplyBefore` | Input | Base units | Total supply before the burn. |
| `burnAccount` | Input | Address | Burn account. |
| `burnTarget` | Input | Base units | Burn target. |
| `currentTimestamp` | Input | Seconds | Timestamp of the burn. |
| `rateHistory` | Input | `(rate, effectiveTimestamp)` list | Piecewise C-01 rate history for every account that must settle. |
| `escrowBeforeSettlement` | Input | Rust units | Uncollected rust before the burn. |
| `treasuryAddress` | Input | Address | Rust-exempt treasury address. |
| `treasuryExactBalanceBefore` | Input | Rust units | Treasury exact balance before the burn. |
| `accounts` | Input | Account entries | For every account needed for settlement or allocation: `address`, `exactBalanceBefore`, `settlementTimestamp`, `isTreasury`. |
| `numericDomain` | Input | `{min, max}` | Deployment numeric domain. |
| `burnAccountFirstAmount` | Output | Base units | Burn-account-first amount. |
| `shortfall` | Output | Base units | Burn target minus the burn-account-first amount. |
| `snapshot` | Output | Share entries | `address`, `spendableBalance`, `share`, in ascending address order. |
| `burnedAmount` | Output | Base units | Burn-account-first amount plus socialized shares. |
| `forgivenAmount` | Output | Base units | Burn target minus burned amount. |
| `totalSupplyAfter` | Output | Base units | Total supply after the burn. |
| `exactSupplyBefore` | Output | Rust units | `totalSupplyBefore * 10^18`. |
| `exactSupplyAfter` | Output | Rust units | `totalSupplyAfter * 10^18`. |
| `accountsAfter` | Output | Account entries | For every input account: `address`, `settlement` or null, `exactBalanceAfter`, `visibleBalanceAfter`, `rustRemainderAfter`, in ascending address order. |
| `escrowAfter` | Output | Rust units | Escrow after all settlements and the burn. |
| `treasuryExactBalanceAfter` | Output | Rust units | Treasury exact balance after settlements, credits, and its share. |
| `treasuryVisibleBalanceAfter` | Output | Base units | `floor(treasuryExactBalanceAfter / 10^18)`. |

## Requirements

### Ownership, scope, and boundaries

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| SDKTOK-001 | C-14 must own only pure previews that mirror C-01 and C-03. It must not compute any other protocol behavior. | The public preview surface contains only settlement, remainder split, mint, and burn; no allowance, membership, governance, treasury-spend, QR, proposal, or API preview exists. | Planned unit test `test_sdktok_001_scope` (SDKTOK-001). |
| SDKTOK-002 | Every preview result must mirror C-01 or C-03 exactly. C-14 must not add, remove, or reinterpret a rule. | For every accepted input, the preview output equals the documented C-01 or C-03 result; a changed rule produces a failing golden vector. | Planned unit test `test_sdktok_002_mirror_exactness` (SDKTOK-002). |
| SDKTOK-003 | C-14 must not implement C-02 allowance decay or C-05 supply-target and membership effects. | No preview accepts or returns an allowance, allowance checkpoint, approved member value, or supply target; such a request is outside the public surface. | Planned unit test `test_sdktok_003_excluded_rules` (SDKTOK-003). |
| SDKTOK-004 | The chain must be authoritative. A preview must never be authoritative and must never mutate chain state. | Preview outputs are values only; no public entry point writes, signs, submits, or persists; a consumer cannot obtain a state-changing operation from the package. | Planned unit test `test_sdktok_004_no_authority` (SDKTOK-004). |
| SDKTOK-005 | Previews must be pure: no RPC, network, transport, chain client, file I/O, database, or UI access. | With network, filesystem, database, and chain client unavailable, every preview still returns from its inputs; a source scan finds no such access. | Planned unit test `test_sdktok_005_pure` (SDKTOK-005). |
| SDKTOK-006 | Previews must not read a clock, randomness, storage, environment, or ambient state. | Two calls with identical inputs at different wall-clock times return identical outputs; a source scan finds no clock, random, environment, or storage access. | Planned unit test `test_sdktok_006_no_ambient_state` (SDKTOK-006). |
| SDKTOK-007 | Previews must not use hidden defaults for rust rates, periods, supply, treasury exemptions, or the numeric domain. Community-specific values must not be hardcoded. The C-01 year basis of `31,536,000` seconds is a protocol constant, not a hidden community default. | Removing any required input fails to type-check or returns an input failure; a source scan finds no community rate, period, supply, exemption, or domain constant except the documented C-01 year basis. | Planned unit test `test_sdktok_007_no_hidden_defaults` (SDKTOK-007). |
| SDKTOK-008 | Previews must not emit events or perform side effects. Outputs are returned values only. | Every preview call produces no log, event, write, or callback; the package exposes no event surface. | Planned unit test `test_sdktok_008_no_events` (SDKTOK-008). |
| SDKTOK-009 | C-14 must not prescribe function names, module format, package manager, Node runtime, storage layout, or code. | A review of this spec finds no such prescription as a requirement; only behavior, inputs, outputs, errors, invariants, and tests are stated. | Planned documentation check `test_sdktok_009_spec_scope` (SDKTOK-009). |
| SDKTOK-010 | C-14 must not define a new protocol error. Every preview failure must be an input failure or a projection of a C-01 or C-03 error. | The failure inventory contains no protocol error that C-01 or C-03 does not define; each projected protocol failure names its C-01 or C-03 source. | Planned unit test `test_sdktok_010_error_ownership` (SDKTOK-010). |
| SDKTOK-011 | Boundary C-13: `sdk-tokenomics` must remain standalone. Inputs are plain `bigint` and `string`; outputs name their unit; consumers apply C-13 branded types at their boundary. C-13 is accepted and C-14 references none of its types. | The package imports no C-13 type or runtime; an unbranded `bigint` is accepted; no branded type is exported. | Planned boundary test `test_sdktok_011_sdkcore_boundary` (SDKTOK-011). |
| SDKTOK-012 | Boundary C-15: proposal builders, validators, canonical encoding, and snapshot-aware proposal validation remain C-15. C-14 must supply only math preview values. | No preview constructs, validates, or encodes a proposal; a proposal preview request resolves to C-15. | Planned boundary test `test_sdktok_012_proposals_boundary` (SDKTOK-012). |
| SDKTOK-013 | Boundary C-25 and C-30: wallet payment UX, signing, and dashboard views and charts remain C-25 and C-30. C-14 must supply only preview values. | No preview renders UI, signs, submits, or chooses a flow; the wallet and dashboard consume values only. | Planned boundary test `test_sdktok_013_client_boundary` (SDKTOK-013). |
| SDKTOK-014 | Boundary C-33 and C-34: C-33 owns deployment artifacts, manifest schema, and the documented numeric-domain values; C-34 enforces CI gates. C-14 must consume the domain and define the exactness obligation only. | No preview defines an artifact schema, deployment address, or domain value; the exactness obligation is stated by C-14 and enforced by C-34. | Planned boundary test `test_sdktok_014_infra_boundary` (SDKTOK-014). |

### Inputs, units, and numeric domain

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| SDKTOK-015 | All value-bearing inputs and outputs must use `bigint`. `number` and floating point are denied. | Every amount, rate, timestamp, duration, balance, supply, share, and domain bound is `bigint`; a `number` argument does not type-check. | Planned unit test `test_sdktok_015_bigint` (SDKTOK-015). |
| SDKTOK-016 | Every numeric input and output must name its unit in the public contract and TSDoc: rate in `1e-18` per year, exact balance and uncollected rust in rust units, base-unit amounts in base units, timestamps and durations in seconds, and the C-01 year basis of `31,536,000` seconds. | A unit table in TSDoc covers every value-bearing field; a field without a unit fails review. | Planned unit test `test_sdktok_016_units` (SDKTOK-016). |
| SDKTOK-017 | The rust rate must be a non-negative integer in units of `1e-18` per year. `0` is allowed; a negative rate is invalid. | `0` and `10^17` are accepted; `-1` returns `NegativeRate`; no preview clamps a negative rate to zero. | Planned unit test `test_sdktok_017_rate_domain` (SDKTOK-017). |
| SDKTOK-018 | A rate history must be an ordered list of `(rate, effectiveTimestamp)` with strictly increasing effective timestamps, must include the rate in force at the settlement timestamp, and must cover every positive-duration interval up to the current timestamp. When the current timestamp equals the settlement timestamp, the history must contain the rate at the settlement timestamp and no positive-duration interval is required. Multiple on-chain changes at the same timestamp must be supplied as the last rate at that timestamp. | A history missing an interval, starting after the settlement timestamp, or containing duplicate timestamps returns `InvalidRateHistory`; an equal-timestamp call with one rate entry is accepted; a collapsed same-timestamp history is accepted. | Planned unit test `test_sdktok_018_rate_history` (SDKTOK-018). |
| SDKTOK-019 | The current timestamp must be greater than or equal to the settlement timestamp. Every timestamp must be a non-negative integer in seconds. A settlement timestamp in the future or a negative timestamp is invalid. | `current == settlement` is accepted; `current < settlement` returns `InvalidTimestamp`; a negative timestamp returns `InvalidTimestamp`; no ambient time is read. | Planned unit test `test_sdktok_019_timestamp_order` (SDKTOK-019). |
| SDKTOK-020 | Every address must be canonical: `0x` followed by exactly 40 lowercase hexadecimal digits. Uniqueness and ordering are evaluated by the unsigned 160-bit numeric value, not by the textual form. A snapshot may be empty. The zero address is invalid as a mint recipient, a burn account, a sender or recipient in a remainder split, or a snapshot participant with a positive spendable balance. A negative spendable balance is invalid. Snapshot input order must not affect the result. | An uppercase, mixed-case, unprefixed, short, long, non-hex, or out-of-range address returns `InvalidAddress`; the same numeric address in two textual forms returns `InvalidSnapshot`; an empty snapshot is accepted; a zero address in a forbidden role returns `InvalidAddress`; permuting the snapshot returns the same shares. | Planned unit test `test_sdktok_020_addresses_and_snapshot` (SDKTOK-020). |
| SDKTOK-021 | The numeric domain must be an explicit pair `{min, max}` of `bigint` values with `0 <= min <= max` for every preview that produces or consumes a value-bearing result. The caller must supply the domain documented by the deployment from the C-33 artifacts. No default domain is allowed. | Omitting the domain does not type-check or returns `InvalidDomain`; a negative minimum, an inverted pair, or a non-integer bound returns `InvalidDomain`; the same inputs with two different domains can produce different accepted or denied outcomes. | Planned unit test `test_sdktok_021_domain_input` (SDKTOK-021). |
| SDKTOK-022 | An input value outside the supplied domain, or a derived state value such as exact supply from total supply that is outside the domain before calculation, must return `OutOfDomain`. An intermediate or final result outside the domain during C-01, mint, or burn-allocation arithmetic must return the projection defined by SDKTOK-036, SDKTOK-071, or SDKTOK-072. The preview must not clamp, saturate, wrap, or silently truncate. | A value above the maximum or below zero returns `OutOfDomain`; a C-01 intermediate outside the domain returns `RustComputationOverflow`; a mint overflow returns `SupplyOverflow`; a burn-allocation intermediate returns `BurnAllocationOverflow`; no partial result is returned. | Planned unit test `test_sdktok_022_domain_denial` (SDKTOK-022). |
| SDKTOK-023 | All durations and periods must be derived only from the supplied timestamps. The preview must not substitute a hidden period or a community-specific interval. | Changing the current timestamp changes the computed interval; no public entry point reads a period constant other than the C-01 year basis. | Planned unit test `test_sdktok_023_periods` (SDKTOK-023). |
| SDKTOK-024 | The C-01 year basis must be `31,536,000` seconds and must not be configurable per community. A preview must not use a different basis. | A one-year interval at `10%` matches the C-01 golden vector; a 365-day input and a `31,536,000`-second input produce the same result; a caller-supplied replacement basis is not part of the contract. | Planned unit test `test_sdktok_024_year_basis` (SDKTOK-024). |

### Rust accrual and settlement

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| SDKTOK-025 | A settlement preview must return the C-01 TOKEN-006 result for the supplied inputs. The formula, compounding, and rounding are defined only by C-01. The observable exactness criterion is equality with the shared `RustMath` golden vector, not the ideal real-number exponential. | C-01 Example 1 returns `904837418035959573164249059446436621` rust units; two consecutive half-year intervals compose to the same vector; a one-rust-unit divergence fails. | Planned golden-vector test `test_sdktok_025_accrual_formula` (SDKTOK-025). |
| SDKTOK-026 | A settlement preview must return the C-01 TOKEN-007 new exact balance and visible balance. The final result is rounded down to one rust unit by C-01 and is never negative. | C-01 Example 2 returns `86070797642505780722903376454330803352` rust units and `86070797642505780722` base units visible. | Planned unit test `test_sdktok_026_exact_floor` (SDKTOK-026). |
| SDKTOK-027 | A settlement preview must return the C-01 TOKEN-007 decay, non-negative, as the difference between the old and new exact balances. | C-01 Example 1 decay is `95162581964040426835750940553563379` rust units; a zero-change settlement has zero decay. | Planned unit test `test_sdktok_027_decay` (SDKTOK-027). |
| SDKTOK-028 | A settlement preview must return the C-01 TOKEN-008 treasury credit in base units and the corresponding treasury exact credit in rust units. | C-01 Example 1 credits `95162581964040426` base units and `95162581964040426 * 10^18` rust units; a decay below one base unit credits zero. | Planned unit test `test_sdktok_028_treasury_credit` (SDKTOK-028). |
| SDKTOK-029 | A settlement preview must return the C-01 TOKEN-009 escrow addition and the escrow after addition. | C-01 Example 1 adds `835750940553563379` rust units and leaves the same escrow; C-01 Example 5 has `13 * 10^17` rust units before payout. | Planned unit test `test_sdktok_029_escrow_addition` (SDKTOK-029). |
| SDKTOK-030 | A settlement preview must return the C-01 TOKEN-010 escrow payout and the escrow after payout; the escrow after payout must lie in `[0, 10^18)` rust units. | C-01 Example 5 pays `1` base unit, leaves `3 * 10^17` rust units, and credits `10^18` rust units; the bound holds. | Planned unit test `test_sdktok_030_escrow_payout` (SDKTOK-030). |
| SDKTOK-031 | A settlement preview must return the complete settlement breakdown, including the new exact balance, visible balance, decay, treasury credit, treasury exact credit, escrow addition, escrow payout, escrow after payout, rust remainder, new settlement timestamp, treasury exact balance after, and treasury visible balance after. | C-01 Example 1 returns every listed value exactly, including the treasury exact and visible balances after credit; C-01 Example 5 returns the escrow payout and treasury balances exactly. | Planned golden-vector test `test_sdktok_031_settlement_breakdown` (SDKTOK-031). |
| SDKTOK-032 | A settlement preview for the treasury address must return the C-01 TOKEN-011 result: exact balance and visible balance unchanged, with no decay, treasury credit, escrow addition, escrow payout, or settlement-timestamp advance. | C-01 Example 6 returns unchanged values and no effects; a treasury input produces no credit or escrow change. | Planned unit test `test_sdktok_032_treasury_exempt` (SDKTOK-032). |
| SDKTOK-033 | A settlement preview must return the C-01 TOKEN-013 result. When decay is zero and no escrow payout occurs, it must return the input exact balance, visible balance, and settlement timestamp unchanged, with zero decay, credit, addition, and payout. | A second settlement at the same timestamp returns the same values and does not advance the timestamp; a zero-rate settlement is a no-op. | Planned unit test `test_sdktok_033_idempotent` (SDKTOK-033). |
| SDKTOK-034 | A settlement preview must return the C-01 TOKEN-027 result when the decayed exact balance is below one rust unit: exact balance zero, with the entire old exact balance following the treasury-and-escrow split. | A huge rate or long duration yields zero exact balance, treasury credit `floor(oldExact / 10^18)`, escrow addition `oldExact mod 10^18`, and no wrap. | Planned fuzz and boundary test `test_sdktok_034_extreme_decay` (SDKTOK-034). |
| SDKTOK-035 | A settlement preview at a zero rate must return no decay, no treasury credit, no escrow addition, and no escrow payout; the exact balance and settlement timestamp must be unchanged. | C-01 Example 3 returns `100 * 10^36` rust units and `100 * 10^18` base units visible, with zero effects. | Planned unit test `test_sdktok_035_zero_rate` (SDKTOK-035). |
| SDKTOK-036 | If C-01 accrual, decay, treasury credit, escrow arithmetic, or the final exact balance would exceed the supplied numeric domain, the settlement preview must return a projected `RustComputationOverflow` failure and no partial result. | An input one above the domain returns the projection; no output value is returned; no wrap or truncation occurs. | Planned fuzz and boundary test `test_sdktok_036_rust_overflow` (SDKTOK-036). |
| SDKTOK-037 | A settlement preview must return the C-01 TOKEN-004 and TOKEN-005 piecewise result: the old rate governs before its effective timestamp and the new rate at and after it, with no retroactive effect. | C-01 Example 2 with `10%` for the first half and `20%` for the second half matches the C-01 result; swapping the rates produces a different expected result. | Planned golden-vector test `test_sdktok_037_piecewise_timing` (SDKTOK-037). |

### Rust remainder and transfer composition

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| SDKTOK-038 | A remainder split preview must return the C-01 TOKEN-018 moved remainder and sender residue for a transfer amount `A`, a post-settlement visible balance `B`, and a rust remainder `F`. The formula and rounding are defined only by C-01. | C-01 Example 4 moves `190476190476190476` rust units; the sender keeps `309523809523809524`; the result uses the C-01 floor. | Planned golden-vector test `test_sdktok_038_remainder_split` (SDKTOK-038). |
| SDKTOK-039 | A remainder split preview must return the C-01 TOKEN-018 edge results: if `A = 0` or `B = 0`, no remainder moves; if `A = B`, the entire `F` moves. A positive `A` with `B = 0` is invalid and returns `InvalidTransferInput`. | A zero transfer moves `0`; a zero-balance sender with `A > 0` returns `InvalidTransferInput`; a full transfer moves all `F`. | Planned unit test `test_sdktok_039_remainder_edges` (SDKTOK-039). |
| SDKTOK-040 | A remainder split preview must return the C-01 TOKEN-018 conservation result: the sum of the sender's and recipient's exact balances and the sum of their rust remainders are unchanged. | C-01 Example 4 sender plus recipient exact equals the pre-transfer exact; sender plus recipient remainder equals `F`. | Planned invariant test `test_sdktok_040_remainder_conservation` (SDKTOK-040). |
| SDKTOK-041 | C-14 must not expose a composite transfer preview with embedded settlement. A transfer preview is composed by the caller from the settlement preview for each non-exempt party and the remainder split preview. Transfer validity, spendable checks, and allowance checks remain C-02. | No public entry point performs settlement and remainder split in one call; a composition test settles the sender and recipient, then calls the split, and obtains the same result as the C-01 transfer rule. | Planned boundary test `test_sdktok_041_transfer_composition` (SDKTOK-041). |
| SDKTOK-042 | The remainder split preview must accept post-settlement inputs and must not perform settlement, validate spendable balance, or change an allowance. A caller that supplies pre-settlement inputs does not obtain a valid transfer preview. | The split output contains no settlement component; a pre-settlement input produces a result that the consumer must not treat as a transfer preview; no allowance field exists. | Planned unit test `test_sdktok_042_split_post_settlement` (SDKTOK-042). |
| SDKTOK-043 | A remainder split preview must not return a negative exact balance or a negative visible balance. An `A` above `B` returns `InvalidTransferInput` after the sign and domain checks. | An `A` above `B` returns `InvalidTransferInput` and no negative value; a valid `A <= B` returns non-negative values. | Planned unit test `test_sdktok_043_non_negative` (SDKTOK-043). |
| SDKTOK-044 | A remainder split preview must not change total supply or the uncollected-rust escrow. Any escrow change belongs to the separate settlement preview. | C-01 Example 4 leaves total supply and escrow unchanged; the split output has no escrow field. | Planned unit test `test_sdktok_044_transfer_no_supply` (SDKTOK-044). |

### Supply and burn

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| SDKTOK-045 | A mint preview must return the C-03 TOKEN-071 result: total supply increases by exactly `mintAmount` base units and the recipient's exact balance increases by `mintAmount * 10^18` rust units, creating no rust remainder. | C-03 Example 1 with total `100 * 10^18`, mint `25 * 10^18`, and zero rate returns total `125 * 10^18` and recipient exact `125 * 10^36`; no remainder is created. | Planned golden-vector test `test_sdktok_045_mint` (SDKTOK-045). |
| SDKTOK-046 | A mint preview must return the C-03 TOKEN-072 and C-01 TOKEN-021 recipient settlement result: settle the recipient first when it is not rust-exempt; do not settle the treasury. | A recipient with accrued rust returns a settlement component before the credit; a treasury recipient returns no settlement component; the minted amount is not decayed. | Planned unit test `test_sdktok_046_mint_settlement` (SDKTOK-046). |
| SDKTOK-047 | A burn preview must return the C-03 TOKEN-074 burn-account-first amount, equal to the smaller of the burn target and the burn account's post-settlement spendable balance. When the target is positive and the burn account is not rust-exempt, the burn account must be settled first even when the first amount is zero. | C-03 Example 2 returns first `30 * 10^18`; a burn account with `2 * 10^18` and target `10 * 10^18` returns first `2 * 10^18` and a shortfall. | Planned golden-vector test `test_sdktok_047_burn_account_first` (SDKTOK-047). |
| SDKTOK-048 | A burn preview must return the C-03 TOKEN-074 shortfall, equal to `target - burn-account-first amount` and non-negative. | C-03 Example 3 returns shortfall `8 * 10^18`; a covered burn returns zero. | Planned unit test `test_sdktok_048_shortfall` (SDKTOK-048). |
| SDKTOK-049 | A burn preview must return the C-03 TOKEN-075 and TOKEN-088 positive-balance snapshot: every account with a positive spendable balance at the operation timestamp, taken before the first settlement or debit, including the treasury and excluding the burn account after the burn-account-first amount. | C-03 Example 3 snapshot is A `3`, B `5`, T `2`; a zero-balance account is excluded; the burn account is excluded after its first amount. | Planned unit test `test_sdktok_049_snapshot` (SDKTOK-049). |
| SDKTOK-050 | A burn preview must return the C-03 TOKEN-075 socialized shares: each share is `floor(shortfall * balance / totalPositiveBalances)` base units, and when the shortfall is covered, the shares sum to the shortfall. | C-03 Example 3 quotas are A `2.4`, B `4.0`, T `1.6`; integer shares before remainder assignment sum to `7`; final shares sum to `8`. | Planned golden-vector test `test_sdktok_050_shares` (SDKTOK-050). |
| SDKTOK-051 | A burn preview must return the C-03 TOKEN-075 and TOKEN-081 largest-remainder assignment: remaining units go to the largest fractional remainders, and equal remainders are resolved in ascending address order. | C-03 Example 3 gives the remaining unit to T; C-03 Example 4 gives the tied unit to the lower address A; permuting the snapshot order produces identical shares. | Planned golden-vector test `test_sdktok_051_largest_remainder` (SDKTOK-051). |
| SDKTOK-052 | A burn preview must return the C-03 TOKEN-076 burn cap: if the shortfall exceeds the available positive spendable balances, burn every available balance and forgive the remainder, without an insufficiency failure. | C-03 Example 5 burns `9 * 10^18` and forgives `1 * 10^18`; a positive target with an empty pool returns burned zero and forgiven target. | Planned fuzz and boundary test `test_sdktok_052_burn_cap` (SDKTOK-052). |
| SDKTOK-053 | A burn preview must return the C-03 TOKEN-079 burned amount, forgiven amount, and new total supply: burned is the burn-account-first amount plus the socialized shares; forgiven is `target - burned`; the new total supply is `oldTotalSupply - burned`. | C-03 Example 3 returns burned `10 * 10^18`, forgiven `0`, and total `2 * 10^18`; C-03 Example 5 returns burned `9 * 10^18`, forgiven `1 * 10^18`, and total `0`. | Planned golden-vector test `test_sdktok_053_burn_totals` (SDKTOK-053). |
| SDKTOK-054 | A mint preview must return the C-03 TOKEN-079 and TOKEN-085 exact-supply result: exact supply increases by `mintAmount * 10^18`. A burn preview must return the same result: exact supply decreases by `burned * 10^18`; the forgiven amount does not change exact supply. | C-03 Example 1 increases exact supply by `25 * 10^36`; C-03 Example 5 decreases exact supply by `9 * 10^36`; the forgiven `1 * 10^18` is excluded. | Planned invariant test `test_sdktok_054_exact_supply` (SDKTOK-054). |
| SDKTOK-055 | A zero-amount mint or burn must return the C-03 TOKEN-069 strict no-op: no total-supply change, no exact or visible balance change, no settlement, no escrow or treasury change, and no failure. | Zero mint and zero burn return unchanged values and no settlement component; they are not denied. | Planned unit test `test_sdktok_055_zero_amount` (SDKTOK-055). |
| SDKTOK-056 | A burn preview with the treasury as burn account must return the C-03 TOKEN-089 result: do not settle the treasury, debit the burn-account-first amount, and exclude it from the socialized pool; any shortfall is socialized over the other positive balances. | C-03 Example 9 returns first `4 * 10^18`, shortfall `2 * 10^18`, A share `2 * 10^18`, and new total `4 * 10^18`; no treasury settlement component exists. | Planned unit test `test_sdktok_056_treasury_burn_account` (SDKTOK-056). |
| SDKTOK-057 | A burn preview must return the C-03 TOKEN-077 and TOKEN-078 remainder result: preserve every contributor's rust remainder, and do not return or change an allowance. A mint preview must create no rust remainder. | C-03 Example 6 preserves `0.5 * 10^36`; C-03 Example 8 preserves each contributor's remainder; no allowance field exists in the output. | Planned unit test `test_sdktok_057_remainder_allowance` (SDKTOK-057). |
| SDKTOK-058 | C-14 must not keep a surplus accumulator. A forgiven amount must not be returned as stored state or subtracted from a later mint. | After a capped burn that forgives `1 * 10^18`, a later mint of `10 * 10^18` returns total supply increased by `10 * 10^18`, not `9 * 10^18`; no output field records the forgiveness for later use. | Planned unit test `test_sdktok_058_no_surplus` (SDKTOK-058). |
| SDKTOK-059 | A mint or burn preview must return the C-03 TOKEN-087 result: do not change the rust rate, rate history, or uncollected-rust escrow except through the C-01 settlement it reports. | A zero-rate mint leaves rate and escrow unchanged; a mint or burn with settlement reports the escrow change inside the settlement component only. | Planned unit test `test_sdktok_059_rate_escrow_independence` (SDKTOK-059). |
| SDKTOK-060 | For every accepted input under the deployment's documented numeric domain, every preview output must equal the on-chain C-01 or C-03 result exactly, including the final floor. The reference is the `RustMath` result and the shared golden vectors, not ideal real arithmetic. A different domain is a caller contract violation, not a valid fidelity claim. | Every shared golden vector matches Solidity and TypeScript; a one-rust-unit divergence fails; a vector run with a different domain is not accepted as proof of fidelity. | Planned golden-vector and differential test `test_sdktok_060_fidelity` (SDKTOK-060). |

### Fidelity, errors, and determinism

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| SDKTOK-061 | A preview must return a typed failure in this order: (1) semantic shape, including address form, rate-history order, snapshot shape, transfer fields, and domain shape; (2) sign and range, including a negative rate, negative amount, negative balance, negative supply, negative escrow, negative timestamp, or transfer amount above the post-settlement visible balance; (3) an input value outside the supplied domain; (4) a calculation projection. It must not throw an expected failure and must not return a partial result. | Each invalid-input table entry returns its documented failure variant in the stated order; no expected failure throws; no clamping, saturation, wrap, or truncation occurs; a failing call returns no partial result. | Planned unit and fuzz test `test_sdktok_061_typed_failures` (SDKTOK-061). |
| SDKTOK-062 | The preview failure union must contain at least `InvalidRateHistory`, `InvalidTimestamp`, `InvalidSnapshot`, `InvalidAddress`, `NegativeRate`, `NegativeAmount`, `InvalidTransferInput`, `InvalidDomain`, `OutOfDomain`, and projected `RustComputationOverflow`, `SupplyOverflow`, and `BurnAllocationOverflow` variants. Projected failures must preserve the C-01 or C-03 identity, fields, and denial precedence. | Each variant is reachable by its documented input; the union is exhaustive in the return type; a projected rust overflow reports the C-01 code and fields; a projected supply or burn allocation overflow reports the C-03 code; no preview-specific protocol code exists. | Planned unit test `test_sdktok_062_failure_union` (SDKTOK-062). |
| SDKTOK-063 | Failure classification must use the discriminated failure variant or code. String matching on an error message is denied. | A source scan finds no comparison against a message string; a failure is selected by variant or code. | Planned unit test `test_sdktok_063_no_string_matching` (SDKTOK-063). |
| SDKTOK-064 | A preview must be deterministic: identical inputs must produce identical outputs, independent of snapshot input order and of any account iteration order. A preview must not mutate an input or return a value that aliases mutable caller state. | Repeated calls and permuted snapshots return identical values; rate-history order is fixed by validation; calling every public preview leaves its inputs unchanged, and returned arrays and objects are new or frozen. | Planned property and unit test `test_sdktok_064_determinism` (SDKTOK-064). |

### Tests, coverage, and versioning

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| SDKTOK-065 | Every public preview export must cite its SDKTOK requirement ID in TSDoc, have at least one unit test, and the package must reach 100% of the public API and value-bearing branches. Unit tests must make no network calls. | The export inventory and the TSDoc ID inventory match; an export without a mapped test fails; coverage reports 100% for the public API and value-bearing branches; tests run with network access denied. | Planned coverage test `test_sdktok_065_export_traceability` (SDKTOK-065). |
| SDKTOK-066 | Golden vectors must be shared between Solidity and TypeScript. Any divergence is a release blocker. | The same vector corpus runs against the contract math and the preview; every accepted vector matches exactly; a deliberately divergent vector fails the release check. | Planned differential test `test_sdktok_066_golden_vectors` (SDKTOK-066). |
| SDKTOK-067 | Property tests must cover exact supply conservation, escrow bound, remainder conservation, share sum, rate monotonicity, interval composition, and determinism. | Randomized valid inputs preserve every invariant; a broken invariant fails the property test with the offending input. | Planned property test `test_sdktok_067_properties` (SDKTOK-067). |
| SDKTOK-068 | Fuzz tests must cover domain boundaries, zero rate, extreme rate, extreme duration, remainder split edges, burn cap, empty socialized pool, missing settlement data, negative inputs, and out-of-domain rejection. | Fuzzed inputs either return a valid result that satisfies the invariants or a documented typed failure; no crash, wrap, clamp, or partial result occurs. | Planned fuzz test `test_sdktok_068_fuzz` (SDKTOK-068). |
| SDKTOK-069 | The package must use semantic versioning. A formula or rounding change requires a major version, an updated spec, and an ADR. | The package version is valid semver; a formula or rounding change without a major version, spec update, and ADR fails review and CI. | Planned version test `test_sdktok_069_semver` (SDKTOK-069). |
| SDKTOK-070 | C-14 must define the exactness obligation, and C-34 must enforce the CI gates for golden vectors, coverage, typecheck, and artifact or vector diff. | The C-34 pipeline runs the SDKTOK golden vectors, coverage, and typecheck gates; a failure blocks the change; C-14 does not define the CI implementation. | Planned boundary test `test_sdktok_070_ci_boundary` (SDKTOK-070). |

### Operational projections and preview contract

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| SDKTOK-071 | A mint preview must return a projected `SupplyOverflow` failure when `mintAmount` would make total supply or the recipient's exact balance exceed the supplied numeric domain, as defined by C-03 TOKEN-073. It must return no partial result and must not wrap. | A mint that would exceed the maximum total supply by one base unit returns `SupplyOverflow`; a mint that would exceed the recipient's maximum exact balance returns `SupplyOverflow`; no output is returned; the input supply and balances are unchanged. | Planned fuzz and boundary test `test_sdktok_071_mint_overflow` (SDKTOK-071). |
| SDKTOK-072 | A burn preview must return a projected `BurnAllocationOverflow` failure when `shortfall * balance`, a share sum, or another allocation intermediate exceeds the supplied numeric domain, as defined by C-03 TOKEN-090. Insufficient balances are not an overflow; they follow the burn cap. | An allocation intermediate one above the domain returns `BurnAllocationOverflow`; a shortfall above the available balances returns a successful capped burn with a forgiven amount; no partial result is returned. | Planned fuzz and boundary test `test_sdktok_072_burn_allocation_overflow` (SDKTOK-072). |
| SDKTOK-073 | A negative mint amount, burn target, exact balance, visible balance, total supply, exact supply, escrow, or domain bound must be rejected. A negative amount returns `NegativeAmount`; a negative timestamp returns `InvalidTimestamp`; a negative domain bound returns `InvalidDomain`. No value is clamped to zero. | A mint amount of `-1` returns `NegativeAmount`; a burn target of `-1` returns `NegativeAmount`; a negative exact balance or supply returns `NegativeAmount`; a negative timestamp returns `InvalidTimestamp`; a negative domain bound returns `InvalidDomain`. | Planned boundary test `test_sdktok_073_negative_values` (SDKTOK-073). |
| SDKTOK-074 | An empty snapshot is valid. A burn with a positive shortfall and an empty snapshot follows the burn cap: burned zero and forgiven equal to the target. A burn preview must reject a snapshot that omits an account needed for settlement or allocation with `InvalidSnapshot`. An account entry whose `isTreasury` flag disagrees with the supplied treasury address must also return `InvalidSnapshot`. | C-03 Example 10 returns burned `0`, forgiven `1 * 10^18`, and unchanged total supply; a snapshot missing a positive-balance account returns `InvalidSnapshot`; a snapshot missing a non-exempt burn-account settlement entry returns `InvalidSnapshot`; a mismatched treasury flag returns `InvalidSnapshot`. | Planned unit test `test_sdktok_074_empty_and_missing_snapshot` (SDKTOK-074). |
| SDKTOK-075 | Each preview must accept the inputs and return the outputs listed in the preview contracts. It must not require an unlisted input or omit a listed output. | A contract-shape test for settlement, remainder split, mint, and burn finds every listed field and no missing required input; an unlisted required input fails. | Planned unit test `test_sdktok_075_preview_contract` (SDKTOK-075). |

## Errors and events

### Errors

| Failure | Raised when | Result |
|---|---|---|
| `InvalidRateHistory` | The rate history is missing an interval, starts after the settlement timestamp, has duplicate effective timestamps, or does not include the rate in force at the settlement timestamp. | A typed failure with the offending interval or timestamp; no output. |
| `InvalidTimestamp` | The current timestamp is before the settlement timestamp, or a timestamp is negative or outside the supplied numeric domain. | A typed failure with the offending timestamp; no output. |
| `InvalidSnapshot` | The snapshot contains a duplicate address by numeric value, a missing account needed for settlement or allocation, a negative spendable balance, or a value outside the supplied numeric domain. | A typed failure with the offending entry; no output. |
| `InvalidAddress` | An address is not canonical `0x` plus 40 lowercase hex digits, is outside `[0, 2^160 - 1]`, or appears in a forbidden zero-address role. | A typed failure with the offending address; no output. |
| `NegativeRate` | A rate is below zero. | A typed failure with the offending rate; no clamping. |
| `NegativeAmount` | A mint amount, burn target, exact balance, visible balance, total supply, exact supply, or escrow is below zero. | A typed failure with the offending value; no clamping. |
| `InvalidTransferInput` | A transfer amount is above the post-settlement visible balance supplied for the split. | A typed failure with the amount and balance; no negative output. |
| `InvalidDomain` | The numeric domain is missing, has a negative minimum, has `min > max`, or is not an integer pair. | A typed failure with the domain; no output. |
| `OutOfDomain` | An input or derived state value lies outside the supplied numeric domain before calculation. | A typed failure with the offending value; no partial result. |
| `RustComputationOverflow` projection | C-01 arithmetic would exceed the supplied numeric domain. | The projected C-01 failure with its identity and fields; no partial result. |
| `SupplyOverflow` projection | A mint would make total supply or the recipient's exact balance exceed the supplied numeric domain. | The projected C-03 failure with its identity and fields; no partial result. |
| `BurnAllocationOverflow` projection | Burn allocation arithmetic would exceed the supplied numeric domain. | The projected C-03 failure with its identity and fields; no partial result. |

C-14 defines no new protocol error. `RustComputationOverflow` is owned by C-01; `SupplyOverflow` and `BurnAllocationOverflow` are owned by C-03. A preview projects those failures and does not rename, reorder, or reinterpret them. A burn cap due to insufficient balances is not a failure; it returns a successful result with a forgiven amount. `InvalidTransferInput` is an input-contract failure of the remainder split, not a projection of the C-02 `InsufficientBalance` error; a transfer preview applies C-02 before calling the split.

### Events

None. Previews emit no events and have no on-chain effect. C-01 and C-03 own the events of the real operations.

## Invariants

1. **Exact chain equality.** For every accepted input under the deployment's documented domain, the preview output equals the on-chain C-01 or C-03 result, including the final floor.
2. **Exact supply conservation.** Total supply times `10^18` equals the sum of exact balances plus uncollected rust after every mirrored mint, burn, settlement, transfer, and payout.
3. **Escrow bound.** Uncollected rust lies in `[0, 10^18)` after every settlement and payout.
4. **Remainder conservation.** A remainder split conserves the sum of the sender's and recipient's exact balances and the sum of their rust remainders.
5. **Share sum.** When a shortfall is covered, the socialized shares sum exactly to the shortfall; under the burn cap, they sum to the available balances.
6. **Non-negative balances.** No preview returns a negative exact balance, visible balance, share, or supply.
7. **Treasury exemption.** A treasury settlement preview returns no decay and no settlement effect; only a transfer, rust credit, escrow payout, or authorized burn may change the treasury exact balance.
8. **Determinism.** The same inputs produce the same outputs; snapshot input order and account iteration order do not change the result.
9. **No silent loss.** No operation wraps, clamps, saturates, or silently truncates; an unrepresentable result is a typed failure.
10. **No ambient state.** A preview reads no clock, randomness, storage, environment, network, chain, database, file, or UI.
11. **No surplus accumulator.** A forgiven amount is not stored and does not reduce a later mint.
12. **Burn bound.** The burn-account-first amount plus the socialized shares is less than or equal to the burn target; the forgiven amount is the non-negative difference.

## Deterministic examples

All examples are exact. Base units are abbreviated as `bu`; rust units are abbreviated as `ru`. `1 bu = 10^18 ru`; `1 token = 10^18 bu = 10^36 ru`. The rules are defined by C-01 and C-03; these examples state the expected preview output.

### Example 1: rust, one year at 10%

Input:

- Exact balance: `10^36 ru`.
- Rust rate: `10^17` (`10%`).
- Settlement timestamp: `0`; current timestamp: `31,536,000`.
- Escrow before settlement: `0`.
- Treasury exact balance before: `0`.
- Account is not the treasury.

Expected preview:

- New exact balance: `904837418035959573164249059446436621 ru`.
- Visible balance: `904837418035959573 bu`.
- Decay: `95162581964040426835750940553563379 ru`.
- Treasury credit: `95162581964040426 bu`.
- Treasury exact credit: `95162581964040426 * 10^18 ru`.
- Escrow addition: `835750940553563379 ru`.
- Escrow payout: `0 bu`.
- Escrow after payout: `835750940553563379 ru`.
- Rust remainder: `164249059446436621 ru`.
- Settlement timestamp: `31,536,000`.
- Treasury exact balance after: `95162581964040426 * 10^18 ru`.
- Treasury visible balance after: `95162581964040426 bu`.

### Example 2: rust, piecewise rate change

Input:

- Exact balance: `100 * 10^36 ru`.
- Rate history: `(10^17, 0)` and `(2 * 10^17, 15,768,000)`.
- Settlement timestamp: `0`; current timestamp: `31,536,000`.
- Escrow before settlement: `0`.
- Treasury exact balance before: `0`.

Expected preview:

- New exact balance: `86070797642505780722903376454330803352 ru`.
- Visible balance: `86070797642505780722 bu`.
- Decay: `13929202357494219277096623545669196648 ru`.
- Treasury credit: `13929202357494219277 bu`.
- Treasury exact credit: `13929202357494219277 * 10^18 ru`.
- Escrow addition: `96623545669196648 ru`.
- Escrow payout: `0 bu`.
- Escrow after payout: `96623545669196648 ru`.
- Rust remainder: `903376454330803352 ru`.
- Treasury exact balance after: `13929202357494219277 * 10^18 ru`.
- Treasury visible balance after: `13929202357494219277 bu`.

### Example 3: rust, zero rate

Input:

- Exact balance: `100 * 10^36 ru`.
- Rust rate: `0`.
- Settlement timestamp: `0`; current timestamp: `31,536,000`.

Expected preview:

- New exact balance: `100 * 10^36 ru`.
- Visible balance: `100 * 10^18 bu`.
- Decay: `0 ru`.
- Treasury credit: `0 bu`.
- Escrow addition: `0 ru`.
- Escrow payout: `0 bu`.
- Escrow after payout: unchanged.
- Rust remainder: `0 ru`.
- Settlement timestamp: unchanged; the settlement is a no-op.

### Example 4: rust remainder split on a partial transfer

Input:

- Sender exact balance after settlement: `10.5 * 10^36 ru + 5 * 10^17 ru` = `10500000000000000005000000000000000000 ru`.
- Sender visible balance `B`: `10.5 * 10^18 bu`.
- Sender rust remainder `F`: `5 * 10^17 ru`.
- Recipient exact balance after settlement: `0 ru`.
- Transfer amount `A`: `4 * 10^18 bu`.
- No time passes between settlement and transfer.

Expected preview:

- Moved remainder: `floor(F * A / B)` = `190476190476190476 ru`.
- Sender exact after transfer: `6500000000000000000309523809523809524 ru`.
- Sender visible after transfer: `6.5 * 10^18 bu`.
- Sender rust remainder after transfer: `309523809523809524 ru`.
- Recipient exact after transfer: `4000000000000000000190476190476190476 ru`.
- Recipient visible after transfer: `4 * 10^18 bu`.
- Recipient rust remainder after transfer: `190476190476190476 ru`.
- Sum of exact balances: unchanged at `10500000000000000005000000000000000000 ru`.

### Example 5: escrow payout

Input:

- Escrow before settlement: `8 * 10^17 ru`.
- Settlement decay: `5 * 10^17 ru`.
- Treasury exact balance before payout: `0`.

Expected preview:

- Escrow after addition: `13 * 10^17 ru`.
- Escrow payout: `1 bu`.
- Escrow after payout: `3 * 10^17 ru`.
- Treasury exact balance after payout: `10^18 ru`.
- Treasury visible balance after payout: `1 bu`.

### Example 6: treasury exemption

Input:

- Treasury exact balance: `100 * 10^36 ru`.
- Rust rate: `10^17`.
- Settlement timestamp: `0`; current timestamp: `31,536,000`.

Expected preview:

- Treasury exact balance: `100 * 10^36 ru`.
- Treasury visible balance: `100 * 10^18 bu`.
- Decay: `0 ru`; treasury credit: `0 bu`; escrow addition: `0 ru`; escrow payout: `0 bu`.
- Settlement timestamp: unchanged.

### Example 7: mint at a zero rate

Input:

- Total supply: `100 * 10^18 bu`.
- Recipient exact balance: `100 * 10^36 ru`.
- Rust rate: `0`.
- Mint amount: `25 * 10^18 bu`.

Expected preview:

- New total supply: `125 * 10^18 bu`.
- Exact supply before: `100 * 10^36 ru`; exact supply after: `125 * 10^36 ru`.
- Recipient exact balance: `125 * 10^36 ru`.
- Rust remainder created: `0 ru`.
- Settlement component: none.

### Example 8: fully covered removal burn

Input:

- Total supply: `100 * 10^18 bu`.
- Burn account M exact balance: `30 * 10^36 ru`; no remainder.
- Other accounts hold `70 * 10^18 bu` and are not affected.
- Rust rate: `0`.
- Burn target: `30 * 10^18 bu`.

Expected preview:

- Burn-account-first amount: `30 * 10^18 bu`.
- Shortfall: `0 bu`.
- Socialized shares: none.
- Burned amount: `30 * 10^18 bu`; forgiven amount: `0 bu`.
- New total supply: `70 * 10^18 bu`.
- M exact balance: `0 ru`.

### Example 9: socialized shortfall with largest remainders

Input:

- Total supply: `12 * 10^18 bu`.
- M spendable: `2 * 10^18 bu`; A: `3 * 10^18 bu`; B: `5 * 10^18 bu`; treasury T: `2 * 10^18 bu`. All exact balances are whole base units; address order is A < B < T.
- Rust rate: `0`.
- Burn target: `10 * 10^18 bu`.

Expected preview:

- Burn-account-first amount: `2 * 10^18 bu`.
- Shortfall: `8 * 10^18 bu`.
- Positive-balance snapshot after the first amount: A `3`, B `5`, T `2`; total `10 * 10^18 bu`.
- Quotas: A `2.4`, B `4.0`, T `1.6`. Integer shares: A `2`, B `4`, T `1`; the remaining unit goes to T.
- Final shares in ascending address order: A `2 * 10^18 bu`, B `4 * 10^18 bu`, T `2 * 10^18 bu`.
- Burned amount: `10 * 10^18 bu`; forgiven amount: `0 bu`.
- New total supply: `2 * 10^18 bu`.
- Balances after the burn: M `0`, A `1 * 10^18 bu`, B `1 * 10^18 bu`, T `0`.
- Treasury exact balance after: `0 ru`; treasury visible balance after: `0 bu`.

### Example 10: tie-break in ascending address order

Input:

- Total supply: `2 * 10^18 bu`.
- M spendable: `0`; A: `1 * 10^18 bu`; B: `1 * 10^18 bu`. Address order is A < B.
- Rust rate: `0`.
- Burn target: `1 * 10^18 bu`.

Expected preview:

- Burn-account-first amount: `0 bu`.
- Shortfall: `1 * 10^18 bu`.
- Positive balances: A `1`, B `1`; total `2 * 10^18 bu`.
- Quotas: A `0.5`, B `0.5`; integer shares: A `0`, B `0`; the remaining unit goes to A.
- Final shares: A `1 * 10^18 bu`, B `0 bu`.
- Burned amount: `1 * 10^18 bu`; forgiven amount: `0 bu`.
- New total supply: `1 * 10^18 bu`.

### Example 11: burn cap and forgiveness

Input:

- Total supply: `9 * 10^18 bu`.
- M spendable: `0`; A: `3 * 10^18 bu`; B: `5 * 10^18 bu`; treasury T: `1 * 10^18 bu`. Address order is A < B < T.
- Rust rate: `0`.
- Burn target: `10 * 10^18 bu`.

Expected preview:

- Burn-account-first amount: `0 bu`.
- Shortfall: `10 * 10^18 bu`.
- Available positive balances: `3 + 5 + 1 = 9 * 10^18 bu`; the shortfall exceeds them.
- Burned amount: `9 * 10^18 bu`; forgiven amount: `1 * 10^18 bu`.
- New total supply: `0 bu`.
- Shares: A `3 * 10^18 bu`, B `5 * 10^18 bu`, T `1 * 10^18 bu`.
- Treasury exact balance after: `0 ru`; treasury visible balance after: `0 bu`.

### Example 12: burn preserves a rust remainder

Input:

- Total supply: `10 * 10^18 bu`.
- Burn account M exact balance: `5.5 * 10^36 ru`; visible `5.5 * 10^18 bu`; remainder `0.5 * 10^36 ru`.
- Other accounts hold `4.5 * 10^18 bu` and are not affected.
- Current rust rate: `0`; the remainder was carried from an earlier positive rate.
- Burn target: `3 * 10^18 bu`.

Expected preview:

- Burn-account-first amount: `3 * 10^18 bu`; shortfall: `0 bu`.
- M exact balance after the burn: `2.5 * 10^36 ru`; visible `2.5 * 10^18 bu`; remainder `0.5 * 10^36 ru`, unchanged.
- Burned amount: `3 * 10^18 bu`; forgiven amount: `0 bu`.
- New total supply: `7 * 10^18 bu`.

### Example 13: treasury as the burn account

Input:

- Total supply: `10 * 10^18 bu`.
- Treasury T exact balance: `4 * 10^36 ru`; visible `4 * 10^18 bu`; no remainder.
- A exact balance: `6 * 10^36 ru`; visible `6 * 10^18 bu`; no remainder.
- Rust rate: `0`.
- Burn account: T; burn target: `6 * 10^18 bu`.

Expected preview:

- Treasury settlement component: none.
- Burn-account-first amount: `4 * 10^18 bu`; T visible balance becomes `0`.
- Shortfall: `2 * 10^18 bu`.
- T is excluded from the socialized pool; A is the only positive balance and receives the full share `2 * 10^18 bu`.
- Burned amount: `6 * 10^18 bu`; forgiven amount: `0 bu`.
- New total supply: `4 * 10^18 bu`; A visible balance after the burn: `4 * 10^18 bu`.
- Treasury exact balance after: `0 ru`; treasury visible balance after: `0 bu`.

### Example 14: empty socialized pool with only a rust remainder

Input:

- Total supply: `1 * 10^18 bu`.
- Burn account M exact balance: `0.5 * 10^18 ru`; visible `0`; remainder `0.5 * 10^18 ru`.
- Uncollected rust: `0.5 * 10^18 ru`. No account has a positive spendable balance.
- Rust rate: `0`.
- Burn target: `1 * 10^18 bu`.

Expected preview:

- Burn-account-first amount: `0 bu`.
- Shortfall: `1 * 10^18 bu`; the socialized pool is empty.
- Burned amount: `0 bu`; forgiven amount: `1 * 10^18 bu`.
- New total supply: `1 * 10^18 bu`.
- M remainder and uncollected rust remain unchanged.

### Failure examples

These examples are deterministic input failures; they are not protocol errors.

| Input | Expected failure |
|---|---|
| Remainder split with `B = 0` and `A > 0`. | `InvalidTransferInput`. |
| Mint amount `-1`. | `NegativeAmount`. |
| Snapshot address `0xABC` or an uppercase/mixed-case address. | `InvalidAddress`. |
| Burn snapshot missing a positive-balance account that must contribute. | `InvalidSnapshot`. |
| Settlement timestamp after the current timestamp. | `InvalidTimestamp`. |
| Mint that would exceed the supplied maximum total supply. | `SupplyOverflow` projection. |
| Burn allocation whose `shortfall * balance` exceeds the supplied maximum. | `BurnAllocationOverflow` projection. |

## Open decisions

None. C-14 mirrors accepted C-01 and C-03 and does not depend on C-13 types, C-02 allowance decay, or C-05 supply-target effects. C-13 is accepted in the repository and is referenced only as a documentation boundary.

## Test map

All tests are planned; none exists yet. The test column in the requirements table is the authoritative mapping from each requirement to at least one test.

| Suite | Requirements |
|---|---|
| Boundary and purity | SDKTOK-001–SDKTOK-014, SDKTOK-041, SDKTOK-064 |
| Input and numeric domain | SDKTOK-015–SDKTOK-024, SDKTOK-061–SDKTOK-063, SDKTOK-073, SDKTOK-075 |
| Rust accrual and settlement | SDKTOK-025–SDKTOK-037 |
| Rust remainder and transfer composition | SDKTOK-038–SDKTOK-044 |
| Supply and burn | SDKTOK-045–SDKTOK-060, SDKTOK-071, SDKTOK-072, SDKTOK-074 |
| Golden vector | SDKTOK-025, SDKTOK-031, SDKTOK-037, SDKTOK-038, SDKTOK-045, SDKTOK-047, SDKTOK-050, SDKTOK-051, SDKTOK-053, SDKTOK-060, SDKTOK-066 |
| Property and invariant | SDKTOK-030, SDKTOK-040, SDKTOK-050, SDKTOK-054, SDKTOK-058, SDKTOK-067 |
| Fuzz and boundary | SDKTOK-017, SDKTOK-018, SDKTOK-020, SDKTOK-022, SDKTOK-034, SDKTOK-036, SDKTOK-039, SDKTOK-043, SDKTOK-051, SDKTOK-052, SDKTOK-061, SDKTOK-068, SDKTOK-071–SDKTOK-074 |
| Coverage and versioning | SDKTOK-065, SDKTOK-066, SDKTOK-069, SDKTOK-070 |

## References

- [Docs constitution](../../constitution.md)
- [Spec conventions](../README.md)
- [Glossary](../../glossary.md)
- [Capability map](../capability-map.md)
- [Clarification log](../../clarification-log.md)
- [Architecture decisions](../../architecture/decisions.md)
- [Client architecture](../../architecture/clients.md)
- [Containers](../../architecture/containers.md)
- [Rust accrual, rate, and settlement](../C-01-token-rust/spec.md) (C-01, accepted)
- [Authorized mint, burn, and supply conservation](../C-03-token-supply/spec.md) (C-03, accepted)
- [Token and spendable balance](../C-02-token-erc20/spec.md) (C-02, accepted; units, decimals, and the numeric domain)
- [Membership supply changes](../C-05-membership-supply-changes/spec.md) (C-05, accepted; supply-target boundary)
- [SDK core bindings, domain types, and deployment views](../C-13-sdk-core-bindings/spec.md) (C-13, accepted; domain-type and error boundary)
- [SDK proposals builders and validators](../C-15-sdk-proposals-builders/spec.md) (C-15, accepted)
- [SDK tokenomics constitution](../../../packages/sdk-tokenomics/constitution.md)
- [SDK core constitution](../../../packages/sdk-core/constitution.md)
- [Packages instructions](../../../packages/AGENTS.md)
- [Token constitution](../../../contracts/token/constitution.md)
- Planned specs: `C-25-wallet-payments/spec.md` (C-25), `C-30-dashboard-community-views/spec.md` (C-30), `C-33-infra-deployment-artifacts/spec.md` (C-33), and `C-34-infra-ci-gates/spec.md` (C-34)
