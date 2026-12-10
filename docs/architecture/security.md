# Security and trust boundaries

[Previous: Deployment and runtime](./deployment.md) · [Architecture index](./README.md) · [Next: Reliability and observability](./operations.md)

This page identifies what is trusted, what is adversarial, and which invariants must hold across the system.

## 11.1 Trust boundaries

| Boundary | Trust | Controls |
|---|---|---|
| QR payloads | Untrusted | Version, schema, checksum, signature, deadline, and nonce validation; strict parsing |
| Wallet device | Trusted for keys | Platform secure storage; no logs; biometric or PIN unlock; screenshot protection |
| Dashboard | Untrusted public client | No secrets; CSP; wallet-signed writes; proposal preview |
| API | Read-only service over a cache | No keys; validation; rate limits; freshness labels |
| Indexer | Read-only chain consumer | No keys; reorg handling; deterministic rebuild |
| Relayer | Semi-trusted operator | No user funds; allowed targets; budget preflight; idempotency |
| Intent consumer | Trusted on-chain actor resolver | Immutable; per community; closed targets; nonce; no custody or admin |
| RPC | Untrusted transport; chain is authoritative | Chain ID checks; finality checks; response verification |
| Contracts | Authoritative and immutable | Audit; explicit access control; invariants; no admin |
| Funding | Per-community isolation | Membership gate; governance-set relayer allowlist; caps; accounting |

## 11.2 Security invariants

| Invariant | Binding source |
|---|---|
| Keys never leave the wallet device. | `wallet/core/constitution.md` |
| Only governance-authorized proposals move treasury funds or mutate membership after deployment. | `contracts/governance/constitution.md`, `contracts/treasury/constitution.md` |
| Token balance never grants voting power. | `contracts/governance/constitution.md` |
| Rust has one sink: the community treasury. | `contracts/token/constitution.md` |
| The treasury is rust-exempt. | `contracts/token/constitution.md`, `contracts/treasury/constitution.md` |
| One community cannot spend another community's funding. | `contracts/funding/constitution.md` |
| No service holds user keys; the relayer holds only its operational gas key. | `services/relayer/constitution.md` |
| There is no upgrade admin; a new version requires a migration spec and an ADR. | Root `AGENTS.md`, contract constitutions |

## 11.3 Availability assumptions

- The chain is required for protocol writes and authoritative reads.
- Offline mode covers QR exchange and signing, not chain confirmation.
- Indexer and API are read paths; an outage degrades display and discovery but does not change protocol state or prevent direct chain access.
- The relayer is the sponsored path for members; non-members pay their own gas.

## References

- [Deployment and runtime](./deployment.md)
- [Reliability and observability](./operations.md)
- [Glossary](../glossary.md)
- [`docs/constitution.md`](../constitution.md)
