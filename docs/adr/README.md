# Architecture Decision Records

- **Status:** binding convention
- **Last updated:** 2026-12-08

An Architecture Decision Record (ADR) captures one significant decision, the context that forced it, the alternatives considered, and its consequences. ADRs explain **why**; specs define **what** the system must do.

## Rules

1. **One decision per ADR.** Do not bundle unrelated choices.
2. **Append-only.** An accepted ADR is never edited or deleted. A change requires a new ADR that supersedes it.
3. **Numbers are permanent.** Never reuse an ADR number, including numbers from rejected ADRs.
4. **No silent decisions.** If an accepted ADR changes behavior, the matching constitution or spec is updated in the same change; the ADR alone is not normative behavior.
5. **No secrets.** ADRs contain no private keys, seed phrases, production credentials, or private member data.
6. **Plain text.** Markdown and Mermaid only.
7. **Explicit approval.** A decision that changes a locked decision requires the approval path in the root `AGENTS.md`.
8. **Link, do not copy.** Reference the requirement IDs and constitutions affected instead of restating their rules.

## Status

| Status | Meaning |
|---|---|
| Proposed | Under review; may be edited |
| Accepted | Decided; immutable |
| Rejected | Considered and declined; retained for history |
| Superseded | An accepted ADR replaced by a later accepted ADR; recorded in the index |

A newly accepted ADR that replaces an earlier one states `Supersedes: ADR-NNNN`. The index is updated to show the supersession; the earlier ADR file is not edited.

## File naming

- `NNNN-short-title.md`, where `NNNN` is a zero-padded four-digit sequence.
- Lowercase kebab case for the title segment, for example `0001-use-per-community-treasury.md`.
- One file per ADR at the root of `docs/adr/`.

## Required structure

```markdown
# ADR-NNNN: <Title>

- **Status:** proposed
- **Date:** YYYY-MM-DD
- **Decision owner:** <name or role>
- **Supersedes:** none
- **Affected areas:** <workspaces and folders>
- **Requirement IDs:** <IDs or "none yet">

## Context

## Decision

## Alternatives considered

## Consequences

## Follow-up work

## References
```

## Review checklist

- The decision is significant enough to preserve.
- The context states the forces and constraints, not just the preference.
- The decision is specific enough to guide implementation.
- At least one alternative and its rejection reason are recorded.
- Consequences include trade-offs, risks, and migration or cleanup work.
- Affected requirement IDs and constitutions are linked.
- The status and date are correct.
- No secret or private data is present.
- A locked-decision change has explicit user approval.

## Index

| ADR | Title | Status | Date | Supersedes | Superseded by |
|---|---|---|---|---|---|
| [ADR-0001](./0001-protocol-owner.md) | Bounded protocol owner for genesis gas | accepted | 2026-12-08 | none | none |
| [ADR-0002](./0002-decaying-allowances.md) | Decaying allowances | accepted | 2026-12-07 | none | none |
| [ADR-0003](./0003-relay-intent-consumer.md) | Trusted forwarder intent consumer | accepted | 2026-12-08 | none | none |

ADR-0001 records the protocol-owner role defined by C-12. ADR-0003 records the trusted-forwarder consumer used by C-20. Add one row when an ADR is proposed. Update only the mutable index when an ADR is superseded.

## References

- [Docs constitution](../constitution.md)
- [Spec convention](../specs/README.md)
- [Architecture decisions](../architecture/decisions.md)
- [Root `AGENTS.md`](../../AGENTS.md)
