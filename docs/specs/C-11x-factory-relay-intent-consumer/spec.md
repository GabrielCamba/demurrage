# Intent consumer for sponsored submission

**Status:** accepted
**Area:** `FACTORY`
**Requirement IDs:** FACTORY-093–FACTORY-112
**Last updated:** 2026-12-08

## Context

C-20 selects an EIP-712 meta-transaction for sponsored submission. The member signs a `RelayIntent`; the relayer validates it and submits it; a deployed consumer validates the signed intent and applies the allowed effect. C-10 owns the EIP-712 domain, envelope, payload type declaration rules, canonical encoding, signature, nonce, deadline, and replay. C-20 owns the intent fields, the relayer service, preflight, idempotency, submission, and charge. This spec defines the consumer contract that C-20 cites.

The consumer is the per-community trusted forwarder for the community token and governance. It is deployed by the factory during the atomic C-11 creation, wired into the token and governance, and recorded in a separate factory mapping. The token and governance resolve the member as the actor when the consumer calls them and appends the member address to the calldata; the direct-call behavior remains unchanged. The token amendment is in TOKEN-091–TOKEN-102, the governance amendment is in GOVERNANCE-089–GOVERNANCE-100, and ADR-0003 records the decision.

C-11 owns the ceremony and the atomic creation. This spec extends the creation with the consumer deployment and wiring but does not change the C-11 registry entry, the `CommunityCreated` event, or the C-11 event order. The factory exposes a separate `intentConsumerOf(community)` read and records the consumer in a separate mapping; no new FACTORY event is emitted. C-13 generates the factory and consumer bindings from the ABI; the accepted `CommunityDeployment` view is not changed. C-33 records the factory and consumer implementation addresses.

The consumer holds no funds or tokens, has no owner, admin, upgrade, pause, or withdrawal path, and does not decide votes, rust, membership, treasury spending, or funding. It validates, consumes the nonce, appends the member, and calls one allowed target.

## Scope and non-goals

**In scope**

- One immutable per-community consumer, deployed and wired by the factory during atomic creation.
- The factory `intentConsumerOf(community)` read and consumer mapping; no new FACTORY event.
- The consumer's C-10 envelope and `RelayIntent` validation, including the member signer, community, target, selector, native value, calldata hash, nonce, and deadline.
- The closed allowed target and selector set.
- Member attribution through the appended address and the token/governance trusted-forwarder surface.
- The nonce registry, nonce-used read, atomicity, events, errors, invariants, examples, and tests.
- The boundary with C-02, C-08, C-10, C-11, C-13, C-20, C-21, C-28, C-33, and C-35.

**Non-goals**

- C-10 domain, envelope, payload type declaration rules, canonical encoding, signature, nonce, deadline, and replay. They are applied, not restated.
- C-20 intent fields, relayer preflight, idempotency, submission, charge, error taxonomy, and fallback. C-20 cites this spec.
- The token and governance trusted-forwarder rules; see TOKEN-091–TOKEN-102 and GOVERNANCE-089–GOVERNANCE-100.
- C-11 ceremony, config, registry entry, `CommunityCreated`, and the exact wiring matrix. This spec adds a creation-time deployment and a separate read/event.
- C-13 domain types, `Result`, typed errors, generated bindings, deployment registry, and versioning. C-13 generates the binding for the new factory function.
- C-33 manifest schema and concrete addresses. C-33 records the factory and consumer implementation addresses.
- C-21 key custody and signing; C-28 wallet UX and fallback.
- Indexer, API, dashboard, wallet, local stack, CI, E2E, storage layout, function names, libraries, and code.

## Actors and permissions

