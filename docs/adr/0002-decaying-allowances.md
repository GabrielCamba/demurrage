# ADR-0002: Decaying allowances

- **Status:** accepted
- **Date:** 2026-12-07
- **Decision owner:** Product owner (user)
- **Supersedes:** none
- **Affected areas:** `contracts/token`, `contracts/shared`, `packages/sdk-core`, `packages/sdk-tokenomics`, `services/indexer`, `services/api`, `wallet/flows`, `apps/dashboard`, `e2e`
- **Requirement IDs:** TOKEN-040, TOKEN-045, TOKEN-047–TOKEN-049, TOKEN-053–TOKEN-060 (allowance elements accepted in [`C-02-token-erc20/spec.md`](../specs/C-02-token-erc20/spec.md))

## Approval scope

This ADR approves the decaying-allowance decision and the constitutional amendment in Appendix A. It approves only the allowance-specific elements of the cited requirements: the decay and query, the delegated check including when the caller is the owner, reduction, and re-base, the self and zero non-consumption rule, approval replacement and checkpoint behavior including self-approval, the finite maximum and full 256-bit amount-type domain, the rule that a plain transfer does not touch an allowance, and the rule that a stored allowance change emits `Approval`. It does not accept the C-02 spec as a whole, the general transfer semantics, zero-address denial (TOKEN-043), the insufficient-balance denial for a delegated transfer (TOKEN-046), event shape and operation order (TOKEN-061 and TOKEN-062), denial precedence (TOKEN-064), or the recipient visible-delta rule (TOKEN-065). Those were approved with the spec. The constitutional amendment took effect when this ADR and C-02 were accepted; the token constitution now includes it.

## Context

An ERC-20 allowance is normally a fixed amount that stays valid until the allowance owner changes it. The community token is a demurrage currency: every exact balance decays continuously with rust, and the spendable balance is the decayed exact balance rounded down to a base unit. A fixed allowance would therefore overstate what an approved spender can actually move after time passes. The owner could approve an amount that the owner can no longer fund, and wallets, indexers, and the dashboard would have to combine two different time-dependent quantities to preview a delegated transfer.

The token constitution requires ERC-20 behavior. A decaying allowance is a deliberate deviation from the standard allowance model, so the change needs a constitutional amendment, an ADR, and explicit approval. The change path was approved during the C-02 interview and is recorded in Q-046 of the clarification log. The exact amendment text is recorded in Appendix A; it was applied when this ADR and C-02 were accepted.

The scope is the allowance surface only. The rust formula, supply changes, mint and burn policy, treasury spending, membership, and governance are unchanged.

## Decision

Accept a decaying allowance for the community token. The normative rules are the cited requirements in [`C-02-token-erc20/spec.md`](../specs/C-02-token-erc20/spec.md); this section records the choice and does not restate them.

- **Decaying claim.** An allowance is a base-unit amount with a checkpoint. It decays with the same rate history and continuous compounding as an exact balance, and reads return the amount floored to a base unit (TOKEN-040, TOKEN-054).
- **Delegated spend.** Every delegated transfer, including one where the caller is the owner, checks the decayed allowance; a value-moving delegated transfer reduces it by the principal and re-bases the remainder at the spend timestamp (TOKEN-045, TOKEN-047, TOKEN-055, TOKEN-056).
- **Self and zero.** A self or zero delegated transfer neither consumes nor re-bases the allowance and emits no `Approval` (TOKEN-048, TOKEN-049, TOKEN-057).
- **Approval.** `approve` replaces the stored allowance and checkpoint; self-approval is allowed; a same-value approval refreshes both and the effective allowance (TOKEN-053, TOKEN-058).
- **Finite maximum.** There is no infinite sentinel and no narrower allowance domain. The maximum is `2^256 - 1`; it decays and decrements like any other allowance (TOKEN-059).
- **Plain transfer.** A plain transfer never consumes or re-bases an allowance (TOKEN-060).
- **Observability.** Every stored allowance change emits `Approval`; continuous decay emits nothing (TOKEN-053, TOKEN-056). Event shape and order are defined by TOKEN-061 and TOKEN-062 and are not part of this ADR.
- **Uniformity.** The allowance rule applies to every address. Treasury grants are denied by the treasury module's lack of an `approve` path, not by a token-level exception (C-06).

## Alternatives considered

