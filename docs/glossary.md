# Glossary

- **Status:** accepted, canonical terminology
- **Last updated:** 2026-12-09

This is the only glossary for the repository. It defines the vocabulary used in constitutions, specs, architecture pages, code, tests, and user-facing text. A definition here is terminology, not a protocol rule; binding behavior lives in the constitutions and accepted specs.

Where a definition depends on an unresolved decision, it says so. Do not treat an open item as settled because it appears here. Terms are grouped by theme; they are not ordered by importance.

**Canonical terminology:** the definitions of allowance, allowance checkpoint, allowance owner, approved spender, decayed allowance, value-moving delegated spend, allowance change, principal, and numeric domain are canonical as of the acceptance of C-02 and ADR-0002. The definitions of API resource, freshness envelope, page cursor, and public error are canonical as of the acceptance of C-19. The definitions of wallet identity, unlock session, signing request, self-paid transaction, pending submission, wallet state record, deployment binding, and wallet finality depth are canonical as of the acceptance of C-21. The terms backup reveal, onboarding state, onboarding progress marker, and community list entry are canonical as of the acceptance of C-23. The terms ceremony outcome, verification state, partial ceremony value, and preflighted ceremony value are canonical as of the accepted C-22 amendment (Q-197). The terms ceremony draft and identity presentation are canonical as of the acceptance of C-24. The terms payment draft, payment intent, and payment address presentation are canonical as of the acceptance of C-25. The terms governance draft, governance intent, and proposal identifier are canonical as of the acceptance of C-26. The terms membership invitation presentation, invitation draft, and known member roster are canonical as of the acceptance of C-27. The terms sponsorship draft, sponsorship intent, denial notice, and self-paid fallback are canonical as of the acceptance of C-28. The terms public view, freshness caption, stale snapshot, and display-derived value are canonical as of the acceptance of C-30. The terms proposal form, handoff account, handoff content, advisory calldata, handoff outcome, error reason, source block, and snapshot read are canonical as of the acceptance of C-31. The terms local dev account, chain explorer, demo community, demo member, local seed, seed marker, and local smoke test are canonical as of the acceptance of C-32. The terms CI gate, path filter, required check, affected set, merge queue, nightly, release checks, quarantine entry, and secret-scan allowlist are canonical as of the acceptance of C-34.

## Protocol and community

| Term | Definition |
|---|---|
| **Rust** | The EVM protocol and community-currency concept described by this repository. It is not the Rust programming language. |
| **rust** | The demurrage charge: value removed from a token balance over time and, in v1, moved to the community treasury. Use "demurrage" for the mechanism and "rust" for the charge. |
| **Demurrage** | A time-based loss of token value intended to discourage accumulation. Rust implements demurrage as rust. |
| **Community** | A group that operates one deployment of the Rust protocol: its token, membership, treasury, governance, and funding budget. |
| **Community ID** | The identifier clients and services use to scope data and actions to one community. Contract addresses are authoritative; the exact representation is defined by the API and SDK specs. |
| **`CommunityId`** | The SDK domain type that carries the Community ID. It is the 20-byte community address and carries no chain ID; the chain ID is a separate deployment-context input. See Community ID and Community address. |
| **Community address** | The deterministic on-chain address of one community, equal to its token address. It is derived from the config hash and a fixed factory salt. The registry and clients use it as the community identifier; `name` and `symbol` are labels, not identifiers. The exact derivation is defined by C-11. |
| **Community token** | The ERC-20 token issued for one community. The v1 protocol does not exchange, swap, bridge, or convert it for another community's token. |
| **Community contracts** | The token, membership, treasury, and governance contracts created for one community. The funding contract is registered per community but is a separate module. |
| **Source of truth** | The authoritative location for a concern: chain state for protocol state, Git-tracked constitutions and accepted specs for rules, and the glossary for terminology. Deployment artifacts and indexer data are derived caches. |
| **Open decision** | An unresolved design question that must be specified and approved before implementation depends on it. |

## People and governance

| Term | Definition |
|---|---|
| **Member** | An address whose membership is recorded in a community. One address can hold at most one membership per community. |
| **Membership record** | The registry entry for one address in one community. It contains the address, the optional alias, the active or inactive status, and the current approved member value. |
| **Active member** | A member whose status is active. Active membership is the source of voting power and the eligibility condition for member gas sponsorship. |
| **Inactive member** | A member whose status is not active. An inactive member cannot vote and remains queryable for history. Removal burns the member's approved value under the removal-burn rule. |
| **Rejoin** | An add-member action that returns an inactive member to active status. It is a new activation of the same membership record; it is not a second record and not an alias mutation. |
| **Outsider** | A wallet holder who is not a member of a community. An outsider may hold and transfer that community's tokens after a member invites them, but has no governance rights and pays their own gas. |
| **Candidate** | An address proposed for membership but not yet active. A candidate shares an address, an optional alias, and an approved value before the proposal. |
| **Initial member** | One of the three ceremony signers; the only members configured at community deployment. Each has an alias and approved value fixed in the community config. |
| **Initial registration** | The factory's write of exactly the three initial members during atomic community creation. It is not a post-creation membership mutation. |
| **Creator** | The ceremony participant who enters the initial community config. The creator is one of the three signers, is a user-experience role only, and has no protocol privilege after deployment. |
| **Alias** | An optional, unique, human-readable label for a member within a community. An alias is never the identity; the address is. |
| **Governance** | The community's proposal, voting, and execution system, and the contract that implements it. It is the preferred term over "DAO" for the protocol mechanism. |
| **DAO** | Decentralized autonomous organization. Older product text uses it for a community's governance; in specs, prefer "governance" or "community governance." |
| **Proposal** | A typed, member-created decision with a snapshot, voting window, approval threshold, and at most one execution. |
| **Proposal identifier** | The unique key of one proposal within one community. It is never reused, has no reserved or sentinel value, and is defined by C-08. C-26 consumes it as an explicit flow input and never allocates or fabricates it. |
| **Allowed proposal type** | One of the five permitted actions: add member, change member value, remove member, spend treasury, or change configuration. Arbitrary calldata is denied. |
| **Proposal snapshot** | The point at proposal creation that fixes the member set and approval threshold used for that proposal. Later joins, removals, or value changes do not alter it. |
| **Member snapshot** | The active-member set captured at the proposal snapshot. It is the electorate and the denominator for approval. |
| **Approval threshold** | The percentage of active members at the proposal snapshot whose yes votes are required for passage. The default is 50%; the allowed range is 1%–100%; it is not a majority of votes cast. |
| **Required yes count** | The number of yes votes that approves a proposal: `ceil(approval threshold × active member count at the snapshot / 100)`. It is fixed at proposal creation. |
| **Proposal status** | The derived state of a proposal: `voting` before its duration ends, `approved` or `rejected` at or after the end, and `executed` after a successful execution. |
| **Quorum** | A separate minimum-participation requirement. V1 denies a separate quorum; the approval threshold is the only participation rule. |
| **Vote** | A member's recorded choice on a proposal. Yes and no are settled choices; abstain is recorded but neutral. |
| **Abstain** | A recorded vote that neither approves nor rejects. Abstain is allowed and recorded, does not count toward the approval threshold, and has the same effect on the outcome as not voting. |
| **Execution** | The permissionless, idempotent application of a passed proposal. Each proposal executes at most once and calls only allowed module interfaces. |
| **Proposal duration** | The configured voting window for a proposal. The default is 7 days; the allowed range is 1 hour–30 days. |
| **Proposal limit** | The configured maximum number of proposals in a period. The default is 2 per active member per rolling 7-day window; the allowed range is 1–20 per member per rolling window. |
| **Rolling proposal window** | The period over which the proposal limit is counted. The default is 7 days; the allowed range is 1 hour–30 days. |
| **Cooldown** | A configured waiting period that bounds proposal creation. The default is 24 hours after a member creates a proposal; the allowed range is 0–7 days. |
| **Governance configuration** | The governance parameters that can be changed through an allowed proposal type, including threshold, duration, proposal limit, rolling window, cooldown, and rust rate. |
| **Slashing** | A non-normative term from the product overview for a community's response to a member who breaches trust. The settled path is a removal proposal; the removal burn is the only token effect in v1, and a separate token penalty is outside v1. |
| **Relayer allowlist** | The governance-approved set of relayer addresses allowed to consume a community's funding budget. |