| Actor | Allowed | Denied |
|---|---|---|
| Member | Sign one `RelayIntent`; be the resolved actor of an allowed forwarded call | Sign for another member; bypass C-10; call the consumer directly as the member |
| Relayer | Submit the consumer call; pay gas; present the charge after confirmation | Alter the intent; choose another target or selector; bypass the consumer or C-10 |
| Intent consumer | Validate the C-10 envelope and the C-20 intent binding; consume the nonce; append the member; call one allowed target; emit `RelayIntentExecuted` | Hold funds or tokens; delegatecall; self-call; upgrade; call an arbitrary target or selector; change membership, votes, supply, treasury, funding, or configuration |
| Factory | Deploy the consumer during atomic creation; wire it as the trusted forwarder; expose `intentConsumerOf`; record the mapping | Deploy or replace the consumer after creation; change the wiring; control the consumer; change the community registry; emit a new FACTORY event |
| Token | Trust the consumer as its immutable forwarder; resolve the member for `transfer` and `approve`; expose the forwarder read | Trust another caller; forward `transferFrom`, mint, burn, settlement, or rate change; gain a new operator |
| Governance | Trust the consumer as its immutable forwarder; resolve the member for creation, vote, and execution; expose the forwarder read | Trust another caller; forward a configuration, treasury, membership, or funding change; change the action set |
| Membership | Supply active status to governance and C-20 | Be mutated by the consumer or relayer |
| Funding | Charge the relayer after submission under C-07 | Validate the intent; authenticate the relayer; choose the consumer |
| Any address | Read the consumer address, the factory mapping, the nonce-used state, and the allowed target/selector set; call the consumer with a valid signed intent | Impersonate the member; consume a nonce; change consumer state outside a valid intent |
| Indexer and API | Read the factory consumer mapping and `RelayIntentExecuted`; expose public data | Become authoritative; write consumer state |

## State and data

| Item | Meaning |
|---|---|
| Intent consumer | The per-community deployed contract that validates a `RelayIntent`, owns its nonce registry, appends the member, and calls the allowed target. It is the immutable trusted forwarder for the community token and governance. |
| Community | The community address, equal to the token address under C-11. |
| Token | The community token address trusted by the consumer. |
| Governance | The community governance address trusted by the consumer. |
| Allowed target and selector set | The immutable closed set: token `transfer`, token `approve`, governance creation, governance vote, and governance execution. |
| Relay intent | The C-20 inner payload. The type string, field order, and field ownership are C-20 RELAYER-007 through RELAYER-019. |
| Nonce registry | The C-10 nonce scope and replay keys recorded by the consumer. A nonce is single-use and permanently denied in its scope. |
| Forwarded calldata | The exact target calldata from the intent, followed by the 20-byte member address. The consumer must not alter the leading calldata. |
| `RelayIntentExecuted` | The consumer event that records the member, target, selector, nonce, and payload hash after a successful forwarded call. |
| Intent consumer read | The factory `intentConsumerOf(community)` read; permissionless and total, with a not-found result for an unknown community. |

The glossary defines trusted forwarder, intent consumer, relay intent, nonce, replay key, and the C-20 terms. This spec uses those terms and does not redefine them.

## Requirements

### Deployment, wiring, and discovery

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| FACTORY-093 | The consumer deployed by C-11 FACTORY-113 must be exactly one per community, immutable, and without a post-creation deployment, replacement, owner, admin, upgrade, pause, or withdrawal path. A failure to deploy or wire the consumer must revert the whole creation. | A successful creation deploys one consumer for the community; a second creation for the same community is denied under C-11; no post-creation deployment or replacement path exists; a failed consumer deployment or wiring reverts the whole creation; no partial consumer remains. | Planned integration and invariant test `test_consumer_one_per_community` (FACTORY-093). |
| FACTORY-094 | The factory must expose a permissionless `intentConsumerOf(community)` read. For a known community it must return the consumer address; for an unknown community it must return a not-found result without reverting. The read must not change state and must emit no event. | A known community returns its consumer; an unknown community returns not-found without revert; any caller can read; no state or event changes. | Planned unit and boundary test `test_consumer_factory_read` (FACTORY-094). |
| FACTORY-095 | The consumer deployment and factory mapping must not add a new FACTORY event. C-11 FACTORY-113 preserves `CommunityCreated` as the only FACTORY event and the C-11 event order. Discovery is the `intentConsumerOf` read. A denied or reverted creation must emit no `CommunityCreated`. | No `IntentConsumerCreated` or other FACTORY event exists; `CommunityCreated` remains the only FACTORY event; the read returns the consumer; a denied or reverted creation emits nothing. | Planned negative and invariant test `test_consumer_no_new_factory_event` (FACTORY-095). |
| FACTORY-096 | The wiring performed by C-11 FACTORY-113 must set the consumer as the immutable trusted forwarder of the community token and governance. The wired address must equal the consumer address and must not be zero. A missing, zero, or different wiring must deny creation. No post-creation wiring change is allowed. | The token and governance report the consumer as their trusted forwarder; a zero or mismatched wiring denies creation; no post-creation change path exists. | Planned integration and access-control test `test_consumer_wiring` (FACTORY-096). |

