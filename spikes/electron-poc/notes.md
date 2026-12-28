# Electron proof of concept: notes

## Package sizes

`pnpm package` runs electron-builder 26.18.1: an NSIS installer for Windows x64 and a disk image for macOS arm64
(Apple silicon), both unsigned. CI installs the Windows build silently, opens the macOS one, measures them with
`sizes.ts`, and runs `check.ts` against the packaged app; every check passes in it.

| | Windows x64 | macOS arm64 |
| :-- | --: | --: |
| Download (the installer, or the disk image) | 118.2 MB | 115.5 MB |
| Installed (the install folder, or the `.app`) | 364.6 MB | 259.0 MB |

Measured in run [48397332476](https://github.com/materia-technologies-inc/chamterm/actions/runs/48397332476),
2026-12-09.

- **Nearly all of it is Electron**, which bundles Chromium and Node.js: on Windows, `ChamTerm PoC.exe` alone is
  238 MB. ChamTerm's own code is under 1 MB (`app.asar` is 0.9 MB), and node-pty with its bundled ConPTY adds
  about 7 MB.
- xterm.js is in `devDependencies`: Vite bundles it into the page, so the app ships only node-pty.
- A macOS build for both Intel and Apple silicon (a universal app) would be roughly twice the macOS size; only
  arm64 is built here.
- Signing does not change the sizes meaningfully.

## Scroll benchmark results

`bench-scroll.ts` floods the terminal with 300,000 lines, and the meter (`renderer/bench.ts`) reports frames per second
on screen. `check.ts` runs it in CI with the window brought to the front.

| Date | Where | Run | Windows | macOS |
| :--- | :---- | :-- | ------: | ----: |
| 2026-12-09 | GitHub runners | [48337255260](https://github.com/materia-technologies-inc/chamterm/actions/runs/48337255260) | 61.6 fps | 60.4 fps |
| 2026-12-09 | GitHub runners | [48392276760](https://github.com/materia-technologies-inc/chamterm/actions/runs/48392276760) | 62.0 fps | 47.7 fps |
| 2026-12-09 | GitHub runners | [48397332476](https://github.com/materia-technologies-inc/chamterm/actions/runs/48397332476) | 62.0 fps | 59.4 fps |
| 2026-12-09 | GitHub runners, the packaged app | [48397332476](https://github.com/materia-technologies-inc/chamterm/actions/runs/48397332476) | 61.8 fps | 59.9 fps |
| 2026-12-09 | Mark's Windows machine | local | 58.6 fps | — |
| 2026-12-09 | GitHub runners | [48443528888](https://github.com/materia-technologies-inc/chamterm/actions/runs/48443528888) | 62.8 fps | 59.7 fps |
| 2026-12-09 | GitHub runners, the packaged app | [48443528888](https://github.com/materia-technologies-inc/chamterm/actions/runs/48443528888) | 62.9 fps | 59.5 fps |
| 2026-12-13 | Simon's Mac (M5 Max), indexing, 6K display at 60 Hz | `spikes/mac-results/` | — | 61.5–62.7 fps |
| 2026-12-26 | Simon's Mac (M5 Max), quiet, built-in display | `spikes/mac-results/` | — | 121.7–123.0 fps, median 122.6 |

Every run used WebGL. The second run came after the Tauri trial was removed and the meter and benchmark moved into
this directory, but the code that renders and measures did not change.

**macOS fell from 60.4 to 47.7 fps with no change to the code.** The likeliest cause is the GitHub `macos-latest`
runner: a shared virtual machine with no real GPU, whose speed varies from run to run. A CI virtual machine therefore
cannot settle the 60 fps target. CI proves the spike works on macOS; the frame rate needs a real Mac. The next run,
48397332476, was back at 59.4 and 59.9 fps, which fits that explanation. On a real Mac the spike keeps pace with the
display: 62 fps at 60 Hz, 122 fps on the built-in display, which refreshes faster.

## Fixed: the euro sign lost from typed input on Mark's machine

The `unicode` check types `echo 'héllo € 1'` and nine more like it. On Mark's machine (2026-12-09 to 2026-12-12) the
shell received every line without its `€`; on GitHub's runners all ten came back.

**The cause (2026-12-12):** the spike was not running PowerShell 7. Mark's comes from the Microsoft Store, so its
`pwsh.exe` on the PATH is an app execution alias, which Node's `existsSync` reports as missing; the spike fell back to
Windows PowerShell 5.1, and Windows PowerShell 5.1 (PSReadLine 2.0.0) drops a typed `€` whatever the host: through
node-pty and through Bun's PTY alike. PowerShell 7 (PSReadLine 2.4.5) keeps it. Pasting instead of typing, and
waiting for the prompt before typing, changed nothing.

**The fix:** `main.js` finds `pwsh.exe` with `lstat`, which sees the alias. The check then passed on Mark's machine,
the `€` kept all ten times.

**For ChamTerm:** look for the shell in a way that sees app execution aliases. A user who runs Windows PowerShell 5.1
loses typed `€` in any terminal; that is Windows PowerShell's, not ChamTerm's.