## Token and rust

| Term | Definition |
|---|---|
| **Approved member value** | The token value governance has approved for an active member. The sum of active approved values defines the community's supply target. |
| **Member value** | Shorthand for approved member value. Use the full term in normative text. |
| **Value in force at execution** | The approved member value read at the start of a membership supply transition, before the membership state change. A removal burns it; a value change computes its signed delta against it. See C-05. |
| **Circulating supply** | In Rust documentation, the community-approved supply target: the sum of all active members' approved values. It is not a market-float metric. The architecture calls it "target circulating supply" when contrasting it with on-chain total supply. |
| **Total supply** | The actual ERC-20 supply on chain. Authorized mint, removal burn, and value-change burn keep it aligned with the approved supply target; after one or more capped burns, total supply is allowed to exceed the supply target by the total forgiven amount. C-05 owns the relationship between total supply and the supply target. |
| **Initial mint** | The one-time mint during atomic community creation that credits each initial member exactly their configured approved value and sets total supply to the sum of those values. The treasury receives no initial balance. C-11 owns the initial mint. |
| **Peg** | A target price for a community token. V1 has no on-chain peg, oracle, mint/redeem at a fixed price, or protocol-enforced parity; any reference to a local asset is a social convention outside the protocol. |
| **Oracle** | An external price feed. V1 has no on-chain oracle; prices are not protocol inputs. |
| **Base unit** | The smallest indivisible unit for transfers, mint, burn, and visible balances. The token has 18 decimals, so one whole token equals `10^18` base units. Rust accounting uses the finer rust unit. |
| **Rust unit** | `10^-18` of a base unit, or 36 decimal places of a whole token. Exact balances and uncollected rust are integer counts of rust units. |
| **Exact balance** | An account's full-precision balance in rust units, before rounding to a visible balance. It decays with rust and changes with transfers, mint, and burn. It is never negative. |
| **Visible balance** | `floor(exact balance / 10^18)`, expressed in base units. It is the balance returned by `balanceOf` and the amount an account may spend. |
| **Rate checkpoint** | A record of a rust-rate value and the timestamp from which it applies. Checkpoints define a piecewise-constant rust rate; a rate change has no retroactive effect. |
| **Rate history** | The ordered rate values and effective timestamps needed to compute piecewise accrual for any account. It may be stored as explicit checkpoints or an equivalent cumulative measure. |
| **Exact supply** | The total token supply in rust units: the total supply in base units times `10^18`. It equals the sum of all exact balances plus uncollected rust. |
| **Settlement timestamp** | The timestamp at which an account's exact balance was last brought current by rust settlement. It is the start of the next accrual interval for that account. |
| **Spendable balance** | The balance returned by `balanceOf` after rust is applied at the current timestamp, expressed in base units. It is the visible balance. Transfers settle rust before value moves. |
| **Allowance** | The stored amount, in base units, that an approved spender may transfer from an allowance owner's balance, together with a checkpoint. The effective amount at the current timestamp is the decayed allowance. `approve` replaces the amount and checkpoint; a value-moving delegated spend reduces and re-bases the remainder. The allowance query returns the decayed value rounded down to a whole base unit. |
| **Decayed allowance** | The allowance after applying the decay factor from its checkpoint to the current timestamp, rounded down to a whole base unit. It is computed by reads and is not stored. |
| **Allowance change** | A transaction that changes the stored allowance or its checkpoint. Continuous decay over time is not an allowance change and emits no event. |
| **Allowance checkpoint** | The timestamp at which an allowance was last set or re-based, including a same-value approval. Allowance decay is computed from it; a read-only allowance query does not advance it. |
| **Allowance owner** | The account that grants an allowance over its own balance. It is distinct from the protocol owner and needs no membership. |
| **Approved spender** | An address that an allowance owner has authorized to transfer the owner's tokens up to the decayed allowance. Approval is not membership and grants no governance rights. |
| **Principal** | The base-unit amount moved by a transfer, excluding the rust remainder that moves with it. The `Transfer` event reports the principal. |
| **Value-moving delegated spend** | A `transferFrom` that moves a positive principal between distinct accounts and therefore reduces and re-bases the allowance. |
| **Numeric domain** | The set of integer amounts a token quantity can represent. For C-02 allowances, it is the full range of the 256-bit unsigned base-unit amount type defined by TOKEN-059; no narrower numeric domain exists for allowances. |
| **Rust rate** | The annual nominal rate at which rust accrues continuously. The default initial value is 10%; the ceremony may set another non-negative value, and governance may change it. A negative rate is denied. A rate change applies immediately at execution; the old rate governs up to that timestamp and the new rate after it, with no retroactive effect. |
| **Rust period** | The annual time basis over which the rust rate applies: 365 days = 31,536,000 seconds. In v1 rust accrues continuously with continuous compounding; there is no discrete settlement period. |
| **Rust precision** | The canonical fixed-point precision for rust accounting: the annual rate is an integer in units of `1e-18`, and exact balances and uncollected rust are tracked in units of `1e-18` of a base unit (36 token decimals). Final results round down to that precision. |
| **Rust remainder** | The fractional part of an account's exact balance below one base unit. It follows the balance and cannot be shed by transferring tokens. On a partial transfer, it is split proportionally to the transferred amount, and the rounding residue stays with the sender. It is distinct from uncollected rust. The visible balance rounds down. |
| **Uncollected rust** | The fractional part of accrued rust that has been removed from exact balances but not yet transferred to the treasury because it is below one base unit. It is held in a protocol-level escrow and transferred to the treasury when it reaches whole base units. It is a pending transfer, not a rust destination. |
| **Rust destination** | Where rust goes. In v1 there is exactly one destination: the community treasury. The uncollected-rust escrow is a pending transfer, not a destination. Treasury outflows are separate proposal-bound spending, not rust destinations. |
| **Rust sink** | Synonym for rust destination. The only v1 sink is the community treasury; the uncollected-rust escrow is not a sink. |
| **Rust settlement** | The accounting step that brings a balance current by applying accrued rust, moving whole base units to the treasury, and moving the fractional part to the uncollected-rust escrow. Anyone may settle any account at any time; settlement is idempotent. A transfer settles each non-exempt party before value moves, and every credit settles the recipient first; the treasury is never settled; there is no separate claim transaction. |
| **Rust-exempt** | Excluded from rust accrual. The community treasury address is rust-exempt. |
| **RustMath** | The shared, pure Solidity math used for demurrage and supply calculations. The tokenomics SDK mirrors it for previews only. |
| **Treasury** | The per-community contract that holds the community token and makes governance-approved, proposal-bound transfers. It is rust-exempt. |
| **Treasury spend** | A treasury outflow that references a passed proposal ID. Duplicate proposal IDs, zero addresses, and zero amounts are denied. |
| **Removal burn** | The burn applied when a member is removed: the member's approved value is burned first from the member's balance; any shortfall is burned proportionally from every positive spendable balance, including the treasury, subject to the burn cap. A balance above the approved value remains with the removed member as an outsider. |
| **Value-change burn** | The burn applied when an approved value is lowered: the difference is burned first from the member's balance; any shortfall is burned proportionally from every positive spendable balance, including the treasury, subject to the burn cap. |
| **Socialized burn** | The part of a removal or value-change burn that exceeds the member's balance and is burned proportionally from every positive spendable balance, including the treasury. Rounding uses the largest-remainder method with a deterministic tie-break. If the shortfall exceeds all positive balances, every positive balance is burned and the remainder is forgiven. |
| **Burn cap** | The limit on a socialized burn when positive balances are insufficient. Every positive balance is burned and the unburned remainder is forgiven; the removal or value reduction still executes. |
| **Burn target** | The base-unit amount the authorized caller requests to remove for a burn account. C-05 computes it from the approved value in force at execution. |
| **Burn account** | The non-zero address supplied by the authorized caller whose approved value is being removed by a burn. At the token level it need not be an active member; C-05 owns the membership eligibility of the change. |
| **Burn-account-first amount** | The smaller of the burn target and the burn account's spendable balance. It is burned from the burn account before any socialized shortfall. |
| **Available for socialization** | The sum of the positive spendable balances in the burn's positive-balance snapshot, excluding the burn account after the burn-account-first amount. |
| **Positive-balance snapshot** | The spendable balances of all accounts with a positive spendable balance at the start of a burn, taken before the first settlement or debit, including the treasury and excluding the burn account after the burn-account-first amount. |
| **Ascending address order** | The deterministic order for tie-breaks and event ordering: addresses compared as unsigned 160-bit integers, lower value first. |
| **Accounted balance** | The balance implied by recorded inflows and outflows for a treasury or funding pool. It is reconciled with the actual balance. |
| **Sync** | A permissionless treasury operation that records unsolicited token transfers so the accounted balance tracks the token balance. |

