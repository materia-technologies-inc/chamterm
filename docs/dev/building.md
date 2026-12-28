# Building ChamTerm

ChamTerm is built on Electron ([ADR 0001](../adr/0001-use-electron.md)), but there is no product to build yet. What
builds today are the three proofs of concept in `spikes/`. This page is rewritten with the
[build, test and deploy plan](../product/build-test-deploy-plan.md).

## 1. The toolchain

The spikes build with the Materia standard (`materia-baseline/toolchain.jsonc`): Node `26.13.1`, pnpm `12.24.0` and Bun `1.4.5`.
Node's version is in `.node-version`, pnpm's in each spike's `package.json` `packageManager`. Never Deno.

- **On a Materia machine,** run `.\materia-baseline\startup.ps1` in PowerShell, or `bash materia-baseline/startup.sh`
  on macOS. It installs the tools and the Electron spike's packages.
- **Elsewhere,** install Node `26.13.1`, enable pnpm through Corepack (`corepack enable`), and install Bun `1.4.5`.

## 2. What each spike needs besides

| Spike | Windows | macOS |
| :---- | :------ | :---- |
| `electron-poc` | Nothing more | Nothing more |
| `electrobun-poc` | WebView2 (part of Windows 11). The first `electrobun` command downloads Hutch, Electrobun's tool, into `~/.hutch` | The same Hutch download |
| `native-poc` | The .NET SDK named in `spikes/native-poc/global.json`, and WebView2 | Swift: the Xcode command line tools (`xcode-select --install`) |

On macOS, the spikes have been built only where at least the command line tools were installed, so the other two
may need them as well. Linux is not covered by any spike yet.

## 3. Build and run

Each spike is built from its own directory. On Windows, run these in PowerShell, not Git Bash.

| Spike | Install | Run | Checks in a real window | Package |
| :---- | :------ | :-- | :---------------------- | :------ |
| `electron-poc` | `pnpm install` | `pnpm start` | `bun check.ts` | `pnpm package`, into `release/` |
| `electrobun-poc` | `pnpm install`, then `pnpm devkit` | `pnpm start` | `pnpm build && pnpm exec electrobun build --env=dev && bun check.ts` | `pnpm package`, into `artifacts/` |
| `native-poc` | `pnpm install`, then `pnpm build` | Build a host: `dotnet publish windows -c Release -o build/windows` on Windows, `bash macos/bundle.sh` on macOS | `bun check.ts` | The host build above |

`pnpm check` type-checks each spike, as CI does. Each spike's `notes.md` says more, and records what it found.

## 4. Measuring on a Mac

`spikes/measure-mac.ts` builds all three spikes on a Mac and measures them, into `spikes/mac-results/`. From
`spikes/`: `bun measure-mac.ts`. Leave the Mac alone while it runs, with the screen unlocked.
