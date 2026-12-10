# Normative specs

- **Status:** binding convention
- **Last updated:** 2026-12-10

`docs/specs/` is the canonical home for normative behavior. A spec defines inputs, state changes, errors, events, invariants, and acceptance criteria. It does not prescribe implementation except where a constitution requires a specific stack or boundary.

A constitution wins over a spec. Architecture pages and workspace `AGENTS.md` files describe or constrain implementation; they do not replace a spec.

## Authoring skill

OpenCode includes a project-local helper at [`../.agents/skills/demurrage-spec/SKILL.md`](../.agents/skills/demurrage-spec/SKILL.md). It guides drafting and validation. It does not replace this convention.

## Working records

The [clarification log](../clarification-log.md) records the question-and-answer trail that feeds the specs. The [capability map](./capability-map.md) records the approved coverage, ownership, dependencies, scope, and writing order for the spec set. Both are working records, not normative; a decision becomes binding only through an accepted spec, an accepted ADR, or a constitution.

## Rules

1. **Spec before code.** A feature is not started until its normative spec is accepted.
2. **One rule, one place.** A requirement lives in exactly one spec section; other documents link to it.
3. **Atomic requirements.** One requirement ID states one testable rule.
4. **Allow/deny language.** Normative statements use `must`, `must not`, `allowed`, and `denied`. Vague modal verbs are denied in requirement statements.
5. **Behavior, not implementation.** Code snippets are illustrative. A test verifies behavior, not a preferred internal structure.
6. **Every requirement has a test.** Each requirement names at least one acceptance criterion and the test that verifies it.
7. **Examples are deterministic.** Every worked example has explicit inputs and an expected result.
8. **Open decisions stay open.** An unresolved item is recorded as open; it does not become a requirement until it is specified and approved.
9. **Stable IDs.** Requirement IDs are never reused. A behavioral change creates a new ID and marks the old one superseded.
10. **Exact terms.** Use the definitions in [`docs/glossary.md`](../glossary.md); add a term there before using it as normative vocabulary.

## Requirement IDs

Format: `AREA-NNN`.

- `AREA` is an uppercase area code from the registry below, using letters and digits only.
- `NNN` is a zero-padded three-digit sequence within that area, starting at `001`.
- IDs are stable across edits and releases.
- Gaps are allowed when an ID is retired.
- Duplicate IDs, reused IDs, and IDs with unknown areas are denied by review and CI.

### Area registry

| Area | Owner | Scope |
|---|---|---|
| `SHARED` | `contracts/shared/` | Interfaces, types, errors, events, EIP-712 helpers, `RustMath` |
| `TOKEN` | `contracts/token/` | ERC-20 behavior, supply, demurrage, rust settlement |
| `MEMBERSHIP` | `contracts/membership/` | Members, aliases, approved member values, status |
| `TREASURY` | `contracts/treasury/` | Community-token custody, proposal-bound spend, accounting |
| `GOVERNANCE` | `contracts/governance/` | Proposals, snapshots, votes, thresholds, execution |
| `FACTORY` | `contracts/factory/` | Ceremony verification, deployment, wiring, registry |
| `FUNDING` | `contracts/funding/` | Gas budgets, relayer allowlist, sponsorship accounting |
| `SDKCORE` | `packages/sdk-core/` | Generated bindings, addresses, domain types, typed errors |
| `SDKTOK` | `packages/sdk-tokenomics/` | Demurrage and supply math mirror |
| `SDKQR` | `packages/sdk-qr/` | QR payload codecs |
| `SDKPROP` | `packages/sdk-proposals/` | Proposal builders and validators |
| `INDEXER` | `services/indexer/` | Event ingestion, persistence, reorg handling |
| `API` | `services/api/` | Read-only HTTP or GraphQL surface |
| `RELAYER` | `services/relayer/` | Signed-intent validation and sponsored submission |
| `WALLETCORE` | `wallet/core/` | Key custody, derivation, chain client, signing |
| `WALLETQR` | `wallet/qr/` | QR encoding, decoding, scanning validation |
| `WALLETFLOW` | `wallet/flows/` | Wallet state machines and recovery |
| `ANDROID` | `wallet/android-app/` | Android UI, permissions, accessibility, release |
| `DASHBOARD` | `apps/dashboard/` | Public pages, proposal preview, accessibility |
| `INFRA` | `infra/` | Local stack, deployment, artifacts, CI support |
| `E2E` | `e2e/` | Cross-stack scenarios and fixtures |

New areas require an update to this registry before their first requirement ID is used.

## Spec files

