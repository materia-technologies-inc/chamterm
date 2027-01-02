---
kind: plan
scope: cross-cutting
status: active
confidence: medium
version: '1.10'
created: 2026-12-28
updated: 2027-01-02
last-reviewed: 2026-12-28
owners:
  - Mark Stega
open-questions: []
blocked-on: null
related:
  - documentation/reference/product-requirements.md
  - documentation/reference/decisions/0001-use-electron.md
  - materia-baseline:README.md
tags:
  - plan
  - mvp
  - ci
---

# Build, test and deploy plan

**How ChamTerm gets from the Electron spike to the MVP in the [product requirements](../../reference/product-requirements.md)
(section 3), on Electron ([ADR 0001](../../reference/decisions/0001-use-electron.md)), in small steps.** Each step builds, is tested,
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
- [ ] The step's **Done when** items are checked here, each ending with the date it was checked, as in (2026-12-28)
  (Mark), and this plan's change log records it.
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
| UI components | `@materia-technologies-inc/chameleon-components-web` `27.0.0-preview.2`, the latest public release from npm, and `chameleon-grant`, which licenses the build | `package.json` |
| PTY | `node-pty` `1.2.0-beta.19`, to become `1.2.0` once released (Mark); `1.1.0` can crash when several terminals end at once | `package.json` |
| Unit tests | Bun's test runner (`bun test`) | `materia-baseline/toolchain.jsonc` |
| Terminal session tests | Node's test runner (Mark), since node-pty gives no output under Bun on macOS and Linux ([oven-sh/bun#25822](https://github.com/oven-sh/bun/issues/25822)) | `.node-version` |
| Lint | Oxlint `1.99.0`, the layer rules in `.oxlintrc.json` | `package.json` |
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
  - [x] CI is green on Windows and macOS. (2026-12-28)
  - [x] A deliberately failing test turns CI red, and is then removed. (2026-12-28)
  - [x] Each forbidden import fails the lint. (2026-12-28)

## Phase 1 — MVP

### Step 1.1 — An empty ChamTerm window

- **Build:** `src/host/` opens one window titled "ChamTerm", bundle identifier `tech.materia.chamterm`, with the
  preload bridge and the security settings from the spike (context isolation, no Node in the page, a sandboxed
  page). The page renders one `cw-*` element with a Chameleon theme that follows the OS's light or dark setting.
  CI builds with the Chameleon license token as a secret, and packages an NSIS installer and a disk image.
- **Test:** the check in a real window starts the packaged app, finds the `cw-*` element rendered, and closes it.
- **Deploy:** the CI artifacts, unsigned: the first build anyone can install.
- **Done when:**
  - [x] The window opens titled "ChamTerm" on Windows and macOS, from the CI installer and disk image. (2026-12-28)
  - [x] The `cw-*` element renders and is themed in light and dark. (2026-12-28)
  - [x] The size Chameleon adds to the interface bundle is recorded, as a baseline for step 1.4: 2.65 MB of
    JavaScript (665 kB gzipped) and 107 kB of CSS (9 kB), nearly all of it Chameleon, since importing the package
    registers every element. (2026-12-28)
  - [x] `documentation/runbook/building/building.md` is rewritten for the product. (2026-12-28)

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
  - [x] The tests pass on Windows and macOS in CI, each seen to fail with its behavior broken. (2026-12-28)
  - [x] On Mark's machine, the default shell is PowerShell 7 from the Microsoft Store. (2026-12-28)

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
  - The manual checks in `documentation/runbook/manual-checks/manual-checks.md`, steps 1.3 and 1.4, on Windows and macOS.
- **Deploy:** the CI artifacts.
- **Done when:**
  - [x] The checks in a real window pass on Windows and macOS in CI. (2026-12-28)
  - [ ] The manual checks pass on Windows (Mark) and macOS (Simon).
    - [x] Windows: Mark, with `pnpm start` at b51aa38; WebGL at 60.3 frames per second. (2026-12-29)
    - [ ] macOS: Simon. Deferred: step 1.4 starts before it (Mark, 2026-12-29).
  - [x] `documentation/runbook/manual-checks/manual-checks.md` runs against the product, not the spikes. (2026-12-28)

### Step 1.4 — Measurements and their limits

- **Build:** one measuring script for Windows and macOS, grown from `spikes/measure-mac.ts`: the download and
  installed sizes; the time from launch to the window painted and to the first prompt; the scroll frame rate; the
  memory of one idle instance, of one with ten terminals, and of five instances; and, on a Mac laptop, the energy
  used by an idle instance and by one scrolling, from `powermetrics`.
