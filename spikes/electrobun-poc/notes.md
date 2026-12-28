# Electrobun proof of concept: notes

ChamTerm's terminal on Electrobun 2.0.8: the system web view (WebView2 on Windows, WKWebView on macOS), xterm.js with
WebGL, and Bun's own PTY (`Bun.spawn` with `terminal`) in place of node-pty. The page is the Electron spike's. The
checks run inside the page (`src/mainview/selfcheck.ts`), since WKWebView offers no remote debugging; `check.ts`
follows the results the app writes to a file.

Run it from here: `pnpm install`, `pnpm devkit` (Electrobun 2's APIs come from Hutch's devkit, not node_modules),
then `pnpm start`. `pnpm build && pnpm exec electrobun build --env=dev && bun check.ts` runs the checks;
`pnpm package` builds the release in `artifacts/`.

The first `electrobun` command downloads Hutch, Electrobun's tool, into `~/.hutch` and adds `~/.hutch/bin` to the
user's PATH.

## Package sizes

| | Windows x64 | macOS arm64 |
| :-- | --: | --: |
| Download (Setup zip, or disk image) | 45.7 MB | 31.9 MB |
| Installed (the app folder, or the `.app`) | 120.4 MB | 92.2 MB |

Measured in run [48443529020](https://github.com/materia-technologies-inc/chamterm/actions/runs/48443529020),
2026-12-09. Nearly all of the installed size is Bun's own executable: `bun.exe` is 110 MB on Windows.

- **Windows:** Setup unpacks the app into `%LOCALAPPDATA%\tech.materia.chamterm.poc\stable\app` and then stays open;
  Electrobun documents no silent install. The app runs from there.
- **macOS:** the disk image's `.app` is a launcher and a compressed archive. On its first launch it unpacks itself in
  place, into the full app, and runs. That first launch does not quit when its window closes (still running 15 s
  later, in every run on runners and in one of two on a real Mac); a second launch of the unpacked app quits as it should.

## Checks and scroll benchmark

| Date | Where | Run | Windows | macOS |
| :--- | :---- | :-- | :------ | :---- |
| 2026-12-26 | Simon's Mac (M5 Max), quiet, built-in display | `spikes/mac-results/` | — | 22.6–25.2 fps, median 22.7 |
| 2026-12-13 | Simon's Mac (M5 Max), indexing, 6K display at 60 Hz | `spikes/mac-results/` | — | 23.6–34.2 fps |
| 2026-12-13 | Mark's Windows machine, PowerShell 7 | local | 59.3, 59.8 fps | — |
| 2026-12-09 | Mark's Windows machine | local | 45.0–55.6 fps | — |
| 2026-12-09 | GitHub runners | [48440674970](https://github.com/materia-technologies-inc/chamterm/actions/runs/48440674970) | 58.9 fps | (app path wrong) |
| 2026-12-09 | GitHub runners | [48441729005](https://github.com/materia-technologies-inc/chamterm/actions/runs/48441729005) | euro lost | 26.4 fps; packaged 51.8 fps |
| 2026-12-09 | GitHub runners | [48442406882](https://github.com/materia-technologies-inc/chamterm/actions/runs/48442406882) | 57.7 fps; installed: euro lost | 27.6 fps; packaged 30.7, 27.2 fps |
| 2026-12-09 | GitHub runners | [48443529020](https://github.com/materia-technologies-inc/chamterm/actions/runs/48443529020) | euro lost (dev and installed) | 22.2 fps; packaged 35.6, 15.2 fps |

Every run used WebGL. macOS's frame rates on runners are well below the Electron spike's on the same runners (about
60 fps), from 15 to 52 fps. A real Mac says it is Electrobun, not WKWebView: on the same Mac the native client, in WKWebView too,
scrolls at 57–60 fps, and Electrobun at 23–25.

The page paints 349–379 ms after the process starts on Mark's machine, against the 300 ms target. On runners it is
2–7 s, which says little: runners are slow and vary.

## Fixed: Windows lost the euro sign from typed input

Typing `echo 'héllo € 1'` and nine more like it, the shell often received `echo 'héllo  1'`, on runners and on Mark's
machine, never on macOS (2026-12-09 to 2026-12-13).

**The cause (2026-12-13):** the spike was not running PowerShell 7. Electrobun's launcher starts the Bun process with a
PATH that holds no PowerShell folder, so the spike fell back to Windows PowerShell 5.1, which drops a typed `€` in any
terminal (`spikes/electron-poc/notes.md`). The `host` line the check prints now names the shell started, and the
`shell` line its version.

**The fix:** `src/bun/index.ts` also looks for `pwsh.exe` in its two usual homes, the Microsoft Store's alias folder
and `Program Files\PowerShell\7`. Two runs on Mark's machine then passed every check, the `€` kept ten times of ten, at
59.3 and 59.8 fps.

**The resize check** then failed once: PowerShell 7 repaints the screen after a resize, and the repaint landed on the
answer. The check now asks for the size on one labeled line, up to three times.

**For ChamTerm:** do not trust the PATH a launcher hands over; find the user's shell where it is installed.
