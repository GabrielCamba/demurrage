# API Constitution

These principles are non-negotiable for everything under `services/api/`.

1. **Read-only by design.** The API serves reads only; it never writes protocol state, signs transactions, or holds private keys.
2. **Minimal stack.** TypeScript + Fastify/Hono + Postgres + Vitest; no additional runtime dependency without an approved ADR.
3. **Contract from spec.** Every endpoint, query, and response field maps to a requirement ID; ad-hoc endpoints and fields are denied.
4. **Versioned API.** All routes live under `/v1`; breaking changes require a new major version and a documented deprecation window.
5. **No duplicated logic.** The API reads the indexer database; governance, rust, and supply calculations are never reimplemented in the API.
6. **Bounded queries.** Every list endpoint uses cursor pagination and a maximum page size; unbounded queries are denied.
7. **Strict validation.** Every path, query, and body parameter is schema-validated; unknown fields are denied; SQL is parameterized.
8. **Cache is not truth.** Caches are allowed but must be rebuildable; every response exposes the indexed block height and freshness timestamp.
9. **Every path is tested.** Handler and validator unit tests, seeded-Postgres integration tests, and OpenAPI/GraphQL schema contract tests run in CI; unit tests make no live chain calls.
10. **Safe operations.** Health and readiness endpoints, rate limits, structured logs, and no secrets or private member data in responses.
