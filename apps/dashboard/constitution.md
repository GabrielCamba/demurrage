# Dashboard Constitution

These principles are non-negotiable for everything under `apps/dashboard/`.

1. **Read-first, write-through-wallet.** The dashboard reads public data; every write is signed in the wallet via WalletConnect or QR, never by a server.
2. **Minimal stack.** Next.js + TypeScript + Tailwind + wagmi/viem + Recharts + Playwright/Vitest; no additional dependency without an approved ADR.
3. **No duplicated logic.** The dashboard uses `sdk-core`, `sdk-tokenomics`, and the indexer API; rust and governance math are never reimplemented.
4. **Public by default.** All community data is visible to members and outsiders without login; aliases are shown, private data is denied.
5. **Explicit proposal preview.** The proposal form shows the decoded action, target, amount, community, and expected effect before wallet signing; blind signing is denied.
6. **Mobile-first and accessible.** Layouts work on small screens; keyboard, contrast, and screen-reader requirements are mandatory; hardcoded strings are denied.
7. **Fresh data is labeled.** Every chart and table shows the indexed block height and timestamp; stale data is marked; fake real-time is denied.
8. **Shareable community pages.** Every community has a stable URL with metadata and OpenGraph tags; client-only routes that break sharing are denied.
9. **Critical paths are tested.** Unit tests cover formatters; Playwright tests cover landing, community dashboard, and proposal flow against a seeded indexer; tests make no live chain calls.
10. **Safe frontend.** CSP headers, dependency audit, no secrets in the client bundle, and no unsanitized HTML injection.
