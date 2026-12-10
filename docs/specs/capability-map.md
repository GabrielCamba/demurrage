# Capability map

- **Status:** approved working record, not normative
- **Last updated:** 2026-12-10

This map is the approved plan for the Demurrage v1 spec set. It defines one capability per spec, the owner area, the affected areas, dependencies, scope boundaries, and the order in which the specs will be written. It does not define protocol behavior; accepted specs do.

The area codes come from the registry in [`README.md`](./README.md). Planned specs are shown in code formatting as `<C-XX-topic>/spec.md` and are not links until the files exist.

## 1. On-chain protocol

| # | Capability / planned spec | Owner | Affected areas | Depends on | In scope | Out of scope |
|---|---|---|---|---|---|---|
| C-01 | `C-01-token-rust/spec.md` — rust accrual, rate, and settlement | `TOKEN` | `MEMBERSHIP`, `TREASURY`, `SDKTOK`, `INDEXER`, `API`, `WALLETFLOW`, `DASHBOARD`, `E2E` | — | Continuous accrual and compounding, annual nominal rate, piecewise rate changes, full-precision remainder, visible rounding, settlement, treasury exemption | ERC-20 transfer and allowance surface, burn allocation, proposal lifecycle, client display |
| C-02 | `C-02-token-erc20/spec.md` — token and spendable balance | `TOKEN` | `SHARED`, `TREASURY`, `MEMBERSHIP`, `SDKCORE`, `SDKTOK`, `INDEXER`, `API`, `WALLETFLOW`, `DASHBOARD`, `E2E` | C-01 | Balances, transfers, allowances, spendable balance, zero and self transfers, events, errors | Rust formula, mint and burn policy, treasury spending |
| C-03 | `C-03-token-supply/spec.md` — supply and burns | `TOKEN` | `MEMBERSHIP`, `TREASURY`, `SDKTOK`, `INDEXER`, `API`, `E2E` | C-01, C-02 | Authorized mint and burn, supply conservation, socialized burns, largest-remainder allocation, burn cap | Who triggers a burn, treasury spending |
| C-04 | `C-04-membership-registry/spec.md` — membership registry | `MEMBERSHIP` | `GOVERNANCE`, `FACTORY`, `TOKEN`, `SDKCORE`, `INDEXER`, `API`, `WALLETFLOW`, `DASHBOARD`, `E2E` | — | Address identity, optional unique alias, status, approved value, initial members, queries | Supply effects, voting |
| C-05 | `C-05-membership-supply-changes/spec.md` — joins, value changes, and removals | `MEMBERSHIP` | `TOKEN`, `TREASURY`, `GOVERNANCE`, `SDKTOK`, `INDEXER`, `API`, `E2E` | C-03, C-04 | Effects of join, value change, and removal; execution-time value; supply target | Voting rules, burn rounding, treasury spending |
| C-06 | `C-06-treasury-custody-and-spending/spec.md` — treasury | `TREASURY` | `GOVERNANCE`, `TOKEN`, `SDKCORE`, `INDEXER`, `API`, `DASHBOARD`, `E2E` | C-01, C-02 | Custody, rust exemption, proposal-bound spending, non-zero recipients, sync, accounting | Rust formula, mint and burn, voting |
| C-07 | `C-07-funding-sponsorship/spec.md` — gas sponsorship | `FUNDING` | `RELAYER`, `WALLETFLOW`, `ANDROID`, `INDEXER`, `API`, `DASHBOARD`, `E2E` | C-04; coordination with C-11 | Per-community budget, native deposits, membership gate, relayer allowlist, caps, accounting, denial and fallback | Sponsorship mechanism, relayer service, genesis source |
| C-08 | `C-08-governance-proposals/spec.md` — proposal lifecycle | `GOVERNANCE` | `MEMBERSHIP`, `TREASURY`, `TOKEN`, `SDKPROP`, `INDEXER`, `API`, `WALLETFLOW`, `DASHBOARD`, `E2E` | C-01, C-04 | Creation, snapshot, voting, abstain, threshold, duration, limits, cooldown, execution, idempotency | Action effects, configuration bounds |
| C-09 | `C-09-governance-actions/spec.md` — actions and configuration | `GOVERNANCE` | `MEMBERSHIP`, `TREASURY`, `TOKEN`, `FUNDING`, `SDKPROP`, `SDKTOK`, `INDEXER`, `API`, `WALLETFLOW`, `DASHBOARD`, `E2E` | C-05, C-06, C-07, C-08 | Allowed proposal types and effects, parameter bounds, rust rate, funding limits, relayer allowlist | Lifecycle and voting, module-internal mechanics |
| C-10 | `C-10-shared-signed-payloads/spec.md` — signed payloads | `SHARED` | `FACTORY`, `RELAYER`, `WALLETCORE`, `SDKQR`, `SDKPROP`, `WALLETFLOW`, `DASHBOARD` | — | EIP-712 domain, chain ID, verifying contract, nonce, deadline, replay denial, canonical encoding, signature validation | Payload-specific fields, QR transport |
| C-11 | `C-11-factory-community-creation/spec.md` — ceremony and creation | `FACTORY` | All on-chain modules, `SDKCORE`, `SDKQR`, `SDKPROP`, `WALLETFLOW`, `ANDROID`, `INDEXER`, `API`, `DASHBOARD`, `E2E` | C-01–C-10 | Three-party ceremony, config, signatures, nonce and deadline, creator, initial members, atomic deployment, authorization outcomes, registry, initial mint | Genesis amount ownership, funding enforcement, post-deployment administration |
| C-12 | `C-12-factory-genesis-gas/spec.md` — genesis gas and protocol owner | `FACTORY` | `FUNDING`, `INFRA`, `INDEXER`, `API`, `DASHBOARD`, `E2E` | C-07, C-11 | Protocol-level native pool, deposits, owner, immutable range, two-step transfer, renouncement, `min(amount, balance)` allocation, no withdrawal | Per-community budget and sponsorship, concrete deployment values |

