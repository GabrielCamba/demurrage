# Deployment artifacts

**Status:** accepted
**Area:** `INFRA`
**Requirement IDs:** INFRA-033–INFRA-072
**Last updated:** 2026-12-09

## Context

C-33 owns the deployment artifacts and the deterministic deployment that produces them: the manifest schema, the address set, the release identity and ABI version, the genesis gas values recorded from C-12, the verification of a release, and the immutable publication of each artifact for its chain. `docs/architecture/deployment.md` §10.2 and §10.4 show artifacts flowing from `infra/` into the SDK, services, and dashboard; `infra/AGENTS.md` makes artifacts immutable and versioned and denies hardcoded addresses outside local fixtures; `infra/constitution.md` fixes reproducible environments, deterministic idempotent deploys with fixed salts and nonces, one source of addresses, explicit configuration, and no secrets in the repository.

The artifact is the single source of deployment addresses and version metadata. C-11 owns the ceremony, the creation, the community address derivation, and the on-chain community registry. C-12 owns the genesis gas treasury, its protocol owner, the immutable range, and the allocation. C-13 owns the generated deployment registry, the `Deployment` and `CommunityDeployment` views, and the ABI/release compatibility failures. C-21 resolves a wallet deployment binding through the C-13 registry by `(chainId, release identity)`. C-19 serves one deployment identity. C-32 owns the local stack that generates and consumes the local artifact. C-34 owns CI gates. C-35 owns cross-stack scenarios.

This spec defines what a deployment artifact must contain, how it is identified, how it is produced deterministically, how it is verified, how it is published atomically, and how consumers receive it. It does not derive an address, a genesis value, an ABI, a binding, an API field, or a protocol rule. The concrete schema and versioning decision that `infra/AGENTS.md` left open is closed by this accepted spec; the concrete values remain deployment inputs. C-32 applies the deterministic local deploy, seed, and reset that consume this artifact; C-33 defines the artifact-level determinism and the release deployment, and it does not define the local composition.

Q-297 fixes the `INFRA` range, Q-298 the implementation set, Q-299 the manifest schema, Q-300 the release identity and append-only layout, Q-301 the CREATE2 determinism, Q-302 the verification checks, Q-303 the artifact compiler, Q-304 the all-or-nothing publication, and Q-305 the glossary terms. The 2026-12-09 review blockers are resolved by INFRA-034, INFRA-043, INFRA-047, INFRA-048, INFRA-050, INFRA-052, INFRA-060, INFRA-063, and INFRA-066–INFRA-071; the second 2026-12-09 review blockers are resolved by INFRA-034, INFRA-047, INFRA-048, INFRA-050, INFRA-052, INFRA-066, and INFRA-070; the third 2026-12-09 review blockers are resolved by INFRA-033, INFRA-050, INFRA-052, INFRA-057, INFRA-067, and INFRA-070; the fourth 2026-12-09 review blockers are resolved by INFRA-033, INFRA-050, INFRA-052, and INFRA-067. This spec is accepted and normative as of 2026-12-09.

## Scope and non-goals

In scope:

- The manifest schema, field set, canonical forms, and schema versioning.
- The committed per-environment deployment configuration that fixes the environment chain ID and deployer and validates the manifest.
- The release identity and ABI version as separate opaque labels.
- The versioned, append-only artifact layout per chain ID and release identity.
- The genesis gas values recorded from C-12 as deployment inputs.
- The deterministic CREATE2 deployment, the fixed deployer, the release salt, nonce discipline, idempotency, and reproducibility.
- The three mandatory verification checks and the best-effort source verification.
- Atomic publication, retention, failure behavior, and recovery.
- The artifact compiler and the generated projections for C-13, services, and the wallet.
- The local-artifact versus release-artifact separation.
- The boundaries with C-11, C-12, C-13, C-19, C-21, C-32, C-34, and C-35.

Out of scope:

- The C-11 ceremony, config, signatures, nonce, deadline, creator, initial members, atomic creation, community address derivation, and registry.
- The C-12 genesis gas treasury, protocol owner, immutable range, allocation economics, deposits, and events.
- The C-13 bindings, domain types, `Deployment` and `CommunityDeployment` views, registry shape, and typed failures.
- The C-19 routes, response fields, envelopes, pagination, errors, and freshness.
- The C-21 key custody, derivation, signing, and wallet state.
- The C-32 local composition, bring-up, seed, reset, health, logs, and local smoke test.
- The C-34 path filters, required checks, and gate configuration.
- The C-35 cross-stack scenarios and fixtures.
- The secret manager, production key custody, database migration tool, local chain runner, production hosting, and target L2, RPC provider, and explorer provider.
- Mainnet deployment, audit, and migration, which require explicit approval and a separate spec or ADR.

## Actors and permissions

| Actor | Allowed | Denied |
|---|---|---|
| Release owner | Assign the release identity and ABI version; approve the environment; read every artifact | Publish a non-local artifact outside its environment configuration; edit or delete a published artifact; reuse a release identity with different content |
| Deployer | Send the deterministic deployment transactions from the fixed deployer address; read the chain | Change an address, salt, nonce, or input to make verification pass; keep a post-deployment privilege; appear in an artifact other than by public address |
| Artifact compiler (`infra/`) | Validate a manifest, compute the artifact hash, emit `addresses.json`, and emit the consumer projections | Invent an address or a genesis value; emit a projection from an unpublished or unverified artifact; hand-edit a projection |
| Verifier | Reproduce the bytecode, decode the constructor args, compare the manifest with the chain, and query an explorer | Publish an artifact whose mandatory check failed; claim source verification without a confirmed explorer result |
| Indexer and API | Read the services deployment projection at startup | Hardcode a deployment value; parse the raw manifest at runtime; read a local artifact as a non-local release |
| SDK and wallet generation | Consume the C-13 registry data and the wallet registry metadata emitted by the compiler | Fetch an artifact at runtime; define a deployment address outside a local fixture; hand-write a binding |
| Dashboard | Read the C-19 API only | Read a manifest, `addresses.json`, a projection, the chain, or an RPC endpoint |
| Local developer | Generate and consume a local artifact under C-32 | Consume a local artifact as testnet or production; publish a non-local artifact locally |
| Explorer | Serve a public source-verification result | Become a mandatory dependency of publication |
| Any address | Read a published manifest, `addresses.json`, and a projection | Write, replace, or delete a published artifact; learn a secret from an artifact |

## State and data

### Artifact identity

A deployment artifact is identified by the pair `(chainId, releaseIdentity)`. `chainId` is a canonical unsigned decimal string greater than zero. `releaseIdentity` is an opaque, non-empty string compared exactly; it is not trimmed, case-folded, or normalized, and it is distinct from the ABI version. `abiVersion` is a second opaque, non-empty string compared exactly; it identifies the ABI set of the release and is not derived from or substituted by the release identity.

The artifact also carries an `environment` from the closed set `local`, `testnet`, and `production`. A local artifact uses the local chain ID documented by C-32 and is never a release artifact. A non-local artifact never uses the local chain ID.

An artifact has an `artifactHash`: the lowercase `0x`-prefixed hexadecimal SHA-256 of the canonical JSON of its identity fields. The identity fields are `schemaVersion`, `generatorVersion`, `environment`, `chainId`, `releaseIdentity`, `abiVersion`, `commitSha`, `deployer`, `deploymentBlock`, `replayOrigin`, `factorySalt`, `genesisGas`, `implementations`, the `step` and `salt` of each transaction, and `verification.bytecode`, `verification.constructorArgs`, `verification.manifest`, and `verification.source`. The canonical JSON encodes as UTF-8, sorts object keys by Unicode code point, emits no insignificant whitespace, does not escape non-ASCII characters, and omits `artifactHash`. Volatile fields (`deployedAt`, `verification.verifiedAt`, `transactions[].hash`, `transactions[].blockNumber`, and `transactions[].nonce`) are outside the hash so that two identical deployments have the same artifact hash.

### Environment configuration

Each environment has exactly one committed deployment configuration at `infra/deployments/environments/<environment>.json`. The file is owned by `infra/` and changed only by a reviewed commit. It is closed and contains:

| Field | Type | Rule |
|---|---|---|
| `schemaVersion` | semver string | Version of the configuration schema; a reader denies a different major with `UnsupportedSchemaVersion`. |
| `environment` | enum | `local`, `testnet`, or `production`; it must equal the file name segment. |
| `chainId` | canonical decimal string | The chain ID for the environment; a manifest must match it. |
| `deployer` | address | The only deployer address for the environment; canonical lowercase. |

