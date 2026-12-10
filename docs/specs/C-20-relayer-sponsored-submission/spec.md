# Relayer sponsored submission

**Status:** accepted
**Area:** `RELAYER`
**Requirement IDs:** RELAYER-001–RELAYER-076
**Last updated:** 2026-12-08

## Context

C-20 owns the v1 sponsorship mechanism. C-07 defines the funding pool, the membership gate, the relayer allowlist, the per-transaction cap, the per-member rate limit, the rate-limit period, the budget, the charge, the accounting, and the Funding errors and events. C-10 defines the EIP-712 domain, the signed envelope, the payload type declaration rules, canonical encoding, signature validity, nonce, deadline, and replay denial. C-13 defines the shared domain types, the `Result` contract, typed errors, generated bindings, the deployment registry, and versioning. C-20 consumes those specs; it does not restate or change their rules.

The selected mechanism is an EIP-712 meta-transaction with a per-community intent consumer. The member signs a `RelayIntent`; the relayer validates it off-chain and submits the allowed call; the consumer validates the signature and nonce and attributes the effect to the member. The consumer's on-chain validation, nonce registry, member attribution, target trust surface, atomicity, and effect are owned by the [intent-consumer contract spec](../C-11x-factory-relay-intent-consumer/spec.md) (FACTORY-093–FACTORY-112) and [ADR-0003](../../adr/0003-relay-intent-consumer.md); C-20 cites those documents and does not define those on-chain rules.

The consumer is the per-community trusted forwarder. The token and governance amendments TOKEN-091–TOKEN-102 and GOVERNANCE-089–GOVERNANCE-100 let those contracts resolve the member as the actor when the consumer appends the member to the calldata. The token constitution documents the trusted forwarder as a second deviation from standard ERC-20. The consumer is deployed by the factory during the atomic C-11 creation and is discoverable through the factory `intentConsumerOf(community)` read. C-20 uses that read and does not depend on the C-13 `CommunityDeployment` view.

The relayer is a semi-trusted operator. It holds only its operational gas key and never user funds or user keys. It submits a signed member intent unchanged; it does not decide votes, rust, membership, spending, funding, or any protocol rule. Funding treats the relayer identity as presented by C-20 and rechecks the allowlist, the member's active status, the cap, the rate limit, the budget, and the charge key at the charge's execution point.

The service is membership-gated and allowlist-gated. Only an active member is sponsored. Only a relayer on the community's allowlist consumes the budget. An empty allowlist denies every sponsorship. A denial never blocks a self-paid transaction; the wallet owns that user experience under C-28.

The `calldataHash` is the effect-binding commitment required by C-10 SHARED-042. C-10 SHARED-016 encodes a dynamic `bytes` field as `keccak256(contents)`, so hashing the exact calldata is the canonical way to bind every parameter without adding a free-form field. The hash is over the exact C-13 ABI encoding; the preflight recomputes it and denies a mismatch.

The decisions that fix this spec are Q-169 through Q-173 in the [clarification log](../../clarification-log.md). The funding policy and the charge remain owned by C-07; the signed-payload validity remains owned by C-10; the types and bindings remain owned by C-13.

## Scope and non-goals

**In scope**

- The EIP-712 meta-transaction mechanism and its dependency on the intent-consumer contract spec.
- The canonical `RelayIntent` payload type, its ordered fields, verifying contract, signer set, signature count, and encoding.
- The closed set of allowed targets, selectors, and operations.
- Relayer authentication and the identity presented to Funding.
- The complete preflight: C-10 validity, intent binding, target and selector, native value and gas, membership, relayer allowlist, Funding budget, cap, and rate limit, and simulation.
- Submission idempotency by user-operation hash, duplicate handling, bounded retries, submission states, replacement, persistence, and recovery.
- Transaction construction, gas, broadcast, receipt, confirmation, and actual gas cost.
- The Funding charge key, the post-confirmation charge, Funding error passthrough, and the absence of a reservation.
- The typed `Result` surface, stable C-20 codes, owner-error passthrough, and error precedence.
- The self-paid fallback signal and the boundary with C-28.
- Observability, invariants, deterministic examples, and a planned test map.

**Non-goals**

- The funding policy, membership gate, relayer allowlist, caps, rate limit, budget, charge, accounting, reconciliation, and Funding errors and events. See C-07.
- The EIP-712 domain, envelope, payload type declaration rules, canonical encoding, signature, nonce, deadline, and replay. See C-10.
- The domain types, `Result`, typed errors, generated bindings, deployment registry, and versioning. See C-13.
- The relayer allowlist action and configuration bounds; see C-09. Active membership; see C-04.
- Wallet key custody, derivation, signing, and the chain client; see C-21.
- Wallet sponsorship UX, the denial notice, and the self-paid screen; see C-28.
- Concrete ABIs, addresses, and artifacts; see C-13 and C-33.
- Indexer, API, dashboard, local stack, CI, and E2E; see C-17–C-19, C-32, C-34, and C-35.
- Protocol mathematics, on-chain events, and protocol errors.
- Postgres schema, framework, bundler, module format, runtime, package manager, gas-price policy, relayer profitability, and code.
- The on-chain consumer's validation, nonce registry, member attribution, trust surface, atomicity, and effect; see the intent-consumer contract spec.
- The token and governance trusted-forwarder actor resolution; see TOKEN-091–TOKEN-102 and GOVERNANCE-089–GOVERNANCE-100.

## Actors and permissions

| Actor | Allowed | Denied |
|---|---|---|
| Member | Sign one `RelayIntent` for an allowed operation; be the sponsored subject; use a self-paid transaction outside the relayer | Sign for another member; submit an intent with a non-member signer; bypass C-10 |
| Relayer | Validate an intent; preflight; submit the allowed call; present the authenticated charge after confirmation; hold only its operational gas key | Hold user funds or keys; alter the intent; decide votes, rust, membership, spending, or funding; bypass a C-10 or C-07 denial |
| Intent consumer | Validate the signed intent; own the nonce registry; be the immutable trusted forwarder of the token and governance; attribute the effect to the member; apply the allowed effect; emit its own events | Be defined by C-20; accept an undeclared target or selector; hold funds or tokens; bypass C-10 |
| Funding | Enforce the membership gate, allowlist, cap, rate limit, budget, and charge key; charge after submission; emit its events | Authenticate the relayer; validate a signed intent; choose the mechanism; reserve budget |
| Membership | Supply active status under C-04 | Be mutated by the relayer; be inferred from token balance |
| Governance | Own the relayer allowlist and funding bounds through C-09; own proposal creation, voting, and execution through C-08 and C-09 | Be bypassed by a direct intent; be decided by the relayer |
| Wallet | Build and sign the `RelayIntent`; present the denial and the self-paid option under C-28 | Sign for another member; expect the relayer to hold keys |
| Outsider | Use a self-paid transaction; read public state | Be sponsored; consume the budget; authenticate as a relayer |
| Operator | Configure the relayer's operational key, confirmation policy, retry policy, logs, metrics, and alerts | Change protocol rules; access user keys; bypass C-07 or C-10 |
| Indexer and API | Read public events and state | Become authoritative; write protocol state |

The relayer allowlist is independent of membership. A relayer may be an active member, an inactive member, or an outsider. The sponsored member must independently be active.

## State and data

| Item | Meaning |
|---|---|
| Relay intent | The C-20 inner payload `RelayIntent(address member,address community,address target,bytes4 selector,uint256 value,bytes32 calldataHash,uint256 gasLimit)`. Its envelope, signature, nonce, and deadline are C-10. |
| Intent consumer | The per-community deployed contract that validates a relay intent, owns its nonce registry, attributes the effect to the member, and applies the effect. It is also the immutable trusted forwarder for the community token and governance. It is specified by the intent-consumer contract spec, not by C-20. |
| User-operation hash | The C-10 signing digest of the `RelayIntent`. It is the idempotency key and the charge key. |
| Charge key | The opaque value C-20 presents to Funding for one sponsored transaction. In v1 it equals the user-operation hash. Funding treats it as opaque. |
| Relayer operational address | The address of the relayer's operational gas key, used as the on-chain sender and the relayer identity presented to Funding. |
| Idempotency record | The persisted record for one user-operation hash: hash, state, community ID, target, selector, charge key, transaction hashes, EVM account nonce or nonces, retry count, timestamps, and charge outcome. |
| Submission state | One of `received`, `submitted`, `confirmed`, or `failed`. |
| Receipt confirmation policy | The relayer service configuration that determines when an included transaction is treated as confirmed for charge presentation. It has no universal protocol value. |
| Preflight result | The typed success or failure of the preflight, including the stable category and the owner error code when applicable. |
| Fallback signal | The typed signal that tells the wallet that sponsorship is unavailable and that a self-paid transaction remains allowed. C-28 owns the user experience. |
| Allowed operation | One of token transfer, token approve, governance creation, governance vote, or governance execution. |
| Operational gas key | The relayer's own key for paying gas. It is not a user key and is held in the secret manager. |

The glossary defines relayer, allowed relayer, signed intent, user-operation hash, gas sponsorship, sponsored transaction, funding pool, budget, per-transaction cap, per-member rate limit, rate-limit period, active member, EIP-712, payload type, nonce, deadline, and the other shared terms. This spec uses those terms and does not redefine them. The glossary also defines relay intent, intent consumer, charge key, submission state, relayer operational address, receipt confirmation policy, idempotency record, preflight result, fallback signal, and operational gas key as C-20 vocabulary.

## Requirements