## Gas and relaying

| Term | Definition |
|---|---|
| **Gas** | The native-chain fee required to execute a transaction. |
| **Native coin** | The chain's gas currency. It is distinct from a community token. |
| **Gas split** | The v1 rule that active members are sponsored by their community's funding pool, while non-members and inactive members pay their own gas. If sponsorship is denied, an active member may still submit a self-paid transaction. |
| **Funding pool** | The per-community contract that holds native gas and accounts for sponsorships. Any address may deposit native gas; the pool never holds community tokens. The historical product term "founding contract" is superseded by "funding pool". |
| **Genesis gas treasury** | The protocol-level native-gas pool that bootstraps new communities. Anyone may deposit; the factory requests and the genesis gas treasury transfers a bounded per-community amount to the new community's funding pool. It holds no community tokens and is not a rust sink. |
| **Genesis gas amount** | The per-community amount the factory requests from the genesis gas treasury for a new funding pool. The transfer is capped by the pool balance. The current amount is set by the protocol owner within an immutable range. |
| **Protocol owner** | The single address allowed to set the genesis gas amount within an immutable range. It cannot withdraw pool funds, redirect allocations, or change deployed communities. Ownership transfers in two steps; the owner may renounce, which fixes the amount at its current value. The concrete minimum, initial, and maximum values are deployment inputs, not protocol constants. |
| **Budget** | The native gas available to one community's funding pool. One community cannot spend another community's budget. |
| **Gas sponsorship** | Payment of a transaction's gas from a community's funding pool on behalf of an active member. A denied sponsorship does not block a self-paid transaction. |
| **Sponsored transaction** | A transaction whose gas is paid from a community funding pool. |
| **Per-transaction cap** | The maximum sponsorship allowed for one transaction. It is set in the ceremony config, may be changed by governance, and has no universal default. |
| **Per-member rate limit** | The maximum sponsorship allowed for one member over a defined period. It is set in the ceremony config, may be changed by governance, and has no universal default. |
| **Rate-limit period** | The period over which the per-member sponsorship limit is measured. It is set in the ceremony config, must be greater than zero, and may be changed by governance. |
| **Relayer** | The off-chain service that validates a signed member intent and submits an allowed transaction. It holds only its operational gas key and never user funds or user keys. |
| **Allowed relayer** | A relayer on a community's governance-approved allowlist. The ceremony config may set an initial allowlist, which may be empty; other relayers cannot consume that community's budget. |
| **Signed intent** | A member-signed request to a relayer. The relayer verifies signature, chain ID, nonce, deadline, target, selector, value, membership, and budget before submission. |
| **User-operation hash** | The idempotency key for a relayed submission. Duplicate submissions are denied and retries reuse the same hash. |
| **ERC-4337 paymaster** | A candidate sponsorship mechanism in which an account-abstraction paymaster funds gas. It is not selected for v1. |
| **Meta-transaction** | The selected v1 sponsorship mechanism: a third party submits an EIP-712-signed `RelayIntent` to the per-community trusted-forwarder consumer. C-20 and ADR-0003 define it. |
| **Relay intent** | The C-20 inner payload `RelayIntent(address member,address community,address target,bytes4 selector,uint256 value,bytes32 calldataHash,uint256 gasLimit)` that a member signs to authorize one sponsored operation. Its fields are owned by C-20; its envelope, signature, nonce, and deadline are owned by C-10. |
| **Intent consumer** | The per-community deployed contract that validates a relay intent, owns its nonce registry, attributes the effect to the member, and applies the effect. It is also the immutable trusted forwarder of the community token and governance. It is specified by the intent-consumer contract spec, not by C-20. |
| **Trusted forwarder** | The immutable per-community intent consumer that the community token and governance recognize. When it calls them with the member address appended to the calldata, they resolve the member as the actor; every other caller acts as itself. |
| **Forwarded call** | A call from the trusted forwarder to the token or governance with the 20-byte member address appended to the target calldata. The consumer validates the relay intent before making it. |
| **Resolved actor** | The address a target uses as the caller: the appended member for a forwarded call from the trusted forwarder, or `msg.sender` otherwise. |
| **Charge key** | The opaque identifier Funding records for one sponsored transaction. C-20 defines it as the user-operation hash and authenticates the relayer; Funding treats it as opaque. |
| **Submission state** | The idempotency record state of a sponsored submission: `received`, `submitted`, `confirmed`, or `failed`. It is owned by C-20. |
| **Relayer operational address** | The address of the relayer's operational gas key, used as the on-chain sender and as the relayer identity presented to Funding. It is not a user address and never controls user funds. |
| **Receipt confirmation policy** | The relayer service configuration that determines when an included transaction is treated as confirmed for charge presentation. It has no universal protocol value. |
| **Idempotency record** | The relayer's persisted record for one user-operation hash, containing the submission state and operational metadata. C-20 owns it; it is not a protocol event. |
| **Preflight result** | The typed success or failure of the relayer preflight, carrying a stable category and the owner error code when applicable. C-20 owns it. |
| **Fallback signal** | The typed signal that tells the wallet that sponsorship is unavailable and that a self-paid transaction remains allowed. C-28 owns the user experience. |
| **Operational gas key** | The relayer's own key for paying gas, held in the secret manager. It is not a user key and controls no user funds. |

