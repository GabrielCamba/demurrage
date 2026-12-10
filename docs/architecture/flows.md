# Key flows

[Previous: Client architecture](./clients.md) · [Architecture index](./README.md) · [Next: Deployment and runtime](./deployment.md)

These diagrams describe how the pieces cooperate. They summarize behavior; the normative sequence, error handling, and edge cases belong to the relevant specs.

## 9.1 Community creation

```mermaid
sequenceDiagram
    actor A as Wallet A
    actor B as Wallet B
    actor C as Wallet C
    participant F as Factory
    participant Cm as Community contracts
    participant G as Genesis gas treasury
    participant Fu as Funding

    A->>B: QR exchange
    B->>C: QR exchange
    C->>A: QR exchange
    Note over A,C: Three distinct addresses; exact QR UX is a wallet spec
    A->>B: config proposal
    B->>C: config proposal
    C->>A: config approval
    Note over A,C: Same config hash, nonce, deadline
    A->>F: createCommunity(config, three signatures)
    F->>F: verify signatures, chain ID, nonce, deadline
    F->>Cm: deploy and wire atomically
    F->>Fu: register community budget
    F->>G: request genesis allocation
    G->>Fu: transfer min(amount, balance)
    F-->>A: CommunityCreated
```

- Deployment requires three distinct addresses with valid EIP-712 signatures over the same config hash, nonce, and deadline.
- The three signers are the only initial members; each has an alias and approved value in the config. The factory writes those three records during atomic creation; after creation, only governance mutates membership.
- The creator is one of the three signers; it is a UX role only and has no protocol privilege after deployment.
- The ceremony payload includes chain ID, factory address, nonce, and deadline; used nonces are permanently denied.
- The ceremony config includes the funding per-transaction cap, per-member limit, rate-limit period, and optional initial relayer allowlist.
- Deployment is atomic; any failure reverts the whole deployment.
- One community per config; the registry is append-only.
- The factory spec defines the required authorization outcomes; function-level wiring and funding registration mechanics are implementation choices.
- A protocol-level genesis gas treasury holds native gas only; anyone may deposit. When a community is created, the factory requests and the genesis gas treasury transfers `min(owner-set amount, pool balance)` to the new community's funding pool. The owner sets the amount within an immutable range, cannot withdraw or redirect, may transfer ownership in two steps, and may renounce; renouncing fixes the amount. The concrete minimum, initial, and maximum values are deployment inputs, not protocol constants.

## 9.2 Payment and rust settlement

```mermaid
sequenceDiagram
    actor S as Sender wallet
    actor R as Recipient
    participant T as Token
    participant Tr as Treasury
    participant I as Indexer
    participant A as API
    participant D as Dashboard

    S->>T: transfer(recipient, amount)
    T->>T: settle sender rust at current timestamp
    T->>Tr: credit rust per token spec
    T-->>R: transfer spendable amount
    T-->>I: Transfer and rust events
    I->>I: decode and upsert
    I-->>A: indexed rows
    D->>A: read community activity
    A-->>D: balances, supply, freshness
```

- Transfers settle the sender and recipient first; every credit settles the recipient; anyone may settle any account at any time; there is no separate claim transaction.
- Rust accrues continuously with continuous compounding at an annual nominal rate; one year is 365 days = 31,536,000 seconds; the default is 10%, the ceremony may set another non-negative value, and governance may change it.
- The treasury is rust-exempt.
- A rate change applies immediately at execution; the old rate governs up to that timestamp and the new rate after it, with no retroactive effect.
- Rust is computed at full precision. The exact balance decays by the full accrued rust; whole base units go to the treasury, and the fractional part goes to a protocol-level uncollected-rust escrow until it reaches whole base units. The rust remainder follows the balance; on a partial transfer, it is split proportionally to the transferred amount, and the rounding residue stays with the sender. The visible balance is the exact balance rounded down. The rate uses `1e-18` units; exact balances and uncollected rust use `1e-18` of a base unit; final results round down to that precision. Settlement emits `RustSettled` and a standard `Transfer` for the treasury credit; escrow payouts emit `RustEscrowPaid`; rate changes emit `RustRateChanged`.
- The chain is authoritative; indexer and API are caches.
- The indexer observes emitted events through RPC; the arrow from the token denotes event observation, not a direct service call.

## 9.3 Proposal lifecycle

