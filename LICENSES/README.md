# License mapping

This repository uses a split license by layer.

| Path | SPDX identifier | License text |
|---|---|---|
| `contracts/` | `AGPL-3.0-only` | [`AGPL-3.0-only.txt`](./AGPL-3.0-only.txt) |
| `services/` | `AGPL-3.0-only` | [`AGPL-3.0-only.txt`](./AGPL-3.0-only.txt) |
| `packages/` | `MIT` | [`MIT.txt`](./MIT.txt) |
| `wallet/` | `MIT` | [`MIT.txt`](./MIT.txt) |
| `apps/dashboard/` | `MIT` | [`MIT.txt`](./MIT.txt) |
| `infra/` | `MIT` | [`MIT.txt`](./MIT.txt) |
| `e2e/` | `MIT` | [`MIT.txt`](./MIT.txt) |
| `docs/` | `MIT` | [`MIT.txt`](./MIT.txt) |
| Root files (`README.md`, `LICENSE`, `AGENTS.md`, `LICENSES/`) | `MIT` | [`MIT.txt`](./MIT.txt) |

## Rules

- The nearest matching path in the table decides the license of a file.
- A file or directory may carry its own `SPDX-License-Identifier` header; when present, it wins over the table.
- Generated artifacts inherit the license of the directory they are written into.
- `AGPL-3.0-only` means version 3 of the GNU Affero General Public License, with no "or any later version" clause.
- `MIT` means the Expat/MIT license text in [`MIT.txt`](./MIT.txt).
- Changing a path's license requires a docs change and explicit user approval.

## Copyright holder

The MIT text names `Demurrage contributors` as the copyright holder. Confirm or replace that name before publishing this repository.
