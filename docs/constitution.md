# Docs Constitution

These principles are non-negotiable for everything under `docs/`.

1. **Git is the only source of truth.** Every spec, diagram, and decision is a tracked file under `docs/`; external wikis and chat threads are never authoritative.
2. **Spec before code.** A feature is not started until its normative spec is merged.
3. **One rule, one place.** Each protocol rule has one canonical section; other documents link to it instead of copying it.
4. **Every rule is testable.** Each normative rule has an ID (`AREA-NNN`) and at least one acceptance criterion naming the test that verifies it.
5. **Behavior, not implementation.** Specs define inputs, state changes, errors, events, and invariants; code snippets are illustrative and never normative.
6. **Examples are deterministic.** Every worked example has explicit inputs and an expected result; executable examples run in CI.
7. **Decisions are append-only.** Accepted ADRs are never edited; a change requires a new superseding ADR.
8. **One glossary.** Terms such as rust, treasury, member value, and circulating supply are defined once in `docs/glossary.md` and used exactly.
9. **Plain-text docs only.** Markdown and Mermaid only; every diagram renders from the repository without external tools.
10. **CI checks the docs.** Broken internal links, missing anchors, and duplicate requirement IDs fail CI.