### Intent validation and nonce

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| FACTORY-097 | The consumer must validate the C-10 envelope and domain before applying an effect: payload type, structural decode, type hash, domain, deadline, payload hash, signature format, signature values, zero signer, duplicate signer, signer set, and nonce. It must surface the first C-10 error unchanged and must not replace it with a consumer error. | Each C-10 failure produces its C-10 error; overlapping failures follow the C-10 order; no consumer error replaces a C-10 error; no nonce is consumed on denial. | Planned unit and negative test `test_consumer_c10_validation` (FACTORY-097). |
| FACTORY-098 | The consumer must validate the C-20 intent binding: the recovered signer equals `member`; `community` equals the community address; `target` and `selector` are allowed; `value` is zero; and `calldataHash` equals the hash of the exact target calldata. The consumer must not interpret or revalidate the C-08 or C-09 action beyond the allowed target and selector. | A fully bound intent passes; a wrong member, community, target, selector, non-zero value, or calldata hash is denied with the consumer error; a governance action payload is not reinterpreted; no effect occurs on denial. | Planned unit and negative test `test_consumer_intent_binding` (FACTORY-098). |
| FACTORY-099 | The consumer's allowed target and selector set must contain exactly five entries: token `transfer`, token `approve`, governance creation, governance vote, and governance execution. No other target, selector, fallback, batch, multi-call, `transferFrom`, mint, burn, settlement, rate change, treasury spend, membership mutation, funding administration, or configuration change is allowed. | Each of the five entries passes when the rest of the intent is valid; every other target or selector is denied before the target call; no denied call reaches the target. | Planned unit and access-control test `test_consumer_allowed_targets` (FACTORY-099). |
| FACTORY-100 | The consumer must append the 20-byte `member` address to the exact target calldata and call the allowed target. It must not alter, reorder, or re-encode the leading calldata. The target must resolve the member as the actor through its trusted-forwarder rule. The consumer must not use `delegatecall`, a self-call, or an arbitrary call. | The target receives the exact leading calldata plus the member; the target's resolved actor is the member; the consumer does not alter the leading calldata; a malicious or malformed append is denied. | Planned integration and security test `test_consumer_member_attribution` (FACTORY-100). |
| FACTORY-101 | The consumer must not expose an arbitrary-call, delegatecall, self-call, upgrade, or admin path. It must not call a target outside the allowed set, call itself, or change its own code or wiring. | A review of the consumer surface finds no arbitrary-call, delegatecall, self-call, upgrade, or admin path; every call is one of the five allowed entries; no other call is reachable. | Planned unit and surface test `test_consumer_no_arbitrary_call` (FACTORY-101). |
| FACTORY-102 | The consumer must own the C-10 nonce registry. A nonce must be single-use in its C-10 scope, permanently denied after a successful consumption, and not required to be sequential. The consumer must expose a permissionless nonce-used read for the scope. | A first valid intent consumes its nonce; a reused nonce is denied with `NonceAlreadyUsed`; a different nonce in the same scope succeeds; the read reports used and unused correctly; no denial consumes a nonce. | Planned unit and invariant test `test_consumer_nonce` (FACTORY-102). |

### Effect, atomicity, and observability

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| FACTORY-103 | The consumer must apply the effect atomically with nonce consumption. If the target call reverts, the whole consumer call must revert: no nonce consumption, no target state change, and no `RelayIntentExecuted` event. A successful call must commit the nonce and the target effect together. | A successful call consumes the nonce and applies the target effect; a target revert leaves the nonce unused and the target state unchanged; a later valid consumer call with the same nonce is allowed at the consumer level; C-20 owns the service retry policy; no partial state remains. | Planned unit, reentrancy, and invariant test `test_consumer_atomicity` (FACTORY-103). |
| FACTORY-104 | A successful forwarded call must emit exactly one `RelayIntentExecuted` event after the target effect, carrying the community, member, target, selector, nonce, and payload hash. A denied or reverted call must emit no event. | One event per successful call with the expected fields; the event follows the target events; a denial or revert emits none; the event is sufficient to reconstruct nonce use and the forwarded call. | Planned event and golden-vector test `test_consumer_event` (FACTORY-104). |
| FACTORY-105 | The consumer must define only the errors for its own surface: `UnsupportedTarget`, `UnsupportedSelector`, `InvalidForwardedCalldata`, and `ForwardedValueNotZero`. C-10 errors are surfaced unchanged. The consumer must not define a C-20 service error, a C-02 error, a C-08 error, a C-09 error, or a C-11 error. | Each consumer error is produced by its condition; C-10 errors and target errors are surfaced unchanged; no C-20, C-02, C-08, C-09, or C-11 error is redefined; a denial changes no state and emits no event. | Planned unit and negative test `test_consumer_errors` (FACTORY-105). |
| FACTORY-106 | The consumer must expose permissionless reads for its community, token, governance, allowed target and selector set, and nonce-used state. A read must not change state, emit an event, or require membership. | Any caller reads every listed value; the values match the wiring and state; an unused nonce reads as unused; no state or event changes. | Planned unit and access-control test `test_consumer_reads` (FACTORY-106). |