```mermaid
sequenceDiagram
    actor M as Member wallet
    participant P as sdk-proposals
    participant G as Governance
    participant Mem as Membership
    participant T as Token
    participant Tr as Treasury
    actor V as Members
    actor X as Executor

    M->>P: build typed proposal
    P-->>M: canonical calldata and preview
    M->>G: createProposal
    G->>Mem: snapshot members and threshold
    V->>G: vote
    G->>G: tally against snapshot
    alt threshold reached and duration elapsed
        X->>G: execute(proposalId)
        G->>Mem: apply allowed membership change
        G->>Tr: spend treasury if approved
        Mem->>T: mint or burn for approved supply change
    else not reached
        G-->>X: rejected or expired
    end
```

- One member, one vote; token balance never adds votes.
- Each proposal fixes the member set and threshold at creation.
- Default approval is 50% of active members at the snapshot.
- Only allowed proposal types can execute; arbitrary calldata is denied.
- The default voting duration is 7 days; each active member may create at most 2 proposals in any rolling 7-day window and must wait 24 hours after creating a proposal before creating another. The threshold is 1%–100%, duration 1 hour–30 days, proposal limit 1–20 per member per rolling window, window 1 hour–30 days, cooldown 0–7 days, and rust rate non-negative with no maximum.
- Execution is permissionless and idempotent; each proposal executes at most once.
- Only the modules relevant to the proposal type are called; a treasury spend does not mint tokens.
- Abstain is recorded but does not count toward the approval threshold; v1 has no separate quorum.
- The approved value used by a removal or value reduction is the value in force at execution.

## 9.4 Member join and removal

```mermaid
sequenceDiagram
    actor Proposer as Member proposer
    actor Candidate as Candidate wallet
    participant G as Governance
    participant M as Membership
    participant T as Token

    Note over Proposer,Candidate: Candidate shares address and optional alias before the proposal
    Proposer->>G: addMember(candidate, alias, approvedValue)
    G->>G: snapshot and vote
    alt approved
        G->>M: activate member
        M->>T: mint approved member value
    else rejected
        G-->>Proposer: no change
    end
    Note over G,T: Removal marks inactive and burns the approved value
```

- The address is the identity; an alias is optional and unique.
- Every active member has an explicit approved member value; the sum of active values is the target circulating supply.
- Removal is a status change plus an authorized burn; removed members cannot vote.
- A member value change uses the same proposal path; raising a value mints the difference, and lowering it burns the difference.
- Removal and value-reduction burns consume the member's balance first; any shortfall is burned proportionally across all positive spendable balances, including the treasury. A balance above the approved value remains with the removed member as an outsider.
- Socialized burns use largest-remainder allocation when balances cover the shortfall: integer shares plus remaining units to the largest fractional remainders, with ties broken by ascending address.
- If the shortfall exceeds all positive balances, every positive balance is burned and the unburned remainder is forgiven; the removal or value reduction still executes.
- The exact mint or burn path is defined by the membership and token specs.

## 9.5 Gas sponsorship

```mermaid
sequenceDiagram
    actor M as Member wallet
    participant R as Relayer
    participant F as Funding
    participant C as Community contracts

    M->>R: signed intent
    R->>R: verify signature, chain ID, nonce, deadline, target, selector, value
    R->>F: preflight membership, budget, cap, rate limit
    alt allowed
        R->>C: submit allowed transaction
        F->>F: account sponsored gas
        R-->>M: submission result
    else denied
        R-->>M: typed denial
    end
```

- Sponsorship is membership-gated; non-members and inactive members are denied before submission.
- One community cannot spend another community's budget.
- The funding pool holds native gas only; it does not custody the community token or rust.
- Any address may deposit native gas into a community budget.
- The per-transaction cap, per-member limit, and rate-limit period are set in the ceremony config and changeable by governance; there are no universal defaults.
- The initial relayer allowlist may be empty; until governance adds a relayer, sponsorship is denied.
- A denied sponsorship does not block a self-paid transaction; the wallet warns and asks for confirmation.
- The relayer never holds user funds or user keys.
- The selected mechanism is an EIP-712 meta-transaction with a per-community trusted-forwarder intent consumer; ERC-4337 is not selected for v1. See accepted ADR-0003 and C-20.

## 9.6 Read path

```mermaid
sequenceDiagram
    actor V as Visitor
    participant D as Dashboard
    participant A as API
    participant P as Postgres
    participant I as Indexer
    participant C as Chain

    I->>C: read events continuously
    I->>P: idempotent upsert
    V->>D: open community page
    D->>A: GET /v1/communities/:id
    A->>P: parameterized read
    P-->>A: indexed rows and block height
    A-->>D: data and freshness
    D-->>V: render with block height and timestamp
```

- Public reads require no login.
- Every chart and table shows the indexed block height and timestamp.
- Stale data is labeled; fake real-time is denied.

## References

- [On-chain architecture](./onchain.md)
- [Off-chain architecture](./offchain.md)
- [Client architecture](./clients.md)
- [Specs](../specs/README.md)