The terms relay intent, charge key, submission state, relayer operational address, receipt confirmation policy, idempotency record, preflight result, fallback signal, and operational gas key are canonical as of the acceptance of C-20. The terms intent consumer, trusted forwarder, forwarded call, and resolved actor are canonical as of the acceptance of ADR-0003 and the consumer spec; the C-02/C-08 amendments are normative.

## Contracts and deployment

| Term | Definition |
|---|---|
| **`shared`** | The stateless contract module containing interfaces, types, errors, events, EIP-712 helpers, and `RustMath`. It contains no policy. |
| **Token** | The per-community ERC-20 contract that owns balances, supply, and rust accounting. |
| **Membership** | The per-community contract that owns members, aliases, approved values, and active status. Only governance mutates it. |
| **Funding** | The contract module that owns per-community gas budgets and the relayer allowlist. |
| **Factory** | The contract that verifies the three-party ceremony, deploys and wires a community, registers its funding, and keeps an append-only registry. It has no post-deployment admin. |
| **Wiring matrix** | The explicit mapping of deploy-time roles and allowed calls among the factory, community contracts, and funding. The factory spec defines the required authorization outcomes; function-level wiring is an implementation choice. |
| **Three-party ceremony** | The deployment flow in which three distinct addresses exchange QR data and sign the same community config with the same nonce and deadline. Deployment is atomic. |
| **Community config** | The initial name, symbol, rust parameters, the three signers' aliases and approved values, and thresholds fixed at deployment. Later changes go through governance. |
| **Config hash** | The digest of the community config that all three ceremony participants sign. |
| **EIP-712** | The standard for hashing and signing typed structured data. Wallet signing uses human-readable EIP-712 payloads. |
| **Domain separator** | The EIP-712 hash of the domain `(name, version, chainId, verifyingContract)`, recomputed for the chain in force at verification. |
| **Signed payload** | An EIP-712 envelope that binds an inner typed payload to one chain, verifying contract, payload type, nonce, deadline, and signer set. C-10 owns its validity. |
| **Payload type** | The EIP-712 type of an inner payload, identified by the type hash `keccak256(typeString)` and carried by the envelope as `payloadType`. |
| **Payload hash** | The EIP-712 `hashStruct` of an inner payload, carried by the envelope as `payloadHash` and recomputed by the verifier from the decoded payload. |
| **Payload type declaration** | The consumer-owned, fixed tuple of canonical type string, ordered field list, verifying contract, required signer set, and signature count for one payload type. |
| **Verifying contract** | The single non-zero contract named in the EIP-712 domain that validates a payload type or whose state authorizes the payload's effect. |
| **Required signer set** | The set of addresses a payload type requires; it is compared as a set and canonicalized in ascending address order for the nonce scope. |
| **Signer set** | The distinct addresses that signed one payload, compared as a set with the payload type's required signer set in ascending address order. |
| **Nonce** | A one-use value in a signed payload that prevents replay. Used ceremony nonces are permanently denied. |
| **Nonce scope** | The tuple `(chainId, verifyingContract, payloadType, canonical signer set)` in which a nonce is single-use. |
| **Deadline** | The expiry time of a signed payload. Expired payloads are denied. |
| **Replay key** | The tuple `(chainId, verifyingContract, payloadType, canonical signer set, nonce)` that a consumer records to deny a reused nonce. |
| **Salt** | A fixed deployment input used with the config hash to derive a deterministic community address. The exact derivation belongs to the factory spec. |
| **Release salt** | A fixed 32-byte value derived deterministically and injectively from a chain ID, a release identity, and a contract key, used with CREATE2 to determine the address of a contract the release deployer deploys directly. It is distinct from the community `Salt`. |
| **EIP-1167 clone** | A minimal proxy that delegates to an immutable implementation. The factory may use clones; implementations are not upgradeable. |
| **Immutable deployment** | A deployment with no upgrade admin, no proxy upgrade path, and no built-in migration function. A new version is a separate deployment and requires a migration spec, an ADR, and explicit user approval. |
| **Upgrade admin** | A privileged role that can replace contract code. It is denied in Rust. |
| **Migration** | The controlled move of state or users to a new contract version. V1 has no built-in migration; a new version is a separate deployment, and moving state requires a future migration spec and ADR. |
| **Registry** | The factory's append-only list of created communities. Entries are never deleted or modified. |
| **Deployment artifact** | A generated record of deployed addresses and metadata, owned by `infra/` and consumed by the SDK, services, and dashboard. Chain state remains authoritative. |
| **Deployment manifest** | The deployment artifact that records chain ID, addresses, transaction hashes, commit SHA, and implementation versions. |
| **Deployment registry** | The generated, committed record inside `sdk-core` that maps a chain ID and release to the addresses and version metadata published by `infra/`. It is a derived cache, not a source of truth, and it is not the factory community registry. |
| **Release identity** | An opaque, non-empty label that, together with a chain ID, identifies one published deployment artifact. It is compared exactly and is not the ABI version. |
| **ABI version** | An opaque, non-empty label that identifies the ABI set of a release. Generated bindings compare it exactly against the deployment entry, and it is distinct from the release identity. It is not parsed into version components. |
| **Artifact hash** | The SHA-256 hash of the canonical identity fields of a deployment manifest, binding one release identity to one exact artifact content. |
| **Verified deployment** | A published deployment artifact whose bytecode, constructor-argument, and manifest-to-chain checks all passed. Source verification on an explorer is not part of the definition. |
| **Artifact compiler** | The `infra/`-owned generator that validates published manifests against the committed schema and emits the committed consumer projections. |
| **ABI** | The contract application binary interface. ABIs are generated from contracts and consumed by generated bindings. |
| **Generated binding** | Client code generated from contract ABIs and types. Hand-written contract bindings are denied. |
| **Chain ID** | The identifier of an EVM chain. It is included in signed payloads to prevent cross-chain replay. |
| **Externally owned account (EOA)** | An address controlled by a private key. C-10 identifies a signer by ECDSA recovery and does not inspect whether the address has code. |

## Off-chain data and services