### Boundaries and invariants

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| FACTORY-107 | The consumer must have no owner, admin, upgrade, pause, emergency, or withdrawal path. It must be immutable for the community's lifetime. | A review of the consumer surface finds no owner, admin, upgrade, pause, emergency, or withdrawal path; no post-creation call changes the code, wiring, or allowed set. | Planned unit and surface test `test_consumer_no_admin` (FACTORY-107). |
| FACTORY-108 | The consumer must hold no native coin, community token, rust, or other asset. It must forward `value = 0` and must expose no deposit, withdrawal, or recovery path. A native transfer forced onto the address is not custody and is not usable. | The consumer has no balance-changing path; every forwarded call uses `value = 0`; no withdrawal or recovery exists; a forced native balance is not spendable by the consumer. | Planned unit and security test `test_consumer_no_custody` (FACTORY-108). |
| FACTORY-109 | The consumer must not mint, burn, vote, spend treasury funds, mutate membership, change funding, change governance configuration, or change the rust rate. It must only validate and forward the allowed target call. | No consumer operation changes supply, rust, membership, votes, treasury, funding, or configuration; the only state changes are the nonce, the target effect, and the consumer event. | Planned unit and access-control test `test_consumer_no_protocol_logic` (FACTORY-109). |
| FACTORY-110 | The consumer deployment, wiring, and factory mapping must be part of the C-11 FACTORY-113 atomic creation. A failure at any step must revert the whole creation: no consumer, no mapping, no token or governance wiring, no registry entry, and no consumed C-11 nonce. | A valid creation commits the consumer and all C-11 effects; a consumer failure reverts the whole creation; no partial consumer, mapping, wiring, or registry entry remains. | Planned integration and invariant test `test_consumer_atomic_creation` (FACTORY-110). |
| FACTORY-111 | C-33 must record the factory and consumer implementation addresses in the deployment manifest and version metadata. C-13 defines the factory binding that exposes `intentConsumerOf` and the consumer binding for the consumer's functions, events, and errors in SDKCORE-097. No `CommunityDeployment` field is required, and C-20 must resolve the consumer through the factory read. | The C-33 manifest contains the factory and consumer implementation addresses; the C-13 generated factory and consumer bindings exist under SDKCORE-097; C-20 does not require a `CommunityDeployment` consumer field; a missing address or binding is a deployment or generation failure. | Planned integration and artifact test `test_consumer_discovery` (FACTORY-111). |
| FACTORY-112 | The consumer must satisfy the invariants: one consumer per community; the consumer is the immutable trusted forwarder; a nonce is single-use; only the five allowed target and selector entries are reachable; the member is the resolved actor; the effect is atomic; the consumer has no custody, admin, or protocol logic; the factory read and `RelayIntentExecuted` reconstruct the consumer mapping and the forwarded calls. | An invariant test covers every listed property; a fixture that violates one fails; the factory read plus `RelayIntentExecuted` reconstructs the consumer mapping and the forwarded calls. | Planned invariant and reconstruction test `test_consumer_invariants` (FACTORY-112). |

## Errors and events

### Errors

The consumer defines the following errors. They are not C-20 service errors and must not replace a C-10 error or a target error. Each denial is atomic: no nonce consumption, no target effect, and no event.

| Error | Raised when | State after denial |
|---|---|---|
| `UnsupportedTarget` | The `target` is not the community token or governance contract. | No nonce consumption; no target call; no event. |
| `UnsupportedSelector` | The selector is not one of the five allowed entries. | No nonce consumption; no target call; no event. |
| `InvalidForwardedCalldata` | The calldata is not the exact calldata committed by `calldataHash`, or it cannot be decoded for the declared selector. | No nonce consumption; no target call; no event. |
| `ForwardedValueNotZero` | The signed native `value` is not zero. | No nonce consumption; no target call; no event. |

