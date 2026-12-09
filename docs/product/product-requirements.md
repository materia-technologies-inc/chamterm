---
kind: requirements
scope: product
status: draft
confidence: medium
version: '1.6'
created: 2026-11-27
updated: 2026-12-09
last-reviewed: 2026-12-09
owners:
  - Mark Stega
open-questions:
  - "Words: Mark's notes call a shell inside a tab group a 'window'. This draft calls it a terminal, and the app's own OS window an instance window, so the two never share a name. Keep these words?"
  - "Is the display mode (tabbed or tiled) chosen per tab group, as this draft says, or once for the whole instance?"
  - "`chamterm <path>` starts a new instance, as this draft says. Should it instead be able to add a terminal to an instance that is already running?"
  - "Can a terminal be moved from one tab group to another, and can a tab group be moved to another instance?"
  - "Where does the group control sit: a left side panel (as the wireframes show), a right one, or a pop-over from the tab bar?"
  - "Does the layout of an instance (its groups, names, colors, splits and directories) come back after a restart? A restored terminal would start a new shell; its old programs cannot come back."
  - "What does the instance window's title show: the active tab group's name, the active terminal's repository and branch, or both?"
  - "Right-click: paste always, as Windows Terminal does, or copy when text is selected and paste otherwise, or a menu?"
  - "In tabbed mode, how are the tabs of different groups told apart besides color, so the bar still reads to a color-blind user (a group label at the start of each group's run of tabs)?"
blocked-on: null
related:
  - docs/product/build-test-deploy-plan.md
tags:
  - requirements
  - mvp
---

# ChamTerm Product Requirements

## 1. Overview & Vision

A fast, open-source (MIT), cross-platform terminal for running CLI-based AI agents such as Claude Code alongside
build and test sessions. Terminals are organized into named, colored **tab groups**, so the work for one task or one
Git worktree stays together and is easy to find, without the bloat, telemetry and account requirements of
commercial terminals.

This document says what ChamTerm does, not how it is built. The technology is chosen in the decision records in
`docs/adr/`.

## 2. Concepts

| Term | Meaning |
| :--- | :------ |
| **Instance** | One running copy of ChamTerm: its own process and its own window on the desktop (the **instance window**). Instances are independent of each other. |
| **Terminal** | One shell session: a program such as PowerShell or zsh, its working directory, and its screen. |
| **Tab group** | A named, colored set of one or more terminals. Every terminal belongs to exactly one tab group. |
| **Group control** | The part of the instance window that lists every tab group and every terminal in it. It can be hidden entirely. |
| **Tabbed mode** | A tab group shown as one tab per terminal; the selected terminal fills the client area. |
| **Tiled mode** | A tab group shown as a single tab, named for the group, with its terminals arranged inside it. |
| **Shell profile** | A shell ChamTerm can start, such as PowerShell, Command Prompt or Ubuntu on Windows, or zsh on macOS. |

## 3. Functional Requirements (Phase 1)

### 3.1 Instances

* **Independent Instances:** Each instance is its own process, so a crash in one never takes down another
  instance's terminals. Instances share nothing at run time but the config file.
* **Launch From a Shell:** `chamterm [path]` starts a new instance whose first tab group has one terminal, started
  in `path`. With no path, it starts in the working directory of the shell that launched it, exactly as
  `chamterm .` does.
* **Launch From the Desktop:** Started from the Start menu, Dock, Finder or a desktop launcher, where no shell chose
  the working directory, ChamTerm opens a directory picker; cancelling it opens no window.
* **Any Directory, Any Number of Times:** An instance is not tied to a directory or a Git worktree. Its terminals
  may work in any directories, and several instances may work in the same one.
* **The Instance Closes With Its Last Terminal:** When a terminal's shell exits, the terminal closes. When a tab
  group's last terminal closes, the group closes. When an instance's last group closes, the instance window closes
  and the instance ends.
* **Taskbar Entries Follow the User's Taskbar:** Every instance window shares one app ID, as VS Code's windows do.
  A taskbar that lists windows separately (Start11, or Windows with "Combine taskbar buttons: Never") shows each
  instance as its own entry; one that groups them shows a single ChamTerm entry. ChamTerm never forces either.
