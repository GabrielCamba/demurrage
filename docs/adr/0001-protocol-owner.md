# ADR-0001: Bounded protocol owner for genesis gas

- **Status:** accepted
- **Date:** 2026-12-08
- **Decision owner:** Product owner (user)
- **Supersedes:** none
- **Affected areas:** `contracts/factory`, `contracts/funding`, `infra`, `services/indexer`, `services/api`, `apps/dashboard`, `e2e`
- **Requirement IDs:** FACTORY-048–FACTORY-092 (accepted in [`C-12-factory-genesis-gas/spec.md`](../specs/C-12-factory-genesis-gas/spec.md))

## Context

Demurrage bootstraps a new community's funding pool with native gas from a protocol-level genesis gas treasury. Q-018–Q-025 established one permissionless pool, a factory allocation of `min(owner-set amount, balance)`, a single owner who sets the amount, an immutable range, two-step transfer, and renunciation. Q-034 fixed the concrete minimum, initial, and maximum as deployment inputs. C-11 is accepted and owns the ceremony, atomic creation, and the factory's creation-time request; C-07 treats the allocation as an ordinary native deposit. C-12 depends on this ADR.

Without a bounded parameter role, the per-community amount would be a protocol constant or a factory constant; changing it would require redeploying the factory. A privileged role introduces centralization and key-management risk. The constitution requires immutable deployment and no admin over communities; the factory has no post-creation admin. The role must therefore be narrow, observable, and unable to touch pool funds or deployed communities.

The role is required before implementation, so ADR-0001 records the choice; C-12 states the normative behavior. This ADR and C-12 were accepted jointly on 2026-12-08: the ADR records the decision, and C-12 states the behavior. The ADR does not define deployment values or manifest fields; those belong to C-33.

## Decision

Adopt a single bounded protocol owner for the genesis gas amount.

- **One owner.** The genesis gas treasury has one owner address. The protocol does not impose a multisig or timelock.
- **Bounded amount.** The owner may set the genesis gas amount only within an immutable inclusive range `[minimum, maximum]` fixed at deployment. The owner cannot withdraw, redirect allocations, change deployed communities, change the range, pause, upgrade, or make the treasury perform an arbitrary call.
- **No custody.** Pool funds are not owner funds. The only native outflow is the factory's creation-time allocation.
- **Two-step transfer.** The current owner nominates a pending owner; the pending owner accepts. The current owner may replace the pending owner.
- **Renunciation.** The owner may renounce; renunciation clears the pending owner, sets the owner to zero, and fixes the amount at its current value.
- **Factory wiring.** The factory deploys the treasury once during factory deployment, and the treasury fixes the factory as the only allocation requester immutably. There is no post-deployment wiring step.
- **Prospective control.** The amount in force at an allocation applies; a change is not retroactive and does not affect existing communities.
- **Observability.** Amount, ownership, deposit, and allocation changes emit events; reads are permissionless.
- **Discovery.** The treasury address is published in the C-33 deployment manifest; the C-11 factory surface is unchanged.

The normative details, errors, events, reads, and tests are in C-12, not restated here.

## Alternatives considered

1. **No owner; immutable amount fixed at deployment.** Rejected because the per-community amount could not adapt to gas-price or funding changes without redeploying the factory and migrating the pool.
2. **Multisig or timelock owner.** Rejected as a mandatory protocol wrapper because it adds a second mechanism and delays a bounded parameter change; the owner address is allowed to be a contract, so deployers may choose a multisig or timelock externally.
3. **Governance-controlled amount.** Rejected because there is no protocol-level governance, a per-community vote would not represent the protocol-level pool, and it would add cross-community complexity outside v1.
4. **Owner with withdrawal or redirection power.** Rejected because it would turn a bounded parameter role into custody and could redirect funds away from new communities.
5. **Factory as owner.** Rejected because C-11 FACTORY-044 gives the factory no post-creation write path; the factory could not change the amount, and a factory-controlled treasury would couple the role to factory redeployment.
6. **Treasury deployed before the factory with a predicted factory address.** Rejected because it depends on address prediction and deployment ordering; deployment by the factory removes the circular dependency.
7. **Owner-set range.** Rejected because a mutable range would let the owner widen their own authority; the range is a deployment input and immutable.
8. **Per-community genesis treasury.** Rejected because the pool is a protocol-level public good and Q-019 fixes one shared pool.
9. **Upgradeable treasury.** Rejected by the immutable-deployment constitution; a new version is a separate deployment with a migration spec and ADR.

## Consequences

- Demurrage has one protocol-level privileged parameter role. This is a deliberate, bounded exception to the otherwise admin-free community modules.
- The owner key is security-critical for the amount but cannot move funds. Compromise can change the per-community amount within the range, not withdraw or redirect.
- The immutable range must be chosen carefully at deployment. If it is too narrow, the amount cannot track gas costs; if it is too wide, the owner has more discretion.
- Renunciation is irreversible. After renunciation, the amount cannot change; a new amount requires a new deployment.
- No timelock means an amount change is immediate. Events and reads make it observable, but clients must not assume a delayed execution.
- The factory remains immutable and its post-creation surface is unchanged. The treasury address is a deployment artifact, so consumers must use the C-33 manifest rather than a factory read.
- Indexers and dashboards must ingest treasury events and read the on-chain balance to show deposits, allocations, ownership, and amount history.
- The treasury must be audited for native-transfer handling, reentrancy around the funding deposit, ownership transitions, and renunciation.
- No community config, token supply, membership, governance, community treasury, or registry state changes because of this role.

## Follow-up work

- Accepted jointly with C-12 on 2026-12-08.
- C-33 must publish the treasury and factory addresses and the `owner`, `minimum`, `initial`, and `maximum` deployment inputs in the manifest.
- C-17, C-18, C-19, and C-30 must consume the treasury events and reads for ingestion, read models, API, and dashboard.
- C-32 must include the treasury and its deployment inputs in the local stack.
- Tests must cover the requirements in C-12, including allocation failure rollback, zero allocation, two-step transfer, renunciation, range boundaries, event reconstruction, and reentrancy denial.
- Key management for the owner is an operational responsibility outside this repository; no key, mnemonic, or secret is committed.
- A future change to the owner powers, the range immutability, or the allocation economics requires a new ADR and a spec change with explicit approval.

## References

- [Docs constitution](../constitution.md)
- [Factory constitution](../../contracts/factory/constitution.md), principles 6, 9, and 11
- [Funding constitution](../../contracts/funding/constitution.md), principles 6 and 7
- [Capability map](../specs/capability-map.md), C-12 and section 5
- [C-11 factory community creation](../specs/C-11-factory-community-creation/spec.md), FACTORY-023, FACTORY-035, FACTORY-044, and FACTORY-047
- [C-07 funding and sponsorship](../specs/C-07-funding-sponsorship/spec.md), FUNDING-005–FUNDING-009 and FUNDING-033
- [C-12 factory genesis gas](../specs/C-12-factory-genesis-gas/spec.md)
- [Glossary](../glossary.md), genesis gas treasury, genesis gas amount, protocol owner
- [Clarification log](../clarification-log.md), Q-018–Q-025, Q-034, Q-124–Q-127
- [Architecture decisions](../architecture/decisions.md), section 13.2
- [Deployment and runtime](../architecture/deployment.md), sections 10.2 and 10.4