C-10 errors are surfaced unchanged and are defined by C-10: `UnsupportedPayloadType`, `InvalidPayload`, `InvalidPayloadType`, `InvalidDomain`, `InvalidDeadline`, `ExpiredPayload`, `InvalidPayloadHash`, `InvalidSignatureFormat`, `InvalidSignature`, `ZeroSigner`, `DuplicateSigner`, `SignerSetMismatch`, and `NonceAlreadyUsed`. The token and governance trusted-forwarder errors remain owned by C-02 and C-08; the consumer must not redefine them. A target error is surfaced unchanged. The consumer must not define a C-20, C-02, C-08, C-09, or C-11 error.

### Events

| Event | Emitted when | Data |
|---|---|---|
| `RelayIntentExecuted` | The consumer successfully forwards an allowed intent. | Community, member, target, selector, nonce, and payload hash. It is emitted after the target effect. |

The consumer emits no other event. A denial, a revert, a read, and a nonce already used emit no event. The C-11 `CommunityCreated` event remains the only FACTORY event and is not redefined. The C-02/C-08 events are not redefined.

## Invariants

1. **One consumer per community.** Each community has exactly one immutable consumer, deployed during creation. See FACTORY-093 and FACTORY-110.
2. **Trusted forwarder wiring.** The consumer is the immutable trusted forwarder of the community token and governance. See FACTORY-096 and TOKEN-091–TOKEN-102 and GOVERNANCE-089–GOVERNANCE-100.
3. **Nonce single use.** A nonce is consumed at most once in its C-10 scope and is permanently denied after a successful call. See FACTORY-102 and FACTORY-103.
4. **Allowed targets only.** Only the five allowed target and selector entries are reachable; no arbitrary call, batch, multi-call, `transferFrom`, mint, burn, treasury, membership, funding, or configuration call exists. See FACTORY-099 and FACTORY-101.
5. **Member attribution.** The target resolves the member as the actor, never the relayer or the consumer. See FACTORY-100 and the C-02/C-08 amendments.
6. **Atomicity.** Nonce consumption and the target effect commit or revert together. See FACTORY-103.
7. **No custody.** The consumer holds no funds or tokens and forwards `value = 0`. See FACTORY-108.
8. **No admin or protocol logic.** The consumer has no owner, admin, upgrade, pause, or withdrawal path and changes no protocol state outside the allowed target call. See FACTORY-107 and FACTORY-109.
9. **Discovery.** The factory read reconstructs the consumer mapping, and `RelayIntentExecuted` reconstructs the forwarded calls. No new FACTORY event is added. See FACTORY-094, FACTORY-095, FACTORY-104, and FACTORY-111.

## Deterministic examples

Community `C` has token `T`, governance `G`, and consumer `X`. Member `A` is active. `R` is a relayer. `H` is the calldata hash of the allowed target call. The chain is `10`; the consumer is the verifying contract. Native amounts are in wei.

### Example 1: forwarded token transfer

Inputs:

- `A` signs `RelayIntent(A, C, T, transfer, 0, H, 200000)` with nonce `7` and deadline `1,000,000`.
- The consumer validates the intent and appends `A` to the `transfer` calldata; the target token resolves the actor as `A`.
- The token transfer moves `100` base units from `A` to `B`.

Result:

- The token emits `Transfer(A, B, 100)`.
- The consumer emits `RelayIntentExecuted(C, A, T, transfer, 7, H)`.
- The nonce `7` is consumed in the consumer scope.
- `R` pays the gas; `A` is the actor.

### Example 2: forwarded governance vote

Inputs:

- `A` signs `RelayIntent(A, C, G, vote, 0, H_vote, 200000)` with nonce `8` and a valid deadline.
- The consumer appends `A` to the vote calldata; governance resolves the voter as `A`.

Result:

- The vote is recorded for `A`; `VoteCast` reports `A`.
- The consumer emits `RelayIntentExecuted(C, A, G, vote, 8, H_vote)`.
- Nonce `8` is consumed.

### Example 3: denied target

Inputs:

- `A` signs an intent with `target = treasury` and a valid signature, nonce, and deadline.

Result:

- The consumer denies with `UnsupportedTarget`.
- No nonce is consumed; no target call and no event occur.

### Example 4: reused nonce

Inputs:

- The Example 1 intent has succeeded and nonce `7` is used in its scope.
- The identical intent is presented again.

Result:

- The consumer denies with `NonceAlreadyUsed`.
- No second target call and no event occur; the first effect stands.

### Example 5: spoofed appended sender

Inputs:

- An address `O` that is not the trusted forwarder calls the token with calldata ending in `A`.

Result:

- The token does not honor the appended `A`; it uses `O` as the caller.
- `O` cannot move `A`'s tokens; the call follows the ordinary C-02 rules for `O`.
- No consumer event is emitted.

### Example 6: target revert

Inputs:

- A valid intent targets the token `transfer`; the token reverts with `InsufficientBalance`.
- The consumer has not consumed the nonce.

Result:

- The whole consumer call reverts with the token error; no nonce is consumed and no `RelayIntentExecuted` is emitted.
- A later consumer call with the same nonce and sufficient balance is allowed; C-20 owns the service retry policy.

## Open decisions

No consumer behavior is open. The trusted-forwarder actor resolution, deployment, discovery, allowed targets, nonce, atomicity, and events are fixed by FACTORY-093 through FACTORY-112.

The token and governance amendments are normative in the accepted C-02 and C-08 specs as TOKEN-091–TOKEN-102 and GOVERNANCE-089–GOVERNANCE-100. ADR-0003, this spec, and C-20 are accepted on 2026-12-08. C-33 must record the factory and consumer implementation addresses; C-13 defines the factory and consumer bindings under SDKCORE-097. The accepted C-13 `CommunityDeployment` view is not changed.

## Test map

All tests are planned; none exists yet. The test column in the requirements table is the authoritative mapping from each requirement to at least one test.

| Planned test | Requirement IDs | Type | Status |
|---|---|---|---|
| `test_consumer_one_per_community` | FACTORY-093 | Integration, invariant | Planned |
| `test_consumer_factory_read` | FACTORY-094 | Unit, boundary | Planned |
| `test_consumer_no_new_factory_event` | FACTORY-095 | Negative, invariant | Planned |
| `test_consumer_wiring` | FACTORY-096 | Integration, access control | Planned |
| `test_consumer_c10_validation` | FACTORY-097 | Unit, negative | Planned |
| `test_consumer_intent_binding` | FACTORY-098 | Unit, negative | Planned |
| `test_consumer_allowed_targets` | FACTORY-099 | Unit, access control | Planned |
| `test_consumer_member_attribution` | FACTORY-100 | Integration, security | Planned |
| `test_consumer_no_arbitrary_call` | FACTORY-101 | Unit, surface | Planned |
| `test_consumer_nonce` | FACTORY-102 | Unit, invariant | Planned |
| `test_consumer_atomicity` | FACTORY-103 | Unit, reentrancy, invariant | Planned |
| `test_consumer_event` | FACTORY-104 | Event, golden vector | Planned |
| `test_consumer_errors` | FACTORY-105 | Unit, negative | Planned |
| `test_consumer_reads` | FACTORY-106 | Unit, access control | Planned |
| `test_consumer_no_admin` | FACTORY-107 | Unit, surface | Planned |
| `test_consumer_no_custody` | FACTORY-108 | Unit, security | Planned |
| `test_consumer_no_protocol_logic` | FACTORY-109 | Unit, access control | Planned |
| `test_consumer_atomic_creation` | FACTORY-110 | Integration, invariant | Planned |
| `test_consumer_discovery` | FACTORY-111 | Integration, artifact | Planned |
| `test_consumer_invariants` | FACTORY-112 | Invariant, reconstruction | Planned |

## References

- [Docs constitution](../../constitution.md)
- [Spec conventions](../README.md)
- [Glossary](../../glossary.md)
- [Clarification log](../../clarification-log.md)
- [ADR-0003: Trusted forwarder intent consumer](../../adr/0003-relay-intent-consumer.md)
- [`contracts/factory/constitution.md`](../../../contracts/factory/constitution.md)
- [`contracts/token/constitution.md`](../../../contracts/token/constitution.md)
- [`contracts/governance/constitution.md`](../../../contracts/governance/constitution.md)
- [Token ERC-20 surface](../C-02-token-erc20/spec.md) (C-02, TOKEN-091–TOKEN-102)
- [Governance proposals](../C-08-governance-proposals/spec.md) (C-08, GOVERNANCE-089–GOVERNANCE-100)
- [Factory community creation](../C-11-factory-community-creation/spec.md) (C-11)
- [Signed payloads](../C-10-shared-signed-payloads/spec.md) (C-10)
- [SDK core bindings](../C-13-sdk-core-bindings/spec.md) (C-13)
- [Relayer sponsored submission](../C-20-relayer-sponsored-submission/spec.md) (C-20)
- [Capability map](../capability-map.md)
- [Key flows](../../architecture/flows.md)
- [On-chain architecture](../../architecture/onchain.md)
- [Architecture decisions](../../architecture/decisions.md)