### Mechanism, consumer, and trust

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| RELAYER-001 | The v1 sponsorship mechanism must be an EIP-712 meta-transaction that targets the per-community intent consumer defined by the intent-consumer contract spec at `docs/specs/C-11x-factory-relay-intent-consumer/spec.md` (FACTORY-093–FACTORY-112) and ADR `docs/adr/0003-relay-intent-consumer.md`. C-20 must not define the consumer's on-chain validation, nonce registry, member attribution, target trust surface, atomicity, or effect. | A sponsored submission targets that consumer; no submission uses another mechanism; a review finds no C-20 requirement that defines consumer storage, nonce consumption, member attribution, or effect; a fixture that substitutes another consumer is denied before submission. | Planned unit and review test `test_relayer_001_mechanism_and_consumer` (RELAYER-001). |
| RELAYER-002 | The relayer must not implement or expose an ERC-4337 paymaster, bundler, UserOperation, raw signed transaction relay, or any other sponsorship mechanism in v1. A request for another mechanism must be denied with `UnsupportedMechanism`. | No public operation accepts or returns a UserOperation, paymaster, bundler, raw signed transaction, or gasless transfer primitive; only the `RelayIntent` path is accepted; a fixture request for another mechanism returns `UnsupportedMechanism` and submits nothing. | Planned unit test `test_relayer_002_no_alternative_mechanism` (RELAYER-002). |
| RELAYER-003 | The relayer must hold no user funds, user keys, mnemonics, or user signing capability. It must control only its own operational gas key, held in the secret manager, and must not persist a signed payload after the submission attempt ends. | The public surface and persisted records contain no user key, mnemonic, user funds, or signing operation for a member; only the operational gas key is used; a signed payload is absent from durable storage and logs; a fixture that supplies a user key is rejected. | Planned unit and security test `test_relayer_003_no_custody` (RELAYER-003). |
| RELAYER-004 | The relayer must submit the signed intent unchanged and must not decide or recompute votes, rust, membership, treasury spending, funding policy, or any protocol rule. It must not alter `member`, `community`, `target`, `selector`, `value`, `calldataHash`, `gasLimit`, `nonce`, `deadline`, or the signature. | The submitted intent and signature are byte-identical to the accepted input; the relayer performs no vote, rust, membership, treasury, or funding computation; a fixture that mutates a field or signature is denied; no protocol state is derived by the relayer. | Planned unit and review test `test_relayer_004_submit_unchanged` (RELAYER-004). |
| RELAYER-005 | The relayer must resolve the intent consumer by calling the factory `intentConsumerOf(community)` through the C-13 generated factory binding defined by SDKCORE-097, using the factory address from the C-33 deployment artifact and the configured chain ID. A missing community, a missing consumer, or a C-13 deployment or ABI/version failure must deny with the corresponding C-13 or C-20 failure surfaced unchanged before any broadcast. A resolved consumer with no code must deny with `ConsumerUnavailable`. | A matching community resolves the consumer; a missing community or consumer denies with `ConsumerUnavailable`; a C-13 deployment or ABI/version failure is surfaced unchanged; a codeless consumer returns `ConsumerUnavailable`; no fallback consumer, hardcoded address, or `CommunityDeployment` field is used. | Planned unit and integration test `test_relayer_005_consumer_resolution` (RELAYER-005). |
| RELAYER-006 | C-20 must not define or duplicate the intent consumer's on-chain behavior: commitment validation, nonce registry, nonce consumption, member attribution, target trust surface, atomicity, or effect. Those rules belong to the intent-consumer contract spec; C-20 cites that spec and only states the service, intent, preflight, idempotency, submission, and charge. | A review of C-20 finds no rule that defines consumer storage, nonce scope, signature validation, target trust, or effect; every such reference points to the intent-consumer spec or C-10; a fixture that implements consumer state in the relayer is rejected. | Planned review and boundary test `test_relayer_006_consumer_boundary` (RELAYER-006). |

### RelayIntent declaration

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| RELAYER-007 | The inner payload type string must be exactly `RelayIntent(address member,address community,address target,bytes4 selector,uint256 value,bytes32 calldataHash,uint256 gasLimit)`, with no whitespace and canonical EIP-712 type names. A different type string must fail declaration conformance, and a runtime payload of that type must be denied with `InvalidRelayIntentType`. | The exact type string produces the expected type hash; an added, removed, renamed, retyped, or reordered field fails conformance; a runtime payload of the excluded type is denied with `InvalidRelayIntentType`. | Planned unit and declaration-conformance test `test_relayer_007_type_string` (RELAYER-007). |
| RELAYER-008 | The inner payload must contain exactly those seven fields, in that order, each exactly once. No field is optional, nullable, omitted when zero, defaulted, or free text; the payload must have no extra field and no trailing bytes. A malformed payload must be denied with `InvalidRelayIntent`. | The declared order decodes; a missing, extra, reordered, or duplicated field and trailing bytes are denied with `InvalidRelayIntent`; a zero-valued field is present as zero; no free-text field is accepted. | Planned unit and negative test `test_relayer_008_intent_structure` (RELAYER-008). |
| RELAYER-009 | At the service boundary, `member`, `community`, and `target` must be canonical C-13 addresses; `selector` must be exactly four bytes; `value` and `gasLimit` must be C-13 `bigint` values in the inclusive domain `0..2^256-1`; `calldataHash` must be a canonical 32-byte hash. Any timestamp used in preflight, receipt, confirmation, or a record must be a C-13 `bigint` Unix-seconds value and preserved exactly. `number`, floating point, coercion, trimming, rounding, and truncation are denied with `InvalidRelayIntentValue`. | Canonical values round-trip exactly; timestamps preserve their integer seconds; uppercase, short, long, non-hex, `number`, float, negative, and over-domain values are denied; no value is coerced or truncated. | Planned unit and boundary test `test_relayer_009_canonical_values` (RELAYER-009). |
| RELAYER-010 | The verifying contract must be the intent consumer resolved through RELAYER-005 for the community, and the payload must verify only at that contract on the configured chain. A payload presented at another contract or on another chain must be denied with the C-10 `InvalidDomain` error, and C-20 must not substitute a different verifying contract. | The consumer returned by the factory read verifies; the same payload at another contract or chain is denied with `InvalidDomain`; no alternative verifying contract is accepted; the denial consumes no nonce. | Planned unit and integration test `test_relayer_010_verifying_contract` (RELAYER-010). |
| RELAYER-011 | The required signer set must be exactly `{member}`, and the declared signature count must be one. The signature must be a C-10 canonical ECDSA signature; zero signatures, more than one signature, a duplicate signer, a non-65-byte element, an invalid `v`, a high `s`, an out-of-range `r` or `s`, or a zero recovered address must be denied with the corresponding C-10 error. | One canonical signature by `member` passes; zero or two elements, a duplicate, a malformed element, and each invalid signature value produce the C-10 error; no denial consumes the nonce. | Planned unit and negative test `test_relayer_011_signer_set_and_signature` (RELAYER-011). |
| RELAYER-012 | The recovered signer must equal the `member` field exactly. The relayer's operational address, the `community` address, the `target` address, and any other address must never be accepted as the intent signer when the recovered signer differs from `member`. | A signature by `member` passes; a signature by the relayer, by the target, or by another address fails with the C-10 `SignerSetMismatch`; no C-20 error replaces the C-10 error. | Planned unit and negative test `test_relayer_012_member_signer_equality` (RELAYER-012). |
| RELAYER-013 | The `community` field must equal the community address, which is its token address, and `target` must be a contract of that same community. A pair that mixes a community with another community's token or governance contract must be denied with `CrossCommunityIntent`. | A matching community and target pass; a token or governance target from another community is denied with `CrossCommunityIntent`; no cross-community submission reaches the consumer. | Planned unit and integration test `test_relayer_013_community_binding` (RELAYER-013). |
| RELAYER-014 | The `target` must be either the community token contract or the community governance contract. The treasury, membership, funding, factory, genesis gas treasury, an externally owned account, the zero address, and any other contract must be denied with `TargetNotAllowed`. | Token and governance targets pass when the selector is allowed; each other target is denied with `TargetNotAllowed`; no call reaches a denied target. | Planned unit and access-control test `test_relayer_014_target_set` (RELAYER-014). |
| RELAYER-015 | The `selector` must be one of the allowed selectors for the declared target: the C-13 token binding's `transfer` or `approve` entry for the token, or the C-13 governance binding's creation, vote, or execution entry for governance. Any other selector, the empty selector, the fallback selector, and a selector belonging to another target must be denied with `SelectorNotAllowed`. | Each allowed target and selector pair passes; an unknown, empty, fallback, or cross-target selector is denied with `SelectorNotAllowed`; no calldata reaches the target. | Planned unit and access-control test `test_relayer_015_selector_set` (RELAYER-015). |
| RELAYER-016 | The `value` field must be the native-coin value attached to the target call and must be zero for every allowed v1 operation. A non-zero `value` must be denied with `NonZeroValue`, and the relayer must not forward native value to the target. | `value = 0` passes; `value = 1` and the domain maximum are denied; the submitted transaction carries no native value; the target receives zero native value. | Planned unit and boundary test `test_relayer_016_zero_native_value` (RELAYER-016). |
| RELAYER-017 | The `calldataHash` must equal `keccak256` of the exact canonical ABI encoding of the declared target and selector arguments, produced by the C-13 generated binding. The relayer must re-encode or decode the supplied calldata with that binding and compare the hash. A mismatch, malformed calldata, trailing bytes, or a hash over different bytes must be denied with `CalldataHashMismatch`. | Exact calldata produces the accepted hash; a changed argument, extra byte, trailing byte, or hash over another preimage is denied with `CalldataHashMismatch`; no unhashed calldata is submitted. | Planned unit and negative test `test_relayer_017_calldata_hash` (RELAYER-017). |
| RELAYER-018 | The `gasLimit` must be a positive integer, must not exceed the service's configured maximum, and must not exceed the chain's block gas limit at preflight. Zero, a value above either bound, and a value that cannot be represented exactly must be denied with `GasLimitOutOfBounds`; the relayer must not truncate or raise the signed gas limit. | One and the configured maximum pass when within the block limit; zero, maximum plus one, and a block-limit excess are denied; the submitted transaction uses the signed gas limit unchanged. | Planned unit and boundary test `test_relayer_018_gas_limit` (RELAYER-018). |
| RELAYER-019 | `nonce` and `deadline` must exist only in the C-10 envelope. The inner `RelayIntent` must not declare, carry, default, or infer either value, and C-20 must not add, replace, or interpret them. C-10 owns the domain, envelope, payload type declaration rules, canonical encoding, signature, nonce, deadline, and replay rules, and the relayer must apply C-10 without redefining it. | The type string contains no `nonce` or `deadline`; adding either field fails declaration conformance and is denied at runtime; the relayer passes the envelope values unchanged; every C-10 denial is surfaced unchanged; no C-20 nonce or deadline rule exists. | Planned unit and boundary test `test_relayer_019_envelope_only` (RELAYER-019). |

