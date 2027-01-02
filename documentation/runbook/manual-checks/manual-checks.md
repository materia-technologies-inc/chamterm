---
kind: runbook
scope: cross-cutting
status: active
confidence: high
version: '1.8'
created: 2026-11-28
updated: 2027-01-02
last-reviewed: 2026-12-30
owners:
  - Mark Stega
open-questions: []
related:
  - documentation/planning/build-test-deploy-plan/build-test-deploy-plan.md
tags:
  - testing
  - manual-checks
---

# Manual checks

The checks a person runs on each operating system, because no test reaches them. A step of the
[build, test and deploy plan](../../planning/build-test-deploy-plan/build-test-deploy-plan.md) names the checks it needs; later steps repeat
them. They run against ChamTerm itself: installed from a copy of the repository, as [`installing.md`](../installing/installing.md) says, or
started with `pnpm start`. Record a result in the step's **Done when**, with who checked, the date, and the build (a
commit).

## The terminal (step 1.3)

Run `pnpm start` in the repository, or start the installed app from a shell in a directory you recognize. macOS stops an
unsigned app the first time: allow it in System Settings, under Privacy & Security. On a Windows Server or an older Windows 10 machine, where one is available, the prompt appearing at all is the first
check: there the pseudo-console waits until xterm.js answers its cursor-position query.

| # | Do | Expect |
| :- | :- | :----- |
| 1 | Look at the window | The default shell's prompt, in the launch directory: `pwsh` (else Windows PowerShell) on Windows, the login shell on macOS and Linux. The background and text follow the OS's light or dark setting |
| 2 | Type `echo héllo €` and Enter | `héllo €` printed back, accented and euro characters intact |
| 3 | `vim`, then resize the window (not on Windows, Mark) | vim fills the window and redraws to the new size; `:q` returns to the prompt |
| 4 | `htop`, then resize (not on Windows, Mark) | It fills the window, redraws at the new size, and `q` quits |
| 5 | `claude`, then resize | Claude Code starts, its input box follows the width, and `/exit` returns to the prompt |
| 6 | `Ctrl+R` in the shell | The shell's reverse search, not a reload of the window |
| 7 | `Ctrl+F`, `Ctrl+P` | Whatever the shell does with them; no find bar or print dialog from the webview |
| 8 | Paste a few lines of text | They arrive as typed, in order. The shell runs each line: text with an unclosed quote leaves PowerShell waiting at `>>` for the rest, as it would typed |
| 9 | `exit` | The shell ends and the window closes |
| 10 | Look at colored output (PowerShell's commands are yellow, its strings cyan) in light and dark mode | Every color is easy to read on the background |
| 11 | In Claude Code, click a link, then Ctrl+click it (Cmd+click on macOS) | The click does nothing to the window; the Ctrl+click opens the link once in the default browser, and the terminal keeps working |

## Rendering (step 1.4)

The benchmark opens ChamTerm, runs in it and closes it. Leave the window in front and its size alone until then: a hidden
window draws no frames. For an installed app, add its executable to the command.

| # | Do | Expect |
| :- | :- | :----- |
| 12 | `pnpm build`, then `bun tests/window/bench.ts` in the repository | Text scrolls past for about three seconds, the window closes, and the shell shows the renderer (`webgl`, or `dom` on a machine without WebGL) and the frame rate. Record the line; 60 frames per second or better passes (a display's refresh rate caps it) |

## Run as administrator (step 1.14, Windows)

After `pnpm build`. Use one directory for all of them, with an ordinary PowerShell and one opened with Run as administrator.
A build in `dist/` starts with `node_modules\.bin\electron . <directory>` from the repository.

| # | Do | Expect |
| :- | :- | :----- |
| 13 | Start ChamTerm from the ordinary shell, leave `ping -t localhost` running in it, and start it again from the administrator's | ChamTerm comes to the front says that it is open as an ordinary user, asks whether to reopen as administrator, and names `PING` |
| 14 | Keep open | Nothing changes, and no second window opens |
| 15 | Start it from the administrator's shell again, then Close and reopen | The window closes, and one opens with the same layout, whose title starts with `Administrator:` |
| 16 | Start it from the ordinary shell, then Close and reopen | The same the other way around: the title of the new window starts with `ChamTerm` |

A refusal needs an instance that hangs, which `tests/window/elevation.ts` makes in CI.

## No network (step 1.15)

With a network monitor: on Windows `resmon`, its Network tab, with `ChamTerm.exe` (or `electron.exe` for a build in `dist/`)
ticked; on a Mac Activity Monitor's Network tab, or `nettop -p <process id>`. Close every other ChamTerm first.

| # | Do | Expect |
| :- | :- | :----- |
| 17 | Start ChamTerm, open a few terminals and wait a minute | ChamTerm itself has no network activity. What runs in its terminals is listed under its own name |
| 18 | Turn on Ask GitHub once a day in Options | One connection, to GitHub. Nothing more when it is turned off and on again, or at the next start that day |

## Change Log

| Date       | Version | Author | Change  |
| :--------- | :------ | :----- | :------ |
| 2027-01-02 | 1.8     | Mark Stega & Claude | **A Ctrl+click opens a link once** (found by Mark): Claude Code opened it as well |
| 2026-12-31 | 1.7     | Mark Stega & Claude | **Moved to `documentation/`** (Mark), the layout that the Materia repositories share, with a header |
| 2026-12-30 | 1.6     | Mark Stega & Claude | **Install from the repository** (Mark): CI no longer keeps the installers<br><br>**Checks for running as administrator** on Windows, step 1.14, and with a network monitor, step 1.15 |
| 2026-12-28 | 1.5     | Mark Stega & Claude | **The checks run against ChamTerm**, not the spikes. The renderer and the frame rate are one check, since `tests/window/bench.ts` reports both |
| 2026-12-26 | 1.4     | Mark Stega & Claude | **The checks run against the spikes** (Mark): each spike's own run command replaces `pnpm tauri dev`, and the frame-rate meter is always on |
| 2026-12-10 | 1.3     | Mark Stega & Claude | **The change log is grouped by day** (Mark): one row per day, its entries newest first |
| 2026-12-09 | 1.2     | Mark Stega & Claude | **The benchmark's result is on the screen**, and the window must be in front |
| 2026-11-29 | 1.1     | Mark Stega & Claude | **Rendering checks** for step 1.4: the renderer in use, and the scroll benchmark<br><br>**vim and `htop` are not checked on Windows** (Mark): not part of the workflow there. A check for links added<br><br>**The first run on Windows** (Mark): paste and `exit` described as they behave; a check for readable colors added |
| 2026-11-28 | 1.0     | Mark Stega & Claude | **Created** with the terminal checks of step 1.3 |