The configuration contains no secret and no key. It is the only source of the deployer address and the environment's chain ID. The artifact compiler reads it at the manifest's `commitSha` and validates it under INFRA-033; a missing, unreadable, or invalid file and a manifest/config mismatch are handled there. The configuration is versioned by the repository commit; historical validity is defined by INFRA-033. A deployer change is a deployer rotation under [Open decisions](#open-decisions), not a silent edit.

A publication request carries a target `environment` and `chainId`; INFRA-050 defines the target comparison and the `PublicationDenied` result.

### Layout and retention

A published artifact lives at:

```text
infra/deployments/<chainId>/<encodedReleaseIdentity>/
├── manifest.json
└── addresses.json
```

`<encodedReleaseIdentity>` is the percent-encoding of the UTF-8 bytes of `releaseIdentity`. The characters `A`–`Z`, `a`–`z`, `0`–`9`, `.`, `_`, and `-` are left unencoded; every other byte is encoded, and `%` itself is encoded as `%25`. The manifest carries the exact, unencoded `releaseIdentity`. The `<version>` segment in the planned layout of `infra/AGENTS.md` is this encoded release identity.

A published non-local artifact is immutable and append-only. It is never overwritten, edited, moved, or deleted. A newer release identity is a new directory; it does not replace or silently supersede an older one. A local artifact is disposable and is removed by the C-32 reset; it is never published as a release.

### Manifest fields

`manifest.json` is the authoritative artifact. The schema is closed for a manifest written under a given schema version: every field below is required and no other top-level field is allowed. A later minor may add an optional field; a reader of the same major accepts and ignores it under INFRA-035.

| Field | Type | Rule |
|---|---|---|
| `schemaVersion` | semver string | Version of the manifest schema; the reader supports one major version. |
| `generatorVersion` | semver string | Version of the artifact compiler that wrote the manifest; its presence is the generated marker required by C-32 INFRA-032. |
| `environment` | enum | `local`, `testnet`, or `production`. |
| `chainId` | canonical decimal string | Greater than zero; no leading zero, sign, separator, exponent, or hexadecimal form. |
| `releaseIdentity` | opaque string | Non-empty; compared exactly; may contain any Unicode scalar value. |
| `abiVersion` | opaque string | Non-empty; compared exactly; distinct field from `releaseIdentity`. |
| `commitSha` | 40 lowercase hex | The commit whose source was deployed; it must name a commit in the repository history. Bytecode verification under INFRA-059 reproduces from this commit. |
| `deployedAt` | RFC 3339 UTC | Publication-time timestamp with seconds precision and a `Z` suffix. |
| `deployer` | address | The deployer address recorded in the environment's committed deployment configuration; public only. |
| `deploymentBlock` | canonical decimal string | Block containing the first deployment transaction. |
| `replayOrigin` | canonical decimal string | The earlier of the factory deployment block and the genesis gas treasury deployment block. |
| `factorySalt` | 32-byte hex | The C-11 `factorySalt` deployment input, lowercase `0x`-prefixed. |
| `genesisGas` | object | `owner`, `minimum`, `initial`, and `maximum`; the C-12 deployment inputs. |
| `implementations` | object | Exactly the eight keys in the implementation set; each entry is described below. |
| `transactions` | array | Ordered deployment transactions; each entry is described below. |
| `verification` | object | `bytecode`, `constructorArgs`, `manifest`, `source`, and `verifiedAt`; described below. |
| `artifactHash` | 32-byte hex | SHA-256 of the canonical identity fields. |

The `implementations` object is closed and contains exactly:

| Key | Meaning |
|---|---|
| `factory` | The protocol-level factory deployment. |
| `genesisGasTreasury` | The protocol-level genesis gas treasury, created by the factory deployment under C-12. |
| `token` | The release token implementation used to deploy a community token. |
| `membership` | The release membership implementation. |
| `treasury` | The release community treasury implementation. |
| `governance` | The release governance implementation. |
| `funding` | The release funding implementation. |
| `intentConsumer` | The release intent consumer implementation, recorded under FACTORY-111. |

Each implementation entry is closed and contains:

| Field | Type | Rule |
|---|---|---|
| `address` | address | Canonical lowercase 20-byte address. For `factory` and the six module implementations it is the CREATE2 address derived with the release salt; for `genesisGasTreasury` it is the factory's deployment output. |
| `version` | semver string | Implementation version of that contract in this release. |
| `codeHash` | 32-byte hex | `keccak256` of the runtime code deployed at `address`, lowercase `0x`-prefixed. |
| `constructorArgs` | object | `types` and `values`, two arrays of equal length. `types` are ABI type strings and `values` are canonical values: lowercase addresses, decimal strings for integers, and `0x`-prefixed hex for bytes. Empty arrays mean no constructor arguments. |

The `transactions` array is ordered by deployment order. Each entry is closed and contains `step`, `hash`, `blockNumber`, `nonce`, and `salt`. `step` is unique and names a deployment step; the `factory` step creates both the factory and the genesis gas treasury, and the `token`, `membership`, `treasury`, `governance`, `funding`, and `intentConsumer` keys each have one step. `salt` is the 32-byte release salt for that step. `nonce` is the deployer account nonce used by that transaction, not an address input.

The `genesisGas` object is closed and contains `owner`, `minimum`, `initial`, and `maximum`. `owner` is a non-zero address. The three amounts are canonical decimal native base units satisfying `0 < minimum <= initial <= maximum`. They are C-12 deployment inputs recorded by C-33, not values derived by C-33.

The `verification` object is closed and contains `bytecode`, `constructorArgs`, and `manifest` with value `verified` in a published artifact; `source` with value `verified`, `pending`, or `unavailable`; and `verifiedAt` as an RFC 3339 UTC timestamp. `pending` means the source submission was made but not confirmed at publication; a later confirmation is not written back into the immutable artifact. A published artifact never contains a mandatory check value other than `verified`.

### Addresses projection

`addresses.json` is a generated, non-authoritative projection of the manifest:

```json
{
  "schemaVersion": "1.0.0",
  "chainId": "424242",
  "releaseIdentity": "2026.12.0",
  "addresses": {
    "factory": "0x00000000000000000000000000000000000000f0",
    "genesisGasTreasury": "0x00000000000000000000000000000000000000f1",
    "token": "0x00000000000000000000000000000000000000a1",
    "membership": "0x00000000000000000000000000000000000000a2",
    "treasury": "0x00000000000000000000000000000000000000a3",
    "governance": "0x00000000000000000000000000000000000000a4",
    "funding": "0x00000000000000000000000000000000000000a5",
    "intentConsumer": "0x00000000000000000000000000000000000000a6"
  }
}
```

It carries the same `schemaVersion`, `chainId`, and `releaseIdentity` as the manifest. Every address equals the corresponding `implementations.*.address`. It is written only by the artifact compiler and never by hand. It is not an input to verification or to the C-13 registry generation; the manifest remains the source.

### Determinism

Each environment has one deployer address recorded in its committed deployment configuration, and every manifest records that same address. Every contract that the deployer deploys directly, including the factory and the six module implementations, is deployed with CREATE2 from that deployer using a release salt. The genesis gas treasury is created by the factory deployment under C-12; its address is recorded as a factory deployment output and is verified, not re-derived by the release salt. The release salt is a fixed 32-byte value derived deterministically and injectively from `(chainId, releaseIdentity, contractKey)`. The salt is recorded in the transaction entry. The derivation is unambiguous for any release identity, including a non-ASCII or delimiter-containing identity. Identical inputs produce the identical salt and address; any change to the chain ID, the release identity, or the contract key produces a different salt and address.

Addresses therefore do not depend on the deployer nonce, the gas price, the block data, the transaction order, or the submitter. The deployer uses sequential nonces and records each one; a nonce consumed by a transaction outside the deployment plan aborts the deployment, but a nonce drift does not change an address. Before each step the deployer reads the code at the expected address: a matching code hash is a no-op, a missing code is deployed, and a different code aborts without overwriting.

The community address follows the C-11 rule: it is the CREATE2 derivation from the config hash and `factorySalt` and is not recorded in the manifest. The factory address is a deployment output recorded in the manifest; C-11 and C-12 leave its concrete derivation to the deployment.

### Verification

A deployment is verified only when three mandatory checks pass:

1. **Bytecode.** The runtime code reproduced from `commitSha` and the pinned toolchain, with the recorded constructor arguments, has the recorded `codeHash` and equals the on-chain code at every `implementations.*.address`.
2. **Constructor arguments.** For an implementation the deployer deploys directly, the deployment transaction input equals the creation code followed by the encoded `constructorArgs`. For the `genesisGasTreasury`, created by the factory, the recorded `constructorArgs` are consistent with the factory deployment's creation data. In both cases the decoded arguments are consistent with every manifest value they encode, including `factorySalt`, `genesisGas`, and the recorded addresses. The factory `factorySalt` read is checked once, against the factory address, and equals the manifest. Values that the protocol owner may later change are verified at deployment through the transaction input and the code hash, not through current mutable state.
3. **Manifest to chain.** Every manifest address has code with the recorded code hash; `deploymentBlock` contains the first deployment transaction; `replayOrigin` equals the earlier of the factory and genesis gas treasury deployment blocks; and a scan of every block below `replayOrigin` finds no log from the factory or genesis gas treasury address.

Source verification on an explorer is best-effort and is not part of the definition. An unavailable explorer, an unsupported chain, or a failed submission records `unavailable` or `pending` and does not block publication. The artifact never claims `verified` without a confirmed explorer result.

### Publication lifecycle

A release is deployed and verified before publication. The artifact compiler validates the manifest, writes `addresses.json`, and publishes both files atomically only after all three mandatory checks pass. A failure writes no manifest, no `addresses.json`, and no consumer projection at the release path, and is visible in the deployment log with the contract and the failing check. There is no rollback: the contracts are immutable. A retry with the same release identity is allowed only when the deterministic derivation reproduces the same addresses and code hashes; a code mismatch aborts with `ArtifactConflict` and requires a new release identity, or a reset in the local environment.

A publication request carries a target `environment` and `chainId`; INFRA-050 requires the target to equal the manifest and the artifact to pass the INFRA-033 match. The approval gate and its configuration are owned by C-34; C-33 does not define a workflow, check, or path filter.

### Consumer projections

`infra/` owns one artifact compiler. It is the only component that parses `manifest.json`. It validates the manifest and emits three committed projections:

- the C-13 deployment registry data keyed by `(chainId, releaseIdentity)`;
- the services deployment projection containing `chainId`, `releaseIdentity`, `abiVersion`, `factory`, `genesisGasTreasury`, `deploymentBlock`, and `replayOrigin`;
- the wallet registry data and generated binding metadata for `wallet/core`, without an RPC endpoint.

The projections are deterministic and regenerable. Each carries the `artifactHash` of the manifest it was generated from and a `projectionHash`. A projection's canonical content is its JSON object with `projectionHash` omitted, serialized as UTF-8 with object keys sorted by Unicode code point, no insignificant whitespace, and no escaping of non-ASCII characters. `projectionHash` is the lowercase `0x`-prefixed SHA-256 of that canonical content. A regeneration from the same manifest must produce the same `projectionHash`; a different value is `ConsumerProjectionStale` and is not consumable. The consumer-side reading rules are owned by C-13, C-17, C-19, and C-30 and are cited, not restated: `sdk-core` bundles the registry under SDKCORE-055, the indexer and API read the services projection under INDEXER-002 and API-002, the wallet consumes the Kotlin projection, and the dashboard receives the deployment identity through the C-19 API under DASHBOARD-002 and carries no RPC endpoint.

### Ownership boundary

| Concern | Owner |
|---|---|
| Manifest schema, fields, release identity, ABI version, artifact hash, layout, retention | C-33 |
| Community creation, community address, factory salt, on-chain registry | C-11 |
| Genesis gas treasury, owner, immutable range, allocation | C-12 |
| Deployment registry, `Deployment` view, `CommunityDeployment` view, bindings, typed failures | C-13 |
| Public API routes, fields, envelopes | C-19 |
| Wallet key custody, signing, deployment binding semantics | C-21 |
| Local composition, local deploy, seed, reset, local smoke test | C-32 |
| CI path filters, required checks, gate configuration | C-34 |
| Cross-stack scenarios and fixtures | C-35 |
| Secret manager, key custody, migration tool, chain runner, hosting, target L2, RPC and explorer providers | Open decisions |

## Requirements

### Schema and content

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| INFRA-033 | `infra/` must publish one machine-readable JSON Schema per supported `schemaVersion` for manifests at `infra/deployments/schema/<schemaVersion>.schema.json` and one for the environment configuration at `infra/deployments/environments/schema/<schemaVersion>.schema.json`. The artifact compiler must validate every manifest input, every manifest it writes, and the environment configuration at the manifest's `commitSha` against the matching schema, and must compare the manifest's `environment`, `chainId`, and `deployer` with that configuration. A missing, unreadable, or schema-invalid configuration, a missing required manifest field, an unknown field for its schema version, a wrong type, or an invalid value must be denied with `ArtifactInvalid`; a different major schema version is `UnsupportedSchemaVersion`; an `environment`, `chainId`, or `deployer` mismatch between the manifest and the configuration is `EnvironmentMismatch`. A later configuration change applies only to manifests whose `commitSha` includes it, and a published manifest remains valid against its own `commitSha`. No deployment and no projection occur on denial. A reader of the same major that does not support the exact minor applies INFRA-035. | A valid manifest and configuration pass; a missing, unreadable, or invalid configuration at `commitSha` is `ArtifactInvalid`; a major mismatch is `UnsupportedSchemaVersion`; a manifest/config `environment`, `chainId`, or `deployer` mismatch is `EnvironmentMismatch`; a manifest field violation is `ArtifactInvalid`; no deployment and no projection occur on denial. | Planned unit and schema test `test_infra_033_schema_validation` (INFRA-033). |
| INFRA-034 | The manifest must contain exactly `schemaVersion`, `generatorVersion`, `environment`, `chainId`, `releaseIdentity`, `abiVersion`, `commitSha`, `deployedAt`, `deployer`, `deploymentBlock`, `replayOrigin`, `factorySalt`, `genesisGas`, `implementations`, `transactions`, `verification`, and `artifactHash`; every field is required and a manifest written under a schema version must not contain another top-level field. `commitSha` must be 40 lowercase hex and must name a commit in the repository history; the artifact compiler checks the commit, and a value that is not a commit is `ArtifactInvalid`. Bytecode reproduction is INFRA-059 and uses `VerificationFailed`. | A manifest with every field validates; removing any field or adding an unknown field to its own schema version is `ArtifactInvalid`; a commit SHA that is not in the repository history is `ArtifactInvalid`; a valid commit proceeds to INFRA-059. | Planned unit and schema test `test_infra_034_manifest_fields` (INFRA-034). |
| INFRA-035 | `schemaVersion` must be `MAJOR.MINOR.PATCH`. A reader must deny a manifest whose major version differs from the supported major with `UnsupportedSchemaVersion`. Within the same major, a reader must read every required field and must accept and ignore unknown optional fields added by a later minor. A patch release must not change the artifact shape. | Same-major fixtures validate; a different major is denied; a later minor with an optional field is accepted and ignored; a patch that changes the shape fails the schema. | Planned unit and compatibility test `test_infra_035_schema_compatibility` (INFRA-035). |
| INFRA-036 | `chainId` must be a canonical unsigned decimal string greater than zero, and a manifest or projection must not contain an RPC URL, an explorer URL, an API key, a provider credential, or a chain name. Chain metadata is limited to `chainId`. | `"31337"` validates; `"0"`, `"01"`, `"+1"`, `"1e5"`, and a non-string are denied; a fixture with `rpcUrl` or `explorerUrl` is `ArtifactInvalid`. | Planned unit and boundary test `test_infra_036_chain_id_only` (INFRA-036). |
| INFRA-037 | `environment` must be exactly one of `local`, `testnet`, or `production`; any other value is `ArtifactInvalid`. The environment determines the local and non-local rules of INFRA-070. | Each of the three values validates; `staging`, `dev`, an empty string, and a missing value are denied. | Planned unit and boundary test `test_infra_037_environment` (INFRA-037). |
| INFRA-038 | `releaseIdentity` must be a non-empty string compared exactly, with no trimming, case folding, or normalization. An empty string, a whitespace-only string, or a value with leading or trailing whitespace is `ReleaseIdentityInvalid`. The string is opaque and is allowed to contain any Unicode scalar value. | `1.0.0` validates; `1.0.0 `, ` 1.0.0`, `""`, and `"   "` are denied; `versión-1` validates and matches only itself. | Planned unit and boundary test `test_infra_038_release_identity` (INFRA-038). |
| INFRA-039 | `abiVersion` must be a non-empty opaque string compared exactly and must be a separate field from `releaseIdentity`; it must not be omitted, derived from the release identity, or substituted by it. An empty or whitespace-only value is `AbiVersionInvalid`. | A manifest with both fields validates; an empty ABI version is denied; a manifest that omits `abiVersion` or substitutes `releaseIdentity` for it is `ArtifactInvalid`; changing only `abiVersion` changes the identity fields but not the addresses. | Planned unit and compatibility test `test_infra_039_abi_version` (INFRA-039). |
| INFRA-040 | `implementations` must contain exactly `factory`, `genesisGasTreasury`, `token`, `membership`, `treasury`, `governance`, `funding`, and `intentConsumer`. Each entry must contain `address`, `version`, `codeHash`, and `constructorArgs`; the address must be a canonical lowercase address, the version a semver string, the code hash a 32-byte lowercase hex value, and `constructorArgs` an object with equal-length `types` and `values` arrays using canonical values. | A complete fixture validates; a missing key, an extra key, a missing entry field, an uppercase address, a non-semver version, a short code hash, or unequal argument arrays is `ArtifactInvalid`. | Planned unit and schema test `test_infra_040_implementations` (INFRA-040). |
| INFRA-041 | `transactions` must be an ordered array with at least one entry. Each entry must contain `step`, `hash`, `blockNumber`, `nonce`, and `salt`; `step` must be unique and name a step in the release deployment plan; `hash` and `salt` must be 32-byte lowercase hex, and `blockNumber` and `nonce` canonical decimal strings. The `factory` step creates the factory and the genesis gas treasury; the `token`, `membership`, `treasury`, `governance`, `funding`, and `intentConsumer` keys each have one step. | A valid plan passes; a duplicate step, a missing field, a malformed hash, or a step outside the plan is `DeploymentPlanInvalid`; the order is preserved. | Planned unit and lifecycle test `test_infra_041_transactions` (INFRA-041). |
| INFRA-042 | `genesisGas` must contain `owner`, `minimum`, `initial`, and `maximum`; `owner` must be a non-zero canonical address and the three amounts must be canonical decimal native base units satisfying `0 < minimum <= initial <= maximum`. The values are C-12 deployment inputs recorded by C-33, not derived by C-33. A violation must be denied before deployment with `ArtifactInvalid`; if an invalid value reaches the C-12 deployment path, the C-12 `InvalidGenesisGasRange` must surface unchanged. | A valid fixture passes; `minimum = 0`, `initial < minimum`, `initial > maximum`, a zero owner, or a non-canonical amount is denied before deployment; an invalid value passed to C-12 surfaces `InvalidGenesisGasRange` unchanged. | Planned unit and boundary test `test_infra_042_genesis_inputs` (INFRA-042). |
| INFRA-043 | The manifest must record `factorySalt` as a 32-byte C-11 deployment input, and every `constructorArgs` must decode consistently with `factorySalt`, `genesisGas`, and the recorded addresses. `addresses.json` must be generated from the manifest as a projection with `schemaVersion`, `chainId`, `releaseIdentity`, and the eight addresses, must equal the manifest addresses, and must be denied if hand-edited or divergent. This check is artifact-internal and does not read the chain; the chain-side constructor check is INFRA-060. | The fixture projection equals the manifest; a changed address, a mismatched decoded owner or range, or a missing `factorySalt` is `ArtifactInvalid`; no chain read occurs. | Planned unit and artifact test `test_infra_043_factory_salt_projection` (INFRA-043). |

### Identity, layout, and retention

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| INFRA-044 | A published artifact must live at `infra/deployments/<chainId>/<encodedReleaseIdentity>/` with `manifest.json` and `addresses.json`. The directory segment must be the percent-encoding of the UTF-8 `releaseIdentity`, leaving `A`–`Z`, `a`–`z`, `0`–`9`, `.`, `_`, and `-` unencoded and encoding `%` as `%25`. The manifest must carry the exact, unencoded value. | `1.0.0` uses `1.0.0`; `versión-1` uses its percent-encoded form; a decoded segment that differs from the manifest is `ArtifactInvalid`; a path traversal segment is denied. | Planned unit and layout test `test_infra_044_layout_encoding` (INFRA-044). |
| INFRA-045 | At most one artifact is allowed to exist for a `(chainId, releaseIdentity)` pair. A published artifact must never be overwritten, edited, moved, or deleted. A second publication for the same pair is a no-op only when its identity fields and `artifactHash` are identical; any difference is `ArtifactConflict` and requires a new release identity. | An identical republication is a no-op; a changed field under the same pair is `ArtifactConflict`; an overwrite or delete attempt is denied; the original bytes are unchanged. | Planned unit and lifecycle test `test_infra_045_append_only` (INFRA-045). |
| INFRA-046 | `artifactHash` must be the lowercase `0x`-prefixed hexadecimal SHA-256 of the canonical JSON of the identity fields defined in [Artifact identity](#artifact-identity), with keys sorted, no insignificant whitespace, and `artifactHash` omitted. Two artifacts with the same identity fields must have the same hash, and any change to an identity field must change the hash. | The fixture hash recomputes; changing a release identity, ABI version, address, code hash, salt, or genesis value changes the hash; changing `deployedAt`, a transaction hash, a block number, a nonce, or `verifiedAt` does not. | Planned unit and golden test `test_infra_046_artifact_hash` (INFRA-046). |
| INFRA-047 | `releaseIdentity` must change whenever any identity field changes, including an address, code hash, implementation version, constructor argument, genesis value, factory salt, chain ID, environment, ABI version, commit SHA, or verification status. It must not change when only a non-identity field changes. A new release identity must not be introduced for deployment content identical to an existing published manifest under `infra/deployments/<chainId>/`, meaning the same addresses, code hashes, constructor arguments, `genesisGas`, `factorySalt`, and `commitSha`; the artifact compiler checks the published set, and such a publication is `ArtifactConflict`. | A change to each identity field requires a new release identity; a `deployedAt`-only change does not; a reused identity with a changed identity field is `ArtifactConflict`; a new identity with identical deployment content is `ArtifactConflict`. | Planned unit and lifecycle test `test_infra_047_release_identity_change` (INFRA-047). |
| INFRA-048 | `abiVersion` must change whenever any contract ABI changes, and the new value must be distinct from every `abiVersion` in the published manifests under `infra/deployments/<chainId>/`; the artifact compiler checks the published set. The label remains opaque: C-33 does not parse it into components or infer a package version. `releaseIdentity` and `abiVersion` are separate namespaces: an `abiVersion` is allowed to equal a `releaseIdentity`, but it must not be used as a release selector, and a `releaseIdentity` must not be used as an ABI version. Every ABI change must also require a new release identity and regenerated bindings with updated consumers in the same change, as C-13 requires; the additive-versus-breaking classification and the package semver bump are C-13 rules (SDKCORE-058 and SDKCORE-059), not C-33 rules. | An ABI change requires a new, distinct `abiVersion` and a new release identity; a repeated `abiVersion` for the chain is `ArtifactConflict`; an `abiVersion` equal to a `releaseIdentity` is accepted as an ABI version and does not select a release; the additive or breaking classification is verified by the C-13 package-version check, not by C-33. | Planned unit and compatibility test `test_infra_048_abi_version_change` (INFRA-048). |
| INFRA-049 | A published non-local artifact must be retained for the lifetime of its chain. A newer release identity must not delete, rewrite, or silently supersede an older one; a release selection is explicit and is never automatic. A local artifact is allowed to be removed by the C-32 reset. | Publishing release B leaves release A byte-identical and readable; a release pinned to A still resolves A; a local reset removes only the local artifact. | Planned lifecycle test `test_infra_049_retention` (INFRA-049). |

### Publication and secrets

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| INFRA-050 | A publication request must carry a target `environment` and `chainId`, and the artifact compiler must require the target to equal the manifest's `environment` and `chainId` and the artifact to pass the INFRA-033 match. A target mismatch, including a `local` manifest targeted at `testnet` or `production`, must be denied with `PublicationDenied` before writing; a manifest/config mismatch is `EnvironmentMismatch` under INFRA-033. The approval gate and its configuration are owned by C-34 and are not defined here. | A publication whose target equals the manifest and configuration passes; a target `environment` or `chainId` mismatch is `PublicationDenied` before writing; a `local` manifest targeted at `testnet` or `production` is `PublicationDenied`; a manifest/config mismatch is `EnvironmentMismatch`; no artifact is written on denial. | Planned security and boundary test `test_infra_050_publication_path` (INFRA-050). |
| INFRA-051 | A manifest, `addresses.json`, generated projection, or committed deployment configuration must contain no private key, mnemonic, API key, RPC credential, signed payload, secret-manager reference, or other secret. The deployer and owner fields are public addresses only, and a deployment or verification log must not print a secret. | A fixture artifact and configuration pass a secret scan; a fixture with a private key, mnemonic, or credential field is `ArtifactInvalid`; no secret appears in a log. | Planned security test `test_infra_051_no_secrets` (INFRA-051). |

### Determinism and idempotency

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| INFRA-052 | The `deployer` is part of the INFRA-033 match, and a mismatch is `EnvironmentMismatch` under INFRA-033. Historical validity follows INFRA-033. The deployer key must not appear in an artifact or a projection; key custody remains an open decision. | A manifest matching the configuration at its `commitSha` passes; a different `deployer` is `EnvironmentMismatch`; two releases with the same `commitSha` resolve the same configured deployer; a historical manifest remains valid under INFRA-033; a key in an artifact is `ArtifactInvalid`. | Planned unit and security test `test_infra_052_fixed_deployer` (INFRA-052). |
| INFRA-053 | Every contract that the release deployer deploys directly must be deployed with CREATE2 using a fixed 32-byte release salt derived deterministically and injectively from `(chainId, releaseIdentity, contractKey)`. The genesis gas treasury is created by the factory under C-12 and is recorded, not re-derived. The salt must be recorded in `transactions[].salt`. Identical inputs must produce the identical salt, and any input change must produce a different salt. | Two runs with the same inputs produce the same salt and address; a changed chain ID, release identity, or contract key changes both; the genesis treasury address equals the factory's recorded output; a salt not matching the derivation is `ArtifactConflict`. | Planned deterministic test `test_infra_053_release_salt` (INFRA-053). |
| INFRA-054 | The manifest must not contain a per-community address, a community registry entry, or a community derivation. The community address must remain the C-11 CREATE2 derivation from the config hash and `factorySalt`, and the manifest must record only the factory and its implementation set. | The manifest has no community field; a fixture with a `communities` field is `ArtifactInvalid`; the C-11 derivation is unchanged and is tested by C-11, not restated here. | Planned boundary test `test_infra_054_no_community_derivation` (INFRA-054). |
| INFRA-055 | Before each deployment step the deployer must read the code at the expected CREATE2 address. If code exists with the expected code hash, the step must be a no-op. If code exists with a different hash, the deployment must abort with `ArtifactConflict` without overwriting. If no code exists, the step must deploy. | A second run against an unchanged chain sends no transaction and exits successfully; a code mismatch aborts; no contract is overwritten. | Planned integration test `test_infra_055_idempotent_deploy` (INFRA-055). |
| INFRA-056 | Two clean deployments from the same chain genesis, the same release inputs, and the same pinned toolchain must produce identical addresses and salts for the contracts the deployer deploys directly and identical code hashes for all eight implementations, including the factory-created genesis gas treasury. The manifest must record them, and a difference between two runs must be `ArtifactConflict`. | Two clean runs produce identical addresses, salts, and code hashes, including the genesis treasury; a fixture difference fails; no address depends on gas price, block data, or transaction order. | Planned deterministic test `test_infra_056_reproducible` (INFRA-056). |
| INFRA-057 | The deployer must use sequential nonces, record each nonce in its transaction entry, and never reuse a consumed nonce. A nonce consumed by a transaction outside the deployment plan must abort with `ArtifactConflict`. Because addresses are CREATE2-derived, a nonce drift must not change any address. | A normal run records sequential nonces; an injected external transaction aborts before the next step; a nonce drift leaves every address unchanged. | Planned integration test `test_infra_057_nonce_discipline` (INFRA-057). |
| INFRA-058 | The manifest's transaction order must be the fixed, recorded total order of the release deployment plan, and a run must execute exactly that order. A missing step, a duplicated step, an out-of-order step, or an unlisted step must be `DeploymentPlanInvalid` and must abort before the next transaction. | A valid plan deploys in order; a reversed or missing step is denied; no transaction is sent after a plan denial. | Planned lifecycle test `test_infra_058_deployment_order` (INFRA-058). |

### Verification

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| INFRA-059 | For every implementation, bytecode verification must reproduce the runtime code from `commitSha` and the pinned toolchain with the recorded constructor arguments, compare its `keccak256` hash to `codeHash`, and compare the on-chain code at `address`. A mismatch must fail with `VerificationFailed` naming the contract and the `bytecode` check. | A matching fixture passes; a changed compiler setting, constructor argument, or code hash fails; no artifact is published on failure. | Planned integration test `test_infra_059_bytecode` (INFRA-059). |
| INFRA-060 | Constructor verification must require the deployment transaction input to equal the creation code followed by the encoded `constructorArgs` for an implementation the deployer deploys directly, and must require the recorded `constructorArgs` of the factory-created `genesisGasTreasury` to be consistent with the factory deployment's creation data. In both cases the decoded arguments must be consistent with every manifest value they encode, including `factorySalt`, `genesisGas`, and the recorded addresses, and the factory `factorySalt` read, checked once against the factory address, must equal the manifest. This is the chain-side check; artifact-internal consistency is INFRA-043. It must not require a mutable current owner or amount to equal the deployment input after a later owner action. A mismatch must fail with `VerificationFailed` naming the contract and the `constructorArgs` check. | Matching args pass; each mismatched argument fails; the factory salt read matches once against the factory; a later owner change does not fail the deployment check; no artifact is published on failure. | Planned integration test `test_infra_060_constructor_args` (INFRA-060). |
| INFRA-061 | Manifest-to-chain verification must require code at every implementation address with the recorded code hash, a `deploymentBlock` that contains the first deployment transaction, and a `replayOrigin` equal to the earlier of the factory and genesis gas treasury deployment blocks. It must scan every block below `replayOrigin` and require no log from the factory or genesis gas treasury address. A failure must be `VerificationFailed` naming the `manifest` check. | A valid chain passes; a codeless address, a wrong code hash, a wrong replay origin, or a factory or treasury log below the origin fails; no artifact is published on failure. | Planned integration test `test_infra_061_manifest_chain` (INFRA-061). |
| INFRA-062 | A deployment is verified if and only if `verification.bytecode`, `verification.constructorArgs`, and `verification.manifest` are all `verified`. Source verification is not part of the definition, and a manifest with any mandatory check not `verified` must be `ArtifactInvalid`. | The three-check fixture is verified; a fixture with one mandatory check `failed` is denied; `source: unavailable` still yields a verified deployment. | Planned unit and lifecycle test `test_infra_062_verified_definition` (INFRA-062). |
| INFRA-063 | Source verification must be attempted at publication when an explorer is available. `verification.source` must be exactly `verified`, `pending`, or `unavailable`. An unavailable explorer, an unsupported chain, or a failed submission must record `unavailable` or `pending` and must not block publication. The artifact must never claim `verified` without a confirmed explorer result. `pending` and `unavailable` are terminal artifact values meaning the source was not confirmed at publication; an audit reads the explorer directly, and the artifact makes no later claim. | An available explorer yields `verified`; an unavailable explorer yields `unavailable` and publication succeeds; a fabricated `verified` without a result is denied; a later explorer confirmation is external and does not change the artifact. | Planned integration and failure test `test_infra_063_source_fallback` (INFRA-063). |
| INFRA-064 | A failed mandatory check must write no manifest, no `addresses.json`, and no consumer projection for that release. The failure must be visible in the deployment log with the contract and check name and must exit non-zero. A partial or failed artifact must not be readable at the release path. | An induced bytecode, constructor, or manifest failure leaves the release path absent; the log names the contract and check; no projection is emitted. | Planned failure test `test_infra_064_no_partial_publication` (INFRA-064). |
| INFRA-065 | Re-running the three mandatory checks against a published artifact and its chain must produce the same result. A later check failure, such as a chain read that no longer matches the manifest, must be reported as a visible failure and must not rewrite or delete the published artifact. | A repeated verification passes; a simulated mismatch is reported; the artifact bytes are unchanged; no silent correction occurs. | Planned integration test `test_infra_065_repeatable_verification` (INFRA-065). |

### Publication, consumers, and environments

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| INFRA-066 | Publication must write `manifest.json` and `addresses.json` atomically, so no reader observes a partial file. The manifest must be written only after all mandatory checks pass. Consumer projections are separate generated outputs: each must carry the `artifactHash` of the manifest it was generated from. If projection generation fails or is interrupted after the manifest is published, the release remains published, the failure is visible, and the affected projection is absent or stale and is not consumable until the compiler regenerates it. Projections are validated independently by their `artifactHash` and `projectionHash`: a failure in one projection does not invalidate a projection that matches the manifest, and the failing projection is named in the log. A failed manifest write must leave the previous state unchanged and must be reported non-zero. | A crash during the manifest write leaves either the complete pair or no pair; a crash after the manifest write leaves the manifest published with a missing or stale projection, a visible failure, and no usable projection; with three projections and one stale projection, the two matching projections remain usable and the stale one is denied; a reader never sees a half-written JSON. | Planned failure and atomicity test `test_infra_066_atomic_write` (INFRA-066). |
| INFRA-067 | `infra/` must own exactly one artifact compiler that validates each published manifest under INFRA-033 and emits the committed consumer projections. Each projection must carry the `artifactHash` of the manifest it was generated from and a `projectionHash`. The `projectionHash` is the lowercase `0x`-prefixed SHA-256 of the projection's canonical content: its JSON object with `projectionHash` omitted, serialized as UTF-8 with keys sorted by Unicode code point, no insignificant whitespace, and no escaping of non-ASCII characters. A projection whose `artifactHash` does not match the published manifest, or whose `projectionHash` differs from a prior regeneration of the same manifest, must be denied with `ConsumerProjectionStale`. The compiler must be deterministic, and its output must be regenerable from the manifest. The consumer-side rule that a service reads only its projection is owned by C-13, C-17, C-19, and C-30 and is cited, not restated. | Re-running the compiler yields byte-identical projections and the same `projectionHash`; a hand edit or a nondeterministic regeneration is detected and denied with `ConsumerProjectionStale`; each projection carries the matching `artifactHash`. | Planned deterministic test `test_infra_067_artifact_compiler` (INFRA-067). |
| INFRA-068 | The compiler must emit the C-13 deployment registry data keyed by `(chainId, releaseIdentity)` and the wallet registry data and generated binding metadata from the same manifest, without an RPC endpoint or a selected provider. It must not define C-13 types, bindings, or failures; C-13 owns the registry contract and the no-runtime-fetch rule under SDKCORE-055, and C-33 emits the data. | A fixture manifest produces one registry entry and one wallet metadata entry; C-13 types are unchanged; no RPC endpoint appears; a different release identity produces a separate entry. | Planned unit and integration test `test_infra_068_registry_projection` (INFRA-068). |
| INFRA-069 | The compiler must emit a services deployment projection containing `chainId`, `releaseIdentity`, `abiVersion`, `factory`, `genesisGasTreasury`, `deploymentBlock`, and `replayOrigin`, including the fields the indexer and API require under C-17 and C-19. The projection must carry the manifest `artifactHash` and must be regenerated when the artifact changes. The startup read is owned by C-17 and C-19. | The projection contains every listed field and the artifact hash; a changed artifact changes the projection; a fixture missing a field fails the projection schema; the services' startup read is verified by C-17 and C-19. | Planned integration test `test_infra_069_services_projection` (INFRA-069). |
| INFRA-070 | A manifest with `environment: local` must use the local chain ID documented by C-32, must record `environment: local`, and must be emitted only into local or test projections. A release projection must contain no local entry, and a non-local artifact must not use the local chain ID. The consumer-side denial of a local artifact is owned by C-13, C-17, and C-19; C-33 requires the `environment: local` value that makes it possible. | The local fixture validates and is excluded from the release registry; a release projection with a local entry fails; a non-local artifact with the local chain ID is denied; the manifest records `environment: local`. | Planned boundary test `test_infra_070_local_fixture` (INFRA-070). |
| INFRA-071 | The artifact compiler must not emit a dashboard projection. C-33 publishes the artifact for C-13, services, and wallet generation; the dashboard receives the deployment identity, including `chainId`, through the C-19 API, as C-30 owns. | The compiler output contains no dashboard projection; the generated projections are limited to C-13, services, and wallet; the dashboard's C-19-only read is verified by C-30. | Planned boundary test `test_infra_071_dashboard_boundary` (INFRA-071). |

### Boundaries

| ID | Requirement | Acceptance criterion | Test |
|---|---|---|---|
| INFRA-072 | C-33 must not define protocol behavior, C-11 creation or registry, C-12 genesis gas economics, C-13 bindings, types, or errors, C-19 routes or fields, C-21 key custody or signing, C-32 local composition, C-34 CI gates, or C-35 E2E scenarios. The secret manager, production key custody, database migration tool, local chain runner, production hosting, and target L2, RPC provider, and explorer provider must remain open and must not be decided here. | The spec contains no rule owned by another area; every open decision is listed in [Open decisions](#open-decisions) and is not a requirement; a review finds no CI gate, local composition, or E2E scenario. | Planned boundary test `test_infra_072_boundaries` (INFRA-072). |

## Errors and events

C-33 produces operational errors. It produces no on-chain event and no protocol error. A C-11 or C-12 error surfaced during deployment keeps its owner name and fields unchanged.

| Error | Meaning | Effect |
|---|---|---|
| `ArtifactInvalid` | The manifest, `addresses.json`, a projection, or an environment configuration violates the schema, a field rule, a hash, or a consistency rule. | No artifact, projection, or registry entry is written. |
| `UnsupportedSchemaVersion` | The manifest or environment configuration major schema version differs from the reader's supported major. | The artifact or configuration is denied; no projection is written. |
| `ReleaseIdentityInvalid` | The release identity is empty, whitespace-only, or cannot be encoded into a directory segment. | Publication is denied; no artifact is written. |
| `AbiVersionInvalid` | The ABI version is empty or whitespace-only. | Publication is denied; no artifact is written. |
| `ArtifactConflict` | The same `(chainId, releaseIdentity)` has different identity fields, a salt or address does not match the derivation, code at an expected address differs, a new release identity is introduced for identical deployment content, an `abiVersion` is reused for the chain, or the deployer nonce was consumed outside the deployment plan. | Publication or deployment aborts; nothing is overwritten. |
| `EnvironmentMismatch` | The manifest's `environment`, `chainId`, or `deployer` does not match the configuration at its `commitSha` for that environment. | Publication is denied; no artifact is written. |
| `VerificationFailed` | A mandatory bytecode, constructor, or manifest check failed. | No artifact is published; the contract and check are named. |
| `PublicationDenied` | A publication target mismatch: the target's `environment` or `chainId` differs from the manifest's, including a `local` manifest targeted at `testnet` or `production`. | No artifact is written. |
| `DeploymentPlanInvalid` | A step is missing, duplicated, out of order, or outside the recorded plan. | Deployment aborts before the next transaction. |
| `ConsumerProjectionStale` | A generated projection does not match the manifest `artifactHash` or has a different `projectionHash` than a prior regeneration. | The projection is not consumable; regeneration is required. |

The deployment and verification logs are operational records, not artifacts. They name the step, the contract, the check, and a non-secret reason; they never print a private key, mnemonic, API key, signed payload, or secret-manager value.

## Invariants

1. **One source of addresses.** The published manifest is the only source of release addresses; `addresses.json` is a projection, and a hardcoded address outside a local fixture is denied.
2. **One artifact per key.** `(chainId, releaseIdentity)` maps to at most one artifact, and the pair is compared exactly.
3. **Immutable and append-only.** A published artifact is never overwritten, edited, moved, or deleted; a new release is a new identity.
4. **Recorded, not derived.** C-33 records the C-11 factory and factory salt and the C-12 owner, minimum, initial, and maximum; it derives none of them.
5. **Deterministic.** The same chain genesis, inputs, and pinned toolchain produce the same addresses, salts, and code hashes.
6. **Idempotent.** A matching code hash is a no-op; a different code hash aborts without overwriting.
7. **Verified before published.** All three mandatory checks pass before a manifest exists.
8. **Atomic.** No reader observes a partial manifest, a partial `addresses.json`, or a projection from an unverified release.
9. **Local is not a release.** A local artifact is excluded from the release registry and is denied by a non-local consumer.
10. **No secrets.** No artifact, projection, or log contains a key, mnemonic, credential, signed payload, or secret-manager reference.
11. **Version separation.** The release identity and the ABI version are separate opaque labels; an ABI change requires both a new ABI version and a new release identity.
12. **One compiler.** Only the artifact compiler parses the raw manifest; consumers read typed projections.
13. **Environment match.** Every manifest matches the configuration at its `commitSha` under INFRA-033.
14. **Projection binding.** Every projection carries the `artifactHash` of the manifest it was generated from; a stale projection is denied.

## Deterministic examples

The examples use fixture values: chain ID `424242` for the production-like fixture and `31337` for the local fixture, addresses in the `0x…00a1` style, and fixture hashes. The production-like fixture is illustrative and does not select a target L2. The deterministic requirement applies to the equality and derivation relations, not to a literal fixture address.

**Example 1 — A valid manifest and its artifact hash.**

Input: the fixture manifest below, with `schemaVersion` and `generatorVersion` `1.0.0`, `environment` `production`, `chainId` `424242`, `releaseIdentity` `2026.12.0`, `abiVersion` `1.0.0`, `commitSha` `0123456789abcdef0123456789abcdef01234567`, `deployer` `0x…00d0`, `deploymentBlock` and `replayOrigin` `100`, `factorySalt` `0x1111…1111`, `genesisGas` `{owner: 0x…00b0, minimum: 100, initial: 500, maximum: 1000}`, the eight implementations, seven transactions, `verification` with the three mandatory checks `verified` and `source` `verified`, and a fixture environment configuration at that commit with `environment` `production`, `chainId` `424242`, and the same `deployer`.

```json
{
  "schemaVersion": "1.0.0",
  "generatorVersion": "1.0.0",
  "environment": "production",
  "chainId": "424242",
  "releaseIdentity": "2026.12.0",
  "abiVersion": "1.0.0",
  "commitSha": "0123456789abcdef0123456789abcdef01234567",
  "deployedAt": "2026-12-09T00:00:00Z",
  "deployer": "0x00000000000000000000000000000000000000d0",
  "deploymentBlock": "100",
  "replayOrigin": "100",
  "factorySalt": "0x1111111111111111111111111111111111111111111111111111111111111111",
  "genesisGas": {
    "owner": "0x00000000000000000000000000000000000000b0",
    "minimum": "100",
    "initial": "500",
    "maximum": "1000"
  },
  "implementations": {
    "factory": {
      "address": "0x00000000000000000000000000000000000000f0",
      "version": "1.0.0",
      "codeHash": "0xf0f0f0f0f0f0f0f0f0f0f0f0f0f0f0f0f0f0f0f0f0f0f0f0f0f0f0f0f0f0f0f0",
      "constructorArgs": {
        "types": ["address", "bytes32", "address", "uint256", "uint256", "uint256"],
        "values": ["0x00000000000000000000000000000000000000d0", "0x1111111111111111111111111111111111111111111111111111111111111111", "0x00000000000000000000000000000000000000b0", "100", "500", "1000"]
      }
    },
    "genesisGasTreasury": {
      "address": "0x00000000000000000000000000000000000000f1",
      "version": "1.0.0",
      "codeHash": "0xf1f1f1f1f1f1f1f1f1f1f1f1f1f1f1f1f1f1f1f1f1f1f1f1f1f1f1f1f1f1f1f1",
      "constructorArgs": {
        "types": ["address", "address", "uint256", "uint256", "uint256"],
        "values": ["0x00000000000000000000000000000000000000b0", "0x00000000000000000000000000000000000000f0", "100", "500", "1000"]
      }
    },
    "token": {
      "address": "0x00000000000000000000000000000000000000a1",
      "version": "1.0.0",
      "codeHash": "0xa1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1",
      "constructorArgs": {"types": [], "values": []}
    },
    "membership": {
      "address": "0x00000000000000000000000000000000000000a2",
      "version": "1.0.0",
      "codeHash": "0xa2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2",
      "constructorArgs": {"types": [], "values": []}
    },
    "treasury": {
      "address": "0x00000000000000000000000000000000000000a3",
      "version": "1.0.0",
      "codeHash": "0xa3a3a3a3a3a3a3a3a3a3a3a3a3a3a3a3a3a3a3a3a3a3a3a3a3a3a3a3a3a3a3a3",
      "constructorArgs": {"types": [], "values": []}
    },
    "governance": {
      "address": "0x00000000000000000000000000000000000000a4",
      "version": "1.0.0",
      "codeHash": "0xa4a4a4a4a4a4a4a4a4a4a4a4a4a4a4a4a4a4a4a4a4a4a4a4a4a4a4a4a4a4a4a4",
      "constructorArgs": {"types": [], "values": []}
    },
    "funding": {
      "address": "0x00000000000000000000000000000000000000a5",
      "version": "1.0.0",
      "codeHash": "0xa5a5a5a5a5a5a5a5a5a5a5a5a5a5a5a5a5a5a5a5a5a5a5a5a5a5a5a5a5a5a5a5",
      "constructorArgs": {"types": [], "values": []}
    },
    "intentConsumer": {
      "address": "0x00000000000000000000000000000000000000a6",
      "version": "1.0.0",
      "codeHash": "0xa6a6a6a6a6a6a6a6a6a6a6a6a6a6a6a6a6a6a6a6a6a6a6a6a6a6a6a6a6a6a6a6",
      "constructorArgs": {"types": [], "values": []}
    }
  },
  "transactions": [
    {"step": "factory", "hash": "0xb1b1b1b1b1b1b1b1b1b1b1b1b1b1b1b1b1b1b1b1b1b1b1b1b1b1b1b1b1b1b1b1", "blockNumber": "100", "nonce": "0", "salt": "0x0101010101010101010101010101010101010101010101010101010101010101"},
    {"step": "token", "hash": "0xb2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2", "blockNumber": "101", "nonce": "1", "salt": "0x0202020202020202020202020202020202020202020202020202020202020202"},
    {"step": "membership", "hash": "0xb3b3b3b3b3b3b3b3b3b3b3b3b3b3b3b3b3b3b3b3b3b3b3b3b3b3b3b3b3b3b3b3", "blockNumber": "102", "nonce": "2", "salt": "0x0303030303030303030303030303030303030303030303030303030303030303"},
    {"step": "treasury", "hash": "0xb4b4b4b4b4b4b4b4b4b4b4b4b4b4b4b4b4b4b4b4b4b4b4b4b4b4b4b4b4b4b4b4", "blockNumber": "103", "nonce": "3", "salt": "0x0404040404040404040404040404040404040404040404040404040404040404"},
    {"step": "governance", "hash": "0xb5b5b5b5b5b5b5b5b5b5b5b5b5b5b5b5b5b5b5b5b5b5b5b5b5b5b5b5b5b5b5b5", "blockNumber": "104", "nonce": "4", "salt": "0x0505050505050505050505050505050505050505050505050505050505050505"},
    {"step": "funding", "hash": "0xb6b6b6b6b6b6b6b6b6b6b6b6b6b6b6b6b6b6b6b6b6b6b6b6b6b6b6b6b6b6b6b6", "blockNumber": "105", "nonce": "5", "salt": "0x0606060606060606060606060606060606060606060606060606060606060606"},
    {"step": "intentConsumer", "hash": "0xb7b7b7b7b7b7b7b7b7b7b7b7b7b7b7b7b7b7b7b7b7b7b7b7b7b7b7b7b7b7b7b7", "blockNumber": "106", "nonce": "6", "salt": "0x0707070707070707070707070707070707070707070707070707070707070707"}
  ],
  "verification": {
    "bytecode": "verified",
    "constructorArgs": "verified",
    "manifest": "verified",
    "source": "verified",
    "verifiedAt": "2026-12-09T00:05:00Z"
  },
  "artifactHash": "0xc72aa7eed0da68b84a0c29b8992b78ab1f85eec5beeb065b04c76d62ac70da04"
}
```

Expected result: the manifest validates under INFRA-033–INFRA-043; `addresses.json` contains the eight addresses and equals the manifest; the canonical identity fields, hashed with SHA-256, equal `0xc72aa7eed0da68b84a0c29b8992b78ab1f85eec5beeb065b04c76d62ac70da04`. Changing `deployedAt`, a transaction hash, a block number, or a nonce does not change that hash; changing an address, a code hash, a salt, the ABI version, or a genesis value does. See INFRA-043 and INFRA-046.

**Example 2 — Deterministic and idempotent redeploy.**

Input: the Example 1 release deployed twice from the same clean chain genesis, the same inputs, and the same pinned toolchain.

Expected result: both runs derive the same eight addresses and the same seven salts; the second run finds a matching code hash at every address and sends no transaction; the artifact hash is unchanged; the transaction hashes, block numbers, and nonces differ, but they are outside the identity fields. A code mismatch at one address aborts with `ArtifactConflict` and overwrites nothing. See INFRA-053, INFRA-055, and INFRA-056.

**Example 3 — Release identity reuse with different content.**

Input: a published artifact for `(424242, 2026.12.0)` with `artifactHash` `0xc72aa7…da04`; a second publication for the same pair with `abiVersion` changed to `1.1.0`.

Expected result: the second publication is denied with `ArtifactConflict`; the original artifact is unchanged; the release owner must assign a new `releaseIdentity` and republish. See INFRA-045 and INFRA-048.

**Example 4 — Verification failure publishes nothing.**

Input: the Example 1 manifest with the `token` `codeHash` changed so it no longer matches the compiled runtime code.

Expected result: bytecode verification fails with `VerificationFailed`, names `token` and `bytecode`, writes no manifest and no `addresses.json` at the release path, and exits non-zero. A retry after correcting the code hash and re-deriving the same addresses publishes the artifact. See INFRA-059 and INFRA-064.

**Example 5 — Explorer unavailable.**

Input: the Example 1 release with no explorer configured for chain `424242`.

Expected result: source verification records `verification.source: "unavailable"`; the three mandatory checks remain `verified`; the artifact is published; the artifact hash reflects `source: "unavailable"`. A later explorer confirmation is not written back into the immutable artifact. See INFRA-062 and INFRA-063.

**Example 6 — Local artifact is not a release.**

Input: a local artifact with `environment: "local"`, `chainId: "31337"`, and `releaseIdentity: "local-2026.12.0"`.

Expected result: the local artifact validates and is emitted only into the local/test projection; the release registry has no entry for `(31337, local-2026.12.0)`; the artifact carries `environment: local`, so a non-local consumer can deny it under C-13, C-17, or C-19; a non-local artifact with chain ID `31337` is denied. See INFRA-070.

**Example 7 — Genesis range denial.**

Input: the Example 1 manifest with `genesisGas.minimum` set to `0`.

Expected result: the artifact is denied before deployment with `ArtifactInvalid` naming `genesisGas.minimum`; no transaction is sent and no artifact is written. If the same value is passed directly to the C-12 deployment, `InvalidGenesisGasRange` is surfaced unchanged. See INFRA-042.

**Example 8 — ABI additive and breaking changes.**

Input: the Example 1 release; an additive ABI change that adds an event; a breaking ABI change that renames a function.

Expected result: the additive change requires a new, distinct `abiVersion`, a new release identity, and regenerated bindings; the breaking change requires another distinct `abiVersion`, a new release identity, and updated consumers. C-13's package semver decides whether the package version is minor or major; C-33 does not parse the opaque label. An ABI change under the old release identity or with a repeated `abiVersion` is `ArtifactConflict`. See INFRA-048.

## Open decisions

No item below is promoted to a requirement. The deployment-related items already tracked by `infra/AGENTS.md` and `docs/architecture/decisions.md` §13.3 remain open; the artifact schema and versioning entry is closed by this accepted spec, and the additional items below are recorded here and are not requirements.

- **Secret manager and production key custody:** not selected here. C-33 requires only that no secret appears in an artifact or a projection; key custody is not selected here.
- **Deployer rotation:** a change of the configured deployer address is not defined. It requires an approved ADR, a change to the environment configuration, and a new release identity; a manifest that does not match the configuration at its `commitSha` is `EnvironmentMismatch`, and historical validity follows INFRA-033.
- **Database migration tool:** not selected here. It affects the indexer and API persistence, not the artifact schema.
- **Local chain runner:** Anvil versus another EVM devnet. C-32 owns the local stack; C-33 records the local artifact without selecting the runner.
- **Production hosting and orchestration target:** not selected here. It affects where the gated job runs, not the artifact content.
- **Target EVM L2, RPC provider, and explorer provider:** not selected here. The artifact records only `chainId`; RPC and explorer endpoints are environment configuration and are never artifact fields.
- **Additional non-local environment classes:** the schema fixes `local`, `testnet`, and `production`. A staging or preview class is not defined; adding one requires a schema minor change and a new release identity, not a requirement change here.
- **Whether a later explorer confirmation may be recorded outside the artifact:** the immutable manifest records the status at publication. A separate, non-authoritative verification report is not defined; adding one requires a future change.
- **Artifact schema and versioning:** the decision that `infra/AGENTS.md` left open is closed by this accepted spec. The `infra/AGENTS.md` and `docs/architecture/decisions.md` open-decision entries are a follow-up outside this change.

## Test map

| Test family | Requirement IDs |
|---|---|
| Schema, environment configuration, fields, chain metadata, environment, identity, ABI version | INFRA-033–INFRA-039 |
| Implementation set, transactions, genesis inputs, factory salt, projection | INFRA-040–INFRA-043 |
| Layout, append-only publication, artifact hash, release identity change, ABI change, retention | INFRA-044–INFRA-049 |
| Publication path and secrets | INFRA-050–INFRA-051 |
| Deployer, release salt, community boundary, idempotency, reproducibility, nonces, plan | INFRA-052–INFRA-058 |
| Bytecode, constructor, manifest-to-chain, verified definition, source fallback, failure, repeatability | INFRA-059–INFRA-065 |
| Atomic write, artifact compiler, registry and wallet projection, services projection, local fixture, dashboard | INFRA-066–INFRA-071 |
| Boundaries and open decisions | INFRA-072 |

## References

- [`docs/constitution.md`](../../constitution.md), [`infra/constitution.md`](../../../infra/constitution.md), and [`infra/AGENTS.md`](../../../infra/AGENTS.md)
- [`docs/architecture/deployment.md`](../../architecture/deployment.md), [`docs/architecture/onchain.md`](../../architecture/onchain.md), [`docs/architecture/clients.md`](../../architecture/clients.md), and [`docs/architecture/security.md`](../../architecture/security.md)
- [`docs/architecture/decisions.md`](../../architecture/decisions.md) and [`docs/adr/0003-relay-intent-consumer.md`](../../adr/0003-relay-intent-consumer.md)
- [`docs/glossary.md`](../../glossary.md) and [`docs/clarification-log.md`](../../clarification-log.md) Q-297–Q-305
- [`docs/specs/C-11-factory-community-creation/spec.md`](../C-11-factory-community-creation/spec.md) (C-11), [`docs/specs/C-12-factory-genesis-gas/spec.md`](../C-12-factory-genesis-gas/spec.md) (C-12)
- [`docs/specs/C-13-sdk-core-bindings/spec.md`](../C-13-sdk-core-bindings/spec.md) (C-13), [`docs/specs/C-17-indexer-ingestion/spec.md`](../C-17-indexer-ingestion/spec.md) (C-17), [`docs/specs/C-19-api-public-reads/spec.md`](../C-19-api-public-reads/spec.md) (C-19)
- [`docs/specs/C-20-relayer-sponsored-submission/spec.md`](../C-20-relayer-sponsored-submission/spec.md) (C-20), [`docs/specs/C-11x-factory-relay-intent-consumer/spec.md`](../C-11x-factory-relay-intent-consumer/spec.md) (FACTORY-093–FACTORY-112)
- [`docs/specs/C-21-wallet-core-keys-and-signing/spec.md`](../C-21-wallet-core-keys-and-signing/spec.md) (C-21), [`docs/specs/C-32-infra-local-stack/spec.md`](../C-32-infra-local-stack/spec.md) (C-32)
- C-34 (`C-34-infra-ci-gates/spec.md`) and C-35 (`C-35-e2e-scenarios/spec.md`) are planned capabilities; their ownership boundaries are cited from [`docs/specs/capability-map.md`](../capability-map.md) rows C-34 and C-35.
- [`docs/specs/capability-map.md`](../capability-map.md) row C-33, [`docs/specs/README.md`](../README.md)
