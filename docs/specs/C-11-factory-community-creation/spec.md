# Factory community creation

**Status:** accepted
**Area:** `FACTORY`
**Requirement IDs:** FACTORY-001–FACTORY-047, FACTORY-113
**Last updated:** 2026-12-08

## Context

C-11 defines the three-party ceremony and the atomic creation of one Demurrage community. C-10 is accepted and owns the EIP-712 domain, the `RustPayload` envelope, canonical encoding, ECDSA validation, nonce scope, deadline, and replay denial. This spec applies those rules to the ceremony; it does not redefine them.

The ceremony signs one inner payload, `CommunityConfig`. The payload fixes the community's name, symbol, initial rust rate, exactly three initial members with aliases and approved values, the five governance parameters, the three funding parameters, and the initial relayer allowlist. The EIP-712 `hashStruct` of `CommunityConfig` is the ceremony config hash and the envelope's `payloadHash`. The nonce and deadline live only in the envelope.

The three signers are the three initial members. The factory deploys the token, membership, treasury, and governance contracts, wires their authorizations, writes the three initial members, performs the initial mint, registers the community with funding, requests the C-12 genesis gas allocation for the new funding pool (the C-12 genesis gas treasury transfers it), and appends one registry entry. The whole creation is atomic. The factory has no owner, admin, upgrade, pause, or post-creation role.

The intent-consumer contract spec [`C-11x-factory-relay-intent-consumer/spec.md`](../C-11x-factory-relay-intent-consumer/spec.md) extends the atomic creation with a per-community consumer deployment and wiring. C-11's registry entry, `CommunityCreated` event, event order, and factory authority rules remain unchanged; the consumer has a separate factory read and mapping and no new FACTORY event.

Q-120 fixes the governance parameters in the config. Q-121 makes the community address the token address derived from the config hash and a fixed factory salt. Q-122 makes the creator the submitting signer. Q-123 denies global name and symbol uniqueness. C-12 owns the genesis amount, protocol owner, immutable range, and allocation economics; C-11 requires the factory's creation-time allocation request and the zero-balance skip.

This spec is accepted and normative as of 2026-12-08. No code, function name, storage layout, or library is prescribed.

## Scope and non-goals

**In scope**

- The `CommunityConfig` inner payload: exact type string, field order, canonical encoding, config hash, member entry order, allowlist order, and field validation.
- The ceremony: exactly three distinct signers, one shared envelope, one shared nonce, one deadline, and the factory as verifying contract.
- The creator: the submitting signer; no config field; no address effect.
- The community address: the token address derived with CREATE2 from the config hash and a fixed factory salt.
- The atomic deployment and wiring of token, membership, treasury, governance, and funding registration.
- The three initial members, the initial mint, the initial token metadata and rust rate, and the initial governance, treasury, and funding state.
- The factory's creation-time request for the C-12 genesis gas allocation and the zero-balance skip.
- The append-only registry: `CommunityCreated`, count, lookup by index, lookup by address, and permissionless reads.
- Denials, errors, events, invariants, deterministic examples, and the planned test map.

**Non-goals**

- C-10 domain, envelope, type hash, canonical encoding, signature, nonce, deadline, and replay. They are applied, not restated.
- C-04 alias, status, approved value, rejoin, and queries; C-05 post-creation add, change, and removal.
- C-06 custody, spend, accounting, and sync; C-07 sponsorship, caps, limits, period, allowlist mechanics, and accounting; C-08 proposal lifecycle, voting, threshold, and execution; C-09 allowed proposal types, payloads, bounds, and post-creation changes.
- C-01 rust formula, piecewise rate changes, and settlement; C-02 transfer and allowance surface; C-03 mint and burn mechanics and burn allocation.
- C-12 genesis amount, protocol owner, immutable range, allocation economics, and the genesis gas treasury's internal behavior. C-11 requires only the factory's request and the zero-balance skip; the allocation is a native deposit under FUNDING-007 and does not change the community config, the initial token supply, or the registry entry.
- Wallet, QR, SDK, dashboard, indexer, API, and E2E behavior (C-16, C-20, C-24, C-27, C-31, C-35).
- Implementation: clones, init code, storage layout, function names, libraries, and code.

## Actors and permissions

| Actor | Allowed | Denied |
|---|---|---|
| Ceremony signer | Sign the `CommunityConfig` envelope; be one of the three initial members; submit the creation when chosen as creator | Sign a different envelope from the other signers; create a community without the other two signatures; retain a post-creation privilege |
| Creator (submitter) | Submit the creation transaction and pay its gas; be recorded as creator | Submit without being one of the three recovered signers; change the config hash, community address, or initial state after signing; exercise any post-creation privilege |
| Factory | Verify the ceremony; deploy and wire the modules; write the three initial members; perform the initial mint; register funding; request the C-12 genesis allocation during creation; append the registry entry; serve permissionless registry and factory salt reads | Mint, burn, spend, vote, mutate membership, change configuration, request a genesis allocation, or alter the registry after creation; act as owner, admin, upgrade authority, or pause authority |
| Membership | Accept the factory's three initial registrations during creation; enforce C-04 on the initial records | Accept a fourth initial member or a factory mutation after creation |
| Token | Accept the factory's creation-time initialization and initial mint; register the treasury as rust-exempt | Accept a factory mint or any factory supply change after creation |
| Treasury | Hold only the community token; start at zero; accept governance-only spending after creation | Accept a factory spend, a native coin, or another ERC-20 as custody |
| Governance | Start with the five configured parameters and no proposals; mutate membership, spend treasury, and change allowed configuration through passed proposals after creation | Create a proposal during creation; accept a factory mutation after creation |
| Funding | Accept the factory's community registration and the C-12 genesis native deposit; enforce C-07 after creation | Give the factory ongoing control over the budget, limits, or allowlist |
| Genesis gas treasury | Transfer `min(owner-set amount, pool balance)` to the new funding pool at factory request; skip the transfer when `min(owner-set amount, pool balance)` is zero | Custody community tokens; mint, burn, or vote; transfer outside the factory request |
| Any address | Read the registry and the factory salt; verify the config hash off-chain; submit a valid creation only when it is one of the three signers | Create a community without the three signatures; mutate the registry |

## State and data

### CommunityConfig

The inner payload is the EIP-712 struct `CommunityConfig` with the following fields, in this order, and the referenced struct `MemberConfig`.

```text
CommunityConfig(string name,string symbol,uint256 rustRate,MemberConfig[3] members,uint256 approvalThreshold,uint256 votingDuration,uint256 proposalLimit,uint256 rollingWindow,uint256 creationCooldown,uint256 fundingTransactionCap,uint256 fundingMemberLimit,uint256 fundingRateLimitPeriod,address[] relayerAllowlist)MemberConfig(address member,string alias,uint256 approvedValue)
```

| Field | Type | Meaning |
|---|---|---|
| `name` | `string` | Token name; 1–64 bytes of valid UTF-8; immutable. |
| `symbol` | `string` | Token symbol; 1–16 ASCII bytes in `A–Z` or `0–9`; immutable. |
| `rustRate` | `uint256` | Initial annual nominal rust rate in `1e-18` units; 10% is `10^17`; non-negative. |
| `members` | `MemberConfig[3]` | Exactly three initial member entries, ascending by `member` address. |
| `approvalThreshold` | `uint256` | Initial governance approval threshold in percentage points. |
| `votingDuration` | `uint256` | Initial governance voting duration in seconds. |
| `proposalLimit` | `uint256` | Initial governance proposal limit per member per rolling window. |
| `rollingWindow` | `uint256` | Initial governance rolling window in seconds. |
| `creationCooldown` | `uint256` | Initial governance creation cooldown in seconds. |
| `fundingTransactionCap` | `uint256` | Initial per-transaction sponsorship cap in native-coin base units. |
| `fundingMemberLimit` | `uint256` | Initial per-member sponsorship limit in native-coin base units per window. |
| `fundingRateLimitPeriod` | `uint256` | Initial funding rate-limit window in seconds. |
| `relayerAllowlist` | `address[]` | Initial relayer allowlist, ascending, distinct, non-zero; may be empty. |

`MemberConfig` has the fields `address member`, `string alias`, and `uint256 approvedValue`, in that order. The alias is mandatory for every initial member and is valid under C-04; the approved value is positive and is a base-unit amount.

The payload must not contain a `nonce`, `deadline`, `creator`, `salt`, `decimals`, module address, genesis field, or any other field. The nonce and deadline are envelope fields under C-10. The community address is derived from the config hash and the fixed factory salt. Decimals are fixed at 18. Module addresses are deployment outputs. The genesis allocation is a native deposit owned by C-12.

### Config hash and ceremony envelope

