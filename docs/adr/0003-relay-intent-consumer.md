# ADR-0003: Trusted forwarder intent consumer

- **Status:** accepted
- **Date:** 2026-12-08
- **Decision owner:** Product owner (user)
- **Supersedes:** none
- **Affected areas:** `contracts/token`, `contracts/governance`, `contracts/factory`, `contracts/shared`, `packages/sdk-core`, `services/relayer`, `infra`, `wallet`, `e2e`
- **Requirement IDs:** TOKEN-091–TOKEN-102 (C-02 amendment), GOVERNANCE-089–GOVERNANCE-100 (C-08 amendment), FACTORY-093–FACTORY-112 (consumer contract)

## Context

C-20 selected an EIP-712 meta-transaction for sponsored submission (Q-170). The member signs a `RelayIntent`; the relayer validates it and submits it; a deployed consumer validates the intent and applies the allowed effect. C-02 and C-08 authorize token transfers and governance actions by `msg.sender`. A forwarder that calls those contracts is seen as the caller, not as the member. No EIP-712 envelope can change `msg.sender` at the target.

The alternatives were:

- a trusted forwarder that the token and governance recognize and that appends the member address to the target call, ERC-2771-style;
- an allowance-based forwarder that uses `transferFrom` and a governance meta entry point;
- ERC-4337 smart accounts and a paymaster;
- a target-specific meta entry point in every module;
- a protocol-level single forwarder.

The allowance-based path requires a prior `approve` transaction and cannot cover governance create/vote/execute without a target change. ERC-4337 reopens P1 and adds smart accounts, a paymaster, and a bundler. Target-specific entry points duplicate the trust surface. A protocol-level forwarder loses per-community trust and wiring. The trusted forwarder is the only design that supports the C-20 operation set without a prior member transaction and without a smart account, at the cost of a second documented token deviation and a governance actor-resolution change.

Q-174 fixes the trusted-forwarder actor resolution. Q-175 approves the token constitution amendment. Q-176 fixes the factory-deployed consumer and the factory read used for discovery.

## Decision

Adopt one immutable per-community trusted forwarder, implemented by the intent consumer.

- **Factory deployment.** The factory deploys one intent consumer per community during the atomic C-11 creation, wires it as the immutable trusted forwarder of that community's token and governance, and records it in a separate factory mapping. The C-11 registry entry and `CommunityCreated` event are unchanged.
- **Consumer role.** The consumer is the C-10 consumer for the `RelayIntent`. It validates the C-10 envelope and the C-20 intent binding, owns the nonce registry, consumes the nonce, appends the member address to the target calldata, and calls the allowed target.
- **Trusted-forwarder actor resolution.** When the token or governance is called by its immutable trusted forwarder, it resolves the actor from the last 20 bytes of calldata. Otherwise it uses `msg.sender`. Direct calls are unchanged.
- **Closed forwarded surface.** The token forwards only `transfer` and `approve`; governance forwards only creation, vote, and execution. `transferFrom`, mint, burn, settlement, rate changes, treasury spending, membership mutation, funding administration, and configuration changes are not forwarded.
- **Token constitution amendment.** The token constitution documents the trusted forwarder as a second deviation from standard ERC-20, alongside decaying allowances. The deviation is limited to actor resolution for `transfer` and `approve`.
- **Governance actor resolution.** Governance uses the resolved member for creation eligibility, creator, snapshot, proposal limit, cooldown, vote eligibility, and the recorded voter or executor. The proposal lifecycle, tally, threshold, duration, execution, and action set are unchanged.
- **Discovery.** The factory exposes a permissionless `intentConsumerOf(community)` read and records the consumer in a separate mapping during creation. No new FACTORY event is emitted; `CommunityCreated` remains the only FACTORY event under C-11. C-33 records the factory and consumer implementation addresses. C-13 generates the factory and consumer bindings from the ABI; the accepted `CommunityDeployment` view is not changed and C-20 does not depend on it.
- **No admin or custody.** The consumer has no owner, admin, upgrade, pause, withdrawal, or arbitrary-call path. It holds no funds or tokens, forwards `value = 0`, and changes no protocol state outside the allowed target call.

## Alternatives considered

