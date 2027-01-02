---
kind: reference
scope: cross-cutting
status: active
confidence: high
version: '1.4'
created: 2026-12-09
updated: 2027-01-02
last-reviewed: 2026-12-09
owners:
  - Mark Stega
open-questions: []
blocked-on: null
related:
  - documentation/planning/build-test-deploy-plan/build-test-deploy-plan.md
tags:
  - requirements
  - mvp
---

# ChamTerm Product Requirements

## Table of Contents

- [1. Overview & Vision](#1-overview--vision)
- [2. Concepts](#2-concepts)
- [3. Functional Requirements (Phase 1)](#3-functional-requirements-phase-1)
  - [3.1 Instances](#31-instances)
  - [3.2 Terminals](#32-terminals)
  - [3.3 Tab Groups](#33-tab-groups)
  - [3.4 The Primary Nav Bar and Side Pane](#34-the-primary-nav-bar-and-side-pane)
  - [3.5 The Group Control](#35-the-group-control)
  - [3.6 Display Modes](#36-display-modes)
  - [3.7 Keys](#37-keys)
  - [3.8 Options & CLI](#38-options--cli)
- [4. Future Roadmap](#4-future-roadmap)
- [5. Non-Functional Requirements](#5-non-functional-requirements)
- [6. Wireframes](#6-wireframes)
  - [6.1 Tabbed Mode, Group Control Open, Numbers Shown](#61-tabbed-mode-group-control-open-numbers-shown)
  - [6.2 Tiled Mode](#62-tiled-mode)
  - [6.3 Side Pane Closed (the Default)](#63-side-pane-closed-the-default)
  - [6.4 A Group's Menu](#64-a-groups-menu)
  - [6.5 Choosing a Shell](#65-choosing-a-shell)
  - [6.6 Options](#66-options)
  - [6.7 Nav Bar on the Right Edge](#67-nav-bar-on-the-right-edge)
  - [6.8 The Right-Click Menu](#68-the-right-click-menu)

---

## 1. Overview & Vision

A fast, open-source (MIT), cross-platform terminal for running CLI-based AI agents such as Claude Code alongside
build and test sessions. Terminals are organized into named, colored, numbered **tab groups**, so the work for one
task or one Git worktree stays together and is easy to find, without the bloat, telemetry and account requirements
of commercial terminals.

This document says what ChamTerm does, not how it is built. The technology is chosen in the decision records in
`documentation/reference/decisions/`.

## 2. Concepts

| Term | Meaning |
| :--- | :------ |
| **Instance** | One running copy of ChamTerm: its own process and its own window on the desktop (the **instance window**). Instances are independent of each other. |
| **Terminal** | One shell session: a program such as PowerShell or zsh, its working directory, and its screen. |
| **Tab group** | A named, colored, numbered set of one or more terminals. Every terminal belongs to exactly one tab group. |
| **Primary nav bar** | A narrow strip of icons along the side of the instance window, modeled on VS Code's activity bar. Each icon opens a pane in the side pane. |
| **Side pane** | The pane that opens beside the primary nav bar when one of its icons is selected, as VS Code's Explorer and Search open. It has a close button. |
| **Group control** | The side pane opened by the nav bar's groups icon: it lists every tab group and every terminal in it. |
| **Options** | The side pane opened by the nav bar's options icon. |
| **Tabbed mode** | A tab group shown as one tab per terminal; the selected terminal fills the client area. |
| **Tiled mode** | A tab group shown as a single tab, named for the group, with its terminals arranged inside it. |
| **Shell profile** | A shell ChamTerm can start, such as PowerShell, Command Prompt or Ubuntu on Windows, or zsh on macOS. |

## 3. Functional Requirements (Phase 1)

### 3.1 Instances

* **Independent Instances:** Each instance is its own process, so a crash in one never takes down another
  instance's terminals. Instances share nothing at run time but the config file and the saved layouts.
* **Launch From a Shell:** `chamterm [path]` always starts a new instance, in `path`. `chamterm` with no path acts
  exactly as `chamterm .` does: the instance starts in the working directory of the shell that launched it (Mark).
* **Launch From the Desktop:** Started from the Start menu, Dock, Finder or a desktop launcher, where no shell chose
  the working directory, ChamTerm opens a directory picker; cancelling it opens no window.
* **One Instance per Launch Directory** (Mark): starting ChamTerm, from a shell or the directory picker, in a
  directory that already has an instance brings that instance's window to the front, and the new launch exits
  without opening a window. Two paths name the same directory when they resolve to it: links, junctions, mapped
  drives and, on Windows and macOS, letter case are resolved first. Two launches at the same moment still end with
  one instance. There is no way to force a second instance in a directory that has one (Mark).
* **Run as Administrator (Windows)** (Mark): Windows does not let an ordinary process and an elevated one simply
  hand over to each other. When a launch's elevation differs from that of the instance already in its directory,
  ChamTerm asks whether to close the existing instance, naming any programs still running in it:
  * **No:** the new launch exits, and the existing instance carries on.
  * **Yes:** the existing instance saves its layout and closes, and the new launch opens with that layout.
  * If ChamTerm cannot close the existing instance across the elevation boundary, it refuses to open elevated
    instead, and says why.
* **Terminals Go Anywhere:** An instance's launch directory only names it and keys its layout. Its terminals may
  work in any directories, including directories that other instances were launched in.
* **The Layout Comes Back:** When an instance window is closed with terminals still open, ChamTerm saves its
  layout under the directory it was started in: its groups, their names, colors, numbers and modes, each tiled
  group's arrangement, and each terminal's name, shell and working directory. The next instance started in that
  directory restores the layout, with a new shell in each terminal; the programs that were running cannot come
  back (Mark).
* **Forgetting a Saved Layout** (Mark): a saved layout can be cleared, so a damaged one never stops a directory from
  opening: with `chamterm --forget-layout [path]`, and with Forget Saved Layout in Options for the active instance's
  directory (6.6). A layout ChamTerm cannot read is set aside, and the instance opens with one group and one terminal
  and says so (Mark).
* **The Instance Closes With Its Last Terminal:** When a terminal's shell exits, the terminal closes. When a tab
  group's last terminal closes, the group closes. When an instance's last group closes, the instance window closes
  and the instance ends, with no layout to restore.
* **Taskbar Entries Follow the User's Taskbar:** Every instance window shares one app ID, as VS Code's windows do.
  A taskbar that lists windows separately (Start11, or Windows with "Combine taskbar buttons: Never") shows each
  instance as its own entry; one that groups them shows a single ChamTerm entry. ChamTerm never forces either.
* **Window Title:** The instance window's title is `ChamTerm - <directory>` (Mark), with the full path of the directory
  the instance was started in, and the number of the selected group behind it when that is not the first, as in
  `ChamTerm - D:\code\api (2)`. An instance that runs as administrator on Windows says so first, as in
  `Administrator: ChamTerm - D:\code\api` (Mark). Taskbar previews, the macOS Window and Dock menus, and Linux overviews tell instances
  apart by it. The title bar is the platform's own, so it carries the title only; the group's color shows in the line
  above the group's tabs (3.6). On Linux, instances share a stable application ID so they group correctly.

### 3.2 Terminals

* **Shells Native to the Platform:** The shells offered are the platform's own:
  * **Windows:** PowerShell (7 and later), Windows PowerShell, Command Prompt, and each installed WSL distribution,
    such as Ubuntu. Only those installed are offered.
  * **macOS:** the user's login shell (zsh by default), and the other shells listed in `/etc/shells`, such as bash
    and fish.
  * **Linux:** the user's login shell, and the other shells listed in `/etc/shells`.
* **A Default Shell:** One shell profile is the default, set in Options; out of the box it is PowerShell 7 where
  installed (else Windows PowerShell) on Windows, and the login shell on macOS and Linux. A new terminal starts the
  default unless the user picks another.
* **Shells in the Menu** (Mark): Options lists the shells found, each with a checkbox that takes it out of the menu
  beside `+`; all are in it at first. The default shell always is.
* **Name:** A terminal has the name that the user gives it in its menu, else the title that its program sets, as Claude
  Code does with `/rename`, else the name of its shell (Mark).
* **Working Directory:** A new terminal starts in the working directory of the terminal it was opened from, or the
  instance's launch directory if there is none.
* **Repository Identity:** Inside a Git repository, a terminal shows the repository and the branch or worktree it is
  in, in the group control. Outside one, it shows its directory's name.
* **Standard Terminal Input:** Keys go straight to the program, with no separate multiline input box, so
  interactive programs such as Claude Code, vim and htop work as they do in any terminal. ChamTerm keeps only the
  keys it binds (3.7); every other key belongs to the program.
* **A New Line in a Prompt** (Mark): `Ctrl+Enter` and `Shift+Enter` start a new line in Claude Code, and do not send
  the prompt.
* **Copy and Paste:** Text pastes with `Ctrl+V` (`Cmd+V` on macOS); a selection copies with `Ctrl+C` while text is
  selected (`Cmd+C` on macOS). Pasted text arrives as one paste, not as typed keys, for programs that ask for
  bracketed paste.
* **Copying by a Program** (Mark): a program can put text on the clipboard with OSC 52, as Claude Code does over SSH. It
  cannot read the clipboard.
* **Right-Click Menu** (Mark): a right-click in a terminal opens a menu: Copy (when text is selected), Paste,
  Select All, Split Right and Split Down, Move to Group, and Close Terminal (6.8).
* **Pasting an Image:** With an image on the clipboard, `Ctrl+V` (`Cmd+V` on macOS) in a terminal running Claude
  Code gives Claude Code the image, as Warp does today, and so does Paste in the right-click menu. Windows
  Terminal does not, and that is the one gap Mark found when he used it for this workflow.
* **Activity and Completion Alerts:**
  * A tab that is not selected shows when its terminal is producing output and when a command finishes; a
    tiled group's tab shows it for any terminal inside.
  * An optional desktop notification when a long-running command or a Claude prompt finishes while the instance
    window is not focused.

### 3.3 Tab Groups

* **Every Terminal Is in a Group:** A new instance starts with one group holding one terminal. A new terminal joins
  the active group unless the user creates a new group for it.
* **Name and Color:** Each group has a name and a color, both editable at any time. A new group gets a default
  name (from its first terminal's repository or directory, with ` (2)` and so on behind it when another group has that name
  (Mark)) and the next unused color from a fixed palette of
  colors that are distinct from each other and readable in light and dark mode.
* **Numbers:** The groups of an instance are numbered 1 to n, in their order (Mark). An option shows the numbers in
  the group control, and another on the tabs, so groups can be told apart without their colors. Both are off by
  default (Mark).
* **Moving Terminals:** A terminal can be moved from one group to another in the same instance, without restarting
  its shell (Mark). Groups and terminals never move to another instance.
* **One or More Terminals:** A group holds any number of terminals. Closing a group closes its terminals, after a
  confirmation if any of them is running a program other than its shell.

### 3.4 The Primary Nav Bar and Side Pane

* **Modeled on VS Code** (Mark): the primary nav bar is a narrow strip of icons along one edge of the instance
  window. It is always shown. With its side pane closed, which is the default, the terminals take the rest of the
  window.
* **Either Edge** (Mark): the nav bar is dragged to the left or the right edge of the window; it starts on the left.
* **Two Icons in Phase 1:** a **groups** icon, which opens the group control, and an **options** icon, which opens
  Options (Mark).
* **The Side Pane:** Selecting an icon expands the side pane beside the nav bar, always on the side toward the
  terminals (Mark): to the right of a nav bar on the left edge, to the left of one on the right (6.7). The tabs and
  terminals shrink to make room; nothing is covered. Selecting the same icon again, or the pane's close button, collapses it. One pane shows
  at a time. Whether the pane is open is remembered.

### 3.5 The Group Control

* **Lists Everything:** The group control lists every tab group in the instance, with its name, color and (when the
  option is on) number, and under each group every terminal in it, with its name and its repository and branch or
  directory.
* **Edits Groups:** From the control the user names and colors a group, switches its mode, creates and closes
  groups, adds a terminal to a group, and moves a terminal to another group by dragging it there.
* **Navigates:** Choosing a terminal in the control shows it: its tab in tabbed mode, its group's tab in tiled
  mode, with that terminal focused.

### 3.6 Display Modes

* **Chosen Per Group** (Mark): each tab group is in tabbed or tiled mode, and the tab bar shows tabbed groups (a tab
  per terminal) and tiled groups (a tab per group) side by side.
* **The Group's Color Above Its Tabs** (Mark): a line in the group's color runs along the top of the group's tabs,
  across the whole run of them in tabbed mode, and above its one tab in tiled mode.
* **Tabbed Mode:** Each terminal of the group has its own tab in the tab bar, labeled with the terminal's name and
  marked with the group's color. The selected terminal fills the whole client area. The tabs of one group sit
  together in the bar.
* **Tiled Mode:** The whole group has one tab, labeled with the group's name and marked with its color. Inside it,
  the group's terminals are arranged with full freedom: split any terminal horizontally or vertically, again and
  again, into rows and columns of any number, and resize any split by dragging its divider.
  Splitting a terminal of a tabbed group makes the group tiled (Mark). A new terminal in a tiled group splits the
  selected one on the side with more room (Mark).
* **Switching:** A group switches between tabbed and tiled mode, back and forth at any time, without restarting its
  terminals. The tiled arrangement is not kept (Mark): a group switched back to tiled mode starts from a default
  arrangement.

### 3.7 Keys

* **On macOS:** `Cmd+T` opens a terminal, `Cmd+W` closes one, `Cmd+1`–`9` selects a tab.
* **On Windows and Linux:** `Ctrl+Shift+T`, `Ctrl+Shift+W` and `Alt+1`–`9`, so `Ctrl+T` and `Ctrl+W` stay with the
  shell, as in Windows Terminal and GNOME Terminal. `Ctrl+V` pastes, as in Windows Terminal.
* **Groups and Splits** (Mark):

  | Action | Windows and Linux | macOS |
  | :----- | :---------------- | :---- |
  | New group | `Ctrl+Shift+G` | `Cmd+Shift+G` |
  | Open or close the group control | `Ctrl+Shift+B` | `Cmd+B` |
  | Split right | `Alt+Shift+=` | `Cmd+D` |
  | Split down | `Alt+Shift+-` | `Cmd+Shift+D` |
  | Move between the terminals of a tiled group | `Alt+Shift+arrows` | `Cmd+Option+arrows` |

* **Configurable:** every key ChamTerm binds can be changed or removed.

### 3.8 Options & CLI

* **CLI Entry Point:** `chamterm [path]`, and `chamterm --forget-layout [path]` (3.1).
* **Options:** The Options pane, in the side pane (Mark), sets the default shell, the shells in the menu, the font family and size, the theme and colors, the group
  palette, whether group numbers show in the group control and on the tabs, and the keys, and forgets the
  directory's saved layout.
* **A Flat Config File:** Options are saved in `config.toml` in the platform config directory
  (`%APPDATA%\chamterm\` on Windows, `~/.config/chamterm/` on macOS and Linux, honoring `$XDG_CONFIG_HOME`), which
  can also be edited by hand; Options has a link that opens it.

## 4. Future Roadmap

Each of these is an optional addition for a later phase. Nothing more about them is specified yet (Mark):

* **File Explorer**
* **Markdown Preview**
* **ChamChat**
* **ChamLX**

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

## 6. Wireframes

The wireframes show what the requirements above describe: one instance window, with the primary nav bar on the
left. `●` marks a group's color; the letter after it names the color here, since a wireframe has none. `▤` is the
groups icon and `⚙` the options icon; `[ ]` around one marks it selected, with its side pane open. `━` above the tabs is the line in each group's color.

### 6.1 Tabbed Mode, Group Control Open, Numbers Shown

Two groups. *API fix* (1, blue) is in tabbed mode: each of its terminals has a tab, and the selected one, `claude`,
fills the client area. *Docs* (2, green) is tabbed too. Both number options are on.

```text
┌─ ChamTerm - D:\code\api ───────────────────────────────────────────────────────────────────┐
│ ┌───┐┌─ Groups ──────────── ✕ ┐ ┌────────────────────────────────────────────────────────┐ │
│ │[▤]││ 1 ●B API fix         ⋯ │ │ ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ ━━━━━━━━━━        │ │
│ │   ││   ▸ claude             │ │ 1●B claude ✕│1●B build ✕│1●B tests ✕┃2●G docs ✕│+ ▾    │ │
│ │   ││       api [fix-auth]   │ ├────────────────────────────────────────────────────────┤ │
│ │   ││   ▸ build              │ │                                                        │ │
│ │   ││       api [fix-auth]   │ │  ╭─ Claude Code ─────────────────────────────────╮     │ │
│ │   ││   ▸ tests              │ │  │ > Fix the token refresh in auth/session.ts    │     │ │
│ │   ││       api [fix-auth]   │ │  ╰───────────────────────────────────────────────╯     │ │
│ │   ││                        │ │                                                        │ │
│ │   ││ 2 ●G Docs            ⋯ │ │   The selected terminal fills the client area.         │ │
│ │   ││   ▸ docs               │ │                                                        │ │
│ │   ││       site [main]      │ │                                                        │ │
│ │   ││                        │ │                                                        │ │
│ │ ⚙ ││ + New group            │ │                                                        │ │
│ └───┘└────────────────────────┘ └────────────────────────────────────────────────────────┘ │
└────────────────────────────────────────────────────────────────────────────────────────────┘
```

* `▸` marks a terminal; the line under it is its repository and branch (`api [fix-auth]`) or its directory. Drag a
  terminal onto another group to move it there.
* `┃` separates the runs of tabs of different groups.
* `+ ▾` opens a terminal with the default shell, or picks another (6.5).
* `⋯` opens the group's menu (6.4); `✕` on the pane closes it (6.3).

### 6.2 Tiled Mode

The same instance with *API fix* switched to tiled mode: one tab, named for the group. Its three terminals are split into two columns, the right column split into two rows. *Docs* is still tabbed. The
number options are off.

```text
┌─ ChamTerm - D:\code\api ───────────────────────────────────────────────────────────────────┐
│ ┌───┐┌─ Groups ──────────── ✕ ┐ ┌────────────────────────────────────────────────────────┐ │
│ │[▤]││ ●B API fix  ▦        ⋯ │ │ ━━━━━━━━━━━━━━ ━━━━━━━━━                               │ │
│ │   ││   ▸ claude             │ │ ●B API fix ▦ ✕┃●G docs ✕│+ ▾                           │ │
│ │   ││   ▸ build              │ ├────────────────────────────┬───────────────────────────┤ │
│ │   ││   ▸ tests              │ │ claude                     │ build                     │ │
│ │   ││                        │ │                            │ $ pnpm build              │ │
│ │   ││ ●G Docs              ⋯ │ │ ╭─ Claude Code ─────────╮  │ ✓ built in 4.2s           │ │
│ │   ││   ▸ docs               │ │ │ >                     │  │                           │ │
│ │   ││                        │ │ ╰───────────────────────╯  ├───────────────────────────┤ │
│ │   ││                        │ │                            │ tests                     │ │
│ │   ││                        │ │                            │ $ pnpm test --watch       │ │
│ │   ││                        │ │                            │ ✓ 42 passed               │ │
│ │   ││                        │ │                            │                           │ │
│ │ ⚙ ││ + New group            │ │                            │                           │ │
│ └───┘└────────────────────────┘ └────────────────────────────┴───────────────────────────┘ │
└────────────────────────────────────────────────────────────────────────────────────────────┘
```

* `▦` marks a tiled group, in the control and on its tab.
* Each tile has a title line with the terminal's name; the focused tile's is highlighted.
* Dragging a divider (`│` or `├──┤`) resizes the tiles on either side.

### 6.3 Side Pane Closed (the Default)

Only the nav bar's icons, the tab bar and the terminals remain.

```text
┌─ ChamTerm - D:\code\api ───────────────────────────────────────────────────────────────────┐
│ ┌───┐ ┌──────────────────────────────────────────────────────────────────────────────────┐ │
│ │ ▤ │ │ ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ ━━━━━━━━━                                      │ │
│ │   │ │ ●B claude ✕│●B build ✕│●B tests ✕┃●G docs ✕│+ ▾                                  │ │
│ │   │ ├──────────────────────────────────────────────────────────────────────────────────┤ │
│ │   │ │                                                                                  │ │
│ │   │ │   The selected terminal fills the client area; only the nav bar's icons remain.  │ │
│ │   │ │                                                                                  │ │
│ │ ⚙ │ │                                                                                  │ │
│ └───┘ └──────────────────────────────────────────────────────────────────────────────────┘ │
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

### 6.6 Options

Opened with the options icon, in the same side pane.

```text
┌─ ChamTerm - D:\code\api ───────────────────────────────────────────────────────────────────┐
│ ┌───┐┌─ Options ─────────── ✕ ┐ ┌────────────────────────────────────────────────────────┐ │
│ │ ▤ ││ Default shell          │ │ ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ ━━━━━━━━━            │ │
│ │   ││   [ PowerShell     ▾ ] │ │ ●B claude ✕│●B build ✕│●B tests ✕┃●G docs ✕│+ ▾        │ │
│ │   ││ Font                   │ ├────────────────────────────────────────────────────────┤ │
│ │   ││   [ Cascadia Mono ] 12 │ │                                                        │ │
│ │   ││ Theme                  │ │                                                        │ │
│ │   ││   [ System         ▾ ] │ │                                                        │ │
│ │   ││ Group numbers          │ │                                                        │ │
│ │   ││   ☐ In the group list  │ │                                                        │ │
│ │   ││   ☐ On the tabs        │ │                                                        │ │
│ │   ││                        │ │                                                        │ │
│ │   ││ Keys…                  │ │                                                        │ │
│ │   ││ Open config.toml       │ │                                                        │ │
│ │[⚙]││ Forget saved layout…   │ │                                                        │ │
│ └───┘└────────────────────────┘ └────────────────────────────────────────────────────────┘ │
└────────────────────────────────────────────────────────────────────────────────────────────┘
```

### 6.7 Nav Bar on the Right Edge

The nav bar dragged to the right edge: the group control opens to its left, toward the terminals, and the tabs and
terminals shrink to make room.

```text
┌─ ChamTerm - D:\code\api ───────────────────────────────────────────────────────────────────┐
│ ┌────────────────────────────────────────────────────────┐ ┌─ Groups ──────────── ✕ ┐┌───┐ │
│ │ ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ ━━━━━━━━━            │ │ ●B API fix           ⋯ ││[▤]│ │
│ │ ●B claude ✕│●B build ✕│●B tests ✕┃●G docs ✕│+ ▾        │ │   ▸ claude             ││   │ │
│ ├────────────────────────────────────────────────────────┤ │   ▸ build              ││   │ │
│ │                                                        │ │   ▸ tests              ││   │ │
│ │   The client area shrinks to make room for the pane.   │ │                        ││   │ │
│ │                                                        │ │ ●G Docs              ⋯ ││   │ │
│ │                                                        │ │   ▸ docs               ││   │ │
│ │                                                        │ │                        ││   │ │
│ │                                                        │ │                        ││   │ │
│ │                                                        │ │                        ││   │ │
│ │                                                        │ │                        ││   │ │
│ │                                                        │ │                        ││   │ │
│ │                                                        │ │ + New group            ││ ⚙ │ │
│ └────────────────────────────────────────────────────────┘ └────────────────────────┘└───┘ │
└────────────────────────────────────────────────────────────────────────────────────────────┘
```

### 6.8 The Right-Click Menu

Opened with a right-click in a terminal. With an image on the clipboard, Paste gives it to Claude Code.

```text
┌───────────────────────────┐
│ Copy                      │
│ Paste                     │
│ Select All                │
│ ───────────────────────── │
│ Split Right               │
│ Split Down                │
│ Move to Group           ▸ │
│ ───────────────────────── │
│ Close Terminal            │
└───────────────────────────┘
```

## Change Log

| Date       | Version | Author              | Change  |
| :--------- | :------ | :------------------ | :------ |
| 2027-01-02 | 1.4     | Mark Stega & Claude | **A table of contents** (Mark); no requirement changes<br><br>**A program can put text on the clipboard, and cannot read it** (Mark), in 3.2 |
| 2026-12-31 | 1.3     | Mark Stega & Claude | **Moved to `documentation/`** (Mark), the layout that the Materia repositories share, whose kind for requirements is `reference` and whose status for a frozen document is `active` |
| 2026-12-30 | 1.2     | Mark Stega & Claude | **Ctrl+Enter and Shift+Enter start a new line in Claude Code** (Mark), in 3.2<br><br>**A shell can be taken out of the menu** (Mark), in 3.2 and 3.8: a WSL distribution may not be meant for a person<br><br>**The window title says when an instance runs as administrator** (Mark), in 3.1 |
| 2026-12-29 | 1.1     | Mark Stega & Claude | **A split makes a tabbed group tiled, and a new terminal in a tiled group splits the selected one** (Mark), on the side with more room<br><br>**The keys for groups and splits are settled** (Mark), in 3.7<br><br>**The window title is `ChamTerm - <directory>`** (Mark), with the number of the selected group from the second on, instead of the active tab's label<br><br>**A terminal can be named by the user** (Mark), in its menu; without that, its program's title or its shell's name<br><br>**A second group of the same name gets ` (2)`** (Mark) |
| 2026-12-09 | 1.0     | Mark Stega & Claude | **Frozen** (Mark): the requirements as drafted and decided through 2026-12-09, with no open questions. Earlier drafts are in Git history |