- **Test:** the script runs in CI on both platforms, where its figures are only a check that it works; the figures
  that count come from Mark's Windows machine and Simon's Mac.
- **Deploy:** none.
- **Figures,** from `tests/measure/measure.ts` on the packaged app; times are medians of five launches, with the range:

  | | Windows (Mark, 2026-12-29) | macOS (Simon) |
  | :--- | :--- | :--- |
  | Machine | Core Ultra 7 265, 63 GB, Windows build 26300 | |
  | Download / installed | 118 MB / 364 MB | |
  | Window open | 130 ms (118–165) | |
  | Window painted | 361 ms (322–501) | |
  | First prompt | 658 ms (642–779), PowerShell 7 from the Microsoft Store | |
  | Scrolling | 60.5 fps (60.2–60.5), WebGL | |
  | Memory, one idle instance | 199 MB | |
  | Memory, five idle instances | 1000 MB, 200 MB each | |
  | Memory, one instance with ten terminals | 580 MB, 42 MB for each terminal after the first | |
  | Power, idle / scrolling | not measured on Windows | |

  Memory is what only ChamTerm's processes use, as Task Manager and Activity Monitor count it, without the shells: 25 MB
  for each PowerShell. All ten terminals keep their WebGL renderer, so step 1.7 can only lower that figure. The app
  ran from the `C:` drive, where it is installed. The first launch of a new copy is slower: 2 to 10 s to its prompt.
- **Found:** Windows takes longer to start PowerShell from the Microsoft Store the first time a program does so, by the
  size of that program's file: up to 0.4 s for ChamTerm on `C:` (NTFS), which then remembers it, and 0.75 s in every new
  instance on Mark's `D:` (ReFS), which does not. It is not ChamTerm's to fix. Running the shells in a process of their
  own was tried: the prompt came 0.9 s later and an instance took 14 MB more, so it was dropped.
- **Limits** (Mark; Simon has yet to agree):
  - The window's frame is visible within 300 ms of launch, though still empty.
  - One idle instance uses at most 250 MB, and each further terminal 50 MB.
  - Text scrolls at 60 fps, or the display's rate.
  - Power at idle: set once Simon's Mac is measured.
- **Done when:**
  - [ ] The figures are recorded here for Windows and macOS.
    - [x] Windows. (2026-12-29)
    - [ ] macOS: Simon.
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
  - [x] Both launch forms open the same directory on Windows and macOS. (2026-12-29)
  - [x] A desktop launch shows the picker; a shell launch never does, but for `chamterm` on Windows with no path and all
    its output sent to `NUL`, which looks the same. (2026-12-29)

### Step 1.6 — One instance per launch directory

- **Build:** every instance is its own process, with its own Electron data folder named from its directory, so
  instances share no Chromium state. An instance claims its directory, resolved first (links, junctions, mapped
  drives, and letter case on Windows and macOS), with Electron's instance lock, which belongs to that data folder. A
  second launch in that directory asks the owner to come to the front and exits; the lock of an instance that
  crashed is free again. On macOS and Linux one launch at a time asks for it, since Chromium's lock alone let two of
  ten launches through. Every window shares the app ID `tech.materia.chamterm`.
- **Test:** integration tests: two directories give two processes; killing one leaves the other's terminals
  running; a second launch in a directory focuses its instance and starts none; ten launches at the same moment
  end with one instance; after a kill, a launch opens a new instance; two spellings of one directory are one.
- **Done when:**
  - [x] Each instance is a separate process on Windows and macOS, and killing one, or its page's renderer process,
    leaves the others running. (2026-12-29)
  - [x] Windows' taskbar shows each instance as its own entry with "Combine taskbar buttons: Never" and in Start11,
    and groups them under Windows' default. Checked in Start11, with never and always combine; not in Windows' own
    taskbar, which Mark does not use. (2026-12-29)

### Step 1.7 — Tab groups in tabbed mode

- **Build:** the model of groups and terminals (requirements 3.3), kept in `src/ui/` and independent of the page's
  elements: a new instance starts with one group of one terminal; groups have names, colors from a fixed palette
  readable in light and dark, and numbers 1 to n. The tab bar from Chameleon components shows tabbed groups, a tab
  per terminal, with the group's color in a line above its run of tabs. New, close and select keys from requirements
  3.7. A new terminal starts in the working directory of the terminal it was opened from (read from the shell's
  OSC 7 or OSC 9;9 report where it sends one, else from its process), or the launch directory. ChamTerm has PowerShell
  send that report, since Windows cannot say where a process is. The window title is the
  instance's directory (requirements 3.1). Every key ChamTerm does not bind reaches the program.