### Allowed operations

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| RELAYER-020 | The allowed operation set must contain exactly five operations: token transfer, token approve, governance creation, governance vote, and governance execution. No other operation, generic call, fallback, batch, or multi-call is allowed. | Each of the five operations is accepted when its target, selector, and calldata match; a sixth operation, a batch, a multi-call, and a generic call are denied with `OperationNotAllowed`; no proposal or token effect occurs on denial. | Planned unit and fuzz test `test_relayer_020_closed_operation_set` (RELAYER-020). |
| RELAYER-021 | The token transfer operation must target the community token with the token binding's `transfer` selector and calldata encoding exactly one non-zero recipient and one amount under C-02. The relayer must not enforce C-02 balance, allowance, zero-address, or settlement rules; it may decode the calldata only for the C-13 binding and hash check, and the target token owns those rules and the preflight simulation must surface their reverts. | A canonical `transfer` intent passes intent validation and is simulated; a malformed transfer calldata is denied with `CalldataHashMismatch` or `InvalidRelayIntent`; a token-level `ZeroAddress` or `InsufficientBalance` appears unchanged from the simulation; the relayer defines no C-02 rule. | Planned unit and integration test `test_relayer_021_token_transfer` (RELAYER-021). |
| RELAYER-022 | The token approve operation must target the community token with the token binding's `approve` selector and calldata encoding exactly one non-zero spender and one value under C-02. The relayer must not reinterpret the allowance, decay it, or enforce C-02 rules; the token owns them, and the preflight simulation must surface their reverts. | A canonical `approve` intent passes intent validation and is simulated; malformed calldata is denied; a token-level `ZeroAddress` appears unchanged; the relayer performs no allowance decay or approval policy. | Planned unit and integration test `test_relayer_022_token_approve` (RELAYER-022). |
| RELAYER-023 | The governance creation operation must target the community governance contract with the governance binding's creation selector and calldata encoding exactly the C-08 creation payload for one C-09 action. C-20 must not decode, validate, normalize, or reinterpret the C-09 action; C-08 and C-09 own creation validation and the action, and the preflight simulation must surface their reverts. | A canonical creation intent passes intent validation and is simulated; malformed creation calldata is denied; a C-09 payload rejection appears unchanged from the simulation; C-20 defines no action type, bound, or validation. | Planned unit and integration test `test_relayer_023_governance_create` (RELAYER-023). |
| RELAYER-024 | The governance vote operation must target the community governance contract with the governance binding's vote selector and calldata encoding exactly one proposal identifier and one C-08 choice: yes, no, or abstain. C-20 must not tally votes, decide eligibility, or reinterpret the choice; C-08 owns voting, and the preflight simulation must surface its reverts. | Each of the three choices passes intent validation and is simulated; a fourth choice or malformed calldata is denied; a C-08 `NotInSnapshot`, `NotActiveMember`, `VotingClosed`, or `AlreadyVoted` denial appears unchanged from the simulation; no tally is computed by C-20. | Planned unit and integration test `test_relayer_024_governance_vote` (RELAYER-024). |
| RELAYER-025 | The governance execution operation must target the community governance contract with the governance binding's execution selector and calldata encoding exactly one proposal identifier. C-20 must not decide passage or execution eligibility; C-08 owns them, and the preflight simulation must surface their reverts. | A canonical execution intent passes intent validation and is simulated; malformed calldata is denied; a C-08 `VotingNotEnded`, `ProposalNotApproved`, or `AlreadyExecuted` denial appears unchanged from the simulation; C-20 performs no passage computation. | Planned unit and integration test `test_relayer_025_governance_execute` (RELAYER-025). |
| RELAYER-026 | The relayer must deny any intent whose operation would spend treasury funds directly, add, change, or remove a member directly, mint or burn tokens, change the relayer allowlist, change a funding limit, change a governance parameter, change the rust rate, or administer a module. These effects are reachable only through an allowed governance proposal operation and its on-chain execution, and a direct intent for them must be denied with `OperationNotAllowed`. | A direct treasury spend, membership mutation, mint, burn, allowlist change, funding configuration change, governance configuration change, and rust-rate change are each denied with `OperationNotAllowed`; the same effect through the allowed governance creation operation is not denied by C-20; no denied intent reaches a target. | Planned unit and access-control test `test_relayer_026_denied_effects` (RELAYER-026). |
| RELAYER-027 | The relayer must deny arbitrary calldata, a call to a target not fixed by the operation, a selector not fixed by the operation, a batch or multi-call, `delegatecall`, a self-call, a fallback call, an upgrade call, and any call whose calldata cannot be decoded by the C-13 binding for the declared selector. A denied intent must not reach the target. | Each listed form is denied with `CalldataNotAllowed` or `SelectorNotAllowed`; a valid single-call operation is allowed; no denied intent creates a transaction or consumes gas. | Planned unit and negative test `test_relayer_027_no_arbitrary_calldata` (RELAYER-027). |

### Relayer authentication

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| RELAYER-028 | The relayer must authenticate to Funding with its own configured operational address, which must be the on-chain sender of the charge. It must not present the member, the wallet, the intent consumer, or any other address as the relayer identity. | The charge sender equals the relayer's operational address; a charge presented with the member or another address is denied by the relayer before submission; Funding receives only the operational address. | Planned unit and integration test `test_relayer_028_relayer_identity` (RELAYER-028). |
| RELAYER-029 | The relayer must not accept a relayer identity from the intent, the wallet request, an HTTP header, a query parameter, a body field, or a cookie, and the member's signature must not authenticate the relayer. Only the relayer's configured operational identity is allowed. | A caller-supplied relayer identity in each input location is ignored or denied; the charge still uses the configured operational address; a member signature cannot authorize a different relayer; no user-supplied identity reaches Funding. | Planned unit and negative test `test_relayer_029_no_user_supplied_identity` (RELAYER-029). |
| RELAYER-030 | The relayer's authority to consume budget must derive only from its operational address being on the community's Funding allowlist under FUNDING-013 and FUNDING-014. C-20 must not authorize the relayer on the relayer's membership, alias, or token balance, on a cached allowlist, or on a caller-supplied allowlist entry, and must not add, remove, or infer an entry. An absent relayer and an empty allowlist must deny every sponsorship with the C-07 `RelayerNotAllowed` error surfaced unchanged. | Only an allowlisted operational address is authorized; an active member not on the allowlist is denied with the C-07 `RelayerNotAllowed` error; an outsider relayer on the allowlist is authorized as relayer; an empty allowlist denies with the C-07 `RelayerNotAllowed` error; a cached or caller-supplied entry does not authorize; no allowlist state is written. | Planned unit and access-control test `test_relayer_030_allowlist_authority` (RELAYER-030). |
| RELAYER-031 | The relayer must submit the exact signed intent and signature it validated. It must not re-encode, re-order, normalize, re-sign, or substitute any field, and it must not add a field to the call to the consumer. A submission that differs from the validated bytes must be denied with `IntentMutationDenied`. | The consumer receives the exact validated intent and signature; a fixture that changes one field, the signature, or the encoding is denied; no alternate encoding is submitted. | Planned unit and invariant test `test_relayer_031_byte_exact_submission` (RELAYER-031). |