* **Window Title:** The instance window's title identifies its active work, so taskbar previews, the macOS Window
  and Dock menus, and Linux overviews tell instances apart: `<title> — ChamTerm` (what `<title>` holds is an open
  question). On Linux, instances share a stable application ID so they group correctly.

### 3.2 Terminals

* **Shells Native to the Platform:** The shells offered are the platform's own:
  * **Windows:** PowerShell (7 and later), Windows PowerShell, Command Prompt, and each installed WSL distribution,
    such as Ubuntu. Only those installed are offered.
  * **macOS:** the user's login shell (zsh by default), and the other shells listed in `/etc/shells`, such as bash
    and fish.
  * **Linux:** the user's login shell, and the other shells listed in `/etc/shells`.
* **A Default Shell:** One shell profile is the default, set in the config file; out of the box it is PowerShell 7
  where installed (else Windows PowerShell) on Windows, and the login shell on macOS and Linux. A new terminal
  starts the default unless the user picks another.
* **Working Directory:** A new terminal starts in the working directory of the terminal it was opened from, or the
  instance's launch directory if there is none.
* **Repository Identity:** Inside a Git repository, a terminal shows the repository and the branch or worktree it is
  in, on its tab and in the group control. Outside one, it shows its directory's name.
* **Standard Terminal Input:** Keys go straight to the program, with no separate multiline input box, so
  interactive programs such as Claude Code, vim and htop work as they do in any terminal. ChamTerm keeps only the
  keys it binds (3.6); every other key belongs to the program.
* **Copy and Paste:** Text pastes with `Ctrl+V` (`Cmd+V` on macOS) and with a right-click; a selection copies with
  `Ctrl+C` while text is selected (`Cmd+C` on macOS). Pasted text arrives as one paste, not as typed keys, for
  programs that ask for bracketed paste.
* **Pasting an Image:** With an image on the clipboard, `Ctrl+V` (`Cmd+V` on macOS) or a right-click in a terminal
  running Claude Code gives Claude Code the image, as Warp does today. Windows Terminal does not, and that is the
  one gap Mark found when he used it for this workflow.
* **Activity and Completion Alerts:**
  * A tab that is not selected shows when its terminal is producing output and when a command finishes; a
    tiled group's tab shows it for any terminal inside.
  * An optional desktop notification when a long-running command or a Claude prompt finishes while the instance
    window is not focused.

### 3.3 Tab Groups

* **Every Terminal Is in a Group:** A new instance starts with one group holding one terminal. A new terminal joins
  the active group unless the user creates a new group for it.