| Term | Definition |
|---|---|
| **EVM** | Ethereum Virtual Machine. Rust contracts target EVM-compatible chains. |
| **EVM L2** | An EVM-compatible layer 2 network. The pilot targets an EVM L2; the final chain choice is open. |
| **Chain** | The deployed EVM ledger that holds authoritative protocol state. |
| **RPC endpoint** | The transport used to read chain state and submit transactions. It is untrusted; chain ID and response checks apply. |
| **Event** | A log emitted by a contract. The indexer decodes events into its read model. |
| **Indexer** | The read-only service that decodes chain events, handles reorgs, and writes a reconstructable Postgres read model. It holds no keys. |
| **Ingestion** | The process of reading, decoding, validating, and persisting chain events. |
| **Read model** | The Postgres data derived from chain state and served by the API. It is a cache, not a source of truth. |
| **Idempotent** | Producing the same result when an operation is repeated. Indexer ingestion and relayer submissions must be idempotent. |
| **Exactly-once ingestion** | Event processing whose persisted effect occurs once per `(chainId, txHash, logIndex)`, even when the input is replayed. |
| **Finality** | The configured depth after which chain data is treated as settled for indexing. Data above that depth is provisional. |
| **Provisional** | Indexed data that is above the configured finality depth and may still be rolled back by a reorg. |
| **Reorg** | A chain reorganization that replaces previously observed blocks. The indexer rolls back affected rows. |
| **Genesis replay** | Rebuilding the read model by replaying events from the chain's first block. |
| **Deterministic rebuild** | A genesis replay that produces an identical read model. CI verifies it against a stored snapshot. |
| **Indexed block height** | The chain block height reflected by indexed data. Every API response and dashboard view exposes it. |
| **Freshness timestamp** | The time associated with indexed data, exposed so clients can distinguish fresh from stale data. In C-17 it is the block timestamp of the indexed head, and it is unavailable before the first committed block. |
| **Chain head** | The highest block number successfully observed from the chain. It is an ingestion input and is unavailable until the first successful observation. |
| **Block record** | The persisted identity of one indexed block: block number, block hash, parent hash, and block timestamp. Every indexed block has exactly one block record, including a block with no protocol events. |
| **Canonical record** | An ingestion record that belongs to the current canonical chain and contributes to projections, heads, and exactly-once ingestion. A non-canonical record is retained only for audit and never served as current state. |
| **Canonical state** | The canonical or non-canonical condition of an ingestion record. Only a canonical record contributes to projections, heads, and exactly-once; a non-canonical record is retained for audit and never served as current state. |
| **Checkpoint** | Shorthand for ingestion checkpoint in C-17. |
| **Output availability** | The lifecycle condition that determines whether an ingestion output has a value. An unavailable output has no value and is distinct from zero and from every block number; C-18 and C-19 choose its representation. |
| **Replacement chain** | The chain observed after a reorg that replaces previously indexed blocks. The indexer rolls back to the common ancestor before applying it. |
| **Replacement head** | The highest block number observed on the replacement chain during reorg resolution. |
| **Lowest affected block** | The first block number after the common ancestor that differs between the indexed chain and the replacement chain; it is the ancestor's block number plus one. |
| **Verification replay** | A read-only replay from an earlier block, including chain genesis, used to compare the reconstructed state with a reference. It runs against a disposable verification target and must not change production records, projections, heads, or the checkpoint. |
| **Decode failure** | The operational failure that occurs when a registered protocol contract emits a log with an unknown topic or with indexed or data fields that do not decode completely. It stops the batch and commits no record from the failed block. |
| **Duplicate conflict** | The operational failure that occurs when a canonical ingestion record's key is received again with different canonical content. It stops the batch and never overwrites the existing record. |
| **Ingestion record** | A record of one decoded protocol event, carrying chain, block, transaction, and log identity, the emitting contract address, the raw log, the decoded event name and fields, the ABI version, and the transfer classification when the event is a `Transfer`. Its identity and decoded content are immutable after commit; a reorg removes it or marks it non-canonical. It is the unit keyed by exactly-once ingestion. |
| **Ingestion checkpoint** | The identity of the last block whose ingestion batch committed atomically, including its number, hash, and parent hash, plus the deployment identity used for that batch. It is the resume point for replay. |
| **Replay origin** | The configured start block from which ingestion and replay begin. It is the earliest block that can contain protocol events for the deployment; a replay from an earlier block must produce the same state. |
| **Retained reorg window** | The configured number of recent block identities retained to find a common ancestor during a reorg. It must be at least the finality depth. |
| **Common ancestor** | The highest block that is identical on the previously indexed chain and the replacement chain, identified by block number and block hash; a reorg rolls back to it before applying replacement blocks. |
| **Indexed head** | The highest block number whose ingestion batch is committed. It includes blocks with no protocol events and is the indexed block height that ingestion exposes. |
| **Provisional head** | The highest indexed block number that is provisional. It is unavailable before the first committed block and when no indexed block is provisional; with a positive finality depth, every committed indexed head is provisional, so the provisional head equals the indexed head after the first commit. |
| **Finalized head** | The highest block number at or below which indexed data is final for the configured finality depth; no block is final before enough blocks are indexed, and the finalized head is unavailable when no block is final. It is derived from the indexed head, the finality depth, and the replay origin. |
| **Finality depth** | The positive per-chain number of blocks after which indexed data is treated as final. It is a deployment input, not a universal protocol constant. |
| **Finality violation** | The operational failure that occurs when a reorg or a chain head would change data at or below the finalized head. It halts ingestion before rollback and requires a rebuild. |
| **Ingestion lag** | The difference between the chain head and the indexed head, in blocks; it is unavailable before the first committed block. |
| **Finality lag** | The difference between the chain head and the finalized head, in blocks; it is unavailable when no block is final. |
| **Removed log** | A log the RPC reports as removed from the canonical chain. It is never ingested as canonical and signals a reorg. |
| **Transfer classification** | The ingestion-level label assigned to a token `Transfer` event from the closed set `mint`, `burn`, `settlement-credit`, `treasury-spend`, and `ordinary-transfer`, derived only from the emitting token, the decoded counterparties, and the owner-spec events in the same settlement block or transaction. It adds no protocol effect. |
| **API** | The read-only HTTP or GraphQL service over the indexer database. It holds no keys and never writes protocol state. |
| **API resource** | A named, versioned public read endpoint under `/v1` that maps to one API requirement and to one or more C-18 read-model entities. It is not a database table, a route implementation, or a presentation view. |
| **Freshness envelope** | The mandatory metadata object in every C-19 response that carries the C-18 global freshness outputs and, for community-scoped responses, the per-community last affecting block, without recomputing them. |
| **Page cursor** | The opaque server-issued token that resumes a C-19 list at the next stable position. Clients must not parse it; offset and page-number paging are denied. |
| **Public error** | A transport or API failure returned by C-19 as a stable code and HTTP status, distinct from a protocol error, that never contains SQL, stack traces, or internal details. |
| **Cursor pagination** | A bounded list-pagination method that uses an opaque cursor instead of an unbounded offset. |
| **Cache** | A derived copy of authoritative data that can be discarded and rebuilt. Postgres, API responses, and wallet UX state are caches where applicable. |
| **Public data** | Community information visible without login: configuration, balances, membership aliases, proposals, votes, treasury, and funding summaries. The exact API fields belong to the API spec. |
| **Private data** | Keys, mnemonics, signed payloads, operational secrets, and any field the API spec marks non-public. Private data is never served, indexed, or logged. |
| **Read-model entity** | A logical unit of the read model with a stable key, defined fields, relations, and provenance. The entity catalog is owned by C-18, and an entity outside it is denied. |
| **Provenance record** | The per-row attribution to chain data: chain ID, block number, block hash, transaction hash, transaction index, log index, block timestamp, finality status, and indexed at. Every derived read-model row carries one. |
| **Freshness record** | The stored global or per-community read-model metadata that carries the heads, lags, freshness and projection timestamps, and the availability state of each output. C-18 stores it and C-19 exposes it. |
| **Provisional row** | A read-model row whose block is above the finalized head. It is marked provisional, served with that mark, and never presented as final. |
| **Projection timestamp** | The block timestamp of the indexed head at which time-dependent read-model values, such as the visible balance, the decayed allowance, and the treasury rust credit, were computed. A projected value is stored with it and is not a live value. |
| **Read-model schema version** | The logical version of the C-18 entity and field set, recorded with the deployment identity and used to attribute a row set and a rebuild to one schema. |
| **Indexed at** | The ingestion time recorded when a read-model row was written. It is operational metadata, excluded from the deterministic rebuild comparison. |
| **Current row** | A read-model row that holds the present state of one key, updated in place and keeping its key for its whole life; it reflects the consensus-last affecting event and is distinct from an append-only history row. |
| **Event-derived field** | A read-model field fixed by the event that established the row. It changes only when a later event establishes a new value or a reorg restores or removes the row, never because time passes. |
| **Projected field** | A read-model field computed at the projection timestamp under an owner rule, such as a visible balance or a decayed allowance. It is recomputed at each new head and never changes an event-derived field or moves value. |
| **Availability state** | The explicit stored condition of a freshness output: available with its value, or unavailable with no value. An unavailable output is never encoded as zero, a negative number, a block number, or an empty value. |