### Preflight

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| RELAYER-032 | Preflight must run before any broadcast, must use read-only chain calls, and must have no side effect: no nonce consumption, no Funding reservation, no charge, no new idempotency record, no member or relayer block, and no target state change. Preflight is advisory; a passing preflight does not authorize a charge. | A preflight denial and a passing preflight both leave chain, Funding, and idempotency state unchanged; a second submission can consume the same budget after a passing preflight; no reservation or pending charge exists. | Planned unit and invariant test `test_relayer_032_preflight_no_side_effects` (RELAYER-032). |
| RELAYER-033 | Preflight must apply the C-10 checks in the C-10 order: payload type set, structural decode, type hash, domain, deadline, payload hash, signature format, signature values, zero signer, duplicate signer, signer set, and nonce. The nonce check must use the consumer's `nonceUsed` read defined by FACTORY-102; if the read is unavailable, preflight must deny with `ConsumerUnavailable` and submit nothing. The relayer must surface the first C-10 error unchanged and must not replace it with a C-20 error. | Each C-10 failure produces its C-10 error; overlapping failures produce the C-10 precedence result; a used nonce is denied with `NonceAlreadyUsed`; a consumer whose `nonceUsed` read is unavailable denies with `ConsumerUnavailable`; no C-20 wrapper or category replaces a C-10 error; no nonce is consumed by a denial. | Planned unit and negative test `test_relayer_033_c10_preflight` (RELAYER-033). |
| RELAYER-034 | After C-10 validity, preflight must validate the intent binding: `member` equals the recovered signer; `community` and `target` belong together; `target` is allowed; `selector` is allowed; `value` is zero; `calldataHash` matches the C-13 encoding; `gasLimit` is within bounds; the operation is one of the five allowed operations. The first failing check must determine the error. | A fully bound intent passes; each binding failure produces its named C-20 error; a cross-community or cross-target pair is denied; no submission occurs. | Planned unit and fuzz test `test_relayer_034_intent_binding` (RELAYER-034). |
| RELAYER-035 | Preflight must read the member's active status from C-04 at preflight time, as required by FUNDING-012 and MEMBERSHIP-012, and deny an outsider or inactive member with the C-04 and C-07 `NotActiveMember` error surfaced unchanged. The relayer must not infer membership from token balance, alias, the intent, or a cached indexer row. | An active member passes; an outsider and an inactive member are denied with `NotActiveMember`; a token balance or alias does not change the result; a stale cached membership is not used. | Planned unit and integration test `test_relayer_035_membership_preflight` (RELAYER-035). |
| RELAYER-036 | Preflight must read the relayer allowlist from Funding at preflight time and deny the relayer's operational address when it is absent, with the C-07 `RelayerNotAllowed` error surfaced unchanged. The empty-allowlist denial is owned by RELAYER-030. The relayer must not rely on a cached allowlist or a caller-supplied entry. | An allowed relayer passes; an absent relayer is denied with the C-07 `RelayerNotAllowed` error; an empty allowlist denies under RELAYER-030; a cached or caller-supplied allowlist entry is ignored. | Planned unit and access-control test `test_relayer_036_allowlist_preflight` (RELAYER-036). |
| RELAYER-037 | Preflight must read the community budget, per-transaction cap, per-member rate limit, rate-limit period, current window, and the member's current-window usage from Funding under FUNDING-016 through FUNDING-023 and deny when the maximum native gas cost the relayer could incur for the signed gas limit under the transaction's maximum fee exceeds the cap, the remaining member limit, or the actual native balance. The preflight check is advisory and must not reserve budget. | A request whose maximum possible cost is within cap, limit, and actual balance passes; a request above any of them is denied with the corresponding C-07 error surfaced unchanged; a concurrent request can consume the budget after a passing preflight; no reservation is created. | Planned unit and boundary test `test_relayer_037_budget_preflight` (RELAYER-037). |
| RELAYER-038 | Preflight must simulate the exact transaction that would be submitted, from the relayer's operational address to the resolved consumer, with the validated intent, signature, `value = 0`, and the signed `gasLimit`, using current chain state and no state override that bypasses a consumer, target, membership, Funding, or token check. A simulation revert must deny with `SimulationFailed` and the raw revert data. | A valid intent simulates successfully; a target revert, consumer revert, or out-of-gas simulation denies with `SimulationFailed` and preserves the raw revert data; no state override bypasses a check; no transaction is broadcast. | Planned integration test `test_relayer_038_simulation` (RELAYER-038). |
| RELAYER-039 | Preflight must verify that the signed `gasLimit` covers the estimated gas for the simulated call and that `value` is zero. If the estimate exceeds the signed gas limit, or `value` is non-zero, the relayer must deny with `GasLimitOutOfBounds` or `NonZeroValue` and must not raise the signed limit. | A gas limit at or above the estimate passes; a limit below the estimate is denied; a non-zero value is denied; the submitted gas limit is unchanged; no gas is spent on denial. | Planned unit and boundary test `test_relayer_039_gas_and_value` (RELAYER-039). |
| RELAYER-040 | When more than one preflight denial condition holds, the first failing check must determine the error, in this order: C-10 validity; intent binding, target, selector, value, calldata, and gas; idempotency duplicate or retry state; membership; relayer allowlist; Funding budget, cap, and rate; simulation. A C-10 denial must always precede a C-20 denial, and a C-07 denial must surface unchanged. | Each single failure produces its expected error; overlapping failures follow the stated order; a C-10 failure with a membership failure reports the C-10 error; a duplicate with an exhausted budget reports the duplicate; a Funding failure is not wrapped. | Planned unit and fuzz test `test_relayer_040_preflight_precedence` (RELAYER-040). |
| RELAYER-041 | A preflight denial must create no new idempotency record, consume no user-operation hash, present no charge, and change no member, relayer, Funding, or target state. For a duplicate denial, the existing record is unchanged. A denial of a new submission must return a typed fallback signal under RELAYER-069; a duplicate returns the existing record state under RELAYER-069. | For each preflight error, no new record, key, charge, or state change exists; a duplicate leaves the existing record unchanged and returns its state; a new-submission denial carries the fallback signal; a later valid request with the same intent is treated as new when no record exists. | Planned unit and invariant test `test_relayer_041_preflight_denial_inert` (RELAYER-041). |
| RELAYER-042 | Every preflight result must be a C-13 `Result<T, E>` with a stable discriminated failure. The failure must carry a stable category from the closed set `mechanism`, `consumer`, `c10`, `intent`, `target`, `selector`, `value`, `gas`, `membership`, `allowlist`, `budget`, `simulation`, `idempotency`, and `submission`, plus the owner error code when the failure originates from C-10, C-04, C-07, or C-13. Classification must not use string matching. | Each failure category is returned for its condition; an owner error is carried unchanged; a message-text change does not change the category or code; a fixture that classifies by text fails. | Planned unit and negative test `test_relayer_042_typed_preflight_failure` (RELAYER-042). |
| RELAYER-043 | Preflight must use current chain state for membership, allowlist, Funding, consumer code, and nonce. It must not use a caller-supplied membership, allowlist, budget, nonce override outside the signed envelope, chain ID override, consumer override, or gas override. A caller-supplied value that conflicts with chain state or the signed envelope must be denied with `PreflightInputDenied`. | A request that supplies a conflicting membership, allowlist, budget, nonce, chain ID, consumer, or gas value is denied; chain state alone determines the result; no caller-supplied value overrides a read. | Planned unit and access-control test `test_relayer_043_preflight_inputs` (RELAYER-043). |

### Idempotency

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| RELAYER-044 | The user-operation hash must be the C-10 signing digest of the `RelayIntent`: the EIP-712 digest over the C-10 domain and the envelope carrying the `RelayIntent` payload type and payload hash, nonce, and deadline. C-20 must not define a different hash, include the signature, or include a transaction hash. | The same signed intent always produces the same user-operation hash; a different nonce, deadline, payload, chain, or verifying contract produces a different hash; a different signature over the same digest produces the same hash; a transaction hash is not used as the key. | Planned unit and golden-vector test `test_relayer_044_user_operation_hash` (RELAYER-044). |
| RELAYER-045 | A request whose user-operation hash matches a record in `received`, `submitted`, or `confirmed` is a duplicate and must be denied with `DuplicateSubmission`. A request whose hash matches a `failed` record is a retry under RELAYER-046, not a duplicate; a failed record whose retry policy is exhausted denies with `SubmissionFailed`. A request with no record is new. | A duplicate in each non-failed state is denied with `DuplicateSubmission`; a failed record accepts a bounded retry under the same hash; an exhausted failed record denies with `SubmissionFailed`; a new hash is accepted as new; a duplicate creates no second charge or transaction. | Planned unit and integration test `test_relayer_045_duplicate` (RELAYER-045). |
| RELAYER-046 | A retry, whether automatic or wallet-initiated, must reuse the same user-operation hash, the same signed intent, the same signature, and the same charge key. It must not create a new hash or a new charge key, and it must be bounded by a finite retry policy. When the policy is exhausted, the record must become `failed` and no further retry may occur under that hash; a new attempt requires a new signed intent with a new C-10 nonce. | A retry uses the identical hash, intent, signature, and charge key; the retry count is finite and recorded; an exhausted record is `failed`; a further retry under the hash is denied; a new hash requires a new signed intent and nonce. | Planned unit and invariant test `test_relayer_046_retry` (RELAYER-046). |
| RELAYER-047 | An idempotency record must have exactly one state from `received`, `submitted`, `confirmed`, and `failed`. The allowed transitions are `received` to `submitted`, `received` to `failed`, `submitted` to `confirmed`, `submitted` to `failed`, and `failed` back to `submitted` on a bounded retry. `confirmed` is terminal and must not transition to another state, except for the reorg recovery path in RELAYER-050, which may return it to `submitted`. | Each allowed transition is observed; `confirmed` cannot change except through reorg recovery to `submitted`; a state outside the set is rejected; a preflight denial creates no record. | Planned unit and invariant test `test_relayer_047_states` (RELAYER-047). |
| RELAYER-048 | An idempotency record must contain only the user-operation hash, state, community ID, target, selector, charge key, transaction hashes observed for this intent, EVM account nonce or nonces used, retry count, timestamps, and charge outcome. It must not contain a signed payload, signature, private key, mnemonic, user funds, or full calldata. Only idempotency records may be persisted as submission state; no signed intent or signature may be written to durable storage. A signed payload may be held only in memory while an attempt is active; after a restart, a retry requires the wallet to present the same signed intent again, and the existing record is reused by hash. | A record contains the listed fields and no signed payload, signature, key, mnemonic, funds, or full calldata; a scan finds no durable signed payload or signature; a restart cannot retry without the wallet re-presenting the intent; a re-presented intent reuses the existing record; a fixture that persists a payload is rejected. | Planned unit and security test `test_relayer_048_idempotency_record` (RELAYER-048). |
| RELAYER-049 | A transaction replacement for the same signed intent must reuse the same user-operation hash, the same EVM account nonce, the same intent, and the same charge key. A replacement must not create a second record or a second charge key. A new signed intent, even with the same C-10 nonce, must not reuse the record of another hash. | A replacement under the same hash updates the transaction hashes under one record; the EVM nonce and charge key are unchanged; a different intent hash creates a separate record and is subject to C-10 nonce denial; no second charge key exists. | Planned unit and integration test `test_relayer_049_replacement` (RELAYER-049). |
| RELAYER-050 | On restart or recovery, the relayer must load its idempotency records and reconcile every `submitted` record with the chain before any retry. A transaction that is included must be moved to `confirmed` and charged once; a transaction that is absent after the configured timeout may move to `failed` and be retried within the policy while the signed payload is available in memory; after a restart, the wallet must present the same signed intent again, and the existing record is reused by hash. A `confirmed` record must never be rebroadcast. A reorg that removes a previously confirmed transaction must return the record to `submitted` for reconciliation before any new submission; it may return to `confirmed` if the transaction is re-included, or move to `failed` if it is absent. | A restart does not rebroadcast a confirmed record; an included transaction is confirmed and charged once; an absent transaction is reconciled before retry; a retry after restart requires the same signed intent from the wallet and reuses the record; a reorged transaction is reconciled and not double-charged; no duplicate broadcast occurs. | Planned integration and recovery test `test_relayer_050_recovery` (RELAYER-050). |
| RELAYER-051 | At most one submission per user-operation hash may reach `confirmed`, and at most one Funding charge per charge key may succeed. The relayer must enforce the user-operation hash uniqueness atomically; two concurrent requests for the same hash must produce one record and one submission, and the other must be denied as a duplicate. A second submission or charge for the same hash must be denied, and the relayer must not present a charge after a successful charge for that key. | One confirmed submission and one successful charge per hash; concurrent duplicates produce one record and one denial; a second charge with the same key is denied by Funding; the relayer reads the used-key state and does not present a second charge. | Planned unit, concurrency, and invariant test `test_relayer_051_exactly_once` (RELAYER-051). |
| RELAYER-052 | The charge key presented to Funding must be the user-operation hash under FUNDING-028. C-20 must not use a transaction hash, a random value, a retry counter, or a caller-supplied value as the charge key, and must present the key as opaque without requiring Funding to parse it. | The charge key equals the user-operation hash; a replacement and a retry reuse the same key; a transaction hash or random value is rejected as a charge key; C-20 does not encode meaning into the key. | Planned unit and integration test `test_relayer_052_charge_key` (RELAYER-052). |

