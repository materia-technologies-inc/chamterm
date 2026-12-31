---
kind: reference
scope: cross-cutting
status: active
confidence: high
version: '1.0'
created: 2026-12-26
updated: 2026-12-31
last-reviewed: 2026-12-26
owners:
  - Mark Stega
open-questions: []
related:
  - documentation/planning/build-test-deploy-plan/build-test-deploy-plan.md
tags:
  - decision
  - electron
---

# 0001. Build ChamTerm on Electron

- **Status:** accepted
- **Date:** 2026-12-26
- **Decided by:** Mark Stega, after Simon Ziegler's review
- **Evidence:** the three spikes in `spikes/`, their `notes.md`, the real-Mac reports in `spikes/mac-results/`, and the
  comparison "ChamTerm Technology Choice: Electron, Electrobun, or Two Native Clients"

## Context

ChamTerm's first trial, on Tauri and Rust, was removed on 2026-12-09. The same terminal page (xterm.js with WebGL)
was then built in three hosts and checked on Windows and macOS, in CI and on real machines:

| | Electron | Electrobun 2.0.8 | Two native clients (C#, Swift) |
| :-- | :-- | :-- | :-- |
| Web engine, Windows / macOS | Bundled Chromium | WebView2 / WKWebView | WebView2 / WKWebView |
| Download, Windows / macOS | 118 MB / 116 MB | 46 MB / 32 MB | 36 MB / 0.4 MB |
| Installed, Windows / macOS | 365 MB / 259 MB | 120 MB / 92 MB | 80 MB / 0.6 MB |
| Scrolling, a quiet real Mac (2026-12-26) | 122.6 fps median | 22.7 fps median | 59.7 fps median |
| Scrolling, Mark's Windows machine | 61.1 fps | 59.3–59.8 fps | 54–58 fps |
| Defects left | None | macOS first launch does not quit | None |

The real Mac was an M5 Max on its built-in display, which refreshes faster than 60 Hz. Electron keeps pace with the
display (62 fps on a 60 Hz display on 2026-12-13); WKWebView likely holds a page to 60 fps.

## Decision

ChamTerm is built on Electron: one Electron main process per instance, in Node.js, owning the window and the shells
through node-pty, with the interface in Electron's bundled Chromium. `spikes/electron-poc` is the starting point.

Electron was chosen because it is proven, passed every check and every launch on both platforms, renders the same
on Windows, macOS and Linux, and draws at the display's full rate. Electrobun was not chosen: on the same WKWebView
the native client scrolls at more than twice its rate, and its macOS first launch does not quit. The native
clients were the smallest and also passed everything, but mean two hosts and a third for Linux.

## Consequences

- **Size and memory:** each instance carries its own Chromium: about 118 MB to download and up to 365 MB installed.
  Memory and battery use were not measured; they are measured before the plan's first release, against limits
  agreed in the plan. Going over them reopens this decision (Simon).
- **A later move stays possible:** the interface stays plain web code with no Electron imports; everything
  Electron-specific sits behind one small layer; the shell handling stays separate from both (Simon).
- **Security updates:** ChamTerm ships each Chromium fix itself, in an Electron update.
- **node-pty** is a native addon, rebuilt for each Electron version and platform.
- **The shell is found where it is installed,** not on an inherited PATH: the spikes lost typed `€` when they started
  Windows PowerShell 5.1 in place of PowerShell 7.
- **Tests** drive the app through the Chrome DevTools Protocol on both platforms, as the spike's `check.ts` does.
- The plan (`documentation/planning/build-test-deploy-plan/build-test-deploy-plan.md`) is rewritten for Electron next; product code waits for it.

## Change Log

| Date       | Version | Author              | Change  |
| :--------- | :------ | :------------------ | :------ |
| 2026-12-31 | 1.0     | Mark Stega & Claude | **Moved to `documentation/`** (Mark), the layout that the Materia repositories share, with a header and this change log. Earlier changes are in Git history |