## Clients

| Term | Definition |
|---|---|
| **Wallet** | The Kotlin Multiplatform Android application that holds keys, signs intents, scans QR payloads, and supports multiple communities. |
| **Wallet core** | The wallet module that owns key derivation, secure storage, the chain client, and signing. It performs no protocol math. |
| **Wallet QR** | The wallet module that encodes, decodes, and validates QR payloads. It has no key access and performs no chain writes. |
| **Wallet flows** | The wallet module that implements ceremony, payment, proposal, and vote state machines and orchestrates core, QR, and SDK calls. |
| **Onboarding state** | The wallet flow's progress through onboarding: `uninitialized`, `creating`, `restoring`, `backup_pending`, or `ready`. It overlays the C-21 wallet lifecycle and never replaces it. C-23 owns it. |
| **Onboarding progress marker** | The persisted, non-secret record of the onboarding state, the flow version, the completion flag, and the selected community. It contains no key material, no mnemonic word, no challenge position or answer, and no signed payload. C-23 owns it. |
| **Ceremony draft** | The C-24-owned, non-secret, versioned local record of one in-progress ceremony: the config, the config hash, the nonce, the deadline, the deployment selection, the canonical C-16 ceremony envelope (which carries the signatures), the decoded verification state, the role, and the flow version. It contains no key material, no mnemonic, no signed transaction, and no secret. It is distinct from a C-21 wallet state record and from a pending submission. |
| **Identity presentation** | The C-29-rendered or C-29-scanned QR that carries only a participant's canonical C-13 address for the ceremony. It is not a C-16 payload, it authorizes nothing, and C-24 treats it as untrusted input and confirms it visually. |
| **Payment draft** | The C-25-owned, non-secret, versioned local record of one in-progress payment: the community and chain of the payment, the recipient, the amount, the local label shown, the preview status and its block reference, the last outcome, and the flow version. It contains no key material, no mnemonic, no signed transaction, and no secret. It is distinct from a pending submission and from a payment outcome. |
| **Payment intent** | The tuple community, chain, recipient, and amount that one payment draft authorizes. It is the idempotency unit before broadcast and is unchanged by a retry of the same draft. It is not a signed payload and not a protocol object. |
| **Payment address presentation** | The C-29-rendered or C-29-scanned QR that carries only a participant's canonical C-13 address for a payment, in either direction. It is not a C-16 payload, it authorizes nothing, C-22 does not scan it, and C-25 treats it as untrusted input and confirms it visually. |
| **Governance draft** | The C-26-owned, non-secret, versioned local record of one in-progress governance operation: the operation, the community and chain, the action type and fields or the proposal identifier and choice, the creation context, the preview status and its block reference, the last outcome, and the flow version. It contains no key material, no mnemonic, no signed transaction, and no secret. It is distinct from a pending submission. |
| **Governance intent** | The tuple one governance draft authorizes: community, chain, creator, action type and fields, and creation context for a creation; community, chain, proposal identifier, and choice for a vote; community, chain, and proposal identifier for an execution. It is the idempotency unit before broadcast and is unchanged by a retry of the same draft. It is not a signed payload and not a protocol object. |
| **Sponsorship draft** | The C-28-owned, non-secret, versioned local record of one in-progress sponsorship: the community and chain, the prepared operation descriptor, the nonce, the deadline, the gas limit, the active path, the user-operation hash, the C-21 pending key, the last C-20 state, the last denial category and owner code, the last outcome, and the flow version. It contains no signed intent, no signature, no signed transaction, and no key material. |
| **Sponsorship intent** | The tuple one sponsorship draft authorizes before signing: community, chain, target, selector, `value = 0`, calldata hash, gas limit, nonce, and deadline. It is the idempotency unit before signing and is unchanged by a retry of the same draft. It is not the C-20 `RelayIntent` and not a protocol object. |
| **Denial notice** | The C-28-owned, transient presentation of a C-20 fallback signal or a C-28 pre-submission unavailability, carrying the category, the owner error, and the offered retry, self-paid, and cancel actions. It is not a persistent denial state. |
| **Self-paid fallback** | The C-28-owned presentation that offers the same prepared operation as a self-paid transaction after sponsorship is unavailable, with a fresh selection consent. C-21 signs and the caller executes the self-paid transaction; C-28 does not. |
| **Backup reveal** | The holder-approved, unlocked, single-session presentation of all twelve words of the wallet mnemonic on a protected surface. C-23 owns the policy, C-21 delivers the words, and C-29 renders and protects the surface. |
| **Community list entry** | One local row of the wallet community list, built from a C-21 wallet state record and carrying the community identifier, its labels, its chain ID, the selection marker, and a freshness or stale marker. It is UX state, not protocol state. C-23 owns the list; C-21 owns the underlying record. |
| **Android app** | The thin Jetpack Compose UI that renders wallet flow state and sends user intents. It contains no protocol logic. |
| **Secure storage** | Platform-provided protected storage for mnemonics and private keys. Key material never enters UI state, logs, crash reports, or server requests. |
| **Wallet identity** | The single mnemonic-derived key identity of one wallet, independent of community and chain. C-21 owns it. |
| **Unlock session** | The time-bounded, device-authenticated state in which the wallet core may sign. It ends on timeout, on moving to the background, on reaching the failed-attempt threshold, or on an explicit lock. C-21 owns it. |
| **Signing request** | One validated request to sign a C-10 envelope or a self-paid transaction, carrying its complete display model and the holder's fresh approval. C-21 owns it. |
| **Self-paid transaction** | An EVM transaction from the wallet's own EOA, in the closed operation set of C-21, whose gas the wallet pays. |
| **Pending submission** | The wallet's local record of one broadcast transaction or one signed sponsored intent that awaits a receipt or a terminal outcome. C-21 owns it. |
| **Wallet state record** | One wallet UX cache entry scoped to a `(chainId, communityId)` pair and tagged with the block height at which it was read. C-21 owns it. |
| **Deployment binding** | The wallet's per-chain record resolved through the C-13 deployment registry for one `(chainId, release identity)` pair, carrying the `Deployment` view and the chain's RPC endpoint set. A wallet holds at most one binding per chain ID. |
| **Wallet finality depth** | The per-chain confirmation depth the wallet uses to label a value final or provisional. It is a C-21 configuration input and is distinct from the C-17 indexer finality depth. |
| **Membership invitation presentation** | A C-29-rendered or C-29-scanned QR introduced by C-27 that carries only a chain ID, a canonical C-13 community address, and the inviter's canonical C-13 address. It is not a C-16 payload, it authorizes nothing, C-22 does not scan it, and C-27 treats it as untrusted input and confirms it visually. |
| **Invitation draft** | The C-27-owned, non-secret, versioned local record of one in-progress membership `share` or `accept`: the operation, the chain, the community, the inviter, the last own-membership and inviter-membership status with their block reference or `unavailable`, the last outcome, and the flow version. It contains no key material, no mnemonic, no signature, no signed transaction, and no pending submission. |
| **Known member roster** | The C-27-owned, non-authoritative local set of addresses observed active in one community during a successful member-list read, used only to decide which per-address status reads to perform for removal visibility. It is never the source of the active member set. |
| **Ceremony outcome** | The ceremony branch of a wallet QR scan result: a partial ceremony value with the `unverified_partial` verification state, a preflighted ceremony value with the `preflight_complete` verification state, or a typed failure. C-22 owns it. |
| **Verification state** | The C-22-owned classification carried by a ceremony outcome: `unverified_partial` for a ceremony envelope carrying zero, one, or two signatures, and `preflight_complete` for one carrying three signatures whose offline C-10 preflight passed. It is neither a C-16 field nor a C-10 verdict. C-22 owns it. |
| **Partial ceremony value** | The decoded C-16 ceremony value delivered by the wallet QR scanner with the `unverified_partial` verification state. It carries no C-10 verdict and no signer-set, nonce, or deadline claim, and is collected by a wallet flow rather than submitted. C-22 owns it. |
| **Preflighted ceremony value** | The decoded C-16 ceremony value delivered by the wallet QR scanner with the `preflight_complete` verification state after one successful offline C-10 preflight. It asserts nothing about the chain-state checks that remain C-10's at authorization and execution. C-22 owns it. |
| **QR payload** | A versioned, bounded, public-data-only message exchanged by QR. It contains no secrets and is validated before use. |
| **QR envelope** | The versioned binary frame defined by C-16 that carries one QR payload type, an expiry, a community scope when the type requires it, a bounded canonical payload, and a CRC-32 checksum. It is transport, not authentication; the signed payload remains C-10. |
| **QR payload type tag** | The one-byte identifier in a QR envelope that selects the typed codec: `0x01` ceremony or `0x02` proposal handoff in v1. It is distinct from the EIP-712 Payload type. |
| **QR checksum** | The CRC-32 value in a QR envelope that detects accidental corruption of the envelope bytes. It is integrity, not authentication. |
| **Scan session** | The bounded interval in which the wallet QR scanner accepts camera frames or one still image, enforces a timeout and cancellation, and delivers at most one result. C-22 owns it. |
| **Static image input** | A still image the wallet holder selects from device storage or an import surface, validated by the same pipeline as a camera frame with bounded bytes, dimensions, and format. C-22 owns it. |
| **Scanner replay record** | The local, bounded record of a validated QR envelope's fingerprint, timestamp, payload type, and community, used to deny a repeated envelope at the scanner. It is not a protocol nonce record. |
| **Scanner error** | A wallet error raised by the wallet QR scanner, distinct from a C-16 codec failure, a C-10 signed-payload denial, and a protocol error. C-22 owns the codes. |
| **Scan result** | The single typed outcome a scan session delivers: a validated C-16 value or a typed failure. C-22 owns its delivery. |
| **Canonical encoding** | A deterministic byte encoding in which the same input always produces the same output and signatures verify over those bytes. |
| **Replay-safe** | Protected against reuse by a nonce and deadline, with expired or reused payloads denied. |
| **Blind signing** | Signing a payload whose action, target, amount, community, and expected effect the user cannot inspect. It is denied. |
| **Dashboard** | The public Next.js application that reads community data and constructs proposal intents. Every write is signed in the wallet. |
| **Proposal preview** | The decoded display of a proposal's action, target, amount, community, and expected effect before wallet signing. |
| **Proposal form** | The C-31-owned client-side state of one in-progress proposal action: the selected community, the action type, the action fields, the handoff account, the creation context, the C-15 result, the preview, the consent, and the handoff outcome. It is not a C-26 governance draft and contains no signature. |
| **Handoff account** | The canonical account address the dashboard expects the wallet to sign with. It is the `creator` supplied to C-15 and the expected creator in the handoff content. The handoff account comes from a connected signing session attestation or an explicit canonical-address entry typed or pasted into a single text field and labelled `unverified`; a file import, contact picker, QR scan, alias lookup, QR identity presentation, alias, community name, symbol, and ENS name are denied as an account source. The handoff account must be non-zero. The wallet verifies the account against its own identity before signing. |
| **Handoff content** | The channel-neutral content the dashboard delivers to the wallet: the chain ID from the C-19 envelope, the community ID, the action type, the typed action fields, the canonical action payload from C-15, and the expected creator account as a verification expectation. It carries no prospective member snapshot, threshold, duration, `createdAt`, advisory calldata, key, signature, signed transaction, nonce, deadline, or gas value. The expected creator account is a verification expectation, not creation-context authority. |
| **Advisory calldata** | The outer proposal-creation call composed by the dashboard with the C-13 generated governance binding from the typed action and the creation context. It is used only for the dashboard preview, is not delivered in the handoff, is not a claim that the wallet will sign those exact bytes, and is never presented as the signed transaction. |
| **Handoff outcome** | The normalized result the channel reports to the dashboard: `signed` with a transaction or signature reference, `rejected` with an owner code, `timed_out` with no result, or `error` with a stable reason. A one-way channel reports no outcome and stays `awaiting-wallet`. |
| **Error reason** | The closed C-31 presentation reason attached to a form error state: `account_required`, `source_unavailable`, `source_invalid`, `snapshot_empty`, `snapshot_incomplete`, `chain_mismatch`, `account_mismatch`, `wallet_rejected`, `wallet_timeout`, `wallet_disconnected`, `handoff_failed`, `preview_stale`, or `input_invalid`. It is not a protocol error. |
| **Source block** | The indexed block height, freshness timestamp, and provisional flag of the first page of the accepted snapshot read that produced the dashboard preview. It is displayed with the preview and is never relabelled as chain truth. |
| **Proposal builder** | A typed constructor in `sdk-proposals` that accepts exactly the fields of one allowed proposal action and returns the typed action and its canonical action payload. It is not a generic calldata builder. |
| **Canonical action payload** | The deterministic ABI encoding of one typed proposal action, produced by `sdk-proposals` and consumed by the C-13 creation binding. It is the action payload only, not the outer creation calldata. |
| **Creation context** | The explicit caller-supplied inputs used for snapshot-aware proposal preflight: a prospective member snapshot, approval threshold, duration, creator, and creation timestamp. It is advisory and is not the on-chain proposal snapshot. |
| **Prospective member snapshot** | The caller-supplied set of addresses expected to be active at proposal creation, used only for advisory `N`, `requiredYes`, and `endTimestamp` arithmetic. It is distinct from the Proposal snapshot and the Member snapshot and has no authority. |
| **Snapshot read** | The C-31-owned sequence of active-member API pages read at one cursor-bound indexed head. An accepted snapshot read passed the page-consistency checks of DASHBOARD-125 and supplies the prospective member snapshot, the source block, and `createdAt`. |
| **Proposal preflight failure** | A discriminated failure returned by `sdk-proposals` that mirrors a C-09 static payload error or reports malformed SDK input. It is not a protocol error. |
| **Effect category** | A machine-readable classification in a proposal preview: `mint`, `burn`, `mint-or-burn`, `treasury-spend`, or `configuration-change`. It describes the kind of effect and is not a protocol rule, a computed amount, a C-14 projection, or a prediction of execution. |
| **WalletConnect** | A candidate protocol for connecting the dashboard to a wallet for signing. The dashboard-to-wallet channel is an open decision. |
| **QR handoff** | A candidate flow in which the dashboard presents a QR payload for the wallet to scan and sign. It is an open decision. |
| **SDK** | The TypeScript packages that provide generated bindings, tokenomics math, QR codecs, and proposal builders to services, wallet, and dashboard. |
| **Tokenomics preview** | A pure, deterministic computation in `sdk-tokenomics` that mirrors a C-01 or C-03 result from explicit inputs, returns a breakdown, and has no authority over chain state. It is not a protocol rule. |
| **Preview contract** | The fixed set of inputs and outputs for one tokenomics preview, including the unit and meaning of every field. A preview must not require an unlisted input or omit a listed output. |
| **Domain type** | A branded type that makes a value's unit and meaning explicit, such as address, chain ID, community ID, token amount, native amount, timestamp, duration, hash, signature, or rate, so unrelated quantities cannot be mixed without an explicit conversion. |
| **Typed error** | A decoded failure returned as one variant of a discriminated result instead of a thrown exception or a message string; it preserves the decoded fields, the contract and function context when available, and the raw revert data. |