### Submission and charge

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| RELAYER-053 | The submitted transaction must call the resolved intent consumer, carry the exact validated `RelayIntent` and signature, set `value = 0`, use the signed `gasLimit`, and use a distinct EVM account nonce allocated for this submission. The EVM account nonce is operational and distinct from the C-10 intent nonce; the relayer must not alter the C-10 nonce. A replacement reuses the same EVM account nonce. | The transaction targets the consumer with the exact intent and signature, zero value, signed gas limit, and an allocated EVM nonce; the C-10 nonce is unchanged; a replacement reuses the EVM nonce; a different intent does not reuse the EVM nonce. | Planned unit and integration test `test_relayer_053_transaction_construction` (RELAYER-053). |
| RELAYER-054 | Before broadcast, the relayer must estimate gas for the exact transaction. The signed `gasLimit` must be at least the estimate; an estimate above the signed limit must deny with `GasLimitOutOfBounds`. The relayer must not change the signed limit, and it must not define a gas-price or profitability policy in C-20. | An estimate at or below the signed limit passes; an estimate above it is denied; the signed limit is unchanged; no gas-price, priority-fee, or profitability rule is defined by C-20. | Planned unit and boundary test `test_relayer_054_gas_estimate` (RELAYER-054). |
| RELAYER-055 | For each broadcast attempt, the relayer must send at most one transaction for the user-operation hash and record its transaction hash. It must not broadcast a second transaction for the same hash unless it is a replacement under RELAYER-049. A broadcast failure must be recorded and handled under RELAYER-064. | One transaction hash is recorded per attempt; a second non-replacement broadcast for the same hash is denied; a replacement is recorded under the same record; a broadcast failure does not create a second hash. | Planned unit and integration test `test_relayer_055_single_broadcast` (RELAYER-055). |
| RELAYER-056 | The relayer must observe the transaction receipt. A receipt with a success or revert status means the transaction was included and consumed gas; a missing receipt after the configured timeout means the transaction is not yet confirmed. The relayer must not infer inclusion from a transaction hash alone. | A success receipt and a revert receipt are both treated as included; a missing receipt is not treated as confirmed; the transaction hash alone does not mark the record confirmed; the receipt status is preserved. | Planned integration test `test_relayer_056_receipt` (RELAYER-056). |
| RELAYER-057 | The relayer must satisfy its configured confirmation policy before marking a submission `confirmed` or presenting the charge. The policy must require at least an included receipt and may require a finite number of additional blocks or a chain-reported finality condition. C-20 defines no universal confirmation depth; the policy is a service configuration. | A receipt that does not satisfy the policy is not confirmed; a receipt that satisfies it is confirmed; the policy is finite and at least one receipt; no universal depth is hardcoded; a chain-reported finality condition is accepted when configured. | Planned integration test `test_relayer_057_confirmation_policy` (RELAYER-057). |
| RELAYER-058 | The charge amount must be the total native gas cost actually debited by the chain for the included transaction, including every chain-reported gas component such as an L2 data fee, expressed in native-coin base units. The relayer must not substitute an estimate, a signed gas limit, a gas price policy, or a narrower cost that omits a debited component. | The charge equals the receipt or transaction-reported total native gas cost; an estimate, signed limit, or gas-price-derived amount is rejected as the charge; an L2 data-fee component is included when the chain reports it; the amount is an exact integer. | Planned integration and golden-vector test `test_relayer_058_actual_gas_cost` (RELAYER-058). |
| RELAYER-059 | If the included transaction's target operation reverts, the relayer must still present the actual gas cost as the charge. A revert must not make the sponsorship free; C-07 FUNDING-026 owns the charge behavior, and C-20 must not condition the charge on the target operation's success. | An included transaction whose target reverts is charged its actual gas cost; a success transaction is charged its actual gas cost; a zero charge is never presented; the relayer does not inspect the target result to waive the charge. | Planned integration test `test_relayer_059_internal_revert_charged` (RELAYER-059). |
| RELAYER-060 | If a transaction is dropped, replaced, or never included, the relayer must not present a charge for it. If a replacement is included, the relayer must charge exactly the included replacement's actual gas cost once, under the same user-operation hash and charge key. No charge is presented for an unbroadcast or unincluded attempt. | A dropped transaction produces no charge; a replacement that is included produces one charge for its actual gas cost; the original unincluded transaction produces no second charge; the charge key is unchanged. | Planned integration test `test_relayer_060_dropped_and_replaced` (RELAYER-060). |
| RELAYER-061 | After the receipt satisfies the confirmation policy, the relayer must present the charge to Funding with the authenticated relayer address, the member, the charge key, and the actual gas cost. The relayer must not present a charge before the receipt or before the confirmation policy is satisfied, and must not create a reservation. | The charge is presented only after receipt and confirmation; a pre-receipt or pre-confirmation charge is denied; the arguments are the authenticated relayer, member, charge key, and actual cost; no reservation or pending charge exists. | Planned integration test `test_relayer_061_charge_after_confirmation` (RELAYER-061). |
| RELAYER-062 | A Funding denial of the charge must be surfaced unchanged, including its C-07 error name and fields. C-20 must not wrap, rename, or reinterpret a Funding error, and the relayer must bear the unpaid cost. A failed charge may be retried with the same key under the retry policy, except a `DuplicateSponsorship` denial, which means the charge already succeeded; the relayer must mark it settled and must not retry it. A successful charge must never be repeated. | Each C-07 charge error appears unchanged; the relayer bears the cost; a failed charge is retryable under the same key; `DuplicateSponsorship` marks the charge settled and is not retried; a successful charge is not repeated; no C-20 error replaces a C-07 error. | Planned unit and integration test `test_relayer_062_funding_errors` (RELAYER-062). |
| RELAYER-063 | Before presenting a charge, the relayer must read whether the charge key has already been used by a successful charge under FUNDING-032. If it has, the relayer must mark the charge as settled and must not present it again. If the used-key read fails, the relayer must not present the charge and must treat the charge as retryable under RELAYER-064. A used-key read is authoritative for avoiding a double charge; Funding's duplicate-key denial is the final guard. | A used key is detected and no charge is presented; an unused key is presented once; a failed read presents no charge and is retried under the charge policy; a race that presents a duplicate is denied by Funding with `DuplicateSponsorship`; the relayer records the settled outcome. | Planned unit and integration test `test_relayer_063_no_double_charge` (RELAYER-063). |
| RELAYER-064 | A submission failure must be classified as retryable or terminal. A retryable failure, including a transient RPC failure, a dropped transaction, or a nonce gap that can be repaired, may be retried under RELAYER-046 and RELAYER-049. A terminal failure, including an invalid consumer, a permanent ABI mismatch, or an exhausted retry policy, must move the record to `failed` and must not be retried under the same hash. A failed charge may be retried under RELAYER-062. | A transient failure is retried within the policy; a terminal failure becomes `failed`; the retry count is bounded; no terminal failure is retried under the same hash; a failed charge is retried only under the charge policy. | Planned unit and integration test `test_relayer_064_submission_failure` (RELAYER-064). |

### Errors and fallback

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| RELAYER-065 | Every fallible public operation must return a C-13 `Result<T, E>` with a success case and a failure case. An expected denial must not be thrown, and a failure must be a discriminated value, not a message string. | Each fallible export returns a discriminated result; every preflight, submission, and charge denial is a failure value; no expected denial throws; no failure is a bare string. | Planned unit test `test_relayer_065_result_contract` (RELAYER-065). |
| RELAYER-066 | Each C-20 failure must carry a stable code from a closed set that distinguishes at least `UnsupportedMechanism`, `ConsumerUnavailable`, `InvalidRelayIntentType`, `InvalidRelayIntent`, `InvalidRelayIntentValue`, `CrossCommunityIntent`, `TargetNotAllowed`, `SelectorNotAllowed`, `NonZeroValue`, `CalldataHashMismatch`, `CalldataNotAllowed`, `GasLimitOutOfBounds`, `OperationNotAllowed`, `SimulationFailed`, `PreflightInputDenied`, `DuplicateSubmission`, `IntentMutationDenied`, `SubmissionFailed`, and `ChargeFailed`. When the denial is the C-07 `RelayerNotAllowed`, the C-04 or C-07 `NotActiveMember`, a C-07 budget error, a C-10 error, or a C-02 or C-08 target error, that owner code is carried unchanged and is not replaced by a C-20 code. | Each condition returns its stable code; a message-text change does not change a code; owner codes are preserved; no failure is classified by string matching; the C-20 code set is closed. | Planned unit and surface test `test_relayer_066_stable_codes` (RELAYER-066). |
| RELAYER-067 | C-20 must not define, rename, reorder, or reinterpret a C-10, C-07, C-04, C-09, C-13, C-02, or C-08 error. A C-10 validation error, a Funding charge error, a C-13 binding error, a token or governance error, and any owner error that reaches the relayer must be surfaced with its owner code, fields, and raw revert data where applicable. C-20 may add a preflight category and code for a check it performs, but it must not replace an owner error with a C-20 error. | Each owner error appears unchanged; a C-20 wrapper does not replace it; fields and raw revert data are preserved; a preflight category may accompany a C-20 check but not replace a C-10, C-07, C-13, C-02, or C-08 error. | Planned unit and negative test `test_relayer_067_error_passthrough` (RELAYER-067). |
| RELAYER-068 | When more than one C-20 error condition holds outside the preflight order, the first failing stage must determine the error in this order: C-10 validity, intent binding, idempotency, preflight state, submission, confirmation, and charge. Within each stage, the stage's own precedence applies. A duplicate must not be reported as a budget failure, and a Funding charge error must not be reported as a preflight error. | Each single failure produces its error; overlapping failures follow the stage order; a duplicate with a bad budget reports the duplicate; a Funding charge error after a passing preflight reports the Funding error; no stage is skipped. | Planned unit and fuzz test `test_relayer_068_error_precedence` (RELAYER-068). |
| RELAYER-069 | Any denial of a new sponsored submission that prevents the sponsored transaction, including a preflight denial, a retry of a `failed` record whose policy is exhausted reported as `SubmissionFailed`, or a submission failure, must return a typed fallback signal that tells the wallet that sponsorship is unavailable and that a self-paid transaction remains allowed. A duplicate of a `received`, `submitted`, or `confirmed` record must return the existing record state and must not report the sponsorship as unavailable. A Funding charge failure after a confirmed submission is an operator outcome and must not be reported as a sponsorship denial. C-28 owns the user experience; C-20 must not block, disable, or mutate the member or relayer. | Each new-submission denial carries the fallback signal; a duplicate of an in-progress or confirmed record returns its state and no fallback; a charge failure after confirmation carries the charge error and no fallback signal; the member and relayer state are unchanged; no block or flag is persisted; C-28 can present the denial and offer self-paid; a later valid sponsorship is not prevented. | Planned unit and integration test `test_relayer_069_fallback_signal` (RELAYER-069). |
| RELAYER-070 | The relayer must not submit, sign, or pay for a self-paid transaction. A self-paid path is outside C-20 and is owned by the wallet and C-28. A denied sponsorship must not consume budget, usage, or a charge key, and must not create a persistent denial state. | The relayer exposes no self-paid submission; a denial consumes no budget, usage, or key; no persistent denial record exists; the member can submit a self-paid transaction outside the relayer; a later sponsorship succeeds when the cause is removed. | Planned unit and integration test `test_relayer_070_no_self_paid` (RELAYER-070). |

