# Client architecture

[Previous: Off-chain architecture](./offchain.md) · [Architecture index](./README.md) · [Next: Key flows](./flows.md)

This page covers the wallet, the public dashboard, and the SDK boundary they share. The wallet is the only signer. The dashboard reads public data and hands write intents to the wallet.

## 8.1 Wallet

```mermaid
flowchart LR
    Android[android-app<br/>Compose UI] --> Flows[flows<br/>state machines]
    Flows --> Core[core<br/>keys, chain client, signing]
    Flows --> QR[qr<br/>codecs, scanner]
    Core --> SDKCore[sdk-core]
    QR --> SDKQR[sdk-qr]
    Flows --> SDKMath[sdk-tokenomics<br/>sdk-proposals]
```

- Keys are generated with the platform CSPRNG and stored in platform secure storage.
- Keys never enter UI state, logs, crash reports, or server requests.
- Core signs only typed, human-readable EIP-712 payloads; blind signing is denied.
- QR input is untrusted; version, schema, checksum, signature, deadline, and nonce are validated.
- Flows are explicit state machines and orchestrate SDK calls; protocol math is never duplicated.
- The Android app is a thin Compose UI.
- One wallet supports many communities; every operation carries a community ID.
- A member can invite an outsider by QR; the outsider can hold and transfer tokens but has no governance rights.
- The v1 protocol does not exchange, swap, bridge, or convert value between communities. Moving value between communities happens outside the protocol, for example through an external AMM; the protocol does not enable or guarantee it.

## 8.2 Dashboard

- Next.js with server components by default; client components only for interactivity.
- Reads the C-19 public API for indexed data; it never reads the chain, an RPC endpoint, or a contract.
- Every write is signed in the wallet via WalletConnect or a QR handoff.
- No server actions, route handlers, or API routes write protocol state.
- Proposal previews decode the action, target, amount, community, and expected effect before signing.
- Public reads require no login; aliases are shown, private data is denied.
- Every chart and table shows the indexed block height and timestamp.
- Community pages have stable URLs and OpenGraph metadata.
- No secrets in the client bundle; CSP headers are required.

## 8.3 SDK boundary

| Package | Responsibility | Purity |
|---|---|---|
| `sdk-core` | Generated ABIs and bindings, deployment addresses, domain types, typed errors | Stateless |
| `sdk-tokenomics` | Demurrage and supply math mirroring `RustMath` | Pure |
| `sdk-qr` | Versioned QR payload codecs | Pure |
| `sdk-proposals` | Typed proposal builders and validators | Pure |

- ABIs are generated from contracts; hand-written bindings are denied.
- Deployment addresses come from `infra/` artifacts; hardcoded addresses are allowed only in local fixtures.
- Token amounts, approved member values, rust math, and timestamps use `bigint`.
- SDK packages never import contracts source, services, wallet, or dashboard code.
- Deep imports into another package's `src/` are denied.

## References

- [Key flows](./flows.md)
- [`wallet/core/constitution.md`](../../wallet/core/constitution.md)
- [`wallet/qr/constitution.md`](../../wallet/qr/constitution.md)
- [`wallet/flows/constitution.md`](../../wallet/flows/constitution.md)
- [`wallet/android-app/constitution.md`](../../wallet/android-app/constitution.md)
- [`apps/dashboard/constitution.md`](../../apps/dashboard/constitution.md)
- [`packages/sdk-core/constitution.md`](../../packages/sdk-core/constitution.md)
- [`packages/sdk-tokenomics/constitution.md`](../../packages/sdk-tokenomics/constitution.md)
- [`packages/sdk-qr/constitution.md`](../../packages/sdk-qr/constitution.md)
- [`packages/sdk-proposals/constitution.md`](../../packages/sdk-proposals/constitution.md)