The terms wallet identity, unlock session, signing request, self-paid transaction, pending submission, wallet state record, deployment binding, and wallet finality depth are canonical as of the acceptance of C-21.

The terms scan session, static image input, scanner replay record, scanner error, and scan result are canonical as of the acceptance of C-22.

The terms membership invitation presentation, invitation draft, and known member roster are canonical as of the acceptance of C-27.

The terms sponsorship draft, sponsorship intent, denial notice, and self-paid fallback are canonical as of the acceptance of C-28.

## Dashboard presentation

| Term | Definition |
|---|---|
| **Public view** | One of the four public dashboard pages owned by C-30: the landing page and community directory, the community detail page, the read-only proposal detail page, and the protocol status page. A public view renders C-19 data and offers no write control. |
| **Freshness caption** | The mandatory label on every dashboard chart and table that carries the indexed block height, the freshness timestamp, and the provisional, stale, or unavailable state of the response that produced that chart or table. |
| **Stale snapshot** | A previously loaded view response retained after a failed refresh and displayed with its own block height and timestamp, never relabelled with a newer head and never merged with a partial response. |
| **Display-derived value** | A value the dashboard computes only for presentation from fields of a single served row using integer arithmetic, such as the per-proposal participation percentage. It is never a protocol value, never authoritative, and never used to derive a served value. |

