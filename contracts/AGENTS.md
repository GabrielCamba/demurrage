# Contracts — Agent Instructions

## Scope

`contracts/` is one Foundry workspace containing seven Solidity modules. It is the on-chain protocol. It contains no SDK, service, wallet, dashboard, or deployment-secret code.

## Read order

1. Root `AGENTS.md`
2. `docs/constitution.md`
3. `contracts/shared/constitution.md`
4. `constitution.md` in every folder you will touch, plus the nearest parent folder that has one
5. The relevant requirement spec
6. The code

If a spec or requirement ID is missing, stop and ask. Do not invent protocol behavior.

## Constitutions are binding

Read `constitution.md` in every folder you touch. Do not rely on memory or this file as a substitute.

- For shared code: read `contracts/shared/constitution.md`.
- For a module: read `contracts/<module>/constitution.md` and `contracts/shared/constitution.md`.
- For cross-module changes: read every affected module's constitution.

A constitution wins over this file, specs, and code. If a task conflicts with a constitution, stop and report the conflict.

## Current status

No `foundry.toml`, `src/`, `test/`, `script/`, or `lib/` exists yet. The commands below are the target contract for the Foundry scaffold. Until the scaffold exists, do not report them as available or passing.

## Module map

| Module | Responsibility |
|---|---|
| `shared` | Interfaces, types, errors, events, EIP-712 helpers, `RustMath`. No storage, policy, or deployment code. |
| `token` | ERC-20 plus demurrage. Authorized mint/burn only. Rust moves to treasury. Treasury is rust-exempt. |
| `membership` | Members, aliases, approved values, active/inactive status. Governance-only mutations. |
| `treasury` | Holds the community token. Governance-only, proposal-bound spending. Rust-exempt. |
| `governance` | Proposals, one-member-one-vote, snapshots, threshold, duration, rate limits, execution. |
| `factory` | Three-party EIP-712 ceremony. Deploys and wires per-community contracts. Append-only registry. |
| `funding` | Per-community native-gas budgets. Member-only sponsorship. Allowed relayers only. |

The protocol-level genesis gas treasury (P-001) is a separate contract outside the seven community modules. Its folder placement, deployment order, and wiring must be defined by the factory/funding spec before implementation.

## Dependency direction

- Every module may import `shared`.
- `token`, `membership`, `treasury`, and `governance` must not import each other's concrete implementations; use `shared` interfaces.
- `factory` may import every module because it deploys and wires them.
- `funding` imports `shared`; the factory registers communities with it.
- No imports from `packages/`, `services/`, `wallet/`, `apps/`, or `infra/`.
- No cross-module concrete imports except through `factory`.

## Planned Foundry layout

```text
contracts/
├── foundry.toml
├── remappings.txt
├── lib/                    # forge-std, pinned OpenZeppelin
├── src/
│   ├── shared/
│   ├── token/
│   ├── membership/
│   ├── treasury/
│   ├── governance/
│   ├── factory/
│   └── funding/
├── test/
│   ├── shared/
│   ├── token/
│   ├── membership/
│   ├── treasury/
│   ├── governance/
│   ├── factory/
│   └── funding/
└── script/
    └── Deploy.s.sol
```

One `foundry.toml` for the whole workspace. Do not create separate Foundry projects per module.

## Commands

After the scaffold exists, use:

- `forge fmt --check`
- `forge build`
- `forge test`
- `forge test --match-path 'test/<module>/*'`
- `forge coverage`

Deployment is performed only through `infra/`, never by a manual production command.

## Solidity rules

- Pin the Solidity version in `foundry.toml`; floating pragmas are denied.
- Pin OpenZeppelin and `forge-std`; any other dependency requires an approved ADR.
- Use custom errors, events, and NatSpec. Every external function cites its requirement ID.
- Follow checks-effects-interactions. Use a reentrancy guard where external calls occur.
- `delegatecall`, `selfdestruct`, and inline assembly are denied without an approved ADR.
- No upgradeable proxy admin. The factory may use EIP-1167 clones, but implementations are immutable.
- Document storage layout before deployment; keep it append-only across versions.
- Access control is explicit. No owner mint, arbitrary admin mint, or hidden executor.
- Governance executes only allowed proposal types; arbitrary calldata is denied.
- The token must skip the treasury address when calculating rust.

## Testing policy

- Every external function has unit tests.
- Every value-moving path has access-control tests.
- Fuzz tests cover amounts, thresholds, rates, periods, and boundaries.
- Invariant tests cover supply conservation, authorized mint/burn only, treasury exemption, single proposal execution, and funding-budget conservation.
- Integration tests cover the full lifecycle: three-party ceremony, initial mint, transfer, rust accrual, proposal, vote, execution, join, and removal.
- Unit tests make no live network calls. Anvil or fork tests are explicit.
- 100% of value-moving branches must be covered. Coverage is a gate, not a target.
- `forge test` must pass before any commit.

## Generated artifacts

- ABIs and bindings are generated into `packages/sdk-core`; hand-written bindings are denied.
- Deployment addresses are written to `infra/` artifacts; hardcoded addresses outside test fixtures are denied.
- `out/` and `cache/` are build outputs and must not be committed.
- An ABI change requires regenerated bindings and updated consumers in the same change.

## Deployment order

1. Deploy implementations: token, membership, treasury, governance, funding.
2. Deploy the factory with implementation and shared-library addresses.
3. The factory deploys per-community clones and wires permissions.
4. The factory registers each community with funding.
5. Deployment artifacts record chain ID, addresses, transaction hashes, and implementation versions.

The exact wiring matrix must be specified in `docs/` before implementation. Do not guess role assignments.

## Security

- Contracts handle real value. No experimental dependency or unreviewed assembly.
- Every external call goes through an interface.
- Deployment keys, RPC keys, and secrets stay outside the repository.
- No mainnet deployment without an explicit user decision, a completed audit, and a migration plan.
- Immutable contracts mean bugs require a new version and migration; treat every storage and ABI choice as permanent.
- V1 contracts include no migration function or migration admin; a new version is a separate deployment and requires a future migration spec and ADR.

## Open decisions

Do not implement these until the spec resolves them:

- Exact factory wiring matrix and funding registration flow.

## Phase rule

The user is iterating agent-instruction files workspace by workspace. Do not scaffold or implement this workspace until explicitly asked.