**Approved extension.** [`C-11x-factory-relay-intent-consumer/spec.md`](./C-11x-factory-relay-intent-consumer/spec.md) extends C-11 and C-20 instead of adding a new capability number. It owns the per-community intent consumer (`FACTORY-093`–`FACTORY-112`), adds `FACTORY-113` to the C-11 requirement range, and depends on C-02, C-08, C-10, and C-20. It was accepted after this map was approved.

## 2. SDK and services

| # | Capability / planned spec | Owner | Affected areas | Depends on | In scope | Out of scope |
|---|---|---|---|---|---|---|
| C-13 | `C-13-sdk-core-bindings/spec.md` — bindings and types | `SDKCORE` | `WALLETCORE`, `WALLETFLOW`, `SERVICES`, `DASHBOARD`, `E2E` | C-01–C-12 | Generated bindings, domain types, typed errors, addresses, versioning | Protocol logic, UI |
| C-14 | `C-14-sdk-tokenomics-previews/spec.md` — previews | `SDKTOK` | `WALLETFLOW`, `DASHBOARD`, `SDKPROP`, `E2E` | C-01, C-03 | Pure mirror math, rounding, rate changes, supply previews, golden vectors | Authoritative state, clock, network |
| C-15 | `C-15-sdk-proposals-builders/spec.md` — proposals | `SDKPROP` | `WALLETFLOW`, `DASHBOARD`, `E2E` | C-08, C-09, C-13 | Builders, validators, canonical encoding, snapshot-aware validation, readable preview | On-chain execution, UI |
| C-16 | `C-16-sdk-qr-payloads/spec.md` — QR payloads | `SDKQR` | `WALLETQR`, `WALLETFLOW`, `ANDROID`, `DASHBOARD`, `E2E` | C-10, C-11, C-15 | Versioned codecs, canonical encoding, checksums, strict parsing | Scanning and UX, on-chain signature validation |
| C-17 | `C-17-indexer-ingestion/spec.md` — ingestion | `INDEXER` | `API`, `E2E` | C-01–C-12 | Event decoding, idempotency, reorgs, finality, deterministic rebuild, lag | Presentation, protocol math |
| C-18 | `C-18-indexer-read-model/spec.md` — read model | `INDEXER` | `API`, `DASHBOARD`, `E2E` | C-17 | Entities, fields, provenance, freshness, indexed schema | Ingestion, API routes |
| C-19 | `C-19-api-public-reads/spec.md` — public API | `API` | `DASHBOARD`, `E2E` | C-18 | Public resources, pagination, freshness, errors, read-only behavior, rate limits | Indexing, protocol math, writes |
| C-20 | `C-20-relayer-sponsored-submission/spec.md` — sponsored submission | `RELAYER` | `WALLETFLOW`, `FUNDING`, `E2E` | C-07, C-10, C-13 | Signed intent, allowed targets, preflight, idempotency, submission, typed errors, fallback | Funding policy, wallet UX, custody |

## 3. Wallet and dashboard