The terms public view, freshness caption, stale snapshot, and display-derived value are canonical as of the acceptance of C-30.

## Delivery and documentation

| Term | Definition |
|---|---|
| **Constitution** | A folder-level document of non-negotiable principles. A constitution wins over specs, architecture, workspace instructions, and code. |
| **Spec** | An accepted normative document that defines testable behavior. Specs live under `docs/specs/`. |
| **Requirement ID** | A stable identifier in `AREA-NNN` form that names one testable rule and maps to at least one acceptance criterion and test. |
| **Acceptance criterion** | An observable condition that proves a requirement is satisfied. It names or links to the test that verifies it. |
| **ADR** | An append-only Architecture Decision Record under `docs/adr/` that explains why a significant decision was made. |
| **Glossary** | This document. It is the single source of terminology for the repository. |
| **Local stack** | The disposable development environment containing an EVM devnet, contracts, Postgres, indexer, API, dashboard, and relayer. |
| **Local dev account** | A fixed, documented account with a deterministic key that exists only on the local chain, used for the deployer, protocol owner, relayer operator, or a demo member. Its key is an insecure local fixture and is denied on any non-local chain. |
| **Chain explorer** | The local block explorer that displays the local chain, its blocks, transactions, and deployed contract addresses. It is part of the local stack and reads only the local chain. |
| **Demo community** | The one community created by the local seed through the real factory creation path, with three demo members and a genesis-funded pool, used for local development and E2E. It is not production data. |
| **Demo member** | One of the three distinct local dev accounts that sign the demo community's ceremony and become its initial members. |
| **Local seed** | The local-only, idempotent operation that creates the demo community through C-11 and records a seed marker after success. It never inserts protocol rows directly. |
| **Seed marker** | A local operational record written after a successful local seed, used to make re-seeding idempotent and to detect a partial seed. It is not a deployment artifact field. |
| **Local smoke test** | The local verification that exercises the chain, contracts, indexer, API, and dashboard together, from deploy and seed to an API response and dashboard data. |
| **Testnet** | A non-production EVM network used for pre-release validation. The target testnet is open. |
| **Mainnet** | A production EVM network carrying real value. No mainnet deployment is allowed without explicit approval, audit, and a migration plan. |
| **E2E** | Cross-stack Playwright tests under `e2e/` that exercise real contracts, indexer, API, and dashboard flows against a local Anvil chain. |
| **Smoke suite** | The fast E2E subset that runs on every pull request. The full suite runs nightly or before release. |
| **CI** | The automated pipeline that runs required lint, format, typecheck, build, test, artifact, and secret checks before merge or deployment. |
| **CI gate** | A required automated check that verifies one obligation of the CI pipeline and blocks merge when it fails. A gate is selected by a path filter and reports through a stable job name. |
| **Path filter** | The deterministic rule that maps a change set to the CI gates that must run. It is closed: a path that matches no class is unclassified and fails selection. |
| **Required check** | A CI result that branch protection requires on the exact head SHA before merge. A required check that was skipped, cancelled, failed, or missing is not a success. |
| **Affected set** | The closed set of CI gates selected by one change set. It is emitted by the selector and is identical for the same change set. |
| **Merge queue** | The queue that runs the required gates on an enqueued head before merging it. Its runs are not cancelled by a newer pull-request run. |
| **Nightly** | The scheduled daily CI phase that runs the full suites and the history and rebuild checks. It does not block unrelated pull requests but blocks release checks. |
| **Release checks** | The gates that must pass on a release candidate commit before a release is approved or deployed. They do not include the approval itself or the deployment. |
| **Quarantine entry** | A reviewed record that excludes one flaky test from the required result of its gate while it is still run and reported. It names an owner, a reason, a ticket, and an expiry date, and it cannot satisfy the test's requirement. |
| **Secret-scan allowlist** | A committed, reviewed exception to one secret-scan finding, scoped to a path or rule and carrying an owner, a reason, and an expiry date. It never disables a rule globally. |

## E2E harness

| Term | Definition |
|---|---|
| **E2E signing harness** | The TypeScript component under `e2e/` that derives the disposable local accounts, builds C-10, C-11, C-15, and C-16 payloads through the SDK packages, signs real bytes, and broadcasts real transactions. It is not a wallet UI, holds only local throwaway keys, and never uses a production identity. |
| **Run baseline** | The post-deploy, post-seed chain and read-model state from which every E2E scenario starts, captured as an Anvil snapshot and anchored to the local deployment artifact, the seed marker, and the replay origin. A scenario must not start when a baseline item is missing or inconsistent. |
| **Scenario manifest** | The committed E2E record that maps each `E2E-NNN` to its scenario, test, suite membership, fixture set, and owner requirement IDs. It is the only catalogue mapping C-35 owns. |
| **Failure-artifact bundle** | The per-run set of screenshots, traces, service logs, a Postgres dump, and a chain-state summary captured when an E2E scenario fails. It is retained for a bounded period, is free of secrets, and is never a source of truth. |

The terms E2E signing harness, run baseline, scenario manifest, and failure-artifact bundle are canonical as of the acceptance of C-35.

## References

- [Docs constitution](./constitution.md)
- [Product overview](./overview.md)
- [Architecture](./architecture/README.md)
- [Spec convention](./specs/README.md)
- [ADR convention](./adr/README.md)
- [Root `AGENTS.md`](../AGENTS.md)