- One topic per spec folder.
- Each spec lives in its own folder named `C-XX-<topic>` (for example `C-01-token-rust/` or `C-14-sdk-tokenomics-previews/`), where `XX` is the capability number and `<topic>` is lowercase kebab case. An extension that has no capability number uses the `C-XXx-<topic>` form, for example `C-11x-factory-relay-intent-consumer/`.
- The spec content is always named `spec.md`. A folder may later add its `plan.md` and `tasks.md` next to it.
- The file title and metadata must identify the status, owning area, requirement range, and last update date.
- Specs are written in Markdown only; diagrams are Mermaid.
- A spec may cite an ADR for rationale, but it must state the behavior itself.

## Required structure

```markdown
# <Title>

**Status:** draft
**Area:** <AREA>
**Requirement IDs:** <AREA>-001 ...
**Last updated:** YYYY-MM-DD

## Context

## Scope and non-goals

## Actors and permissions

## State and data

## Requirements

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| <AREA>-001 |  |  |  |

## Errors and events

## Invariants

## Deterministic examples

## Open decisions

## Test map

## References
```

## Status and change control

| Status | Meaning |
|---|---|
| Draft | Being written; not normative |
| Proposed | Ready for review; not normative |
| Accepted | Normative; implementation may start |
| Superseded | Replaced by a linked spec; retained for history |

- Only accepted specs are binding.
- Changing a requirement's meaning requires a new requirement ID. The old row remains and names its replacement.
- Deleting a requirement ID is denied; mark it superseded or retired.
- A spec change that alters a locked decision also requires an ADR and explicit user approval.

## Test mapping

- Test names or metadata include the requirement ID they verify.
- One requirement may have several tests; at least one test must map to it.
- Contract tests, SDK golden vectors, service integration tests, wallet tests, dashboard tests, and E2E scenarios all cite requirement IDs.
- Every test maps to at least one requirement ID, including infrastructure and tooling tests. A test with no requirement link is denied.
- CI checks broken links, duplicate IDs, unknown areas, and requirements with no mapped test.

## Spec index