| # | Capability / planned spec | Owner | Affected areas | Depends on | In scope | Out of scope |
|---|---|---|---|---|---|---|
| C-21 | `C-21-wallet-core-keys-and-signing/spec.md` — keys and signing | `WALLETCORE` | `WALLETFLOW`, `ANDROID`, `E2E` | C-10, C-13 | Generation, derivation, secure storage, unlock, typed signing, chain client, multi-community state | UI, protocol math, server sync |
| C-22 | `C-22-wallet-qr-validation/spec.md` — wallet QR | `WALLETQR` | `WALLETFLOW`, `ANDROID`, `E2E` | C-16 | Scanning, validation, replay, malformed input, static images | Encoding, UI |
| C-23 | `C-23-wallet-onboarding/spec.md` — onboarding and recovery | `WALLETFLOW` | `ANDROID`, `E2E` | C-21 | Create and restore wallet, backup, unlock, community list | Ceremony, payments, governance |
| C-24 | `C-24-wallet-ceremony/spec.md` — ceremony flow | `WALLETFLOW` | `ANDROID`, `E2E` | C-11, C-15, C-16, C-21, C-22 | Three-party QR flow, config proposal and approval, creator, submission, recovery | On-chain creation, other flows |
| C-25 | `C-25-wallet-payments/spec.md` — payment flow | `WALLETFLOW` | `ANDROID`, `E2E` | C-01, C-02, C-14, C-16, C-21, C-22 | Payment QR, amount entry, rust preview, transfer, confirmation, errors | Rust formula, proposals |
| C-26 | `C-26-wallet-governance/spec.md` — governance flow | `WALLETFLOW` | `ANDROID`, `E2E` | C-04, C-08, C-09, C-15, C-16, C-21, C-22 | Create, preview, vote, and execute proposals | Invitations, on-chain rules |
| C-27 | `C-27-wallet-membership/spec.md` — membership and invitation | `WALLETFLOW` | `ANDROID`, `E2E` | C-04, C-05, C-16, C-21, C-22 | Member invitation, outsider invitation, member list, removal visibility | Voting, on-chain membership state |
| C-28 | `C-28-wallet-sponsorship/spec.md` — sponsorship flow | `WALLETFLOW` | `ANDROID`, `E2E` | C-07, C-20, C-21 | Sponsored intent, denial notice, self-paid fallback | Relayer validation, funding policy |
| C-29 | `C-29-android-app-experience/spec.md` — Android experience | `ANDROID` | `E2E` | C-23–C-28 | Screens, permissions, accessibility, screenshot protection, release | Protocol logic, other platforms |
| C-30 | `C-30-dashboard-community-views/spec.md` — public views | `DASHBOARD` | `E2E` | C-14, C-19 | Landing, discovery, stats, proposals, treasury, freshness, SEO, accessibility | Writes, proposal form |
| C-31 | `C-31-dashboard-proposal-flow/spec.md` — proposal form and preview | `DASHBOARD` | `E2E` | C-08, C-09, C-15, C-21 | Form, decoded preview, wallet handoff, no server-side writes | On-chain execution, wallet signing internals |

## 4. Infra and E2E

| # | Capability / planned spec | Owner | Affected areas | Depends on | In scope | Out of scope |
|---|---|---|---|---|---|---|
| C-32 | `C-32-infra-local-stack/spec.md` — local stack | `INFRA` | `E2E` | C-11, C-12, C-17–C-20, C-30 | Devnet, deployment, seeding, reset, composition, health | Protocol logic, production deployment |
| C-33 | `C-33-infra-deployment-artifacts/spec.md` — deployment and artifacts | `INFRA` | `SDKCORE`, `SERVICES`, `DASHBOARD`, `E2E` | C-11, C-12, C-32 | Manifests, addresses, versions, genesis values, deterministic deployment, verification | Protocol rules, CI gates |
| C-34 | `C-34-infra-ci-gates/spec.md` — CI gates | `INFRA` | All areas | All workspace specs | Path filters, lint, build, test, typecheck, artifact diff, secret scan, required checks | Local stack, release approval |
| C-35 | `C-35-e2e-scenarios/spec.md` — cross-stack scenarios | `E2E` | All areas | C-01–C-34 | Ceremony, payment, governance, membership, outsider, sponsorship, dashboard, fixtures, smoke and full suites, failure artifacts | Unit tests, Android instrumentation, manual QA |

## 5. Outside the map

- **ADR-0001 — protocol owner.** It is not a spec. ADR-0001 is accepted and records the bounded protocol-owner role that C-12 implements. **ADR-0003 — relay intent consumer.** It is not a spec either; it is accepted and records the trusted-forwarder consumer that C-20 and [`C-11x-factory-relay-intent-consumer/spec.md`](./C-11x-factory-relay-intent-consumer/spec.md) implement.
- Implementation choices that do not change protocol behavior remain in [`../architecture/decisions.md`](../architecture/decisions.md) and the workspace `AGENTS.md` files: final chain, indexer framework, wallet connection channel, hosting, secret manager, migration tooling, and local chain runner. The sponsorship mechanism is resolved (EIP-712 meta-transaction, C-20 and ADR-0003) and the API style is resolved (REST/JSON, C-19), so neither remains open here.

## 6. Order and rules

1. Specs are written one at a time in C-01 through C-35 order, starting with C-01 `C-01-token-rust/spec.md`.
2. Before each spec, only questions that block scope, errors, edge cases, or non-goals are asked. Questions are asked one at a time, with impact, options or a default, and a recorded decision.
3. A spec is `accepted` only with explicit user approval, no blocking `[NECESITA ACLARACIÓN]`, at least one acceptance criterion and test mapping per requirement, an updated spec index, and valid links.
4. Rules already decided in `AGENTS.md`, constitutions, and accepted specs are not asked again.

## References

- [Spec conventions](./README.md)
- [Glossary](../glossary.md)
- [Clarification log](../clarification-log.md)
- [Architecture decisions](../architecture/decisions.md)
- [Root `AGENTS.md`](../../AGENTS.md)