- **Test:** unit tests for the model: open, close, select, close the active terminal, the last terminal of a group,
  the last group; default names and the next unused color. A check in a real window for the keys, and that
  `Ctrl+T` and `Ctrl+W` reach the shell on Windows.
- **Done when:**
  - [x] Every terminal is in exactly one group, and the instance closes with its last terminal. (2026-12-29)
  - [x] No shell is left running after an instance closes, on Windows and macOS. (2026-12-29)

### Step 1.8 — The nav bar, the side pane and the group control

- **Build:** the primary nav bar with its groups and options icons, on the left or dragged to the right edge; the
  side pane beside it on the terminals' side, closed by default, its open state remembered (requirements 3.4). The
  group control lists every group and terminal with its repository and branch or directory, edits names and colors,
  creates and closes groups (with a confirmation when a program other than the shell is running), and moves a
  terminal to another group by dragging, without restarting its shell (3.5). Repository and branch come from reading
  `.git`, with no `git` executable needed. The keys for a new group and for the group
  control are those of requirements 3.7.
- **Test:** unit tests for moving terminals and for repository identity (a plain directory, a repository, a linked
  worktree, a detached HEAD, a subdirectory). A check in a real window that a moved terminal keeps its shell.
- **Done when:**
  - [x] The group control reaches every terminal in tabbed groups. (2026-12-29)
  - [x] Mark has settled the group and split keys. (2026-12-29)

### Step 1.9 — Tiled mode

- **Build:** a group in tiled mode is one tab, named for the group, holding its terminals in splits: any terminal
  split right or down, again and again, each divider dragged to resize (requirements 3.6). A group switches between
  modes without restarting its terminals; back in tiled mode it starts from a default arrangement. The keys to split and
  to move between a group's terminals are those of requirements 3.7.
- **Test:** unit tests for the split tree: split, close a pane, resize, switch modes and back. A check in a real
  window that a resized split resizes its terminals' sessions.
- **Done when:**
  - [x] Tabbed and tiled groups sit side by side in the tab bar, and switching keeps every shell. (2026-12-29)
  - [x] The group control reaches every terminal in tiled groups. (2026-12-29)

### Step 1.10 — Copy, paste, the right-click menu, and images for Claude Code

- **Build:** paste with `Ctrl+V` (`Cmd+V`), as one bracketed paste; copy with `Ctrl+C` (`Cmd+C`) while text is
  selected. The right-click menu: Copy, Paste, Select All, Split Right, Split Down, Move to Group, Close Terminal
  (requirements 3.2, 6.8). With an image and no text on the clipboard, `Ctrl+V`, `Cmd+V` on macOS and Paste in the
  right-click menu all send the program the key with which Claude Code reads the image from the clipboard itself:
  `Alt+V` (`ESC v`) on Windows and in WSL, else `Ctrl+V` (`0x16`), which are the defaults that its documentation gives.
- **Test:** unit tests for the paste rule (text, an image, both, neither). A check in a real window for bracketed
  paste. A manual check that Claude Code receives a screenshot pasted with the keys and with the menu, on Windows and
  macOS.
- **Done when:**
  - [ ] An image pastes into Claude Code on Windows and macOS, with the keys and with Paste in the right-click menu.
    Checked on Windows, by Mark (2026-12-29); macOS is open.

### Step 1.11 — Activity, completion and notifications