| Spec | Status | Requirement range | Owner |
|---|---|---|---|
| [`C-01-token-rust/spec.md`](./C-01-token-rust/spec.md) | accepted | TOKEN-001–TOKEN-034 | `contracts/token/` |
| [`C-02-token-erc20/spec.md`](./C-02-token-erc20/spec.md) | accepted | TOKEN-035–TOKEN-065, TOKEN-091–TOKEN-102 | `contracts/token/` |
| [`C-03-token-supply/spec.md`](./C-03-token-supply/spec.md) | accepted | TOKEN-066–TOKEN-090 | `contracts/token/` |
| [`C-04-membership-registry/spec.md`](./C-04-membership-registry/spec.md) | accepted | MEMBERSHIP-001–MEMBERSHIP-036, MEMBERSHIP-056 | `contracts/membership/` |
| [`C-05-membership-supply-changes/spec.md`](./C-05-membership-supply-changes/spec.md) | accepted | MEMBERSHIP-037–MEMBERSHIP-055 | `contracts/membership/` |
| [`C-06-treasury-custody-and-spending/spec.md`](./C-06-treasury-custody-and-spending/spec.md) | accepted | TREASURY-001–TREASURY-032 | `contracts/treasury/` |
| [`C-07-funding-sponsorship/spec.md`](./C-07-funding-sponsorship/spec.md) | accepted | FUNDING-001–FUNDING-035 | `contracts/funding/` |
| [`C-08-governance-proposals/spec.md`](./C-08-governance-proposals/spec.md) | accepted | GOVERNANCE-001–GOVERNANCE-041, GOVERNANCE-089–GOVERNANCE-100 | `contracts/governance/` |
| [`C-09-governance-actions/spec.md`](./C-09-governance-actions/spec.md) | accepted | GOVERNANCE-042–GOVERNANCE-088 | `contracts/governance/` |
| [`C-10-shared-signed-payloads/spec.md`](./C-10-shared-signed-payloads/spec.md) | accepted | SHARED-001–SHARED-050 | `contracts/shared/` |
| [`C-11-factory-community-creation/spec.md`](./C-11-factory-community-creation/spec.md) | accepted | FACTORY-001–FACTORY-047, FACTORY-113 | `contracts/factory/` |
| [`C-12-factory-genesis-gas/spec.md`](./C-12-factory-genesis-gas/spec.md) | accepted | FACTORY-048–FACTORY-092 | `contracts/factory/` |
| [`C-11x-factory-relay-intent-consumer/spec.md`](./C-11x-factory-relay-intent-consumer/spec.md) | accepted | FACTORY-093–FACTORY-112 | `contracts/factory/` |
| [`C-13-sdk-core-bindings/spec.md`](./C-13-sdk-core-bindings/spec.md) | accepted | SDKCORE-001–SDKCORE-097 | `packages/sdk-core/` |
| [`C-14-sdk-tokenomics-previews/spec.md`](./C-14-sdk-tokenomics-previews/spec.md) | accepted | SDKTOK-001–SDKTOK-075 | `packages/sdk-tokenomics/` |
| [`C-15-sdk-proposals-builders/spec.md`](./C-15-sdk-proposals-builders/spec.md) | accepted | SDKPROP-001–SDKPROP-076 | `packages/sdk-proposals/` |
| [`C-16-sdk-qr-payloads/spec.md`](./C-16-sdk-qr-payloads/spec.md) | accepted | SDKQR-001–SDKQR-086 | `packages/sdk-qr/` |
| [`C-17-indexer-ingestion/spec.md`](./C-17-indexer-ingestion/spec.md) | accepted | INDEXER-001–INDEXER-069 | `services/indexer/` |
| [`C-18-indexer-read-model/spec.md`](./C-18-indexer-read-model/spec.md) | accepted | INDEXER-070–INDEXER-160 | `services/indexer/` |
| [`C-19-api-public-reads/spec.md`](./C-19-api-public-reads/spec.md) | accepted | API-001–API-072 | `services/api/` |
| [`C-20-relayer-sponsored-submission/spec.md`](./C-20-relayer-sponsored-submission/spec.md) | accepted | RELAYER-001–RELAYER-076 | `services/relayer/` |
| [`C-21-wallet-core-keys-and-signing/spec.md`](./C-21-wallet-core-keys-and-signing/spec.md) | accepted | WALLETCORE-001–WALLETCORE-080, WALLETCORE-081 | `wallet/core/` |
| [`C-22-wallet-qr-validation/spec.md`](./C-22-wallet-qr-validation/spec.md) | accepted | WALLETQR-001–WALLETQR-076 | `wallet/qr/` |
| [`C-23-wallet-onboarding/spec.md`](./C-23-wallet-onboarding/spec.md) | accepted | WALLETFLOW-001–WALLETFLOW-068 | `wallet/flows/` |
| [`C-24-wallet-ceremony/spec.md`](./C-24-wallet-ceremony/spec.md) | accepted | WALLETFLOW-069–WALLETFLOW-190 | `wallet/flows/` |
| [`C-25-wallet-payments/spec.md`](./C-25-wallet-payments/spec.md) | accepted | WALLETFLOW-191–WALLETFLOW-305 | `wallet/flows/` |
| [`C-26-wallet-governance/spec.md`](./C-26-wallet-governance/spec.md) | accepted | WALLETFLOW-306–WALLETFLOW-375 | `wallet/flows/` |
| [`C-27-wallet-membership/spec.md`](./C-27-wallet-membership/spec.md) | accepted | WALLETFLOW-376–WALLETFLOW-439 | `wallet/flows/` |
| [`C-28-wallet-sponsorship/spec.md`](./C-28-wallet-sponsorship/spec.md) | accepted | WALLETFLOW-440–WALLETFLOW-519 | `wallet/flows/` |
| [`C-29-android-app-experience/spec.md`](./C-29-android-app-experience/spec.md) | accepted | ANDROID-001–ANDROID-093 | `wallet/android-app/` |
| [`C-30-dashboard-community-views/spec.md`](./C-30-dashboard-community-views/spec.md) | accepted | DASHBOARD-001–DASHBOARD-093 | `apps/dashboard/` |
| [`C-31-dashboard-proposal-flow/spec.md`](./C-31-dashboard-proposal-flow/spec.md) | accepted | DASHBOARD-094–DASHBOARD-172 | `apps/dashboard/` |
| [`C-32-infra-local-stack/spec.md`](./C-32-infra-local-stack/spec.md) | accepted | INFRA-001–INFRA-032 | `infra/` |
| [`C-33-infra-deployment-artifacts/spec.md`](./C-33-infra-deployment-artifacts/spec.md) | accepted | INFRA-033–INFRA-072 | `infra/` |
| [`C-34-infra-ci-gates/spec.md`](./C-34-infra-ci-gates/spec.md) | accepted | INFRA-073–INFRA-112 | `infra/` |
| [`C-35-e2e-scenarios/spec.md`](./C-35-e2e-scenarios/spec.md) | accepted | E2E-001–E2E-049 | `e2e/` |

Add one row per accepted or proposed spec. Drafts may be listed once they have a stable spec folder.

## References

- [Docs constitution](../constitution.md)
- [Glossary](../glossary.md)
- [Architecture](../architecture/README.md)
- [ADR convention](../adr/README.md)
- [Root `AGENTS.md`](../../AGENTS.md)
