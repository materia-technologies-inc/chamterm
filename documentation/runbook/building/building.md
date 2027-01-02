---
kind: runbook
scope: cross-cutting
status: active
confidence: high
version: '1.1'
created: 2026-12-09
updated: 2027-01-02
last-reviewed: 2026-12-30
owners:
  - Mark Stega
open-questions: []
related:
  - documentation/runbook/installing/installing.md
  - CONTRIBUTING.md
tags:
  - build
  - packaging
  - release
---

# Building ChamTerm

## 1. The toolchain

ChamTerm builds with the Materia standard (`materia-baseline/toolchain.jsonc`): Node `26.13.1`, pnpm `12.24.0` and Bun
`1.4.5`. Never Deno.

- **On a Materia machine,** run `.\materia-baseline\startup.ps1` in PowerShell, or `bash materia-baseline/startup.sh`
  on macOS. It installs the tools and the packages.
- **Elsewhere,** install Node `26.13.1`, pnpm `12.24.0` and Bun `1.4.5`, then run `pnpm install`.

Nothing else is needed on any operating system.

## 2. The Chameleon license token

The build exchanges a Chameleon build token for a license grant and puts the grant into the page. Set your own token in
`CHAMELEON_LICENSE_TOKEN` (see [`CONTRIBUTING.md`](../../../CONTRIBUTING.md)); without one, the build stops. CI has Materia's as
a secret. `dist/` and `release/` hold a live grant, so neither is committed.

## 3. Build and run

At the root. On Windows, use PowerShell, not Git Bash.

| Task | Command |
| :--- | :------ |
| Build into `dist/` and start it | `pnpm start` |
| Build only | `pnpm build` |
| Package | `pnpm run package`, into `release/`: an NSIS installer on Windows, a disk image on macOS, an AppImage and a `.deb` on Linux |

`scripts/build.ts` builds the page (`src/ui/`) with Vite, and the main process and preload script (`src/host/`) with
Bun's bundler.

### Starting it

`chamterm [--forget-layout] [path]` starts in `path`, or in the shell's own directory, with the groups and terminals
that were open there last, or without them after `--forget-layout`. Started from the desktop, ChamTerm
asks for a directory (`src/host/desktop.ts` tells the two apart).

- **Windows:** the command is `ChamTerm.exe`. Electron joins the console it is started from, where Ctrl+C would end
  ChamTerm, so ChamTerm checks the command line, starts itself again without a console, and exits. `pnpm start` returns at
  once for that reason. A shell does not wait for a program with windows: an error can follow its next prompt, and it does not
  see the exit code.
- **macOS and Linux:** the command is `bin/chamterm` in the app's resources, a script that has Electron run
  `src/host/cli.ts` as plain Node.

The Windows installer (`build/installer.nsh`, `src/host/path.ps1`) and the `.deb` (`scripts/deb-scripts.ts`) put the command on
PATH; on macOS and for the AppImage, `installing.md` says how.

## 4. Checks

The ones CI runs:

| Check | Command |
| :---- | :------ |
| Types | `pnpm check` |
| Lint, with the layer rules | `pnpm lint` |
| Unit tests, on Bun, then the terminal session tests in `tests/pty/`, on Node | `pnpm test` |
| In a real window, on `dist/` | `pnpm test:window` |
| In a real window, on a packaged app | `bun tests/window/check.ts <executable>`, then the same with `tabs.ts`, `groups.ts`, `tiles.ts`, `paste.ts`, `activity.ts`, `options.ts`, `layout.ts`, `network.ts`, `launch.ts` and `instances.ts` |
| Running as administrator, on Windows | `bun tests/window/elevation.ts [executable]`, in a PowerShell opened as administrator |
| The scroll benchmark alone, on a real display | `bun tests/window/bench.ts` |
| Sizes, launch times, frame rate and memory of a packaged app | `bun tests/measure/measure.ts <executable> [<installer or disk image>]`; `--energy` adds the power used on a Mac |

The checks in a real window leave a picture of it in light and in dark in `release/window-check/`. CI installs the app
from its own installer, disk image or `.deb`, checks that copy and removes it again, and on Linux checks the AppImage's start
too. The pictures are kept with each run; the installers are not, since anyone signed in to GitHub could download them
and previews are not public (Mark).

## 5. The content security policy

`src/ui/index.html` blocks everything the page does not need. Chameleon needs two exceptions for scripts: `blob:` and
`'wasm-unsafe-eval'`, because its color code is WebAssembly started from a `blob:` script. The license grant is stamped
by Chameleon's Rollup plugin, not its Vite plugin, whose inline script the policy blocks.

## 6. A release

Materia makes it, and no one else. While ChamTerm is in preview, none is published (Mark): install from a copy of the
repository instead, as `installing.md` says.

1. Set `version` in `package.json` through a pull request. A version with a hyphen, such as `1.0.0-preview.1`, becomes a
   preview on GitHub.
2. Once it is in `main`, start the **Release** workflow there (**Actions > Release > Run workflow**). It runs every check
   of CI, then drafts a release with the files that passed them. Linux does not block, so look whether its files are there.
3. Install from the draft and check it.
4. Publish the draft. GitHub sets the tag, `v` and the version, on the commit that was built.

macOS builds have an ad-hoc signature, which names nobody. Without one, macOS calls a downloaded app damaged and offers
no way to open it.

## 7. The icon

`build/icon.ico` (Windows), `build/icon-mac.png` and `build/icon.png` (Linux) are the Chameleon mark. The macOS one has
the margin that macOS icons have.

## 8. The spikes

Each proof of concept in `spikes/` builds from its own directory; its `notes.md` says how. `spikes/measure-mac.ts`
builds and measures all three on a Mac, into `spikes/mac-results/`: from `spikes/`, `bun measure-mac.ts`.

## Change Log

| Date       | Version | Author              | Change  |
| :--------- | :------ | :------------------ | :------ |
| 2027-01-02 | 1.1     | Mark Stega & Claude | **No file of a private repository is named** (Mark): where the icon was drawn from |
| 2026-12-31 | 1.0     | Mark Stega & Claude | **Moved to `documentation/`** (Mark), the layout that the Materia repositories share, with a header and this change log. Earlier changes are in Git history |