### Observability and boundaries

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| RELAYER-071 | The relayer must emit structured logs, metrics, and alerts for preflight denials by code, submissions, confirmations, failures, retries, charge outcomes, and latency. Logs must never contain a private key, mnemonic, signed payload, signature, alias, or proposal content; a member or relayer address may appear only as an opaque hash or when an approved ADR permits it. Metrics and alerts must not contain private data. | Each event is observable with its stable code and hash; a scan finds no private key, mnemonic, signed payload, signature, alias, or proposal content in logs or metrics; an address appears only as a hash unless an ADR permits otherwise; alerts fire on repeated failures and charge failures. | Planned unit and observability test `test_relayer_071_observability` (RELAYER-071). |
| RELAYER-072 | C-07 owns the funding pool, membership gate, relayer allowlist, per-transaction cap, per-member rate limit, rate-limit period, budget, charge, accounting, reconciliation, errors, and events. C-20 must consume those rules, must not redefine or bypass them, and must present only the authenticated relayer, member, charge key, and actual gas cost to Funding. | No C-20 rule defines a funding limit, membership gate, allowlist mutation, charge accounting, or Funding event; C-20 presents only the four charge inputs; a C-07 denial is surfaced unchanged; a C-20 preflight does not reserve or mutate Funding. | Planned boundary and review test `test_relayer_072_c07_boundary` (RELAYER-072). |
| RELAYER-073 | C-10 owns the domain, envelope, payload type declaration rules, canonical encoding, signature, nonce, deadline, and replay. C-20 must declare the `RelayIntent` fields and apply C-10, but must not redefine the domain, envelope, signature scheme, nonce scope, deadline rule, or replay behavior. | The C-10 domain and envelope are used unchanged; C-20 adds no nonce, deadline, signature, or replay rule; a C-10 denial is surfaced unchanged; the intent type declaration cites C-10. | Planned boundary and review test `test_relayer_073_c10_boundary` (RELAYER-073). |
| RELAYER-074 | C-13 owns domain types, `Result`, typed errors, generated bindings, deployment registry, and versioning. C-20 must consume them through public exports, including the factory and consumer bindings defined by SDKCORE-097, and must not define a hand-written binding, a duplicate domain type, a new protocol error, or a versioning rule. C-20 must not use `any` in a public boundary, `@ts-ignore` or `@ts-expect-error` without an approved ADR, a deep import into a package, `eval`, or dynamic code execution. C-20 must not add a runtime dependency without an approved ADR. | C-20 imports C-13 public exports only; no hand-written ABI binding or duplicate domain type exists; a version mismatch is the C-13 failure; no C-20 protocol error or versioning rule exists; a source scan finds no `any` in a public boundary, no suppression without an ADR, no deep import, no dynamic execution, and no unapproved runtime dependency. | Planned boundary and surface test `test_relayer_074_c13_boundary` (RELAYER-074). |
| RELAYER-075 | C-09 owns the relayer allowlist action and the funding configuration bounds; C-04 owns active membership. C-20 must not add, remove, or infer an allowlist entry, change a funding bound, mutate membership, or define an active-status rule. | C-20 contains no allowlist mutation, funding-bound change, membership mutation, or active-status definition; it reads those states and denies through the owner code; a fixture that writes one is rejected. | Planned boundary and access-control test `test_relayer_075_c09_c04_boundary` (RELAYER-075). |
| RELAYER-076 | C-02 and C-08 own the token and governance trusted-forwarder actor resolution through TOKEN-091–TOKEN-102 and GOVERNANCE-089–GOVERNANCE-100; C-21 owns wallet keys, derivation, custody, and signing; C-28 owns the wallet sponsorship UX, denial notice, and self-paid screen; C-32 owns the local stack; C-33 owns deployment artifacts; C-34 owns CI gates; C-35 owns E2E scenarios. C-20 must not define token or governance actor resolution, key custody, signing, UI, local-stack composition, artifact schema, CI configuration, or E2E fixtures. | C-20 contains no token or governance actor-resolution definition, key custody, signing, wallet UI, local-stack, artifact-schema, CI-gate, or E2E definition; each concern is linked to its owner; a fixture that duplicates one fails review. | Planned boundary and review test `test_relayer_076_other_boundaries` (RELAYER-076). |

## Errors and events

### Errors

C-20 defines the following service errors. They are not protocol errors and must not be emitted on chain. Each denial is typed, carries the stable code, and leaves the member, relayer, Funding, and target state unchanged unless the error occurs after a submission; a post-submission charge failure is the case where the relayer bears an unpaid cost.

| Error | Raised when | State after denial |
|---|---|---|
| `UnsupportedMechanism` | A request asks for ERC-4337, a paymaster, a bundler, a UserOperation, a raw signed transaction, or another mechanism. | No submission, record, nonce, or charge. |
| `ConsumerUnavailable` | The factory `intentConsumerOf(community)` read returns no consumer, the resolved consumer has no code or cannot be called, or it does not expose the nonce-used read required by RELAYER-033. A C-13 deployment or version failure is surfaced as the C-13 error and is not wrapped as `ConsumerUnavailable`. | No submission, record, nonce, or charge. |
| `InvalidRelayIntentType` | The payload type string is not the declared `RelayIntent` type, or a runtime payload uses an excluded type. | No submission, record, nonce, or charge. |
| `InvalidRelayIntent` | The inner payload is not structurally decodable as exactly the seven declared fields. | No submission, record, nonce, or charge. |
| `InvalidRelayIntentValue` | A field is not in its C-13 canonical form or numeric domain. | No submission, record, nonce, or charge. |
| `CrossCommunityIntent` | `community` and `target` do not belong to the same community. | No submission, record, nonce, or charge. |
| `TargetNotAllowed` | The target is not the community token or governance contract. | No submission, record, nonce, or charge. |
| `SelectorNotAllowed` | The selector is not allowed for the declared target. | No submission, record, nonce, or charge. |
| `NonZeroValue` | The native `value` is non-zero. | No submission, record, nonce, or charge. |
| `CalldataHashMismatch` | The calldata hash does not match the exact C-13 encoding. | No submission, record, nonce, or charge. |
| `CalldataNotAllowed` | The operation is arbitrary, batched, delegated, self-calling, a fallback, an upgrade, or otherwise outside the closed operation set. | No submission, record, nonce, or charge. |
| `GasLimitOutOfBounds` | The signed gas limit is zero, above the configured maximum, above the block gas limit, or below the estimate. | No submission, record, nonce, or charge. |
| `OperationNotAllowed` | The operation is not one of the five allowed operations or attempts a direct denied effect. | No submission, record, nonce, or charge. |
| `SimulationFailed` | The exact preflight simulation reverts. | No submission, record, nonce, or charge; the raw revert data is preserved. |
| `PreflightInputDenied` | A caller-supplied membership, allowlist, budget, nonce override, chain ID override, consumer override, or gas override conflicts with chain state or the signed envelope. | No submission, record, nonce, or charge. |
| `DuplicateSubmission` | The user-operation hash matches a non-failed record. | No second submission or charge; the existing record is unchanged. |
| `IntentMutationDenied` | The submission differs from the validated signed intent. | No submission, record, nonce, or charge. |
| `SubmissionFailed` | A terminal submission failure occurs, or the retry policy is exhausted. | The record becomes `failed`; no retry under the same hash; no charge for an unincluded transaction. |
| `ChargeFailed` | The relayer cannot deliver the charge or a non-Funding charge failure occurs. A Funding charge denial is surfaced as its C-07 error, not as `ChargeFailed`. | The idempotency record remains `confirmed`; the relayer bears the unpaid cost; a failed charge may be retried under RELAYER-062. |

C-10 errors are surfaced unchanged and are defined by C-10: `UnsupportedPayloadType`, `InvalidPayload`, `InvalidPayloadType`, `InvalidDomain`, `InvalidDeadline`, `ExpiredPayload`, `InvalidPayloadHash`, `InvalidSignatureFormat`, `InvalidSignature`, `ZeroSigner`, `DuplicateSigner`, `SignerSetMismatch`, and `NonceAlreadyUsed`. C-07 errors are surfaced unchanged and are defined by C-07: `ReentrantCallDenied`, `ZeroAmount`, `RelayerNotAllowed`, `NotActiveMember`, `DuplicateSponsorship`, `AmountExceedsCap`, `MemberLimitExceeded`, and `InsufficientBudget`. C-02, C-04, C-08, and C-09 errors remain owned by those specs. C-13 deployment-not-found, community-not-found, and version-mismatch errors are surfaced unchanged. C-20 must not replace a C-10, C-07, C-13, C-02, or C-08 error with a C-20 error.

### Events

C-20 defines no on-chain event and no protocol event. The intent consumer emits the events that record its nonce consumption and the authorized effect; those events are owned by the intent-consumer contract spec. Funding emits `NativeDeposit`, `SponsorshipCharged`, and `FundingReconciled`; those events are owned by C-07. C-20's idempotency records, structured logs, metrics, and alerts are operational data, not protocol events. A preflight denial and a duplicate emit no on-chain event.