1. **Fixed allowance.** Rejected because it overstates the spendable amount on a demurrage token, lets a spender attempt to move value the owner no longer has, and forces every consumer to combine rust decay with a separate allowance.
2. **Infinite allowance sentinel.** Rejected because it creates an allowance that never decays, violates uniform treatment of claims on the token, and complicates indexers and previews with a special case.
3. **Decay only when the allowance is spent, not when it is queried.** Rejected because the query would return an amount the spender cannot use, breaking wallet and dashboard previews.
4. **Denominate the allowance in exact rust units or carry a rust remainder.** Rejected because an allowance limits base-unit transfers and needs no fractional claim; a remainder would add a second time-dependent quantity without changing what can be spent.
5. **Re-base on every allowance query.** Rejected because reads must be read-only; the value would depend on who observed it and when, and the checkpoint would advance without a transaction.
6. **Emit `Approval` on self and zero delegated transfers.** Rejected because the allowance does not change; the event would be noise and would contradict the no-consume rule.
7. **Exempt treasury allowances from decay.** Rejected because the token rule is uniform; the treasury module denies grants by exposing no `approve` path, so a token-level exemption would add an untestable special case.
8. **A narrower numeric domain for allowances with a dedicated out-of-domain error.** Rejected because it creates an error that is unreachable when the domain equals the amount type, couples tests to a deployment parameter, and adds no safety: the ABI already rejects values outside the type.

## Consequences

- The allowance surface is no longer stock ERC-20 behavior. Generic integrations that cache an allowance must apply the same decay before displaying or spending it. This is intentional and documented.
- `allowance` becomes time-dependent in the same way as `balanceOf`; clients must evaluate it at a chain timestamp and must not treat a cached value as fixed.
- Indexers can reconstruct allowance state from `Approval` events and block timestamps: `approve` gives a new amount and checkpoint, and a value-moving delegated spend gives the re-based amount and checkpoint. Reads and previews still need the decay computation.
- Wallets and the SDK need a revoke-first flow for changing a nonzero allowance, and must show the decayed allowance rather than the stored amount.
- The SDK tokenomics mirror and `RustMath` need a pure allowance-decay calculation that matches the token. The exact placement is an implementation choice; the behavior is the spec's.
- The token, golden-vector, event, and indexer tests must cover decay, re-basing, self and zero delegated transfers, the maximum value, same-value approval, and event order.
- The token constitution now includes the change shown in Appendix A.

## Follow-up work

- Accepted with the C-02 spec on 2026-12-07; the amendment is applied.
- C-06 must expose no treasury path to `approve`; the token does not deny the treasury address.
- C-03 and C-05 must define whether an authorized burn reduces or revokes live allowances. C-02 defines no automatic allowance change on a burn.
- C-13, C-14, C-17, C-18, and C-25 must reflect the decayed allowance in typed errors, preview math, ingestion, read models, and wallet previews.
- The glossary terms for allowance, allowance checkpoint, allowance owner, approved spender, decayed allowance, value-moving delegated spend, allowance change, principal, and numeric domain are canonical as of the acceptance of this ADR and C-02.

## Appendix A: Constitutional amendment (applied on acceptance)

Replace principle 1 of [`contracts/token/constitution.md`](../../contracts/token/constitution.md) with:

> 1. **ERC-20 only, with one documented deviation.** Standard ERC-20 behavior plus documented mint, burn, and rust functions; the allowance behavior defined by principle 17, including decay with rust, is the only deviation from standard ERC-20. No ERC-777/ERC-1363 hooks.

Add principle 17:

> 17. **Allowances decay with rust.** An allowance is an integer amount in base units with a checkpoint timestamp. It decays with the same rate history and continuous compounding as an exact balance; the allowance query returns the decayed amount rounded down to a whole base unit. A delegated transfer must check the decayed allowance. A delegated transfer that moves a positive amount between distinct accounts must reduce the allowance by the transferred amount and re-base the remainder at the transfer timestamp; a self or zero delegated transfer does not consume or re-base the allowance. The standard `Approval` event must make every stored allowance change observable; continuous decay over time is not a stored change and emits no event. There is no infinite allowance and no narrower numeric domain for allowances: every value the 256-bit unsigned base-unit amount type can carry is allowed, and the maximum is finite, decaying, and decrementing. Every allowance decays uniformly; no address is exempt.

Applied when this ADR and the C-02 spec were accepted on 2026-12-07.

## References

- [Token constitution](../../contracts/token/constitution.md), principles 1 and 17
- [Token rust spec](../specs/C-01-token-rust/spec.md), TOKEN-006, TOKEN-014, TOKEN-018–TOKEN-020, TOKEN-023, TOKEN-030
- [Token ERC-20 spec](../specs/C-02-token-erc20/spec.md), TOKEN-040, TOKEN-045, TOKEN-047–TOKEN-049, TOKEN-053–TOKEN-060
- [Glossary](../glossary.md)
- [Clarification log](../clarification-log.md), Q-045–Q-072
- [Capability map](../specs/capability-map.md), C-02
