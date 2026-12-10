# Dashboard — Agent Instructions

## Scope

`apps/dashboard/` is the public Next.js landing page and community dashboard. It reads chain and indexer data, renders community information, and builds proposal transactions. Every write is signed in the user's wallet. The app contains no contracts source, no service source, no database, and no signing keys.

## Read order

1. Root `AGENTS.md`
2. `docs/constitution.md`
3. `apps/dashboard/constitution.md`
4. The relevant `packages/sdk-*/constitution.md`
5. `services/api/constitution.md` when consuming its API
6. The relevant requirement spec
7. The code

If a spec or requirement ID is missing, stop and ask. Do not invent protocol behavior.

## Constitutions are binding

Read `constitution.md` in every folder you touch. Do not rely on memory or this file as a substitute.

- For this app: read `apps/dashboard/constitution.md`.
- For SDK or API changes: read the affected package or service constitution.
- For contract semantics: read `contracts/shared/constitution.md` and the relevant module's constitution.

A constitution wins over this file, specs, and code. If a task conflicts with a constitution, stop and report the conflict.

## Current status

No `package.json`, Next.js config, `app/`, `src/`, `test/`, or Playwright config exists yet. The commands below are the target contract for the scaffold. Until the scaffold exists, do not report them as available or passing.

## Responsibilities

- Landing and discovery: mission, how it works, community directory, create/join calls to action.
- Community dashboard: token stats, supply and distribution, rust parameters and countdown, members and aliases, proposals and votes, treasury, participation.
- Proposal form: typed proposal builders, decoded preview, wallet signing, submission through the wallet.
- Wallet connection: WalletConnect or a QR signing handoff. No server-side signing.
- Public access: members and outsiders can read without login.

## Dependency direction

- The dashboard imports `packages/sdk-*` through public exports.
- The dashboard talks to `services/api` over HTTP and consumes generated API types; it never imports service source.
- No imports from `contracts/` source, `services/` source, or `wallet/` source.
- No database access and no direct contract writes.
- The pnpm workspace root is the repository root. `pnpm-workspace.yaml` includes `packages/*`, `services/*`, and `apps/*`; do not create a nested workspace.

## Planned layout

```text
apps/dashboard/
├── package.json
├── next.config.ts
├── app/
├── components/
├── lib/
├── public/
└── test/
```

Cross-stack Playwright tests live in `e2e/`. Dashboard-local component and unit tests live here. Do not create a second competing E2E suite.

## Commands

After the scaffold exists, use:

- `pnpm install`
- `pnpm --filter @rust/dashboard dev`
- `pnpm --filter @rust/dashboard build`
- `pnpm --filter @rust/dashboard test`
- `pnpm --filter @rust/dashboard lint`
- `pnpm --filter @rust/dashboard typecheck`

Do not guess script names before the manifest exists.

## Next.js and TypeScript rules

- Strict TypeScript is mandatory.
- Server components are the default; client components are allowed only for interactivity.
- All protocol writes are wallet-signed. Server actions, route handlers, or API routes that write protocol state are denied.
- Use SDK functions for proposal building, token formatting, and value math. Do not reimplement rust or governance logic.
- Token amounts and values use SDK BigInt types; `number` and floating point are denied for value-bearing display calculations.
- Externalize user-facing strings; hardcoded strings are denied.
- Public environment variables use `NEXT_PUBLIC_*`; secrets never enter the client bundle.
- Validate environment variables at startup.
- Use allow/deny language, never white/black terminology.

## Data and caching

- Chain state is authoritative; API data is an indexed cache.
- Every chart and table shows the indexed block height and timestamp; stale data is labeled.
- Do not simulate real-time data. Refresh explicitly or use documented revalidation.
- Proposal form state is local until signed. No server-side draft storage.
- Show aliases, not private member data. Address display is limited to what the action requires.
- Community pages have stable URLs and OpenGraph metadata.

## Testing policy

- Vitest covers formatters, validators, and decoding.
- Playwright covers landing, community dashboard, and proposal flow against a seeded indexer.
- Accessibility checks cover keyboard navigation, contrast, and screen-reader labels.
- Unit tests make no live chain calls.
- Cross-stack flows are tested in `e2e/`.
- Build, lint, typecheck, and tests must pass before commit.

## Security

- Send CSP headers and audit dependencies.
- No secrets, private keys, or API keys in the client bundle.
- Sanitize user content; unsanitized HTML injection is denied.
- Validate WalletConnect sessions and show the target community and chain before signing.
- Proposal previews must decode and display the action, target, amount, and expected effect; blind signing is denied.
- No analytics containing wallet addresses, aliases, or proposal content without an approved ADR.

## Open decisions

Do not decide these unilaterally:

- Next.js router and rendering strategy.
- Wallet connection: WalletConnect versus custom QR signing handoff.
- Generated API client and REST versus GraphQL.
- Internationalization library and translation workflow.
- Hosting and deployment target.
- Chart and accessibility testing libraries.

## Phase rule

The user is iterating agent-instruction files workspace by workspace. Do not scaffold or implement this workspace until explicitly asked.