## Invariants

1. **Mechanism isolation.** Every sponsored submission uses the EIP-712 meta-transaction and the per-community intent consumer; no ERC-4337 or raw-transaction path exists. See RELAYER-001 and RELAYER-002.
2. **No custody.** The relayer holds only its operational gas key and never user funds, user keys, or mnemonics. See RELAYER-003.
3. **Unchanged intent.** The relayer submits the signed intent and signature byte-identically and decides no protocol rule. See RELAYER-004 and RELAYER-031.
4. **Canonical intent.** Every accepted intent has the exact type string, ordered fields, canonical values, one member signer, one verifying contract, and a calldata hash over the exact encoding. See RELAYER-007 through RELAYER-019.
5. **Closed operations.** Only token transfer, token approve, governance creation, governance vote, and governance execution are allowed; no arbitrary target, selector, calldata, batch, delegatecall, self-call, fallback, or upgrade exists. See RELAYER-020 through RELAYER-027.
6. **Real relayer identity.** Funding receives the relayer's configured operational address, never a user-supplied identity, and the member signature never authenticates the relayer. See RELAYER-028 through RELAYER-030.
7. **Membership gate.** Every sponsored member is active at preflight and at the charge's execution point. See RELAYER-035 and C-07.
8. **Allowlist gate.** Every sponsored submission uses an allowed relayer; an empty allowlist denies every sponsorship. See RELAYER-030, RELAYER-036, and C-07.
9. **Preflight before submission.** C-10 validity, intent binding, target, selector, value, gas, membership, allowlist, budget, cap, rate, and simulation are checked before broadcast, with no side effect. See RELAYER-032 through RELAYER-043.
10. **Idempotency.** A user-operation hash has one record, at most one confirmed submission, and at most one successful charge; retries and replacements reuse the same hash and charge key. See RELAYER-044 through RELAYER-052.
11. **Only idempotency records.** The relayer persists no signed payload, signature, private key, mnemonic, user funds, or full calldata. See RELAYER-048.
12. **Actual cost.** The charge is the total native gas cost actually debited for the included transaction, including a transaction whose target operation reverts. See RELAYER-058 and RELAYER-059.
13. **No reservation.** Preflight and submission create no Funding reservation or pending charge; Funding rechecks at the charge's execution point. See RELAYER-032, RELAYER-037, and C-07.
14. **Fallback.** Every denial of a new submission that prevents the sponsored transaction returns a typed fallback signal and never blocks a self-paid transaction; a duplicate of an in-progress or confirmed record returns its state, and a post-confirmation charge failure is an operator outcome and is not a sponsorship denial. See RELAYER-069 and RELAYER-070.
15. **Boundaries.** C-07 owns funding policy and charge; C-10 owns signed-payload validity; C-13 owns types and bindings; C-09 and C-04 own the allowlist and active status; C-21 and C-28 own keys and wallet UX; C-32 through C-35 own infrastructure, artifacts, CI, and E2E. See RELAYER-072 through RELAYER-076.
16. **Replay denial.** A used nonce or an expired deadline is denied under C-10 before any submission; C-20 does not add, replace, or bypass the nonce or deadline. See RELAYER-019 and RELAYER-033.

## Deterministic examples

Native amounts are in wei. Community `C` has token `T`, governance `G`, membership `M`, treasury `Tr`, and funding pool `F`. The intent consumer is `X`. `A` is an active member of `C`; `B` is an inactive member of `C`; `O` is an outsider. `R1` is an allowed relayer in `C`; `R2` is not allowed in `C`. The `C` configuration is cap `1,000,000`, per-member limit `2,500,000`, period `86,400` seconds, and budget `10,000,000`. Chain `10`; the community address is `C`; the verifying contract is `X`; domain name `Rust`, version `1`. The `C-10` nonce is `n`; the deadline is `d`; time is Unix seconds. `H1 = keccak256(canonical transfer(B, 100))`; `H2 = keccak256(canonical approve(O, 50))`.

### Example 1: valid sponsorship

Inputs:

- `A` signs a `RelayIntent(A, C, T, transfer, 0, H1, 200000)` with nonce `7` and deadline `1,000,000`; block timestamp `999,999`.
- `R1` is allowed; `A` is active; the estimated maximum charge is `240,000`, within the cap, the member limit, and the budget; the simulation succeeds.
- The transaction is included with gas used `120,000` and effective gas price `2` wei; the actual gas cost is `240,000`.

Result:

- Preflight passes; the record moves `received` to `submitted` to `confirmed`.
- The user-operation hash is the C-10 digest; the charge key is that hash.
- Funding charges `240,000`; `A` usage becomes `240,000`; the budget becomes `9,760,000`.
- One `SponsorshipCharged` is emitted by Funding with the charge key, `A`, `R1`, `240,000`, and the resulting `accountedBalance`.
- C-20 emits no on-chain event.

### Example 2: invalid signature

Inputs:

- The Example 1 intent is signed by `O` instead of `A`; `R1` is allowed; the deadline is valid; nonce `7` is unused.

Result:

- C-10 recovers `O`, which differs from `member = A`, and denies with `SignerSetMismatch`.
- No record, transaction, gas, nonce consumption, or charge occurs.
- The result carries the C-10 error and the fallback signal.

### Example 3: expired deadline

Inputs:

- The Example 1 intent has deadline `1,000,000`; the block timestamp is `1,000,001`.

Result:

- C-10 denies with `ExpiredPayload`.
- No record, transaction, gas, nonce consumption, or charge occurs.
- The result carries the C-10 error and the fallback signal.

### Example 4: reused nonce

Inputs:

- The Example 1 intent with nonce `7` has already succeeded in scope `(10, X, RelayIntent type, {A})`.
- The identical intent and signature are presented again.

Result:

- C-10 denies with `NonceAlreadyUsed`.
- The existing record is unchanged; no second transaction, gas, or charge occurs.

### Example 5: denied target

Inputs:

- `A` signs `RelayIntent(A, C, Tr, selector, 0, H1, 200000)` with a valid signature, nonce `8`, and a valid deadline.

Result:

- `Tr` is not the token or governance contract; preflight denies with `TargetNotAllowed`.
- No record, transaction, gas, nonce consumption, or charge occurs.

### Example 6: inactive member

Inputs:

- `B` signs a valid `RelayIntent(B, C, T, transfer, 0, H1, 200000)`; `B` is inactive.

Result:

- Preflight reads C-04 and denies with the C-04 and C-07 `NotActiveMember` error surfaced unchanged.
- No record, transaction, gas, nonce consumption, or charge occurs.

### Example 7: relayer not allowlisted

Inputs:

- `A` signs the Example 1 intent; `R2` attempts the submission; `R2` is not on the `C` allowlist.

Result:

- Preflight denies with the C-07 `RelayerNotAllowed` error surfaced unchanged.
- No record, transaction, gas, nonce consumption, or charge occurs.
- A later submission by `R1` under the same intent is not blocked by `R2`'s denial.

### Example 8: cap and budget denial

Inputs:

- Case A: the estimated maximum charge is `1,200,000`, above the `1,000,000` cap.
- Case B: the budget is `0` and the estimated maximum charge is `240,000`.

Result:

- Case A is denied with `AmountExceedsCap`.
- Case B is denied with `InsufficientBudget`.
- Neither case creates a record, transaction, gas, nonce consumption, or charge.

### Example 9: duplicate submission

Inputs:

- Example 1 has succeeded and its record is `confirmed`.
- The identical signed intent and signature are presented again.

Result:

- The user-operation hash matches the `confirmed` record; the duplicate is denied with `DuplicateSubmission` and returns the confirmed state.
- No second transaction, gas, nonce consumption, or charge occurs; the original charge stands.
- Because the existing record is `confirmed`, the result carries no fallback signal; sponsorship already succeeded.

### Example 10: target operation reverts

Inputs:

- A valid intent is submitted; the transaction is included; the token transfer reverts inside the target; gas used is `80,000`; effective gas price is `2` wei; the actual gas cost is `160,000`.

Result:

- The record moves to `confirmed` because the transaction was included and gas was consumed.
- Funding charges `160,000`; `A` usage becomes `160,000`; the budget becomes `9,840,000`.
- The revert does not make the sponsorship free.

### Example 11: replacement

Inputs:

- A valid intent is broadcast with transaction hash `0xaaa` and EVM account nonce `5`; the first transaction is dropped.
- A replacement with the same signed intent, the same EVM account nonce `5`, and transaction hash `0xbbb` is included; gas used is `100,000`; effective gas price is `2` wei; the actual gas cost is `200,000`.

Result:

- The user-operation hash and charge key are unchanged; one record contains both transaction hashes.
- No charge is presented for `0xaaa`; Funding charges `200,000` for `0xbbb` once.
- The record becomes `confirmed`.

### Example 12: denied sponsorship and fallback

Inputs:

- Any new-submission denial from Example 2 through Example 8, or a submission failure, occurs for the member named in that example.

Result:

- The result carries the stable denial code and the fallback signal.
- No budget, usage, charge key, or persistent denial state changes.
- The member may submit a self-paid transaction outside the relayer; C-28 owns the notice and confirmation.
- A later valid sponsorship by that member is allowed when the cause is removed.

## Open decisions

No C-20 behavior is open. The selected mechanism, intent, allowed operations, authentication, preflight, idempotency, submission, charge, errors, and fallback are fixed by RELAYER-001 through RELAYER-076.

The intent-consumer contract spec and ADR-0003 are accepted on 2026-12-08 and are required dependencies, not C-20 open decisions. The token and governance amendments are normative in the accepted C-02 and C-08 specs as TOKEN-091–TOKEN-102 and GOVERNANCE-089–GOVERNANCE-100. C-20 is accepted on 2026-12-08. The consumer spec declares the `nonceUsed` read that RELAYER-033 consumes (FACTORY-102). The relayer resolves the consumer through the factory `intentConsumerOf(community)` read (FACTORY-094) using the C-13 generated factory binding and the factory address from C-33, and submits through the C-13 generated consumer binding; the accepted C-13 `CommunityDeployment` view is not changed and C-20 does not depend on it. C-33 is a deployment artifact follow-up, not a C-20 behavior; C-20's acceptance does not depend on a concrete C-33 artifact, but deployment must not proceed until C-33 records the factory and consumer implementation addresses (FACTORY-111). C-13 defines the consumer and factory bindings in SDKCORE-097. RELAYER-001, RELAYER-005, RELAYER-010, and RELAYER-033 are verifiable against the accepted consumer spec, ADR-0003, C-11 FACTORY-113, and SDKCORE-097. C-20 cites those documents and does not define the consumer's on-chain validation, nonce registry, member attribution, trust surface, atomicity, or effect.

