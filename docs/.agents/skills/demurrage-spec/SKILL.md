---
name: demurrage-spec
description: Create or revise a normative Demurrage protocol spec under docs/specs. Use when defining protocol behavior, writing requirement IDs, drafting acceptance criteria, or turning an approved decision into testable requirements. Do not use for architecture prose, ADRs, or implementation.
---

# Demurrage Protocol Spec Author

Create one normative spec at a time. The spec defines behavior. The constitution, accepted specs, and approved ADRs remain the binding sources.

## Sources of truth

| Source | Role |
|---|---|
| `docs/constitution.md` and folder constitutions | Non-negotiable principles; win over every spec |
| Accepted specs in `docs/specs/` | Normative behavior |
| Accepted ADRs in `docs/adr/` | Rationale for significant decisions |
| `docs/architecture/` | Descriptive map; not normative |
| `docs/glossary.md` | Canonical terminology |

## Read before writing

1. `AGENTS.md`
2. `docs/constitution.md`
3. `docs/specs/README.md` for the binding conventions and required template
4. `docs/adr/README.md`
5. `constitution.md` in every folder the spec touches, plus the nearest parent
6. `docs/glossary.md`
7. The relevant architecture page, existing spec, and code

If an owner area is missing from the registry, a required decision is open, or the scope changes a locked decision without approval, stop and ask. Check the open decisions in `AGENTS.md`; do not resolve one inside a spec without a decision and explicit approval. Do not invent protocol behavior.

## Scope

This skill produces:

- a draft or proposed spec in `docs/specs/`
- one row in the spec index
- a validation report

It does not produce code, tests, ADRs, or architecture pages. An ADR is required only when the change alters a locked decision or records a significant architectural choice.

One topic per spec folder. Do not bundle unrelated behavior.

## Workflow

1. State the owner area, behavior, actors, boundaries, and open decisions.
2. Check existing specs for overlap. One rule lives in one place; link instead of copying.
3. Pick the area code from the registry. Allocate the next unused `AREA-NNN`; never reuse or renumber.
4. Choose the folder: `docs/specs/C-XX-<topic>/`, where `XX` is the capability number and `<topic>` is lowercase kebab case, and write the spec to `spec.md`. An extension without a capability number uses `C-XXx-<topic>/`.
5. Draft with the exact required structure in `docs/specs/README.md`. Do not substitute an external template.
6. Write requirements as atomic, testable rules. One ID, one rule.
7. Add at least one acceptance criterion and one test mapping per requirement.
8. Add deterministic examples with explicit inputs and expected results.
9. Keep unresolved items under Open decisions; do not promote them to requirements.
10. Update the spec index in `docs/specs/README.md`.
11. Run the validation checklist.
12. Leave the status at `draft` or `proposed`. Do not mark `accepted` without explicit user approval.

## Requirement rules

- Format: `AREA-NNN`; uppercase area from the registry; zero-padded three-digit sequence.
- Use `must`, `must not`, `allowed`, and `denied`. Vague modal verbs are denied.
- State behavior, not implementation.
- Every requirement names at least one acceptance criterion and the test that verifies it.
- If the test does not exist yet, name the planned test and mark it as planned; do not claim coverage.
- Test names or metadata include the requirement ID.
- A behavioral change creates a new ID. Mark the old ID superseded or retired; never delete it.
- Requirements with no mapped test are denied.
- Unknown areas, duplicate IDs, and reused IDs are denied.

## Language and terms

- Use `docs/glossary.md` exactly.
- Add a new term to the glossary before using it as normative vocabulary.
- Use allow/deny language; color-based terminology is denied.
- Use Markdown only. Diagrams use Mermaid.
- No secrets, private keys, mnemonics, personal data, or production credentials.

## ADR boundary

- A spec states what the system must do.
- An ADR records why a significant decision was made.
- A spec may cite an ADR for rationale, but it must state the behavior itself.
- A locked decision change requires a spec, an ADR, and explicit user approval.
- Accepted ADRs are append-only. Do not edit them.

## Validation checklist

- Filename and owner slug match the conventions.
- Metadata names status, area, requirement range, and last update date.
- All required sections are present.
- Every ID uses a registered area and is unique.
- Every requirement is atomic, testable, and uses allow/deny language.
- Every requirement has an acceptance criterion and a test mapping.
- Examples are deterministic.
- Open decisions remain open.
- The spec index is updated.
- Internal links resolve.
- No secrets or private data are present.
- Status is not `accepted` without explicit approval.

## Output contract

When asked to create or revise a spec, return:

1. proposed file path
2. complete draft
3. index row
4. open questions or blockers
5. validation result

Write the file only after the user confirms the scope and path. If the user already asked for the file, write the draft and leave it unaccepted.