1. **ERC-4337 paymaster with smart accounts.** Rejected for v1 because it requires smart-account deployment, a paymaster, a bundler, and a new account model; C-21 would need to support it and C-20 would need a different intent.
2. **Allowance-based `transferFrom` plus a governance meta entry point.** Rejected because the first token transfer requires a prior `approve` transaction, so the first use is not gasless, and governance still needs a target-side change.
3. **Target-specific meta entry points in token and governance.** Rejected because it duplicates the validation and trust surface in every target and couples each target to the intent format.
4. **Protocol-level single forwarder.** Rejected because trust, wiring, and nonce scope are per community; a single forwarder would need cross-community state and a broader trust boundary.
5. **Change the C-11 registry entry and `CommunityCreated` event to carry the consumer.** Rejected to avoid changing the accepted C-11 registry tuple and event. A separate factory read and mapping provide discovery without altering C-11.
6. **Add the consumer address to the C-13 `CommunityDeployment` view.** Rejected because the view is anchored to the C-11 and C-12 registry fields. The factory read is authoritative and the generated C-13 factory binding exposes it without changing the view.
7. **Keep the token and governance untouched and restrict C-20 to self-paid transactions.** Rejected because it defeats sponsorship and the gas split.

## Consequences

- The token constitution gains a second documented deviation from standard ERC-20. The token remains standard for direct calls; only `transfer` and `approve` called by the trusted forwarder use the appended member.
- The trusted forwarder is security-critical. It is immutable, per community, and has no admin path. A bug in its validation or calldata handling affects every sponsored token and governance action in that community.
- The consumer must append exactly the member address and must not expose an arbitrary-call path. The token and governance must reject malformed forwarded calls and must never honor appended bytes from another caller.
- Governance events record the resolved member as creator, voter, or executor. Indexers and clients must use the event fields, not the transaction sender, for those roles.
- Direct callers see no change. The ERC-20 event shapes, allowance decay, rust settlement, proposal lifecycle, tally, threshold, duration, execution, and action set remain unchanged.
- C-11's registry entry, `CommunityCreated` event, and event order remain unchanged. The factory gains a separate consumer mapping and read, with no new FACTORY event.
- C-13 requires no new `CommunityDeployment` field; the generated factory binding exposes `intentConsumerOf`. C-33 must record the factory and consumer implementation addresses.
- The consumer and the token/governance amendments must be audited for calldata injection, spoofed forwarder calls, nonce replay, reentrancy, and target/selector confusion.
- This ADR, the consumer spec, and C-20 are accepted on 2026-12-08. The C-02 and C-08 amendments are normative in the accepted specs as TOKEN-091–TOKEN-102 and GOVERNANCE-089–GOVERNANCE-100.

## Follow-up work

- Accept this ADR and `docs/specs/C-11x-factory-relay-intent-consumer/spec.md`; the C-02 and C-08 amendments are already normative in the accepted specs as TOKEN-091–TOKEN-102 and GOVERNANCE-089–GOVERNANCE-100.
- The `contracts/token/constitution.md` amendment is applied in this change: principle 1 records two documented deviations and principle 18 defines the scoped trusted forwarder.
- C-33 must record the factory and consumer implementation addresses in the deployment manifest and version metadata.
- C-13 must regenerate the factory binding that exposes `intentConsumerOf` and the consumer binding for the consumer's functions, events, and errors; SDKCORE-097 defines both bindings. No `CommunityDeployment` change is required.
- The C-11 atomic-creation test must include the consumer deployment, wiring, and factory mapping. C-11's event set and event order are unchanged; `CommunityCreated` remains the only FACTORY event.
- C-17, C-18, C-19, and C-30 must expose the consumer mapping through the factory read and ingest `RelayIntentExecuted`; no new FACTORY event is added.
- C-20 must resolve the consumer through the factory read and use the consumer's nonce-used read; it must not depend on the C-13 `CommunityDeployment` view.
- C-21 must sign the `RelayIntent`; C-28 must present the sponsored result and the self-paid fallback.
- Tests must cover direct and forwarded token calls, direct and forwarded governance calls, spoofed appended senders, malformed calldata, nonce replay, target/selector denial, atomic rollback, and factory discovery.

## References

- [Docs constitution](../constitution.md)
- [ADR convention](./README.md)
- [Token constitution](../../contracts/token/constitution.md)
- [Governance constitution](../../contracts/governance/constitution.md)
- [Factory constitution](../../contracts/factory/constitution.md)
- [Shared constitution](../../contracts/shared/constitution.md)
- [C-02 token ERC-20](../specs/C-02-token-erc20/spec.md)
- [C-08 governance proposals](../specs/C-08-governance-proposals/spec.md)
- [C-11 factory community creation](../specs/C-11-factory-community-creation/spec.md), FACTORY-113
- [C-13 SDK core bindings](../specs/C-13-sdk-core-bindings/spec.md)
- [C-20 relayer sponsored submission](../specs/C-20-relayer-sponsored-submission/spec.md)
- [Capability map](../specs/capability-map.md)
- [Glossary](../glossary.md), trusted forwarder
- [Clarification log](../clarification-log.md), Q-170, Q-174–Q-176
- [Architecture decisions](../architecture/decisions.md)