## Test map

All tests are planned; none exists yet. The test column in the requirements table is the authoritative mapping from each requirement to at least one test. The tests below run against fixtures and Anvil; unit tests make no live network call.

| Planned test | Requirement IDs | Type | Status |
|---|---|---|---|
| `test_relayer_001_mechanism_and_consumer` | RELAYER-001 | Unit, review | Planned |
| `test_relayer_002_no_alternative_mechanism` | RELAYER-002 | Unit | Planned |
| `test_relayer_003_no_custody` | RELAYER-003 | Unit, security | Planned |
| `test_relayer_004_submit_unchanged` | RELAYER-004 | Unit, review | Planned |
| `test_relayer_005_consumer_resolution` | RELAYER-005 | Unit, integration | Planned |
| `test_relayer_006_consumer_boundary` | RELAYER-006 | Review, boundary | Planned |
| `test_relayer_007_type_string` | RELAYER-007 | Unit, declaration conformance | Planned |
| `test_relayer_008_intent_structure` | RELAYER-008 | Unit, negative | Planned |
| `test_relayer_009_canonical_values` | RELAYER-009 | Unit, boundary | Planned |
| `test_relayer_010_verifying_contract` | RELAYER-010 | Unit, integration | Planned |
| `test_relayer_011_signer_set_and_signature` | RELAYER-011 | Unit, negative | Planned |
| `test_relayer_012_member_signer_equality` | RELAYER-012 | Unit, negative | Planned |
| `test_relayer_013_community_binding` | RELAYER-013 | Unit, integration | Planned |
| `test_relayer_014_target_set` | RELAYER-014 | Unit, access control | Planned |
| `test_relayer_015_selector_set` | RELAYER-015 | Unit, access control | Planned |
| `test_relayer_016_zero_native_value` | RELAYER-016 | Unit, boundary | Planned |
| `test_relayer_017_calldata_hash` | RELAYER-017 | Unit, negative | Planned |
| `test_relayer_018_gas_limit` | RELAYER-018 | Unit, boundary | Planned |
| `test_relayer_019_envelope_only` | RELAYER-019 | Unit, boundary | Planned |
| `test_relayer_020_closed_operation_set` | RELAYER-020 | Unit, fuzz | Planned |
| `test_relayer_021_token_transfer` | RELAYER-021 | Unit, integration | Planned |
| `test_relayer_022_token_approve` | RELAYER-022 | Unit, integration | Planned |
| `test_relayer_023_governance_create` | RELAYER-023 | Unit, integration | Planned |
| `test_relayer_024_governance_vote` | RELAYER-024 | Unit, integration | Planned |
| `test_relayer_025_governance_execute` | RELAYER-025 | Unit, integration | Planned |
| `test_relayer_026_denied_effects` | RELAYER-026 | Unit, access control | Planned |
| `test_relayer_027_no_arbitrary_calldata` | RELAYER-027 | Unit, negative | Planned |
| `test_relayer_028_relayer_identity` | RELAYER-028 | Unit, integration | Planned |
| `test_relayer_029_no_user_supplied_identity` | RELAYER-029 | Unit, negative | Planned |
| `test_relayer_030_allowlist_authority` | RELAYER-030 | Unit, access control | Planned |
| `test_relayer_031_byte_exact_submission` | RELAYER-031 | Unit, invariant | Planned |
| `test_relayer_032_preflight_no_side_effects` | RELAYER-032 | Unit, invariant | Planned |
| `test_relayer_033_c10_preflight` | RELAYER-033 | Unit, negative | Planned |
| `test_relayer_034_intent_binding` | RELAYER-034 | Unit, fuzz | Planned |
| `test_relayer_035_membership_preflight` | RELAYER-035 | Unit, integration | Planned |
| `test_relayer_036_allowlist_preflight` | RELAYER-036 | Unit, access control | Planned |
| `test_relayer_037_budget_preflight` | RELAYER-037 | Unit, boundary | Planned |
| `test_relayer_038_simulation` | RELAYER-038 | Integration | Planned |
| `test_relayer_039_gas_and_value` | RELAYER-039 | Unit, boundary | Planned |
| `test_relayer_040_preflight_precedence` | RELAYER-040 | Unit, fuzz | Planned |
| `test_relayer_041_preflight_denial_inert` | RELAYER-041 | Unit, invariant | Planned |
| `test_relayer_042_typed_preflight_failure` | RELAYER-042 | Unit, negative | Planned |
| `test_relayer_043_preflight_inputs` | RELAYER-043 | Unit, access control | Planned |
| `test_relayer_044_user_operation_hash` | RELAYER-044 | Unit, golden vector | Planned |
| `test_relayer_045_duplicate` | RELAYER-045 | Unit, integration | Planned |
| `test_relayer_046_retry` | RELAYER-046 | Unit, invariant | Planned |
| `test_relayer_047_states` | RELAYER-047 | Unit, invariant | Planned |
| `test_relayer_048_idempotency_record` | RELAYER-048 | Unit, security | Planned |
| `test_relayer_049_replacement` | RELAYER-049 | Unit, integration | Planned |
| `test_relayer_050_recovery` | RELAYER-050 | Integration, recovery | Planned |
| `test_relayer_051_exactly_once` | RELAYER-051 | Unit, invariant | Planned |
| `test_relayer_052_charge_key` | RELAYER-052 | Unit, integration | Planned |
| `test_relayer_053_transaction_construction` | RELAYER-053 | Unit, integration | Planned |
| `test_relayer_054_gas_estimate` | RELAYER-054 | Unit, boundary | Planned |
| `test_relayer_055_single_broadcast` | RELAYER-055 | Unit, integration | Planned |
| `test_relayer_056_receipt` | RELAYER-056 | Integration | Planned |
| `test_relayer_057_confirmation_policy` | RELAYER-057 | Integration | Planned |
| `test_relayer_058_actual_gas_cost` | RELAYER-058 | Integration, golden vector | Planned |
| `test_relayer_059_internal_revert_charged` | RELAYER-059 | Integration | Planned |
| `test_relayer_060_dropped_and_replaced` | RELAYER-060 | Integration | Planned |
| `test_relayer_061_charge_after_confirmation` | RELAYER-061 | Integration | Planned |
| `test_relayer_062_funding_errors` | RELAYER-062 | Unit, integration | Planned |
| `test_relayer_063_no_double_charge` | RELAYER-063 | Unit, integration | Planned |
| `test_relayer_064_submission_failure` | RELAYER-064 | Unit, integration | Planned |
| `test_relayer_065_result_contract` | RELAYER-065 | Unit | Planned |
| `test_relayer_066_stable_codes` | RELAYER-066 | Unit, surface | Planned |
| `test_relayer_067_error_passthrough` | RELAYER-067 | Unit, negative | Planned |
| `test_relayer_068_error_precedence` | RELAYER-068 | Unit, fuzz | Planned |
| `test_relayer_069_fallback_signal` | RELAYER-069 | Unit, integration | Planned |
| `test_relayer_070_no_self_paid` | RELAYER-070 | Unit, integration | Planned |
| `test_relayer_071_observability` | RELAYER-071 | Unit, observability | Planned |
| `test_relayer_072_c07_boundary` | RELAYER-072 | Review, boundary | Planned |
| `test_relayer_073_c10_boundary` | RELAYER-073 | Review, boundary | Planned |
| `test_relayer_074_c13_boundary` | RELAYER-074 | Review, surface | Planned |
| `test_relayer_075_c09_c04_boundary` | RELAYER-075 | Review, access control | Planned |
| `test_relayer_076_other_boundaries` | RELAYER-076 | Review, boundary | Planned |
| `test_relayer_invariants` | RELAYER-001–RELAYER-076 | Invariant | Planned |

## References

- [Docs constitution](../../constitution.md)
- [Spec conventions](../README.md)
- [Glossary](../../glossary.md)
- [Clarification log](../../clarification-log.md)
- [Capability map](../capability-map.md)
- [`services/relayer/constitution.md`](../../../services/relayer/constitution.md)
- [`contracts/shared/constitution.md`](../../../contracts/shared/constitution.md)
- [`contracts/token/constitution.md`](../../../contracts/token/constitution.md)
- [`contracts/membership/constitution.md`](../../../contracts/membership/constitution.md)
- [`contracts/governance/constitution.md`](../../../contracts/governance/constitution.md)
- [`contracts/funding/constitution.md`](../../../contracts/funding/constitution.md)
- [`contracts/factory/constitution.md`](../../../contracts/factory/constitution.md)
- [Funding and gas sponsorship](../C-07-funding-sponsorship/spec.md) (C-07)
- [Signed payloads](../C-10-shared-signed-payloads/spec.md) (C-10)
- [SDK core bindings](../C-13-sdk-core-bindings/spec.md) (C-13)
- [Governance proposals](../C-08-governance-proposals/spec.md) (C-08, trusted forwarder amendment)
- [Governance actions](../C-09-governance-actions/spec.md) (C-09)
- [Token ERC-20 surface](../C-02-token-erc20/spec.md) (C-02, trusted forwarder amendment)
- [Membership registry](../C-04-membership-registry/spec.md) (C-04)
- [Intent consumer for sponsored submission](../C-11x-factory-relay-intent-consumer/spec.md) (FACTORY-093–FACTORY-112)
- [Factory community creation](../C-11-factory-community-creation/spec.md) (C-11, FACTORY-113)
- [ADR-0003: Trusted forwarder intent consumer](../../adr/0003-relay-intent-consumer.md)
- [Key flows](../../architecture/flows.md)
- [Off-chain architecture](../../architecture/offchain.md)
- [Security and trust boundaries](../../architecture/security.md)
- [Architecture decisions](../../architecture/decisions.md)
- Planned wallet specs: `C-21-wallet-core-keys-and-signing/spec.md` (C-21), `C-28-wallet-sponsorship/spec.md` (C-28)