| Item | Meaning |
|---|---|
| `configHash` | `hashStruct(CommunityConfig)`, computed under EIP-712 from the canonical type string and the field values. |
| `payloadType` | `keccak256(CommunityConfig type string)`. |
| `payloadHash` | The envelope field that must equal `configHash`. |
| Envelope | The C-10 `RustPayload(bytes32 payloadType,bytes32 payloadHash,uint256 nonce,uint256 deadline)`. |
| Domain | The C-10 domain with `name="Rust"`, `version="1"`, the chain ID read at verification, and `verifyingContract` equal to the factory. |
| Required signer set | The set of the three `members[i].member` addresses, compared as a set in ascending address order. |
| Signature count | Exactly three signatures. |
| Nonce | One shared `uint256` for the three signers; C-10 nonce scope and single use. |
| Deadline | One shared `uint256` Unix timestamp; C-10 validity. |

C-10 owns the envelope, domain, signature, nonce, deadline, and replay rules. This spec uses the terms and applies them; it does not redefine them.

### Community address and registry entry

| Item | Meaning |
|---|---|
| `factorySalt` | A fixed 32-byte deployment input of the factory. Any 32-byte value, including all-zero and all-ones, is allowed. It is not in the community config, is not chosen by the creator, is fixed for the factory's lifetime, and is exposed by a permissionless read. |
| `create2Salt` | `keccak256(configHash \|\| factorySalt)`. |
| Community address | The token address, equal to `keccak256(0xff \|\| factory \|\| create2Salt \|\| keccak256(initCode))[12..32]`, where `initCode` is fixed at factory deployment. It is the on-chain community identifier. |
| Registry entry | The tuple `(community, configHash, creator, membership, treasury, governance, funding, name, symbol)`, stored at a 0-based index. |
| `community` | The token address. |
| `creator` | The submitting signer. |
| `membership`, `treasury`, `governance`, `funding` | The deployed module addresses for the community; `funding` is the community's funding pool. |
| `name`, `symbol` | The immutable token metadata from the config. |

### Initial state

| Component | Initial state |
|---|---|
| Membership | Exactly the three signers, active, each with the configured alias and approved value; no fourth member; no member without an alias. |
| Token supply | Each member's balance equals their approved value; total supply equals the sum of the three approved values; treasury and factory hold zero; no other initial balance. |
| Token metadata | `name` and `symbol` from the config; `decimals` = 18; `rustRate` from the config; rate history starts at the creation timestamp; no rust before creation. |
| Governance | Zero proposals, zero votes, zero executions; the five governance parameters from the config. |
| Treasury | Token balance zero; `accountedBalance` zero; rust-exempt; wired to governance and token; no native coin or other ERC-20. |
| Funding | Registered with the cap, member limit, period, and allowlist from the config; cap, limit, and period positive; allowlist may be empty; native balance zero at registration; after creation, the native balance is the C-12 genesis allocation amount, or zero if `min(amount, pool balance)` is zero. The factory requests the allocation; the C-12 genesis gas treasury transfers it; the funding module records the deposit. |

## Requirements

