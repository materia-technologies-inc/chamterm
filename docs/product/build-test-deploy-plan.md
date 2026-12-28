---
kind: plan
scope: product
status: draft
confidence: medium
version: '1.19'
created: 2026-11-27
updated: 2026-12-28
last-reviewed: 2026-12-27
owners:
  - Mark Stega
open-questions: []
blocked-on: null
related:
  - docs/product/product-requirements.md
  - docs/adr/0001-use-electron.md
  - materia-baseline/README.md
tags:
  - plan
  - mvp
  - ci
---

# Build, test and deploy plan

**How ChamTerm gets from the Electron spike to the MVP in the [product requirements](product-requirements.md)
(section 3), on Electron ([ADR 0001](../adr/0001-use-electron.md)), in small steps.** Each step builds, is tested,
and produces something that runs, before the next step starts. `spikes/electron-poc` is the starting point: its
code moves into the product a step at a time, and the spike stays as evidence.

## Table of Contents

- [Rules for every step](#rules-for-every-step)
- [Toolchain](#toolchain)
- [The layers](#the-layers)
- [Phase 0 — Foundation](#phase-0--foundation)
- [Phase 1 — MVP](#phase-1--mvp)
- [Verification](#verification)
- [After the release: the monthly security check](#after-the-release-the-monthly-security-check)
- [Risks](#risks)
- [Change Log](#change-log)

## Rules for every step

These hold at the end of every step, and a step is not complete until they are checked again for it.

- [ ] CI is green on Windows and macOS: type check, lint (including the layer rules below), unit tests, the
  checks in a real window, and a packaged build. The same jobs run on Linux and report, but do not block (Tier 2,
  Mark); a Linux failure is recorded in the step, with an issue.
- [ ] The step's own tests have been seen to fail: each test that guards a behavior is run once against a broken
  version and goes red.
- [ ] The step's **Done when** items are checked here, and this plan's change log records it.
- [ ] Anything learned that changes a requirement is written into the requirements, with a change-log entry there.
- [ ] No step goes over the limits agreed in step 1.4. A step that does stops, and the limit or the step is
  reconsidered with Mark.

## Toolchain

The versions are the spike's, moved deliberately and one at a time, with pnpm's minimum release age deciding
the version.

| Concern | Choice | Pinned in |
| :------ | :----- | :-------- |
| Node | `26.13.1`, the Materia standard | `.node-version` |
| Package manager | `pnpm` `12.24.0`, the Materia standard | `package.json` `packageManager` |
| Scripts | Bun `1.4.5`, the Materia standard; never Deno | `materia-baseline/toolchain.jsonc` |
| The standard itself | materia-baseline, an exact copy of one release | `materia-baseline/manifest.json` |
| App framework | Electron `45.4.1` | `package.json` |
| Packaging | electron-builder `26.18.1`: NSIS on Windows, a disk image on macOS | `package.json` |
| Interface build | Vite `8` + TypeScript `7` | `package.json` |
| Terminal | `@xterm/xterm` `6.0.0`, `@xterm/addon-webgl`, `@xterm/addon-fit` | `package.json` |
| UI components | `chameleon-components-web`, the latest public release from npm | `package.json` |
| PTY | `node-pty` `1.1.0` | `package.json` |
| Unit tests | Node's test runner (`node --test`) | `package.json` |
| Checks in a real window | the spike's `check.ts`, on Bun, driving the app through the Chrome DevTools Protocol | `tests/window/` |
| CI | GitHub Actions: `windows-latest` and `macos-latest` block; `ubuntu-latest` reports only | `.github/workflows/ci.yml` |

## The layers

ADR 0001 keeps a later move off Electron realistic (Simon). The product's code sits in three layers, and lint
fails the build when one reaches into another the wrong way:

| Layer | Holds | May import |
| :---- | :---- | :--------- |
| `src/ui/` | The interface: Chameleon components, xterm.js, groups, tabs, splits, Options. Plain web code | Web APIs, and `src/ui/host.ts`, the one interface to the host |
| `src/shell/` | Shells and terminals: finding the installed shells, starting them through node-pty, sizes, exits | Node only; never Electron, never `src/ui/` |
| `src/host/` | Everything Electron: the main process, windows, the preload bridge, menus, notifications, the clipboard, instances | Electron, `src/shell/`, and the message types the interface shares |

Each platform difference sits in one module per concern inside the layer that owns it (`CLAUDE.md`, section 4),
such as `src/shell/profiles.ts` for which shells a platform offers.

## Phase 0 — Foundation

### Step 0.1 — The product's skeleton and CI

- **Build:** a root `package.json` (`chamterm`, private, MIT), `tsconfig.json`, and the three layers above, each
  holding one placeholder module. `.github/workflows/ci.yml` runs the type check, lint, and unit tests on Windows and
  macOS, and on Linux as a job that reports but does not block. The lint rule for the layers is in place from the start. `CLAUDE.md`'s commands table lists the root
  commands.
- **Test:** one unit test per layer, and one lint fixture per forbidden import (`src/ui/` importing `electron`,
  `src/shell/` importing `src/ui/`), each seen to fail the lint.
- **Deploy:** none.
- **Done when:**
  - [ ] CI is green on Windows and macOS.
  - [ ] A deliberately failing test turns CI red, and is then removed.
  - [ ] Each forbidden import fails the lint.

## Phase 1 — MVP

### Step 1.1 — An empty ChamTerm window

- **Build:** `src/host/` opens one window titled "ChamTerm", bundle identifier `tech.materia.chamterm`, with the
  preload bridge and the security settings from the spike (context isolation, no Node in the page, a sandboxed
  page). The page renders one `cw-*` element with a Chameleon theme that follows the OS's light or dark setting.
  CI builds with the Chameleon license token as a secret, and packages an NSIS installer and a disk image.
- **Test:** the check in a real window starts the packaged app, finds the `cw-*` element rendered, and closes it.
- **Deploy:** the CI artifacts, unsigned: the first build anyone can install.
- **Done when:**
  - [ ] The window opens titled "ChamTerm" on Windows and macOS, from the CI installer and disk image.
  - [ ] The `cw-*` element renders and is themed in light and dark.
  - [ ] The size Chameleon adds to the interface bundle is recorded, as a baseline for step 1.4.
  - [ ] `docs/dev/building.md` is rewritten for the product.

### Step 1.2 — Shells and terminals

- **Build:** `src/shell/`: the shell profiles each platform offers (requirements 3.2), each found where it is
  installed and never on an inherited PATH, since a launcher's PATH can hide PowerShell 7 and Windows PowerShell 5.1
  loses typed `€`; the default shell; and a terminal session through node-pty: start in a directory, write, read
  output as bytes, resize, report the exit, end the process tree.
- **Test:** unit tests with a fake file system for profile discovery on each platform, including a Microsoft Store
  PowerShell 7 (an app execution alias, which `existsSync` reports as missing). Integration tests on Windows and
  macOS: `echo` returns its output, the working directory is the one asked for, a resize reaches the program, the
  exit is reported, ending a session leaves no process behind, and `héllo €` typed ten times comes back intact.
- **Deploy:** none; no window uses it yet.
- **Done when:**
  - [ ] The tests pass on Windows and macOS in CI, each seen to fail with its behavior broken.
  - [ ] On Mark's machine, the default shell is PowerShell 7 from the Microsoft Store.

### Step 1.3 — One terminal in the window

- **Build:** the spike's terminal, moved into the layers: xterm.js with WebGL, falling back to the DOM renderer
  when WebGL fails or its context is lost; the `fit` addon resizing the session; output batched from the session
  to the page; input in order; ChamTerm's 16 colors for light and dark, each at least 4.5:1; links open in the
  default browser on Ctrl+click (Cmd+click on macOS) and the page can never leave ChamTerm. The window closes when
  its shell exits.
- **Test:**
  - Unit tests for the batching (order kept, bytes split inside a character or an escape sequence kept intact) and
    for the renderer fallback.
  - The checks in a real window, from the spike: the prompt, `héllo €` ten times, a resize, a pipeline, WebGL in
    use, the scroll benchmark, and the exit.
  - The manual checks in `docs/dev/manual-checks.md`, steps 1.3 and 1.4, on Windows and macOS.
- **Deploy:** the CI artifacts.
- **Done when:**
  - [ ] The checks in a real window pass on Windows and macOS in CI.
  - [ ] The manual checks pass on Windows (Mark) and macOS (Simon).
  - [ ] `docs/dev/manual-checks.md` runs against the product, not the spikes.

### Step 1.4 — Measurements and their limits

- **Build:** one measuring script for Windows and macOS, grown from `spikes/measure-mac.ts`: the download and
  installed sizes; the time from launch to the window painted and to the first prompt; the scroll frame rate; the
  memory of one idle instance, of one with ten terminals, and of five instances; and, on a Mac laptop, the energy
  used by an idle instance and by one scrolling, from `powermetrics`.
- **Test:** the script runs in CI on both platforms, where its figures are only a check that it works; the figures
  that count come from Mark's Windows machine and Simon's Mac.
- **Deploy:** none.
- **Done when:**
  - [ ] The figures are recorded here for Windows and macOS.
  - [ ] Mark and Simon agree the limits, and they are written here: memory per instance, energy at idle, launch time
    (the requirements ask for 300 ms) and frame rate (60 fps or the display's rate). Going over one reopens
    ADR 0001 (Simon).

### Step 1.5 — `chamterm [path]` and a desktop launch

- **Build:** the command line (requirements 3.1, 3.8): `chamterm [path]` starts in `path`, no path acts exactly as
  `chamterm .`, and `chamterm --forget-layout [path]` is parsed (it acts in step 1.13). A missing or unreadable
  path is an error on stderr, a non-zero exit, and no window. A launch from the Start menu, Dock or Finder, where
  no shell chose the directory, opens a directory picker; cancelling it opens no window. A `chamterm` command on
  PATH: the executable on Windows, a small shell script into the app bundle on macOS.
- **Test:** unit tests for parsing: none, `.`, relative, absolute, `~`, spaces, a missing path, a file, the forget
  flag. A check in a real window that `chamterm` and `chamterm .` open the same directory.
- **Done when:**
  - [ ] Both launch forms open the same directory on Windows and macOS.
  - [ ] A desktop launch shows the picker; a shell launch never does.

### Step 1.6 — One instance per launch directory

- **Build:** every instance is its own process, with its own Electron data folder named from its directory, so
  instances share no Chromium state. An instance claims its directory, resolved first (links, junctions, mapped
  drives, and letter case on Windows and macOS), with a lock file and a local socket (a named pipe on Windows),
  both named from a hash of it. A second launch in that directory asks the owner to come to the front and exits; a
  lock whose socket does not answer was left by a crash and is taken over. Every window shares the app ID
  `tech.materia.chamterm`.
- **Test:** integration tests: two directories give two processes; killing one leaves the other's terminals
  running; a second launch in a directory focuses its instance and starts none; ten launches at the same moment
  end with one instance; after a kill, a launch opens a new instance; two spellings of one directory are one.
- **Done when:**
  - [ ] Each instance is a separate process on Windows and macOS, and killing one, or its page's renderer process,
    leaves the others running.
  - [ ] Windows' taskbar shows each instance as its own entry with "Combine taskbar buttons: Never" and in Start11,
    and groups them under Windows' default.

### Step 1.7 — Tab groups in tabbed mode

- **Build:** the model of groups and terminals (requirements 3.3), kept in `src/ui/` and independent of the page's
  elements: a new instance starts with one group of one terminal; groups have names, colors from a fixed palette
  readable in light and dark, and numbers 1 to n. The tab bar from Chameleon components shows tabbed groups, a tab
  per terminal, with the group's color in a line above its run of tabs. New, close and select keys from requirements
  3.7. A new terminal starts in the working directory of the terminal it was opened from (read from the shell's
OSC 7 report where it sends one, else from its process), or the launch directory. The window title is the active
tab's label. Every key ChamTerm does not bind reaches the program.
- **Test:** unit tests for the model: open, close, select, close the active terminal, the last terminal of a group,
  the last group; default names and the next unused color. A check in a real window for the keys, and that
  `Ctrl+T` and `Ctrl+W` reach the shell on Windows.
- **Done when:**
  - [ ] Every terminal is in exactly one group, and the instance closes with its last terminal.
  - [ ] No shell is left running after an instance closes, on Windows and macOS.

### Step 1.8 — The nav bar, the side pane and the group control

- **Build:** the primary nav bar with its groups and options icons, on the left or dragged to the right edge; the
  side pane beside it on the terminals' side, closed by default, its open state remembered (requirements 3.4). The
  group control lists every group and terminal with its repository and branch or directory, edits names and colors,
  creates and closes groups (with a confirmation when a program other than the shell is running), and moves a
  terminal to another group by dragging, without restarting its shell (3.5). Repository and branch come from reading
  `.git`, with no `git` executable needed. The keys for groups and splits are proposed here, and Mark settles them (Mark).
- **Test:** unit tests for moving terminals and for repository identity (a plain directory, a repository, a linked
  worktree, a detached HEAD, a subdirectory). A check in a real window that a moved terminal keeps its shell.
- **Done when:**
  - [ ] The group control reaches every terminal in tabbed and tiled groups.
  - [ ] Mark has settled the group and split keys.

### Step 1.9 — Tiled mode

- **Build:** a group in tiled mode is one tab, named for the group, holding its terminals in splits: any terminal
  split right or down, again and again, each divider dragged to resize (requirements 3.6). A group switches between
  modes without restarting its terminals; back in tiled mode it starts from a default arrangement. Keys to split and
  to move between a group's terminals.
- **Test:** unit tests for the split tree: split, close a pane, resize, switch modes and back. A check in a real
  window that a resized split resizes its terminals' sessions.
- **Done when:**
  - [ ] Tabbed and tiled groups sit side by side in the tab bar, and switching keeps every shell.

### Step 1.10 — Copy, paste, the right-click menu, and images for Claude Code

- **Build:** paste with `Ctrl+V` (`Cmd+V`), as one bracketed paste; copy with `Ctrl+C` (`Cmd+C`) while text is
  selected. The right-click menu: Copy, Paste, Select All, Split Right, Split Down, Move to Group, Close Terminal
  (requirements 3.2, 6.8). With an image and no text on the clipboard, `Ctrl+V` passes through to the program, so
  Claude Code reads the image from the clipboard itself; this is the approach to try first.
- **Test:** unit tests for the paste rule (text, an image, both, neither). A check in a real window for bracketed
  paste. A manual check that Claude Code receives a pasted screenshot on Windows and macOS.
- **Done when:**
  - [ ] An image pastes into Claude Code on Windows and macOS.

### Step 1.11 — Activity, completion and notifications

- **Build:** a tab that is not selected shows output arriving and a finish: the shell exiting, a BEL, an OSC 9 or
  OSC 777 notification (Claude Code sends these), or an OSC 133 "command finished" mark. A tiled group's tab shows it
  for any terminal inside. Optionally, a desktop notification when the window is not focused and the command ran
  longer than a set time; clicking it shows the terminal. A terminal that is not visible still takes in output at
  full speed.
- **Test:** unit tests feed byte streams with each signal, split at every position across two reads. A check in a
  real window that a hidden terminal's output is not throttled.
- **Done when:**
  - [ ] A Claude Code session in a background tab shows its finish when Claude stops for input.
  - [ ] A notification appears on Windows and macOS, and none while the window is focused.

### Step 1.12 — Options and the config file

- **Build:** the Options pane (requirements 3.8, 6.6): the default shell, font family and size, theme and colors,
  the group palette, group numbers in the group control and on the tabs, the keys, and a link that opens
  `config.toml` in the platform config directory. Choosing a shell for a new terminal (6.5). A missing file means
  the defaults; an invalid one shows the error and falls back to the defaults.
- **Test:** unit tests for the defaults, every key, unknown keys, invalid values, and each platform's path,
  including `$XDG_CONFIG_HOME`.
- **Done when:**
  - [ ] `docs/dev/configuration.md` documents every key.
  - [ ] A change in Options reaches every open instance's next terminal.

### Step 1.13 — The layout comes back

- **Build:** an instance closed with terminals open saves its layout under its launch directory: groups, names,
  colors, numbers, modes, each tiled group's arrangement, each terminal's name, shell and working directory. The
  next instance there restores it with a new shell in each terminal. `--forget-layout` and Forget Saved Layout in
  Options clear it; a layout that cannot be read is set aside, and the instance opens with one group and says so.
- **Test:** unit tests for saving, restoring, a damaged file, a missing working directory, and forgetting.
- **Done when:**
  - [ ] A layout saved on Windows and on macOS comes back after a restart of the machine.

### Step 1.14 — Run as administrator on Windows

- **Build:** a launch whose elevation differs from the instance already in its directory asks whether to close
  that instance, naming the programs still running in it. No: the launch exits. Yes: the instance saves its layout
  and closes, and the launch opens with it. If the instance cannot be closed across the elevation boundary, the
  launch refuses to open elevated and says why (requirements 3.1).
- **Test:** unit tests for the decision; a manual check on Windows from an elevated and an ordinary shell.
- **Done when:**
  - [ ] Each of the three outcomes is seen on Windows.

### Step 1.15 — No network, except an opt-in update check

- **Build:** the session refuses every request that leaves the machine, the page has a content security policy that
  allows none, and Chromium's own network features are off (spell-check dictionary downloads among them). One module,
  `src/host/update-check.ts`, may reach the network: with `check_for_updates = true` (default `false`) it asks the
  GitHub Releases API for the latest version at most once a day and shows a notice. It never downloads anything.
- **Test:** lint fails if a network API is used anywhere but `update-check.ts`. Unit tests for the version
  comparison and the once-a-day rule. A manual check with a network monitor: no connection with the defaults; one
  request to `api.github.com` with the check on.
- **Done when:**
  - [ ] Zero Bloat (requirements, section 5) is checked on Windows and macOS.

### Step 1.16 — Linux packages, best effort

- **Build:** an AppImage and a `.deb`, the shells in `/etc/shells`, and a stable application ID so instances group.
- **Test:** the Linux CI job, running since step 0.1, packages them and runs every check; it still reports and does
  not block (Tier 2).
- **Done when:**
  - [ ] The measurements of step 1.4 are recorded for Linux.

### Step 1.17 — Release builds

- **Build:** a release workflow, started by Materia and no one else, builds the NSIS installer and the disk image
  (and step 1.16's Linux packages). Each puts `chamterm` on PATH.
- **Test:** install each on a clean machine, then run `chamterm .`, the checks in a real window and the manual
  checks, and the measurements against step 1.4's limits.
- **Deploy:** a GitHub Release, unsigned, published by Materia. `docs/dev/installing.md` explains getting past
  Windows SmartScreen and macOS Gatekeeper for an unsigned build. Signing, notarization and package managers come
  after the MVP.
- **Done when:**
  - [ ] Every MVP requirement in section 3 of the requirements is checked against the release build.

## Verification

The MVP is done when step 1.17's release build passes every **Done when** item above and stays within step 1.4's
limits, re-checked on that build rather than on a development build.

## After the release: the monthly security check

Once a month ChamTerm is checked for security updates (Mark): the Electron releases since the last ChamTerm
release (Chromium and Node fixes), and node-pty, xterm.js and Chameleon. When any carries a security fix, the update
goes through CI like any other change, and Materia starts a ChamTerm release with it; when none does, the check is
recorded and nothing ships. A scheduled workflow opens an issue on the first of each month, so the check cannot be
forgotten.

## Risks

- **Memory and energy:** every instance carries a whole Chromium, and the product invites several instances at
  once. Step 1.4 measures it and sets the limits that reopen ADR 0001.
- **Launch in 300 ms** is tight for Electron on Windows, whose window time the spikes did not measure there. Step
  1.4 measures it early enough to change course.
- **Chromium's security fixes are ChamTerm's to ship,** and the update check never downloads, so users can sit on
  an old Chromium. The monthly security check bounds how old: about a month, plus the time to release.
- **node-pty is a native addon,** rebuilt for each Electron version and platform; an Electron update can wait on it.
- **The shell a launcher hands over can be the wrong one:** both web-view spikes started Windows PowerShell 5.1,
  which loses typed `€`. Step 1.2 finds shells where they are installed and tests the Store's PowerShell 7.
- **Keybinding conflicts** between ChamTerm and the programs it runs, mostly `Ctrl` on Windows. Steps 1.7 and 1.8
  check that unbound keys reach the program.
- **Chameleon's bundle adds to launch time.** Step 1.1 records its size, and step 1.4 shows whether ChamTerm must load
  only the components it uses.
- **macOS runners have no real GPU,** so their frame rates prove nothing; frame rates count only from real machines.

## Change Log

| Date       | Version | Author | Change  |
| :--------- | :------ | :----- | :------ |
| 2026-12-28 | 1.19    | Mark Stega & Claude | **The toolchain comes from materia-baseline** (Mark), an exact copy that CI checks, so its drift risk is gone |
| 2026-12-27 | 1.18    | Mark Stega & Claude | **A monthly security check** (Mark): Electron and the other dependencies are checked each month, and Materia releases when one carries a security fix; a scheduled workflow opens the issue<br><br>**Linux in CI from step 0.1** (Mark), reporting but not blocking; step 1.16 adds only its packages<br><br>**The group and split keys are proposed in step 1.8** for Mark to settle (Mark). No open questions remain |
| 2026-12-26 | 1.17    | Mark Stega & Claude | **Rewritten for Electron** (Mark, after ADR 0001): the Tauri steps replaced by Phase 0 (one step) and Phase 1 (seventeen steps) from `spikes/electron-poc`; three layers kept apart by lint, and an early step that measures memory and energy and sets the limits that reopen the choice (Simon); CI on Windows and macOS, Linux best effort; three open questions |
| 2026-12-10 | 1.16    | Mark Stega & Claude | **The change log is grouped by day** (Mark): one row per day, its entries newest first |
| 2026-12-09 | 1.15    | Mark Stega & Claude | **The scroll benchmark writes its result on the screen**: Windows' pseudo-console drops the OSC answer it sent as input, found while trying ChamTerm on Electron (spikes/electron-poc). The window must be in front |
| 2026-11-29 | 1.14    | Mark Stega & Claude | **Step 1.4 built**: WebGL with the DOM renderer as the fallback, since xterm.js 6 has no canvas renderer; the scroll benchmark and its meter; frontend tests on Node's test runner. The frame rate waits to be measured<br><br>**Step 1.3's manual check passes on Windows** (Mark): readable colors in light and dark, and links that open in the browser only on Ctrl+click<br><br>**Links open in the browser on Ctrl+click** (Cmd+click on macOS), after a click on a link broke the terminal; the webview stays on ChamTerm's pages, and input survives Tauri's IPC fallback. vim and `btm` are not checked on Windows (Mark)<br><br>**Step 1.3's first manual check on Windows** (Mark) recorded; ChamTerm's own 16 colors for light and dark, at least 4.5:1, replace xterm.js's, which are made for a dark background |
| 2026-11-28 | 1.10    | Mark Stega & Claude | **The window closes when its last shell exits** (Mark); the open question is closed. `chamterm-pty` gains an exit watch, tested and seen to fail, and corrects portable-pty 0.9.0's Windows killer, which reports success as failure. A risk added: the resize test fails under heavy load<br><br>**Step 1.3 built**: xterm.js 6.0.0 bound to one PTY session, output as raw bytes on a channel, input in order; the bridge's four tests green on all three operating systems and each seen to fail. The manual check waits; an open question added: what the window does when the shell exits<br><br>**The Materia standard moved** (Mark): Rust `1.100.1`, Node `26.13.1`, pnpm `12.24.0`, from chameleon's new `toolchain.jsonc`, now copied to the repository root until the Chameleon environment serves it. The Rust risk on Tauri becomes a choice; a drift risk added<br><br>**Step 1.2 done**: `chamterm-pty` and six integration tests, green on all three operating systems and each seen to fail with its behavior broken. The tests answer the pseudo-console's cursor-position query, which GitHub's Windows Server runners send and Windows 11 does not; step 1.3's manual check notes it<br><br>**Step 1.1 checked on Windows** (Mark): the window, title, bundled font, theme and `cw-button` render from the CI installer; macOS and Linux wait for a machine<br><br>**Step 1.1 built**: the Tauri host and a Vite + TypeScript 7.0.2 frontend with Chameleon `27.0.0-preview.2`, its license grant, a theme that follows the OS, and bundled fonts. CI green on all three operating systems, with installers kept as artifacts; the bundle size recorded. The window and the themed `cw-button` wait for a manual check on each operating system<br><br>**Tauri 2.11** (crate 2.11.6, api 2.11.1, cli 2.11.5): Rust 1.88 allows no later crate, and 2.13.0, published that day, failed pnpm's minimum release age; a risk added<br><br>**Step 0.2 done**: the Cargo workspace, `chamterm-config`, and `ci.yml` (fmt, clippy, tests) green on Windows, macOS and Linux; a deliberately failing test turned all three red, then was reverted<br><br>**The toolchain is the Materia standard** (Mark): Rust `1.88.0`, Node `24.14.1`, pnpm `12.15.0`, chameleon's pins, until [the Chameleon environment](../plans/chameleon-environment.md) makes one standard for every Materia repository<br><br>**Step 0.1 built**: `.gitattributes` (LF), `.editorconfig`, `.gitignore`, Rust `1.100.1` and Node `26.13.1` pinned, the MIT `LICENSE`, `CONTRIBUTING.md`, `CODEOWNERS` naming `MateriaAdmins`, ADR 0001, and the `docs/` folders. The CRLF check passes, and was seen to fail on the commit before. The `main` ruleset (Mark) requires a code owner's approval, with bypass for pull requests only; its check waits for the first pull request |
| 2026-11-27 | 1.3     | Mark Stega & Claude | **Taskbar entries follow the user's taskbar** (Mark): one app ID for every process, as VS Code does, so each window is its own entry in Start11 or with "Combine taskbar buttons: Never", and grouped under Windows' default; checked in step 1.7<br><br>**MIT license** (Mark), in step 0.1<br><br>**Contributors need their own Chameleon license; Materia approves every pull request and makes every release** (Mark): `CONTRIBUTING.md`, `CODEOWNERS` and a required approval on `main` in step 0.1; only Materia starts the release workflow in step 1.14<br><br>**`chameleon-components-web` from npm**, the latest public release, `27.0.0-preview.2` today (Mark)<br><br>**One process per window** (Mark), so a crash takes down one window, not every session: step 1.7 rewritten around a lock and a local socket per root, with crash-isolation tests and a WebView2 user data folder per process; a memory risk added<br><br>**GitHub Releases, unsigned** (Mark), in step 1.14; signing and other channels after the MVP<br><br>**An opt-in update check** (Mark), off by default, in step 1.13<br><br>**A new open question**: whether each window gets its own taskbar button on Windows<br><br>**Chameleon `cw-*` components for the UI** (Mark): installed and themed in step 1.1, the tab bar in step 1.8; a new open question about the release and registry; a startup risk<br><br>**A desktop launch opens a directory picker** (Mark), in step 1.5<br><br>**A second launch focuses the directory's window** (Mark), and `--new-window` opens another, in step 1.7<br><br>**Tab keys on Windows and Linux are `Ctrl+Shift`/`Alt`** (Mark), in step 1.8<br><br>**Created**: Phase 0 (two steps) and Phase 1 (fourteen steps) to the MVP, the rules for every step, the toolchain, verification and risks; five open questions |