* **Name and Color:** Each group has a name and a color, both editable at any time. A new group gets a default
  name (from its first terminal's repository or directory) and the next unused color from a fixed palette of
  colors that are distinct from each other and readable in light and dark mode.
* **One or More Terminals:** A group holds any number of terminals. Closing a group closes its terminals, after a
  confirmation if any of them is running a program other than its shell.

### 3.4 The Group Control

* **Lists Everything:** The group control lists every tab group in the instance, with its name and color, and
  under each group every terminal in it, with its name and its repository and branch or directory.
* **Edits Groups:** From the control the user names and colors a group, creates and closes groups, and adds a
  terminal to a group.
* **Navigates:** Choosing a terminal in the control shows it: its tab in tabbed mode, its group's tab in tiled
  mode, with that terminal focused.
* **Can Be Hidden Entirely:** The control can be hidden completely, leaving only the tab bar and the terminals, and
  shown again with a key and from the menu. Whether it is shown is remembered.

### 3.5 Display Modes

* **Tabbed Mode:** Each terminal of the group has its own tab in the tab bar, labeled with the terminal's name and
  marked with the group's color. The selected terminal fills the whole client area. The tabs of one group sit
  together in the bar.
* **Tiled Mode:** The whole group has one tab, labeled with the group's name and marked with its color. Inside it,
  the group's terminals are arranged with full freedom: split any terminal horizontally or vertically, again and
  again, into rows and columns of any number, and resize any split by dragging its divider.
* **Switching:** A group switches between tabbed and tiled mode at any time without restarting its terminals; a
  tiled group remembers its arrangement.
* **Mixed Bar:** The tab bar can show tabbed groups (a tab per terminal) and tiled groups (a tab per group) side by
  side.

### 3.6 Keys

* **On macOS:** `Cmd+T` opens a terminal, `Cmd+W` closes one, `Cmd+1`–`9` selects a tab.
* **On Windows and Linux:** `Ctrl+Shift+T`, `Ctrl+Shift+W` and `Alt+1`–`9`, so `Ctrl+T` and `Ctrl+W` stay with the
  shell, as in Windows Terminal and GNOME Terminal. `Ctrl+V` pastes, as in Windows Terminal.
* **Groups and Splits:** keys to create a group, show or hide the group control, split the focused terminal, and
  move between the terminals of a tiled group; their bindings are settled in the plan.
* **Configurable:** every key ChamTerm binds can be changed or removed in the config file.

### 3.7 Configuration & CLI

* **CLI Entry Point:** `chamterm [path]` (3.1).
* **A Flat Config File:** `config.toml` in the platform config directory (`%APPDATA%\chamterm\` on Windows,
  `~/.config/chamterm/` on macOS and Linux, honoring `$XDG_CONFIG_HOME`) holds the default shell, the font
  family and size, the colors, the group palette and the keys.

## 4. Future Roadmap (Phase 2 & Beyond)

The layout leaves room for a collapsible sidebar and further kinds of content beside terminals:

* **Phase 2: File Browser.** A toggleable sidebar showing the directory tree of the active terminal's repository or
  directory, with Git status badges (modified, untracked).
* **Phase 3: Lightweight Editor.** Clicking a file opens it in a tab beside terminal tabs, with syntax highlighting,
  search and quick edits.
* **Phase 4: Markdown Preview.** A rendered preview of Markdown files, beside or instead of the source (useful for
  reviewing `CLAUDE.md`, `README.md` and AI-written plans).

## 5. Non-Functional Requirements

* **Performance:** An instance window appears within 300 ms of launch, and terminals scroll at 60 fps or better.
  A terminal that is not visible still takes in its program's output at full speed.
* **Zero Bloat:** No cloud sync, no login walls, no telemetry, and full offline use. The only network access is an
  opt-in update check, off by default, which asks GitHub Releases for the latest version and never downloads
  anything.
* **Distribution:** GitHub Releases, unsigned, to start. Signing, notarization and package managers come later.
* **Contribution:** ChamTerm is open source under MIT. A contributor needs their own Chameleon license to build it.
  Materia reviews and approves every pull request and makes every release.
* **Cross-Platform Parity:** The same features and keys on every platform (with `Cmd` on macOS where Windows and
  Linux use `Ctrl+Shift` or `Alt`), and native window decorations.
* **Platform Support Tiers:**
  * **Tier 1 (Windows, macOS):** Mandatory, fully supported and release-blocking; meets every performance target.
  * **Tier 2 (Linux):** Can wait. Best effort for the first release, and promoted to Tier 1 once it meets the
    performance targets.
* **Linux Considerations:** Both Wayland and X11 sessions work; packages are `.deb`, `.rpm` and AppImage. Flatpak is
  deferred, because its sandbox stands between ChamTerm and the user's shells.

## 6. Wireframes

The wireframes show what the requirements above describe: one instance window, with the group control on the left
(its place is an open question). `●` marks a group's color; the letter after it names the color here, since a
wireframe has none.

### 6.1 Tabbed Mode, Group Control Shown

Two groups. *API fix* (blue) is in tabbed mode: each of its terminals has a tab, and the selected one, `claude`,
fills the client area. *Docs* (green) is tabbed too.

```text
┌─ ChamTerm ─────────────────────────────────────────────────────────────────────────────────┐
│ ┌─ Groups ──────────────┐ ┌──────────────────────────────────────────────────────────────┐ │
│ │ ●B API fix         ⋯  │ │ ●B claude ✕ │ ●B build ✕ │ ●B tests ✕ ┃ ●G docs ✕ │ + ▾      │ │
│ │   ▸ claude            │ ├──────────────────────────────────────────────────────────────┤ │
│ │       api [fix-auth]  │ │                                                              │ │
│ │   ▸ build             │ │  ╭─ Claude Code ──────────────────────────────────────────╮  │ │
│ │       api [fix-auth]  │ │  │ > Fix the token refresh in auth/session.ts             │  │ │
│ │   ▸ tests             │ │  ╰────────────────────────────────────────────────────────╯  │ │
│ │       api [fix-auth]  │ │                                                              │ │
│ │                       │ │   The selected terminal fills the whole client area.         │ │
│ │ ●G Docs            ⋯  │ │                                                              │ │
│ │   ▸ docs              │ │                                                              │ │
│ │       site [main]     │ │                                                              │ │
│ │                       │ │                                                              │ │
│ │ + New group           │ │                                                              │ │
│ └───────────────────────┘ └──────────────────────────────────────────────────────────────┘ │
└────────────────────────────────────────────────────────────────────────────────────────────┘
```

* `▸` marks a terminal; the line under it is its repository and branch (`api [fix-auth]`) or its directory.
* `┃` separates the runs of tabs of different groups.
* `+ ▾` opens a terminal with the default shell, or picks another (6.5).
* `⋯` opens the group's menu (6.4).

### 6.2 Tiled Mode

The same instance with *API fix* switched to tiled mode: one tab, named for the group, with its three terminals
split into two columns, the right column split into two rows. *Docs* is still tabbed.

```text
┌─ ChamTerm ─────────────────────────────────────────────────────────────────────────────────┐
│ ┌─ Groups ──────────────┐ ┌──────────────────────────────────────────────────────────────┐ │
│ │ ●B API fix  ▦      ⋯  │ │ ●B API fix ▦ ✕ ┃ ●G docs ✕ │ + ▾                             │ │
│ │   ▸ claude            │ ├──────────────────────────────┬───────────────────────────────┤ │
│ │   ▸ build             │ │ claude                       │ build                         │ │
│ │   ▸ tests             │ │                              │ $ pnpm build                  │ │
│ │                       │ │ ╭─ Claude Code ───────────╮  │ ✓ built in 4.2s               │ │
│ │ ●G Docs            ⋯  │ │ │ >                       │  │                               │ │
│ │   ▸ docs              │ │ ╰─────────────────────────╯  ├───────────────────────────────┤ │
│ │                       │ │                              │ tests                         │ │
│ │                       │ │                              │ $ pnpm test --watch           │ │
│ │                       │ │                              │ ✓ 42 passed                   │ │
│ │ + New group           │ │                              │                               │ │
│ └───────────────────────┘ └──────────────────────────────┴───────────────────────────────┘ │
└────────────────────────────────────────────────────────────────────────────────────────────┘
```

* `▦` marks a tiled group, in the control and on its tab.
* Each tile has a title line with the terminal's name; the focused tile's is highlighted.
* Dragging a divider (`│` or `├──┤`) resizes the tiles on either side.

### 6.3 Group Control Hidden

The control hidden entirely: only the tab bar and the terminals remain.

```text
┌─ ChamTerm ─────────────────────────────────────────────────────────────────────────────────┐
│ ●B claude ✕ │ ●B build ✕ │ ●B tests ✕ ┃ ●G docs ✕ │ + ▾                                    │
├────────────────────────────────────────────────────────────────────────────────────────────┤
│                                                                                            │
│   The selected terminal fills the whole window.                                            │
│                                                                                            │
│                                                                                            │
└────────────────────────────────────────────────────────────────────────────────────────────┘
```

### 6.4 A Group's Menu

Opened with `⋯` on a group in the control.

```text
┌─ API fix ──────────────────────────┐
│ Name   [ API fix                 ] │
│ Color  ●B ●G ●O ●P ●R ●T ●Y ●N     │
│ ────────────────────────────────── │
│ ◉ Tabbed    ○ Tiled                │
│ ────────────────────────────────── │
│ New terminal in this group         │
│ Close group (3 terminals)          │
└────────────────────────────────────┘
```

### 6.5 Choosing a Shell

Opened with `▾` beside `+`. On Windows, showing the shells this machine has:

```text
┌──────────────────────────────────────┐
│ PowerShell                 (default) │
│ Windows PowerShell                   │
│ Command Prompt                       │
│ Ubuntu                               │
│ ──────────────────────────────────── │
│ ☐ In a new group                     │
└──────────────────────────────────────┘
```

On macOS the list is the login shell, `zsh` (default), then the other shells in `/etc/shells`.

## 7. Change Log

| Date       | Version | Author | Change  |
| :--------- | :------ | :----- | :------ |
| 2026-12-09 | 1.6     | Mark Stega & Claude | **No technologies in the requirements** (Mark): section 2's architecture and stack, and every named library, removed; the choice moves to `docs/adr/`<br><br>**Independent instances stay** (Mark); **an instance is no longer one directory or worktree** (Mark): `chamterm <path>` starts a new instance there, and a directory may have any number<br><br>**Tab groups** (Mark): named, colored sets of one or more terminals, with a **group control** that lists every group and terminal, names and colors groups, and can be hidden entirely<br><br>**Two display modes** (Mark): tabbed, a tab per terminal in the group's color; tiled, one tab per group with free splitting into rows and columns<br><br>**Shells native to each platform** (Mark): on Windows, PowerShell, Windows PowerShell, Command Prompt and installed WSL distributions such as Ubuntu<br><br>**Pasting an image into Claude Code** with `Ctrl+V` or a right-click (Mark), the one gap he found in Windows Terminal<br><br>**Windows and macOS are mandatory; Linux can wait** (Mark)<br><br>**Wireframes** added (section 6); nine open questions recorded |
| 2026-11-28 | 1.5     | Mark Stega & Claude | **A window closes when its last shell exits** (Mark) |
| 2026-11-27 | 1.4     | Mark Stega & Claude | **Taskbar entries follow the user's taskbar** (Mark): one shared app ID, as VS Code does, so each window is its own entry in Start11 or with "Combine taskbar buttons: Never", and the user can still group them |
| 2026-11-27 | 1.3     | Mark Stega & Claude | **MIT license** (Mark)<br><br>**One process per window** (Mark), each with its own taskbar entry, so a crash in one window leaves the others running<br><br>**An opt-in update check** (Mark), off by default, is the only network access<br><br>**Distribution is GitHub Releases, unsigned** (Mark), to start<br><br>**Contributors need their own Chameleon license; Materia gates pull requests and releases** (Mark) |
| 2026-11-27 | 1.2     | Mark Stega & Claude | **A desktop launch opens a directory picker** (Mark); a shell launch never does<br><br>**A directory has one window** (Mark): a second `chamterm <path>` focuses it; `--new-window` opens another<br><br>**Tab keys on Windows and Linux are `Ctrl+Shift+T`/`W` and `Alt+1–9`** (Mark), leaving `Ctrl+W` and `Ctrl+T` to the shell; macOS keeps `Cmd`<br><br>**The UI chrome uses Chameleon's `cw-*` web components** (Mark) |
| 2026-11-27 | 1.1     | Mark Stega & Claude | **`chamterm` with no path is `chamterm .`** (Mark): the directory picker is removed from 3.3, and 3.1 says the root is the launching shell's working directory<br><br>**Front matter and this change log** added; four open questions recorded: the root for a launch from the desktop, a second launch for a directory that already has a window, whether an update check is allowed, and `Ctrl` versus `Ctrl+Shift` for the tab keys on Windows and Linux<br><br>**Related:** the [build-test-deploy plan](build-test-deploy-plan.md) |
| 2026-11-27 | 1.0     | Mark Stega & Claude | **Created** from `chameleon-terminal.md` as `docs/product/product-requirements.md`<br><br>**The product is ChamTerm** (Mark): `chamterm` for the CLI, binary and config directory, replacing the `myterm` and `<AppName>` placeholders<br><br>**Linux added** (Mark) as a Tier 2 platform, built and tested in CI from day one; WebKitGTK's canvas fallback, Wayland and X11, and `.deb`/`.rpm`/AppImage packaging in 5<br><br>**The config file** lives in the platform config directory |