- **Build:** a tab that is not selected shows output arriving and a finish: the shell exiting, a BEL, an OSC 9 or
  OSC 777 notification, an OSC 133 "command finished" mark, or a report of the
  [Program Status Protocol](https://www.superlogical.com/rex/docs/build/program-status) (OSC 7501), which also says that
  a program works or waits for the user. Claude Code sends that one to a terminal that answers its question for it, and
  by default nothing else to a terminal it does not know. PowerShell, zsh and bash get the OSC 133
  marks with their prompt, in WSL too (Mark). A tiled
  group's tab shows it for any terminal inside. Optionally, a desktop notification when the window is not focused and the command ran
  longer than a set time, 10 seconds by default, or at once when a program waits for the user or sends a notification
  (Mark); clicking it shows the terminal. A terminal that is not visible still takes in output at
  full speed.
- **Test:** unit tests feed byte streams with each signal, split at every position across two reads. A check in a
  real window that a hidden terminal's output is not throttled.
- **Done when:**
  - [x] A Claude Code session in a background tab shows its finish when Claude stops for input. (2026-12-29)
  - [ ] A notification appears on Windows and macOS, and none while the window is focused.
    Checked on Windows, by CI on the installed app (2026-12-29); on macOS's runner the system refuses it.

### Step 1.12 — Options and the config file

- **Build:** the Options pane (requirements 3.8, 6.6): the default shell, font family and size, theme and colors,
  the group palette, group numbers in the group control and on the tabs, the keys, and a link that opens
  `config.toml` in the platform config directory. Choosing a shell for a new terminal (6.5). A missing file means
  the defaults; an invalid one shows the error and falls back to the defaults.
- **Test:** unit tests for the defaults, every key, unknown keys, invalid values, and each platform's path,
  including `$XDG_CONFIG_HOME`.
- **Done when:**
  - [x] `documentation/reference/configuration.md` documents every key. (2026-12-29)
  - [x] A change in Options reaches every open instance's next terminal. (2026-12-29)

### Step 1.13 — The layout comes back

- **Build:** an instance closed with terminals open saves its layout under its launch directory: groups, names,
  colors, numbers, modes, each tiled group's arrangement, each terminal's name, shell and working directory. The
  next instance there restores it with a new shell in each terminal. `--forget-layout` and Forget Saved Layout in
  Options clear it, and an instance open there then saves none; a layout that cannot be read is set aside, and the
  instance opens with one group and says so. The layout is saved at each change and not only at the end, since Windows
  ends ChamTerm without closing its window when the machine restarts. A terminal whose directory is gone starts in the
  launch directory.
- **Test:** unit tests for saving, restoring, a damaged file and forgetting. A check in a real window for all of these, a
  missing working directory, ChamTerm killed, and the message with which Windows says that it ends.
- **Done when:**
  - [ ] A layout saved on Windows and on macOS comes back after a restart of the machine.

### Step 1.14 — Run as administrator on Windows

- **Build:** a launch whose elevation differs from the instance already in its directory asks whether to close
  that instance, naming the programs still running in it. No: the launch exits. Yes: the instance saves its layout
  and closes, and the launch opens with it. If the instance cannot be closed across the elevation boundary, the
  launch refuses to open elevated and says why (requirements 3.1).
- **Test:** unit tests for the decision; a check in a real window, which needs administrator rights and which CI runs; a
  manual check on Windows from an elevated and an ordinary shell.
- **Done when:**
  - [x] Each of the three outcomes is seen on Windows: both answers by Mark and in CI, the refusal in CI. (2026-12-30)

### Step 1.15 — No network, except an opt-in update check

- **Build:** the session refuses every request that leaves the machine, the page has a content security policy that
  allows none, and Chromium's own network features are off (spell-check dictionary downloads among them). One module,
  `src/host/update-check.ts`, may reach the network: with `check-for-updates = true` (default `false`) it asks the
  GitHub Releases API for the latest version at most once a day and shows a notice. It never downloads anything.
- **Test:** lint fails if a network API is used anywhere but `update-check.ts`. Unit tests for the version
  comparison and the once-a-day rule. A check in a real window that no process of ChamTerm has a connection, and that
  a page which tries reaches nothing. A manual check with a network monitor: no connection with the defaults; one
  request to `api.github.com` with the check on.
- **Done when:**
  - [ ] Zero Bloat (requirements, section 5) is checked on Windows and macOS. Windows: checked by Mark. (2026-12-30)

### Step 1.16 — Linux packages, best effort

- **Build:** an AppImage and a `.deb`, the shells in `/etc/shells`, and a stable application ID so instances group.
- **Test:** the Linux CI job, running since step 0.1, packages them and runs every check; it still reports and does
  not block (Tier 2).
- **Figures,** from `tests/measure/measure.ts` on the installed `.deb`, on GitHub's `ubuntu-latest` runner (2026-12-30). A
  runner has no real GPU, so they show no more than that nothing is far off:

  | | Linux (runner) |
  | :--- | :--- |
  | Machine | AMD EPYC 9V74, 16 GB, Linux 7.0 |
  | Download / installed | 99 MB / 279 MB, the `.deb` |
  | Window open | 171 ms (155–195) |
  | Window painted | 494 ms (455–531) |
  | First prompt | 522 ms (479–560) |
  | Scrolling | 59.9 fps (59.6–60.0), without WebGL |
  | Memory, one idle instance | 117 MB |
  | Memory, five idle instances | 584 MB, 117 MB each |
  | Memory, one instance with ten terminals | 141 MB, 3 MB for each terminal after the first |

  Memory is what only ChamTerm's processes use and have written.
- **Done when:**
  - [x] The measurements of step 1.4 are recorded for Linux. (2026-12-30)

### Step 1.17 — Release builds

- **Build:** a release workflow, started by Materia and no one else, builds the NSIS installer and the disk image
  (and step 1.16's Linux packages). Each puts `chamterm` on PATH.
- **Test:** install each on a clean machine, then run `chamterm .`, the checks in a real window and the manual
  checks, and the measurements against step 1.4's limits.
- **Deploy:** a GitHub Release, unsigned, published by Materia. While ChamTerm is in preview nothing is published, and it is
  installed from a copy of the repository (Mark). `documentation/runbook/installing/installing.md` explains getting past
  Windows SmartScreen and macOS Gatekeeper for an unsigned build. Signing, notarization and package managers come
  after the MVP.
- **Done when:**
  - [ ] Every MVP requirement in section 3 of the requirements is checked against the release build.
    - [x] Windows: by the unit tests and CI's checks on the installed app, and by Mark, who installed `1.0.0-preview.1`,
      opened the config file from Options and found the icon clear. (2026-12-30)
    - [ ] macOS: the same checks pass in CI; what only a person can judge is with Simon, who builds from the branch and
      records his results and findings in a page of their own.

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
- **Launch in 300 ms** is met on Windows, at 130 ms to a visible frame (step 1.4). A Mac is still to be measured.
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
| 2027-01-02 | 1.10    | Mark Stega & Claude | **The header names materia-baseline's README in the shared form**, `repository:path`<br><br>**A program can put text on the clipboard** (Mark), with OSC 52, as Claude Code does over SSH; it cannot read it |
| 2026-12-31 | 1.9     | Mark Stega & Claude | **At the prompt, a drag selects text again** (Mark) after a program that ended without giving the mouse back<br><br>**Selected text can be seen in light** (found by Mark): it had no color of its own there<br><br>**Moved to `documentation/`** (Mark), the layout that the Materia repositories share, whose status for a frozen document is `active` |
| 2026-12-30 | 1.8     | Mark Stega & Claude | **Ctrl+Enter and Shift+Enter start a new line in Claude Code, and the name that a program gave a tab can be edited** (both found by Mark)<br><br>**The tab bar no longer cuts the first tab** (found by Mark): it scrolled with room for every tab. Nor does the menu with a name have a scroll bar<br><br>**Shells in the menu, in Options** (Mark): a checkbox for each<br><br>**The notification options say what they do** (Mark)<br><br>**Section 3 of the requirements checked against the installed app** on Windows, with new checks for the numbers in the group list, the colors in Options and a drive that stands for a directory. Simon has a page with an install guide, a tour of the features and the open macOS checks (Mark)<br><br>**Previews are not published** (Mark): they are installed from a copy of the repository, and CI no longer keeps the installers<br><br>**Step 1.17 built**: the release workflow, `chamterm` on PATH, `docs/dev/installing.md`, and the icon (Mark). The first version is `1.0.0-preview.1` (Mark). The check against the release build is left<br><br>**Step 1.16 done**: an AppImage and a `.deb`, which pass the checks on Linux, and the measurements there, from a runner<br><br>**The font in use shows in Options, and a list there marks what is chosen** (Mark): Chameleon's own mark needs an icon font<br><br>**Step 1.15 seen on Windows** (Mark): no network but the check for updates, whose option is `check-for-updates`, spelled as the others are; macOS (Simon) is left<br><br>**Step 1.14 done**: a launch as administrator asks to close the ordinary instance in its directory, and the other way around (Mark, and CI). It asks at a named pipe, since Windows blocks the message of Electron's instance lock to an administrator's instance. The window title says when an instance runs as administrator (Mark). An instance that has hung for 20 s is ended by Chromium without a question where the launch has the rights to<br><br>**Step 1.13 seen on Windows** (Mark): the layout came back after two restarts of the machine, one with ChamTerm open and one after closing it; macOS (Simon) is left<br><br>**Step 1.14 starts before the restart on macOS** (Mark)<br><br>**PowerShell on macOS and Linux reports its directory and finished commands** (Mark), as on Windows |
| 2026-12-29 | 1.7     | Mark Stega & Claude | **Step 1.13 built**: the layout comes back, also after ChamTerm was killed; the restart of a machine is to be seen on Windows and macOS<br><br>**Shells in WSL say when a command has finished too** (Mark). They and Command Prompt also report their directory, which Windows cannot look up and a saved layout needs<br><br>**Step 1.12 built**: the Options pane, `config.toml` and the menu of shells; a change reaches open terminals too<br><br>**Notifications are on by default, for what ran 10 seconds or more** (Mark), and at once for a program that waits for the user or sends one itself. If macOS refuses them because ChamTerm is unsigned, they wait there until it is signed (Mark)<br><br>**zsh and bash say when a command has finished** (Mark), as PowerShell does<br><br>**Claude Code reports its status with OSC 7501** (step 1.11): by its documentation it sends OSC 9 or 777 only to terminals it knows, and the Program Status Protocol to any terminal that supports it<br><br>**Step 1.10 built**: copy, paste, the right-click menu and images, green on Windows, macOS and Linux; Claude Code takes an image on Windows, and the same check on macOS is open<br><br>**Step 1.10: the key for an image is `Alt+V` on Windows**, as Claude Code's documentation says, and not `Ctrl+V`<br><br>**Step 1.9 done**: tiled groups, their splits, dividers and keys, green on Windows, macOS and Linux<br><br>**Step 1.8 done**: the nav bar, the side pane and the group control, green on Windows, macOS and Linux<br><br>**The keys for groups and splits are settled** (Mark), in requirements 3.7<br><br>**The window title is the instance's directory** (Mark), as in requirements 1.1<br><br>**Step 1.7 done**: the groups, their tabs and keys, green on Windows, macOS and Linux; Mark approved the look<br><br>**PowerShell reports its directory** (Claude): ChamTerm adds an invisible report to its prompt, and keeps the user's own prompt<br><br>**Step 1.6 done**: one instance for each directory, its checks green on Windows, macOS and Linux, and its taskbar buttons right in Start11 (Mark)<br><br>**Electron's instance lock instead of a lock file and socket of our own** (Claude): it survives crashes, and on Windows it hands over the right to come to the front<br><br>**Step 1.5 done**, before Simon's parts of steps 1.3 and 1.4 (Mark): the command line and the directory picker. On Windows, ChamTerm starts itself again apart from the shell's console, where Ctrl+C would have ended it<br><br>**Limits proposed to Simon** (Mark): a visible frame within 300 ms, 250 MB for an idle instance, 50 MB for each further terminal, and 60 fps<br><br>**Step 1.4 measured on Windows**: the script, its figures on a quiet machine, and why the first prompt can be late; macOS is left<br><br>**Step 1.4 starts before Simon's checks of step 1.3** (Mark)<br><br>**Step 1.3's manual checks pass on Windows** (Mark): macOS (Simon) is left |
| 2026-12-28 | 1.6     | Mark Stega & Claude | **Step 1.3 built**: one terminal in the window, its checks green on Windows and macOS; the manual checks remain. The output has flow control, which the spike lacked: xterm.js throws output away once 50 MB are waiting<br><br>**Step 1.2 done**: the installed shells, and terminal sessions through node-pty, tested on Windows, macOS and Linux<br><br>**node-pty 1.2.0-beta.19 instead of 1.1.0** (Mark): 1.1.0 can crash when several terminals end at once<br><br>**The terminal session tests run on Node** (Mark): node-pty gives no output under Bun on macOS and Linux<br><br>**Step 1.1 done**: CI installs ChamTerm from its own installer and disk image, and the installed app passes the checks in a real window on Windows and macOS; a wrong window title turned both red, then was removed<br><br>**Step 1.1 built**: the window, the preload bridge, a themed `cw-button`, and an installer and a disk image from CI. Chameleon needs `blob:` and WebAssembly in the content security policy, and its grant comes from the Rollup plugin, since the policy blocks the Vite plugin's inline script<br><br>**Step 0.1 done**, and Phase 0 with it: CI green on Windows, macOS and Linux; a deliberately failing test turned all three red, then was removed<br><br>**Step 0.1 built**: `package.json`, the three layers with one module and one unit test each, and `ci.yml`. The lint is Oxlint, with one fixture per forbidden import, each seen to pass with its rule off<br><br>**Frozen** (Mark): the plan as drafted and decided through 2026-12-28, with no open questions. Earlier drafts are in Git history |