### Config payload and hash

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| FACTORY-001 | The ceremony inner payload must be the EIP-712 struct `CommunityConfig` with exactly the type string and field order in [State and data](#communityconfig). It must not contain a `nonce`, `deadline`, `creator`, `salt`, `decimals`, module address, genesis field, or any other field. A payload with an added, removed, reordered, renamed, or retyped field is not `CommunityConfig` and is denied by C-10. | The exact type string produces the expected type hash; a payload with an extra, missing, reordered, renamed, or retyped field is not decodable as `CommunityConfig` and is denied; a payload carrying `nonce`, `deadline`, `creator`, `salt`, `decimals`, a module address, or a genesis field is denied. | Planned unit and declaration-conformance test `test_community_config_type` (FACTORY-001). |
| FACTORY-002 | `configHash` must be `hashStruct(CommunityConfig)`, where `typeHash = keccak256(UTF-8 type string)` and `hashStruct = keccak256(typeHash \|\| encodeData)`. `encodeData` must follow EIP-712: each atomic field is one 32-byte word; `name`, `symbol`, and each `alias` are `keccak256` of their UTF-8 bytes; `members` is `keccak256(hashStruct(member0) \|\| hashStruct(member1) \|\| hashStruct(member2))`; each `MemberConfig` is encoded in field order; `relayerAllowlist` is `keccak256(concat(32-byte address words))`, and an empty allowlist is `keccak256(0x)`. No field may be omitted, defaulted, or encoded twice. | A golden vector matches the expected `configHash`; changing one field changes the hash; an empty allowlist hashes to `keccak256(0x)`; an array of three members hashes each member's `hashStruct` and then the concatenation, matching the EIP-712 note that `SomeType[3]` encodes like three struct members; omitting the type hash or reordering fields produces a different hash. | Planned unit and golden-vector test `test_community_config_encoding` (FACTORY-002). |
| FACTORY-003 | The envelope `payloadHash` must equal the `configHash` recomputed from the decoded `CommunityConfig`; the envelope `payloadType` must equal `keccak256(CommunityConfig type string)`. The factory must recompute both and must not trust a hash or type supplied beside the payload. A mismatch is denied by C-10 `InvalidPayloadHash` or `InvalidPayloadType`; C-11 must not accept a config whose recomputed hash differs. | A valid config produces `payloadHash == configHash` and verifies; a caller-supplied hash that differs from the recomputed hash is denied; a caller-supplied type hash that differs is denied; the registry stores the recomputed hash, not a supplied one. | Planned unit and negative test `test_config_hash_binding` (FACTORY-003). |
| FACTORY-004 | The `members` field must contain exactly three entries. The three `member` addresses must be in ascending order as unsigned 160-bit integers. A payload with a different count is not structurally decodable as `MemberConfig[3]` and is denied by C-10 `InvalidPayload`. A non-ascending order is denied by C-11 `InvalidCommunityConfig`. A zero or duplicate member address is not an `InvalidCommunityConfig` case: a zero address cannot be a recovered signer and a duplicate address cannot match a three-signature set, so C-10 denies both with `SignerSetMismatch` when three signatures are supplied; if C-04 evaluates the config without C-10, the errors are `ZeroAddress` and `InvalidInitialMembers` respectively. | Three distinct ascending addresses are accepted; two or four entries are denied as `InvalidPayload`; a non-ascending order is denied as `InvalidCommunityConfig`; a zero member address is denied, with C-10 `SignerSetMismatch` when three signatures are supplied and C-04 `ZeroAddress` without C-10; a duplicate member address is denied, with C-10 `SignerSetMismatch` when three signatures are supplied and C-04 `InvalidInitialMembers` without C-10; no community is created. | Planned unit, boundary, and negative test `test_member_entries` (FACTORY-004). |
| FACTORY-005 | Each initial member must have a non-empty alias that is valid and unique under C-04, and a positive `approvedValue` in the token base-unit domain. The sum of the three approved values must not exceed the maximum representable total supply documented by C-03 TOKEN-073. The factory must use the C-04 initial-registration path and must propagate `InvalidInitialMembers` unchanged; it must not redefine alias, value, or sum rules. A zero member address is covered by FACTORY-004 and C-04 `ZeroAddress`, not by `InvalidInitialMembers`. | Three valid aliases and values create the community; a missing, invalid, or duplicate alias is denied with `InvalidInitialMembers`; a zero or out-of-domain value is denied with `InvalidInitialMembers`; a sum above the TOKEN-073 maximum is denied with `InvalidInitialMembers`; a zero member address is denied under FACTORY-004; no community is created on denial. | Planned integration and boundary test `test_initial_member_semantics` (FACTORY-005). |
| FACTORY-006 | The `relayerAllowlist` must be sorted in ascending address order, must contain no duplicate and no zero address, and is allowed to be empty. An unsorted list, a duplicate entry, or a zero entry is denied with `InvalidCommunityConfig`. An empty list is a valid config and must not block creation. A member address is allowed to appear in the allowlist; membership and relayer roles are independent. | An empty list is accepted; a sorted distinct non-zero list is accepted; an unsorted list, a duplicate, or a zero address is denied with `InvalidCommunityConfig`; a member address in the allowlist is accepted; no community is created on denial. | Planned unit and boundary test `test_relayer_allowlist` (FACTORY-006). |
| FACTORY-007 | Every `CommunityConfig` field must be present in every ceremony payload. A default value is a ceremony prefill only; it must not be represented by an omitted field, a sentinel, or a value outside the field type. The config hash must cover the actual value of every field, including governance and funding values that equal their prefill. | A payload with every field present verifies; an omitted field is not decodable as `CommunityConfig`; a payload that relies on an omitted governance or funding field is denied; two configs that differ only in a field value produce different hashes. | Planned unit and negative test `test_all_fields_required` (FACTORY-007). |
| FACTORY-008 | `name` must be 1–64 bytes of valid UTF-8. It must contain no Unicode control character and must not begin or end with an ASCII space (U+0020). Internal spaces and printable UTF-8 characters are allowed. The name is compared by exact bytes, with no Unicode normalization or case folding; visually confusable names are distinct and allowed. The name is immutable and is not globally unique; two communities may use the same name. A name outside this format is denied with `InvalidName`. | A 1-byte and a 64-byte valid name are accepted; a 0-byte or 65-byte name is denied; invalid UTF-8, a control character, or a leading or trailing ASCII space is denied with `InvalidName`; two names that differ only by normalization or case are distinct and accepted; a duplicate name in another community is accepted; no post-creation change path exists. | Planned unit, boundary, and fuzz test `test_name_format` (FACTORY-008). |
| FACTORY-009 | `symbol` must be 1–16 bytes of ASCII, each byte in `A–Z` or `0–9`. The symbol is compared by exact bytes, with no normalization or case folding; visually confusable symbols are distinct and allowed. The symbol is immutable and is not globally unique; two communities may use the same symbol. A symbol outside this format is denied with `InvalidSymbol`. | A 1-byte and a 16-byte valid symbol are accepted; a 0-byte or 17-byte symbol is denied; a lowercase letter, a space, a hyphen, or a non-ASCII byte is denied with `InvalidSymbol`; two symbols that differ only by visual similarity are distinct and accepted; a duplicate symbol in another community is accepted; no post-creation change path exists. | Planned unit, boundary, and fuzz test `test_symbol_format` (FACTORY-009). |
| FACTORY-010 | The config must carry the five governance parameters `approvalThreshold`, `votingDuration`, `proposalLimit`, `rollingWindow`, and `creationCooldown`. Each must be within the inclusive bounds of C-09: threshold 1–100 percentage points; duration 3600–2592000 seconds; proposal limit 1–20; rolling window 3600–2592000 seconds; cooldown 0–604800 seconds. The ceremony may prefill the C-08 defaults 50, 604800, 2, 604800, and 86400, but the signed values may differ within bounds. An in-domain value outside its bound is denied with C-09 `ConfigurationValueOutOfBounds`; C-11 must not add a different bounds error. A value outside the `uint256` domain, such as a negative value, cannot be encoded in the config and is rejected before the factory; it produces no C-11 or C-09 error. | Each parameter at its lower and upper bound is accepted; an in-domain value below or above a bound is denied with `ConfigurationValueOutOfBounds`; a negative value cannot be encoded and is rejected before the factory; the defaults are accepted when signed; the initial governance state equals the signed values; no community is created on denial. | Planned unit, boundary, and integration test `test_governance_config_bounds` (FACTORY-010). |
| FACTORY-011 | `rustRate` must be a non-negative integer in `1e-18` units of the annual nominal rate; 10% is `10^17`; zero is allowed; no protocol maximum below the `uint256` domain exists. The field is `uint256`, so a negative value cannot be encoded in `CommunityConfig`; the ceremony and wallet must reject a negative input before constructing the payload. There is no on-chain C-11 denial for a negative rate because the type cannot carry it; the token's `NegativeRustRate` error remains owned by C-01 for its rate-change path. The token must be initialized with the signed rate, and the rate history must start at the creation timestamp; no rust accrues before creation. | Rate 0 and the `uint256` maximum are accepted; `10^17` initializes 10%; the initial rate history has one checkpoint at the creation timestamp; a negative value cannot be encoded in the `uint256` field and is rejected before the factory; no rust accrues before creation. | Planned unit, boundary, and integration test `test_initial_rust_rate` (FACTORY-011). |
| FACTORY-012 | The config must contain no free text, arbitrary metadata, or field beyond the declared `CommunityConfig` and `MemberConfig` fields. The only text values are `name`, `symbol`, and the three aliases. The only addresses are the three member addresses and the relayer allowlist entries. A payload with an extra text, bytes, or metadata field is not `CommunityConfig` and is denied by C-10. | A valid config contains only the declared fields; an extra string, bytes, or metadata field makes the payload undecodable and is denied; no event or registry entry carries arbitrary text beyond `name`, `symbol`, and the aliases in the membership events. | Planned unit and negative test `test_no_arbitrary_metadata` (FACTORY-012). |

### Ceremony

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| FACTORY-013 | The ceremony must have exactly three distinct signers. The required signer set is the set of the three `members[i].member` addresses, canonicalized in ascending address order under C-10. The recovered signer set must equal that set, and exactly three signatures must be supplied. A different count or set is denied by C-10 `SignerSetMismatch`; a duplicate recovered address is denied by C-10 `DuplicateSigner`; zero, invalid, or malformed signatures are denied by the applicable C-10 error. | Three signatures from the three member addresses verify in any order; two or four signatures are denied; a signature from a non-member is denied; the same address signing twice is denied with `DuplicateSigner`; no community is created on denial. | Planned integration and negative test `test_three_party_signers` (FACTORY-013). |
| FACTORY-014 | All three signatures must be over one envelope with the same `payloadType`, `payloadHash`, `nonce`, and `deadline`, in one C-10 domain. The three signers must share one nonce; no per-signer nonce or per-signer deadline is allowed. The nonce scope is the C-10 tuple `(chainId, factory, payloadType, canonical signer set)`. The nonce must be single-use and unordered under C-10; a used nonce must be denied permanently in its scope. | One shared nonce and deadline verify for all three; a payload with different nonces or deadlines per signature is not one envelope and is denied; a reused nonce is denied with `NonceAlreadyUsed`; the same nonce in another signer set is independent; no nonce is consumed on denial. | Planned integration and invariant test `test_shared_ceremony_nonce` (FACTORY-014). |
| FACTORY-015 | The ceremony must carry one deadline as a `uint256` Unix timestamp. The deadline must be valid under C-10: `deadline == 0` is denied with `InvalidDeadline`; `now > deadline` is denied with `ExpiredPayload`; `now == deadline` is allowed. C-11 must not define a maximum deadline; a consumer-side shorter maximum is allowed only if this spec states one, and this spec states none. | A payload at `now == deadline` succeeds; at `now == deadline + 1` it is denied with `ExpiredPayload`; deadline 0 is denied with `InvalidDeadline`; a maximum `uint256` deadline is allowed subject to C-10; no nonce is consumed on denial. | Planned unit and boundary test `test_ceremony_deadline` (FACTORY-015). |
| FACTORY-016 | A payload signed for another chain or another verifying contract must be denied by C-10 `InvalidDomain`, even when the config and signatures are otherwise valid. The verifying contract must be the factory; the chain ID must be read at verification. A payload signed for a different factory address or chain must not create a community and must not consume a nonce. | A payload for chain 10 is denied on chain 11; a payload for factory F1 is denied at factory F2; the same payload at its declared chain and factory verifies; no nonce is consumed at the wrong chain or factory. | Planned unit and cross-chain test `test_ceremony_domain` (FACTORY-016). |
| FACTORY-017 | The creator is the transaction submitter. The caller must be one of the three recovered signers; a caller outside that set is denied with `CreatorNotSigner` after the C-10 checks. The creator must not be a config field, must not affect the config hash, and must not affect the community address. `CommunityCreated` must record the creator as the submitter. | Each of the three signers can submit successfully; a fourth address is denied with `CreatorNotSigner`; the same config submitted by a different signer produces the same config hash and community address; the event records the actual submitter. | Planned access-control and integration test `test_creator_is_signer` (FACTORY-017). |
| FACTORY-018 | Creation must not be gated by governance, a fee, an allowlist, or a factory owner. The three signatures are the authorization; the factory must have no owner and must not require a payment or a prior proposal. The creator pays the gas of the creation transaction. The funding relayer allowlist gates sponsorship after creation under C-07 and must not gate creation. | A valid three-signature ceremony creates a community with no governance proposal, no fee, and an empty relayer allowlist; the factory has no owner or fee path; the creator pays the transaction gas; a non-empty allowlist is not required. | Planned integration and access-control test `test_creation_is_not_gated` (FACTORY-018). |
| FACTORY-019 | The factory must complete the C-10 validity checks and the C-11 creator and config checks before deploying any module, writing membership, minting, registering funding, requesting a genesis allocation, or appending the registry. A denial must occur before any effect, so no module is deployed and no state is written on a denied ceremony. | A denied ceremony leaves no deployed module, no membership record, no token supply, no funding registration, no genesis allocation, and no registry entry; a valid ceremony proceeds to the effect; the denial emits no factory event. | Planned integration and invariant test `test_verify_before_effect` (FACTORY-019). |

### Address and identity

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| FACTORY-020 | The community address must be the token address, equal to `keccak256(0xff \|\| factory \|\| create2Salt \|\| keccak256(initCode))[12..32]`, where `create2Salt = keccak256(configHash \|\| factorySalt)`, `factory` is the factory address, and `initCode` is fixed at factory deployment. `factorySalt` must be a fixed 32-byte deployment input; any 32-byte value, including all-zero and all-ones, is allowed; it must not be in the config, must not be chosen by the creator, must be fixed for the factory's lifetime, and must be exposed by a permissionless read. The read must return the deployment `factorySalt` for any caller, must not revert, must not change state, and must emit no event. The derivation must be deterministic and must not depend on the creator, nonce, deadline, gas price, block data, or the order of the three signatures. The exact init code and whether the token is a clone are implementation choices, but the resulting address must match the formula. | Any caller, including the zero address and a contract, reads the deployment `factorySalt`; the read does not revert, changes no state, and emits no event; no creation or post-creation call changes the salt; the same config and the same `factorySalt` produce the same community address across repeated calls and different submitters; a different config hash or `factorySalt` produces a different address; all-zero and all-ones salts are accepted; the address matches the formula; the address is nonzero and has code after creation. | Planned unit, integration, and deterministic-address tests `test_community_address` and `test_factory_salt` (FACTORY-020). |
| FACTORY-021 | Within one factory deployment, the same config hash must create at most one community. If the config hash is already registered or the derived community address already has code or is already registered, the creation must be denied with `CommunityAlreadyExists`. The denial must not create a second registry entry, must not deploy a second token, and must not consume the nonce. | A first creation succeeds; a second creation with the same config hash and a new valid nonce and deadline is denied with `CommunityAlreadyExists`; a second creation targeting an occupied address is denied; the registry count and the first community are unchanged; the second attempt consumes no nonce. | Planned integration and invariant test `test_one_community_per_config` (FACTORY-021). |
| FACTORY-022 | The community address must be the on-chain community identifier used by the registry, the event, and the modules. `name` and `symbol` must not be treated as unique keys, and the factory must not maintain a name-to-community or symbol-to-community index. The registry lookup keys are the index and the community address; a client that needs a label reads `name` or `symbol` from the token. | The registry and event use the token address as the community key; two communities with the same name or symbol are allowed and are distinguished by address; no factory lookup by name or symbol exists; the registry lookups by index and address return the entry. | Planned unit and integration test `test_community_identifier` (FACTORY-022). |

### Atomic deployment and initial state

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| FACTORY-023 | Creation must be one atomic transition that deploys the token, membership, treasury, and governance contracts; wires their authorizations; initializes the token metadata and rate; writes the three initial members; performs the initial mint; initializes the governance parameters; registers the community with funding; requests the C-12 genesis allocation, which the C-12 genesis gas treasury transfers as `min(owner-set amount, pool balance)` to the funding pool, where a zero allocation is a successful skip; and appends the registry entry. The transition must apply all steps or none. A failure at any step must revert the whole creation, leave no partial community, leave no registry entry, and leave the nonce unused under C-10 SHARED-029. | A valid creation produces all components and one registry entry; a zero genesis allocation skips the transfer and the creation succeeds; a failure in deployment, wiring, membership, mint, governance initialization, funding registration, genesis allocation, or registry append reverts the whole transaction; no partial module state, no registry entry, and no consumed nonce remain after a failure. | Planned integration and invariant test `test_atomic_creation` (FACTORY-023). |
| FACTORY-024 | The token wiring must allow the factory to set the token's name, symbol, 18 decimals, rust rate, rate-history start, initial exact balances, and zero escrow only during creation. After creation, the factory must be denied every mint, burn, rate change, escrow change, and supply change; membership must be the only minter and burner; governance must be the only rate changer; the treasury must be rust-exempt. The token's creation-time authorization is defined by C-01, C-02, and C-03. | The factory sets the creation-time token state and performs the initial mint; the factory is denied after creation; membership mint and burn succeed after creation; governance changes the rate after creation; the treasury is rust-exempt; the factory cannot change the escrow or supply. | Planned access-control and integration test `test_token_wiring` (FACTORY-024). |
| FACTORY-025 | The membership wiring must allow the factory to write exactly the three initial members during creation and must deny every factory membership mutation after creation. After creation, only governance may add, change, or remove a member. The factory must not write a fourth member, a member without an alias, or a member with a zero value. | Creation writes exactly three active members; a fourth or invalid initial member is denied; the factory is denied after creation; governance mutations succeed after creation; no owner or admin bypass exists. | Planned access-control and integration test `test_membership_wiring` (FACTORY-025). |
| FACTORY-026 | The treasury wiring must allow only governance to spend after creation. The treasury must hold only the community token; it must start with zero token balance and zero `accountedBalance`; it must be rust-exempt; it must have no factory spend, admin, or emergency path. The factory must not transfer any token to the treasury during creation. | The treasury starts at zero; the token records it as rust-exempt; governance spends after creation; the factory and any other address are denied; no native coin or other ERC-20 is custody; no factory transfer to the treasury occurs during creation. | Planned access-control and integration test `test_treasury_wiring` (FACTORY-026). |
| FACTORY-027 | The governance wiring must allow the factory to initialize the five governance parameters once during creation. After creation, only an allowed change-configuration proposal may change them; the factory must have no direct configuration path. The initial governance state must contain zero proposals, zero votes, and zero executions. | The five parameters equal the config after creation; the factory is denied a post-creation change; a governance proposal changes them under C-09; no proposal, vote, or execution exists at creation. | Planned access-control and integration test `test_governance_wiring` (FACTORY-027). |
| FACTORY-028 | The funding wiring must register the community with the config's `fundingTransactionCap`, `fundingMemberLimit`, `fundingRateLimitPeriod`, and `relayerAllowlist`. The cap, member limit, and period must be within the C-09 bounds; an in-domain value outside a bound is denied with `ConfigurationValueOutOfBounds` under FACTORY-046, and a value outside the `uint256` domain cannot be encoded and is rejected before the factory; the allowlist may be empty; there are no universal defaults. After creation, the factory must have no control over the budget, limits, or allowlist; governance may change them under C-09; funding must enforce sponsorship under C-07. | The community is registered with the exact config values; a zero or in-domain out-of-bound cap, limit, or period is denied with `ConfigurationValueOutOfBounds` before registration; an empty allowlist is accepted; the factory is denied after creation; governance changes the values under C-09; no default value is applied. | Planned integration and access-control test `test_funding_registration` (FACTORY-028). |
| FACTORY-029 | Initial membership must be exactly the three signers, all active, each with the configured alias and approved value. No fourth member, no member without an alias, and no member with a zero value is allowed. The initial registration must emit the three C-04 activation events in ascending address order and must emit no removal or value-change event. A denied creation must emit none. | Exactly three active records with the configured aliases and values; three activation events in ascending address order; no fourth member; no removal or value-change event; a denied creation emits no membership event. | Planned integration and event test `test_initial_membership` (FACTORY-029). |
| FACTORY-030 | Initial supply must credit each initial member exactly their configured approved value. Total supply after creation must equal the sum of the three approved values. The treasury and the factory must receive zero initial balance, and no other address may receive an initial balance. The mint must use the token's creation-time supply authorization defined by C-03 and must not exceed the C-03 TOKEN-073 maximum; a sum above the maximum is denied by C-04 `InvalidInitialMembers` before the mint. | Each member's balance equals the approved value; total supply equals the sum; treasury and factory balances are zero; no other address has an initial balance; a sum at the maximum succeeds; a sum above the maximum is denied; the initial mint emits the token's standard events as defined by C-02 and C-03. | Planned integration, boundary, and event test `test_initial_mint` (FACTORY-030). |
| FACTORY-031 | The initial token must have the config's `name` and `symbol`, exactly 18 decimals, and the config's `rustRate`. The rate history must start at the creation timestamp; no rust may accrue before creation. `name` and `symbol` must be immutable after creation; no proposal or direct call may change them. The token's initial exact balances, settlement timestamps, escrow, and rate state must follow C-01 TOKEN-032. | The token returns the configured name, symbol, 18 decimals, and rate; the rate checkpoint is at creation; no rust accrues before creation; name and symbol cannot change after creation; the initial exact balances and escrow match TOKEN-032. | Planned integration and golden-vector test `test_initial_token` (FACTORY-031). |
| FACTORY-032 | Initial governance must contain zero proposals, zero votes, and zero executions. The five governance parameters must equal the values in the config. No proposal may be created during the creation transaction. After creation, the three active members may create proposals under C-08. | The proposal count, vote count, and execution count are zero after creation; the five parameters equal the config; no `ProposalCreated` event is emitted during creation; an active member can create a proposal after creation. | Planned integration and event test `test_initial_governance` (FACTORY-032). |
| FACTORY-033 | Initial treasury must have zero token balance and zero `accountedBalance`; it must be wired to governance and the token and registered as rust-exempt. It must hold no native coin and no ERC-20 other than the community token. The treasury must expose no factory spend, admin, or recovery path. | Balance and `accountedBalance` are zero after creation; the token reports the treasury as rust-exempt; governance can spend after creation; the factory cannot spend or recover; no native coin or other token is custody. | Planned integration and access-control test `test_initial_treasury` (FACTORY-033). |
| FACTORY-034 | Initial funding must be registered with the config's positive cap, positive member limit, positive period, and allowlist; the bounds are validated under FACTORY-046. The allowlist may be empty. No universal default may be applied. The funding pool's native balance must be zero at registration. The factory then requests the C-12 genesis allocation; the C-12 genesis gas treasury transfers it and the funding module records the deposit. After creation, the native balance is the allocation amount, or zero if `min(owner-set amount, pool balance)` is zero. The allocation is a native deposit under FUNDING-007 and must not change the token supply, the community config, or the registry entry. | The funding registration carries the exact config values; a zero or in-domain out-of-bound cap, limit, or period is denied with `ConfigurationValueOutOfBounds`; an empty allowlist is accepted; no default is applied; the native balance is zero at registration; after creation it equals the C-12 allocation or zero; the allocation does not change the config, supply, or registry. | Planned integration and boundary test `test_initial_funding` (FACTORY-034). |
| FACTORY-113 | The atomic creation must additionally deploy the per-community intent consumer defined by [`C-11x-factory-relay-intent-consumer/spec.md`](../C-11x-factory-relay-intent-consumer/spec.md), wire it as the immutable trusted forwarder of the token and governance, and record it in a separate factory mapping. The extension must not change the C-11 registry entry, the `CommunityCreated` event, the C-11 event order, or the rule that `CommunityCreated` is the only FACTORY event. A failure at any consumer step must revert the whole creation. | A valid creation deploys and wires the consumer and records the mapping; `CommunityCreated` remains the only FACTORY event and its order is unchanged; a consumer failure reverts the whole creation with no partial consumer, mapping, wiring, or registry entry. | Planned integration and invariant test `test_factory_intent_consumer_extension` (FACTORY-113). |

### Registry

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| FACTORY-035 | A successful creation must emit exactly one `CommunityCreated` event with the 0-based registry index, the community address, the config hash, the creator, the membership address, the treasury address, the governance address, the funding address, the name, and the symbol. The event order must be: membership activation events in ascending address order; initial mint events; the funding registration event; the genesis deposit event if a positive allocation occurs; and `CommunityCreated` last. A denied or reverted creation must emit no `CommunityCreated` event. | One event per successful creation with the expected fields; the event data equals the registry entry; the event order matches the sequence; no event on denial or rollback; the event is emitted once even if the transaction contains other operations. | Planned event and golden-vector test `test_community_created_event` (FACTORY-035). |
| FACTORY-036 | The registry count must start at zero, increase by exactly one for each successful creation, and never decrease. The count must equal the number of registry entries. A denied creation must not change the count. The first successful creation has index 0; the entry at index `i` is the `i`-th successful creation. | Count is zero before any creation; one after the first; two after the second; a denied creation leaves it unchanged; indices are contiguous from 0; no operation decreases the count. | Planned integration and invariant test `test_registry_count` (FACTORY-036). |
| FACTORY-037 | A lookup by index must return the registry entry for every `0 <= index < count`. For an index `>= count`, it must return a not-found result without reverting. The read must not change state and must not emit an event. The returned entry must contain the same community address, config hash, creator, module addresses, name, and symbol as the `CommunityCreated` event. | Each valid index returns its entry; an index equal to count and a much larger index return not-found without revert; the read changes no state and emits no event; the entry matches the event. | Planned unit and boundary test `test_registry_lookup_by_index` (FACTORY-037). |
| FACTORY-038 | A lookup by community address must return the registry entry for a known address. For an unknown address, it must return a not-found result without reverting. The read must not change state and must not emit an event. A community address that is not the token address or is not registered must not return an entry. A membership, treasury, governance, or funding address that is not the community address must return not-found. | A known community address returns its entry; the zero address, a random address, and a module address that is not the community address return not-found without revert; the read changes no state and emits no event. | Planned unit and negative test `test_registry_lookup_by_address` (FACTORY-038). |
| FACTORY-039 | Registry reads must be permissionless: any address, including an outsider, a non-member, the zero address as caller, and a contract, must be allowed to read the count and both lookups. No membership, allowlist, role, or ownership check may block a read. The registry must be append-only: no entry may be updated, deleted, reordered, or replaced, and no admin path may alter it. | Every caller can read the count and both lookups; no read is denied; no update, delete, reorder, or replace path exists; the entries and count are unchanged after arbitrary reads; a review of the factory surface finds no registry mutation after creation. | Planned access-control and surface test `test_registry_reads_and_append_only` (FACTORY-039). |

### Denials, errors, and authority

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| FACTORY-040 | A config that fails a C-11 rule must be denied before any effect. The classification in [Config validation classification](#config-validation-classification) is exhaustive: C-10 owns structural decoding, type, domain, deadline, signature, nonce, and the signer-set failure caused by a zero or duplicate member address; C-04 owns the zero-address, duplicate-member, alias, value, and sum rules when it evaluates the config without C-10; C-09 owns governance and funding bounds; C-11 owns name, symbol, member order, allowlist structure, creator, and duplicate community. `InvalidCommunityConfig` is limited to member order and allowlist order, duplicates, or zero addresses. A value outside the field's `uint256` domain cannot be encoded and is rejected before the factory; it is not a C-11 config error. A denied config must deploy no module, write no membership, mint no token, register no funding, request no allocation, and append no registry entry. | Each invalid condition produces exactly the error in the classification table; a valid config passes; a denied config leaves no module, membership, supply, funding, allocation, or registry state; no factory event is emitted; the errors are propagated, not wrapped. | Planned unit, boundary, and integration test `test_invalid_config_denial` (FACTORY-040). |
| FACTORY-041 | An error raised by a module's authorized creation path must be propagated unchanged. The factory must not wrap, rename, or replace a C-10 error, a C-04 `ZeroAddress` or `InvalidInitialMembers`, a C-09 `ConfigurationValueOutOfBounds`, a C-03 `SupplyOverflow`, a genesis gas treasury or funding deposit error, or any token, membership, treasury, governance, or funding creation error. The whole creation must revert with the module's error. | A membership denial propagates `ZeroAddress` or `InvalidInitialMembers`; a governance or funding bounds denial propagates `ConfigurationValueOutOfBounds`; a token overflow propagates `SupplyOverflow`; a genesis allocation failure propagates its C-12 or funding error; no factory wrapper error replaces a module error; the whole creation reverts. | Planned integration and error-propagation test `test_module_error_propagation` (FACTORY-041). |
| FACTORY-042 | When more than one denial condition holds, the observed error must follow this order: first, the C-10 SHARED-048 order through `NonceAlreadyUsed`; second, `CreatorNotSigner`; third, `InvalidName`; fourth, `InvalidSymbol`; fifth, `InvalidCommunityConfig`; sixth, C-04 `ZeroAddress`; seventh, C-04 `InvalidInitialMembers`; eighth, C-09 `ConfigurationValueOutOfBounds`; ninth, `CommunityAlreadyExists`; tenth, the effect and its module errors. The C-10 order must not be reordered. The earliest failing category determines the error. A zero or duplicate member address is denied by C-10 before the C-04 categories when three signatures are supplied. A value outside the field's `uint256` domain is rejected before the factory and does not enter this precedence. | A wrong chain with an invalid name reports `InvalidDomain`; a non-signer creator with an invalid name reports `CreatorNotSigner`; an invalid name and symbol reports `InvalidName`; an invalid member order and alias reports `InvalidCommunityConfig`; a zero member address with three signatures reports `SignerSetMismatch`; a duplicate member address with three signatures reports `SignerSetMismatch`; a valid config with a duplicate community reports `CommunityAlreadyExists`; a module failure after all checks reports the module error. | Planned unit, fuzz, and integration test `test_factory_denial_precedence` (FACTORY-042). |
| FACTORY-043 | Every denial must be atomic. A denied, expired, invalid-signature, wrong-domain, wrong-creator, invalid-config, duplicate-community, failed-allocation, or failed-effect creation must leave no deployed module, no membership record, no token supply or balance, no treasury state, no funding registration, no genesis allocation, and no registry entry, and must leave the nonce unused under C-10 SHARED-029. A successful creation must commit the effect and the used nonce together. | Each denial leaves all module state and the registry unchanged; the nonce is unused after every denial; a later valid creation with the same nonce succeeds; a successful creation consumes the nonce and commits the effect in one transaction; a failed genesis allocation leaves no native deposit. | Planned unit, reentrancy, and invariant test `test_atomic_denial` (FACTORY-043). |
| FACTORY-044 | After creation, the factory must have no owner, admin, upgrade, pause, or emergency role and must not be able to mint, burn, spend, vote, mutate membership, change configuration, change the rust rate, change the treasury, change the funding limits or allowlist, request a genesis allocation, or alter the registry. The factory's only post-creation actions are the permissionless registry and factory salt reads. No proxy upgrade, migration, or admin path may change a deployed community. | Every post-creation factory write is denied; the factory has no owner, admin, upgrade, or pause path; membership, token, treasury, governance, funding, and the genesis gas treasury reject the factory after creation; the registry cannot be altered; a review of the factory surface finds only permissionless registry and factory salt reads after creation. | Planned access-control, surface, and invariant test `test_no_post_creation_authority` (FACTORY-044). |
| FACTORY-045 | The registry entry and the `CommunityCreated` event must expose the same data, and that data must be consistent with the deployed community: the `community` equals the deployed token address; the `configHash` equals the recomputed hash of the signed config; the `creator` equals the submitter; `membership`, `treasury`, `governance`, and `funding` equal the deployed module addresses; `name` and `symbol` equal the token metadata. The event and the lookups must not report a value that differs from the deployed state. | The event fields equal the registry entry and the deployed addresses; the config hash matches the recomputed hash; the creator matches the submitter; name and symbol match the token; no read returns a stale or different value. | Planned integration, event, and golden-vector test `test_registry_consistency` (FACTORY-045). |
| FACTORY-046 | The funding cap, member limit, and period must be within the C-09 bounds: cap 1–`2^256 - 1` native-coin base units; member limit 1–`2^256 - 1` native-coin base units; period 1–`2^256 - 1` seconds. A zero is in-domain but outside the bound and is denied with C-09 `ConfigurationValueOutOfBounds` before funding registration and before any community state. A value above `2^256 - 1` is outside the `uint256` domain, cannot be encoded in the config, and is rejected before the factory; it produces no C-11 or C-09 bounds error. C-11 must not define a universal default or a different funding bound. | Each funding parameter at its lower and upper bound is accepted; zero is denied with `ConfigurationValueOutOfBounds`; a value above the maximum cannot be encoded and is rejected before the factory; no funding registration or community state exists on denial; no default is applied. | Planned unit, boundary, encoder, and integration test `test_funding_config_bounds` (FACTORY-046). |
| FACTORY-047 | During creation, after funding registration and before the registry entry, the factory must request the C-12 genesis gas allocation for the new community's funding pool. The C-12 genesis gas treasury must transfer `min(owner-set amount, pool balance)` to the funding pool; the funding module must record the deposit under FUNDING-007. The amount, protocol owner, immutable range, allocation economics, and the C-12 treasury's success and anomaly semantics are C-12. If `min(owner-set amount, pool balance)` is zero, the factory must treat the request as a successful skip and continue the creation. A revert from the genesis gas treasury call must revert the creation; a zero allocation is a successful skip, not a revert. The factory must not custody the native gas or interpret the allocation amount beyond the C-12 and FUNDING-007 effects. | A positive allocation is transferred by the C-12 genesis gas treasury and emits `NativeDeposit`; a zero allocation skips the transfer and the creation succeeds; the allocation changes no token supply, config, or registry entry; a revert reverts the creation and consumes no nonce; C-12 amount, owner, range, economics, and anomaly semantics are not redefined; the factory never custodies the native gas. | Planned integration, event, and invariant test `test_genesis_allocation` (FACTORY-047). |

## Errors and events

### Config validation classification

This table is the single boundary for a `CommunityConfig` failure. A condition appears in exactly one row. The denial precedence is defined by FACTORY-042.

| Condition | Error | Owner |
|---|---|---|
| Field set, field order, field type, or member count not exactly three | `InvalidPayload` | C-10 |
| `payloadType` or `payloadHash` mismatch | `InvalidPayloadType` or `InvalidPayloadHash` | C-10 |
| Chain or verifying contract mismatch | `InvalidDomain` | C-10 |
| Deadline zero or expired | `InvalidDeadline` or `ExpiredPayload` | C-10 |
| Signature format, value, zero recovery, duplicate, count, or set | C-10 signature errors | C-10 |
| Nonce reused | `NonceAlreadyUsed` | C-10 |
| Creator not one of the three signers | `CreatorNotSigner` | C-11 |
| Name invalid | `InvalidName` | C-11 |
| Symbol invalid | `InvalidSymbol` | C-11 |
| Member entries not in ascending address order | `InvalidCommunityConfig` | C-11 |
| Allowlist not ascending, duplicate, or zero | `InvalidCommunityConfig` | C-11 |
| Member address zero | `SignerSetMismatch` when three signatures are supplied; `ZeroAddress` if C-04 evaluates the config without C-10 | C-10/C-04 |
| Duplicate member address | `SignerSetMismatch` when three signatures are supplied; `InvalidInitialMembers` if C-04 evaluates the config without C-10 | C-10/C-04 |
| Alias missing, invalid, or duplicate | `InvalidInitialMembers` | C-04 |
| Approved value zero or out of domain | `InvalidInitialMembers` | C-04 |
| Sum above the TOKEN-073 maximum | `InvalidInitialMembers` | C-04 |
| In-domain governance value outside a C-09 bound | `ConfigurationValueOutOfBounds` | C-09 |
| In-domain funding value outside a C-09 bound | `ConfigurationValueOutOfBounds` | C-09 |
| Value outside the field's `uint256` domain, such as a negative value or a value above the maximum | No C-11 error; rejected before the factory | Interface boundary; C-09 GOVERNANCE-088 |
| Config hash already registered, or derived address occupied or registered | `CommunityAlreadyExists` | C-11 |
| Module creation failure | The module's own error | Module owner |

For funding, zero is the only in-domain bound violation because the upper bound is `2^256 - 1`; a value above it is out-of-domain and cannot be encoded. No condition is classified as both `InvalidCommunityConfig` and a C-04 or C-09 error. A zero or duplicate member address is never `InvalidCommunityConfig` or `InvalidInitialMembers` in the ceremony path; C-10 denies it first with `SignerSetMismatch` when three signatures are supplied. Out-of-domain values cannot be encoded and are not classified as C-11 errors.

### Errors

The following errors are owned by C-11.

| Error | Raised when | State after denial |
|---|---|---|
| `InvalidName` | `name` fails the format in FACTORY-008. | No community; no registry entry; no nonce consumed. |
| `InvalidSymbol` | `symbol` fails the format in FACTORY-009. | No community; no registry entry; no nonce consumed. |
| `InvalidCommunityConfig` | Member entries are not in ascending address order; the allowlist is unsorted, duplicated, or contains zero. | No community; no registry entry; no nonce consumed. |
| `CreatorNotSigner` | The submitter is not one of the three recovered signers. | No community; no registry entry; no nonce consumed. |
| `CommunityAlreadyExists` | The config hash is already registered, or the derived community address already has code or is already registered. | No community; no second registry entry; no nonce consumed. |

The following errors are propagated unchanged. Their definitions are owned by the cited spec or module; C-11 must not wrap or redefine them.

| Error | Owner and condition | State after denial |
|---|---|---|
| `UnsupportedPayloadType`, `InvalidPayload`, `InvalidPayloadType`, `InvalidDomain`, `InvalidDeadline`, `ExpiredPayload`, `InvalidPayloadHash`, `InvalidSignatureFormat`, `InvalidSignature`, `ZeroSigner`, `DuplicateSigner`, `SignerSetMismatch`, `NonceAlreadyUsed` | C-10 SHARED-048 conditions. | No nonce consumed; no community state. |
| `ZeroAddress` | C-04 zero-address check, including a zero member address if C-04 evaluates the config without C-10. | No community; no registry entry; no nonce consumed. |
| `InvalidInitialMembers` | C-04 initial member rules: duplicate member address if C-04 evaluates the config without C-10, missing, invalid, or duplicate alias, zero value, or sum above the TOKEN-073 maximum. | No community; no registry entry; no nonce consumed. |
| `ConfigurationValueOutOfBounds` | C-09 governance or funding value within the `uint256` domain but outside its bound. | No community; no registry entry; no nonce consumed. |
| `SupplyOverflow` | C-03 initial mint overflow; the C-04 sum bound normally denies this earlier. | No community; no registry entry; no nonce consumed. |
| Genesis allocation error | A C-12 genesis gas treasury or FUNDING-007 deposit denial. | The whole creation reverts; no partial state; no nonce consumed. |
| Module creation errors | A token, membership, treasury, governance, or funding authorized creation path denies. | The whole creation reverts; no partial state; no nonce consumed. |

The denial precedence is defined by FACTORY-042. A C-10 error is never replaced by a C-11 error. A module error is never replaced by a C-11 wrapper. A value outside the field's `uint256` domain cannot be encoded and is rejected before the factory; it produces no C-11 error.

### Events

| Event | Emitted when | Data |
|---|---|---|
| `CommunityCreated` | A creation succeeds. | 0-based index, community address, config hash, creator, membership address, treasury address, governance address, funding address, name, symbol. |
| Module events | Emitted by membership, token, funding, and the genesis gas treasury during creation. | Defined by C-04, C-02, C-03, C-07, and C-12; C-11 does not redefine them. |

`CommunityCreated` is the only FACTORY event. A denied or reverted creation emits no `CommunityCreated` event. The event order is: membership activation events in ascending address order under C-04; initial mint events under C-02 and C-03; the funding registration event under C-07; the genesis deposit event under FUNDING-007 if a positive allocation occurs; and `CommunityCreated` last.

## Invariants

1. **Config binding.** The signed `configHash` equals `hashStruct(CommunityConfig)`, equals the envelope `payloadHash`, and equals the registry config hash. See FACTORY-002, FACTORY-003, and FACTORY-045.
2. **Three-party exactness.** Every creation has exactly three distinct signers and exactly three initial members; the recovered signer set equals the member set. See FACTORY-004, FACTORY-013, and FACTORY-029.
3. **One community per config.** Within one factory deployment, a config hash creates at most one community, and the community address is derived only from the factory, the config hash, the fixed factory salt, and the fixed init code. See FACTORY-020 and FACTORY-021.
4. **Atomic creation.** Every component of the creation commits or reverts together; no denial leaves partial module state, a registry entry, a genesis allocation, or a consumed nonce. See FACTORY-019, FACTORY-023, and FACTORY-043.
5. **Initial supply.** Total supply after creation equals the sum of the three approved values; each member holds exactly their approved value; the treasury and factory hold zero; no other initial balance exists. See FACTORY-030.
6. **Initial authority.** After creation, the factory has no owner, admin, upgrade, pause, or write path; membership is governance-only; the token mints and burns only through membership; the treasury spends only through governance; funding is registered without factory control; the factory cannot request a genesis allocation after creation. See FACTORY-024 through FACTORY-028 and FACTORY-044.
7. **Registry append-only.** Entries are never updated, deleted, reordered, or replaced; the count never decreases; reads are permissionless and do not revert on unknown input. See FACTORY-035 through FACTORY-039.
8. **No arbitrary metadata.** The only text values are `name`, `symbol`, and the three aliases; the config has exactly the declared fields. See FACTORY-001 and FACTORY-012.
9. **Genesis boundary.** C-11 requires the factory's creation-time allocation request; C-12 owns the amount, owner, range, and economics. A zero pool balance skips the transfer; a positive allocation is a native deposit and does not change the config, the initial supply, or the registry entry. See FACTORY-047.
10. **Funding bounds.** No accepted creation has a zero or out-of-bounds funding cap, member limit, or period. See FACTORY-046.

## Deterministic examples

Notation: `A < B < C < D < R1 < R2` are distinct addresses compared as unsigned 160-bit integers. `t0` is the creation timestamp. `bu` is one base unit. `1e17` is the 10% rust rate. The governance defaults are 50, 604800, 2, 604800, and 86400. The funding values are `cap = 1e18`, `limit = 5e18`, and `period = 604800`. Unless an example states otherwise, the genesis pool balance is zero. The default config uses `name = "Example"`, `symbol = "EX"`, members `A` alias `"alice"` value 100, `B` alias `"bob"` value 200, `C` alias `"carol"` value 300, allowlist `[R1, R2]`, nonce 7, deadline `t0 + 3600`, and submitter `A`. The factory has a fixed `factorySalt = FS`; `create2Salt = keccak256(configHash || FS)`. The deployed addresses are denoted `T` (community and token), `M` (membership), `R` (treasury), `G` (governance), and `F` (funding).

### Example 1: valid creation

Inputs: the default config and three valid signatures from `A`, `B`, and `C`, submitted by `A` at `t0` with `now = t0` and a zero genesis pool balance.

Expected result: the ceremony verifies; `T` is the token address derived from `create2Salt`; `M`, `R`, `G`, and `F` are deployed and wired; membership has exactly `A`, `B`, and `C`, all active, with the configured aliases and values; balances are `A = 100 bu`, `B = 200 bu`, `C = 300 bu`, `R = 0`, and the factory holds `0`; total supply is `600 bu`; governance has 0 proposals, 0 votes, and 0 executions with the five configured parameters; the treasury has `accountedBalance = 0` and is rust-exempt; funding is registered with `cap = 1e18`, `limit = 5e18`, `period = 604800`, and allowlist `[R1, R2]`; no genesis deposit occurs; the registry count is 1, index 0, and the entry is `(T, configHash, A, M, R, G, F, "Example", "EX")`; one `CommunityCreated` event is emitted; no rust accrues at `t0`.

### Example 2: duplicate signer

Inputs: the default config with signatures from `A`, `A`, and `B`.

Expected result: C-10 denies with `DuplicateSigner`; no community is created; the nonce is not consumed; the registry count is unchanged.

### Example 3: wrong chain or factory

Inputs: a config and signatures produced for chain 10 and factory `F1`, submitted on chain 11 or at factory `F2`.

Expected result: C-10 denies with `InvalidDomain`; no community is created; no nonce is consumed at either chain or factory.

### Example 4: expired deadline

Inputs: the default config with `deadline = t0 - 1`, submitted at `now = t0`.

Expected result: C-10 denies with `ExpiredPayload`; no community is created; the nonce is not consumed. With `deadline = t0` and `now = t0`, the creation is valid.

### Example 5: reused nonce

Inputs: a first valid creation with nonce 7 and signer set `{A, B, C}`; a second creation with a different valid config and the same signer set, nonce 7, and a new deadline.

Expected result: the first creation succeeds; the second is denied by C-10 with `NonceAlreadyUsed`; no second community is created; the first community and the registry entry stand.

### Example 6: invalid or duplicate alias

Inputs: the default config with `A` alias `""`; alternatively, `A` alias `"alice"` and `B` alias `"alice"`.

Expected result: C-04 denies with `InvalidInitialMembers`; no community is created; no membership record, token supply, or registry entry exists.

### Example 7: zero approved value

Inputs: the default config with `A` approved value `0`.

Expected result: C-04 denies with `InvalidInitialMembers`; no community is created; no initial mint occurs.

### Example 8: sum above the maximum

Inputs: the default config with values `A = max`, `B = 1`, and `C = 1`, where `max` is the maximum representable total supply under TOKEN-073.

Expected result: C-04 denies with `InvalidInitialMembers` because the sum is `max + 2`; no community is created; no initial mint occurs.

### Example 9: invalid name or symbol

Inputs: `name` of 65 bytes, or `name` containing a control character; `symbol` of 17 bytes, or `symbol` containing a lowercase letter.

Expected result: the name failure is denied with `InvalidName`; the symbol failure is denied with `InvalidSymbol`; no community is created.

### Example 10: member or allowlist order

Inputs: the default config with members in the order `C, A, B`; alternatively, the allowlist `[R2, R1]`, a duplicate `[R1, R1]`, or a zero entry; alternatively, a duplicate member address or a zero member address.

Expected result: the member order, the allowlist order, the duplicate allowlist entry, or the zero allowlist entry is denied with `InvalidCommunityConfig`; no community is created. A duplicate or zero member address with three signatures is denied by C-10 `SignerSetMismatch`; without C-10, C-04 returns `InvalidInitialMembers` or `ZeroAddress` respectively.

### Example 11: duplicate config and reused nonce

Inputs: a first valid creation of the default config; a second creation of the same config with the same nonce 7 and a new deadline; a third creation of the same config with a new nonce and new deadline; a fourth creation with a different config whose derived address is occupied by code.

Expected result: the second creation is denied by C-10 with `NonceAlreadyUsed`; the third is denied by C-11 with `CommunityAlreadyExists`; the fourth is denied by C-11 with `CommunityAlreadyExists`; no second community or registry entry is created; no attempt consumes its nonce on a C-11 denial. The fourth case is tested with a harness that predeploys code at the address derived from the config hash and factory salt; the derivation itself is unchanged.

### Example 12: creator not a signer

Inputs: the default config with valid signatures from `A`, `B`, and `C`, submitted by `D`.

Expected result: the C-10 checks pass, then C-11 denies with `CreatorNotSigner`; no community is created; the nonce is not consumed.

### Example 13: initial balances and events

Inputs: the default config, valid signatures, and submitter `A`; the genesis pool balance is zero.

Expected result: the membership module emits three activation events in the order `A`, `B`, `C`; the token emits the initial mint events for `A = 100 bu`, `B = 200 bu`, and `C = 300 bu`; the funding module emits its registration event; no genesis deposit event is emitted because the pool balance is zero; `CommunityCreated` is emitted last with index 0, `T`, `configHash`, `A`, `M`, `R`, `G`, `F`, `"Example"`, and `"EX"`. The registry entry equals the event data. The treasury and factory receive no mint event and no balance.

### Example 14: empty allowlist

Inputs: the default config with `relayerAllowlist = []`.

Expected result: creation succeeds; funding is registered with an empty allowlist; sponsorship is denied until governance adds a relayer under C-07 and C-09; creation is not blocked.

### Example 15: governance bounds

Inputs: `approvalThreshold = 101`; alternatively, `approvalThreshold = 1`, `votingDuration = 3600`, `proposalLimit = 20`, `rollingWindow = 2592000`, and `creationCooldown = 604800`.

Expected result: `101` is denied with `ConfigurationValueOutOfBounds`; the boundary values are accepted; a negative value cannot be encoded and is rejected before the factory; no community is created on denial.

### Example 16: funding registration failure and rollback

Inputs: a config that passes the C-11 bounds but whose funding registration is denied by the funding module under C-07 with its own error.

Expected result: the whole creation reverts with the funding module's error; no token, membership, treasury, or governance state is created; no registry entry exists; the nonce is not consumed; a later valid creation with the same nonce succeeds.

### Example 17: mint after creation denied

Inputs: a valid creation of the default config; then the factory calls the token's mint path.

Expected result: the token denies the factory with `UnauthorizedSupplyChange` under TOKEN-066; no supply or balance changes; the community remains valid.

### Example 18: registry reads

Inputs: two successful creations of different configs, producing communities `T1` and `T2`; then any caller reads the registry.

Expected result: the count is 2; lookup by index 0 returns the `T1` entry; lookup by index 1 returns the `T2` entry; lookup by index 2 returns a not-found result without reverting; lookup by `T1` returns the `T1` entry; lookup by an unknown address, by `M1`, `R1`, `G1`, or `F1` returns a not-found result without reverting; no read changes state or emits an event.

### Example 19: zero member address

Inputs: the default config with `A` replaced by the zero address; three signatures from `B`, `C`, and a third non-zero signer; alternatively, the same config is evaluated by C-04 without C-10.

Expected result: in the ceremony, the required signer set contains the zero address and the recovered set is three non-zero addresses; C-10 denies with `SignerSetMismatch` because the sets differ. The separate C-10 `ZeroSigner` condition, a signature that recovers the zero address, does not apply here. Without C-10, C-04 denies with `ZeroAddress`. No community is created; `InvalidInitialMembers` and `InvalidCommunityConfig` are not used.

### Example 20: member also a relayer

Inputs: the default config with `A` also present in `relayerAllowlist`, sorted with the other entries.

Expected result: creation succeeds; membership and relayer roles are independent; no cross-check between the member set and the allowlist is performed; the funding registration carries the allowlist with `A`.

### Example 21: rust rate boundaries

Inputs: the default config with `rustRate = 0`; alternatively, `rustRate = 2^256 - 1`.

Expected result: both creations succeed; the token starts with the signed rate and one rate checkpoint at `t0`; no negative rate is representable in the `uint256` field; the wallet rejects a negative input before constructing the payload.

### Example 22: genesis allocation

Inputs: a valid creation with the genesis pool balance `G`; alternatively, the genesis pool balance is zero.

Expected result: with a positive balance, the factory requests the allocation, the C-12 genesis gas treasury transfers `min(owner-set amount, G)` to `F`, and the funding module emits `NativeDeposit`; the token supply, config, and registry entry are unchanged. With `min(owner-set amount, G) = 0`, the factory treats the request as a skip, no genesis deposit event is emitted, and the creation succeeds. In both cases `CommunityCreated` is last and the funding pool's native balance after creation equals the transferred amount or zero.

### Example 23: no name or symbol normalization

Inputs: a community with `name = "é"` and another with `name = "e\u0301"`; alternatively, two visually similar symbols that differ by more than case.

Expected result: both names are accepted as distinct byte strings; no Unicode normalization or case folding is applied; both communities are distinguished by their community addresses; the factory keeps no name or symbol index.

### Example 24: factory salt boundaries

Inputs: a factory deployed with `factorySalt = 0x0000000000000000000000000000000000000000000000000000000000000000`; alternatively, a factory deployed with `factorySalt = 0xffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff`.

Expected result: both values are valid 32-byte factory salts; the permissionless read returns the deployed value; `create2Salt = keccak256(configHash || factorySalt)` is computed with the actual value; no creation or post-creation call changes the salt; two creations at the same factory use the same salt.

### Example 25: funding bounds and domain

Inputs: the default config with `fundingTransactionCap = 0`; alternatively, `fundingTransactionCap = 1`, `fundingTransactionCap = 2^256 - 1`, or a value above `2^256 - 1`.

Expected result: `0` is in-domain but outside the C-09 bound and is denied with `ConfigurationValueOutOfBounds`; `1` and `2^256 - 1` are accepted; a value above `2^256 - 1` cannot be encoded in the `uint256` field and is rejected before the factory, producing no C-11 or C-09 bounds error; no funding registration or community state exists on denial.

## Open decisions

No blocking protocol decision remains for C-11. Q-120 through Q-123 close the ceremony config, address, creator, and name/symbol questions. C-12 remains a separate spec for the genesis amount, protocol owner, immutable range, and allocation economics; C-11 requires the factory's creation-time request and the zero-balance skip. The function-level wiring matrix, clone or init-code choice, storage layout, function names, gas strategy, and the concrete `factorySalt` value are implementation or deployment choices and do not change the authorization outcomes in this spec.

C-07 remains the owner of sponsorship enforcement after registration. C-04, C-05, C-06, C-08, and C-09 remain the owners of their module behavior. The C-12 genesis gas treasury's success and anomaly semantics beyond the factory request and the zero-allocation skip are C-12 and C-07; they do not block C-11. No open item remains in this spec.

## Test map

All tests are planned; none exists yet. The Test column in the requirements table is the authoritative mapping from each requirement to at least one test. The following suites summarize the coverage.

| Suite | Requirements |
|---|---|
| Unit | FACTORY-001, FACTORY-002, FACTORY-003, FACTORY-004, FACTORY-006, FACTORY-007, FACTORY-008, FACTORY-009, FACTORY-010, FACTORY-011, FACTORY-012, FACTORY-014, FACTORY-015, FACTORY-016, FACTORY-019, FACTORY-020, FACTORY-022, FACTORY-037, FACTORY-038, FACTORY-040, FACTORY-042, FACTORY-046 |
| Golden vector | FACTORY-001, FACTORY-002, FACTORY-003, FACTORY-030, FACTORY-031, FACTORY-035, FACTORY-045 |
| Integration | FACTORY-004, FACTORY-005, FACTORY-013, FACTORY-017, FACTORY-018, FACTORY-019, FACTORY-020, FACTORY-021, FACTORY-022, FACTORY-023, FACTORY-024, FACTORY-025, FACTORY-026, FACTORY-027, FACTORY-028, FACTORY-029, FACTORY-030, FACTORY-031, FACTORY-032, FACTORY-033, FACTORY-034, FACTORY-035, FACTORY-036, FACTORY-039, FACTORY-040, FACTORY-041, FACTORY-043, FACTORY-045, FACTORY-046, FACTORY-047 |
| Access control | FACTORY-017, FACTORY-018, FACTORY-024, FACTORY-025, FACTORY-026, FACTORY-027, FACTORY-028, FACTORY-033, FACTORY-039, FACTORY-044 |
| Boundary and fuzz | FACTORY-004, FACTORY-005, FACTORY-006, FACTORY-008, FACTORY-009, FACTORY-010, FACTORY-011, FACTORY-014, FACTORY-015, FACTORY-021, FACTORY-030, FACTORY-040, FACTORY-042, FACTORY-046 |
| Event | FACTORY-029, FACTORY-030, FACTORY-032, FACTORY-035, FACTORY-045, FACTORY-047 |
| Invariant | FACTORY-014, FACTORY-019, FACTORY-021, FACTORY-023, FACTORY-036, FACTORY-039, FACTORY-043, FACTORY-044, FACTORY-047 |
| Error propagation | FACTORY-040, FACTORY-041, FACTORY-042, FACTORY-043, FACTORY-047 |
| Intent consumer extension | FACTORY-113 |

## References

- [Docs constitution](../../constitution.md)
- [Factory constitution](../../../contracts/factory/constitution.md)
- [Shared constitution](../../../contracts/shared/constitution.md)
- [Token constitution](../../../contracts/token/constitution.md)
- [Membership constitution](../../../contracts/membership/constitution.md)
- [Treasury constitution](../../../contracts/treasury/constitution.md)
- [Governance constitution](../../../contracts/governance/constitution.md)
- [Funding constitution](../../../contracts/funding/constitution.md)
- [C-10 signed payloads](../C-10-shared-signed-payloads/spec.md)
- [C-01 rust accrual, rate, and settlement](../C-01-token-rust/spec.md)
- [C-02 token and spendable balance](../C-02-token-erc20/spec.md)
- [C-03 supply and burns](../C-03-token-supply/spec.md)
- [C-04 membership registry](../C-04-membership-registry/spec.md)
- [C-05 membership supply changes](../C-05-membership-supply-changes/spec.md)
- [C-06 treasury custody and spending](../C-06-treasury-custody-and-spending/spec.md)
- [C-07 funding and sponsorship](../C-07-funding-sponsorship/spec.md)
- [C-08 governance proposals](../C-08-governance-proposals/spec.md)
- [C-09 governance actions](../C-09-governance-actions/spec.md)
- [Intent consumer for sponsored submission](../C-11x-factory-relay-intent-consumer/spec.md)
- [Glossary](../../glossary.md)
- [Capability map](../capability-map.md)
- [Architecture flows, §9.1](../../architecture/flows.md)
- [On-chain architecture, §6.1–§6.4 and §6.6](../../architecture/onchain.md)
- [Architecture decisions, §13.3](../../architecture/decisions.md)
- [Clarification log](../../clarification-log.md)
- [Product overview](../../overview.md)
- [ADR convention](../../adr/README.md)
