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
  later, in every run); a second launch of the unpacked app quits as it should.

## Checks and scroll benchmark

| Date | Where | Run | Windows | macOS |
| :--- | :---- | :-- | :------ | :---- |
| 2026-12-09 | Mark's Windows machine | local | 45.0–55.6 fps | — |
| 2026-12-09 | GitHub runners | [48440674970](https://github.com/materia-technologies-inc/chamterm/actions/runs/48440674970) | 58.9 fps | (app path wrong) |
| 2026-12-09 | GitHub runners | [48441729005](https://github.com/materia-technologies-inc/chamterm/actions/runs/48441729005) | euro lost | 26.4 fps; packaged 51.8 fps |
| 2026-12-09 | GitHub runners | [48442406882](https://github.com/materia-technologies-inc/chamterm/actions/runs/48442406882) | 57.7 fps; installed: euro lost | 27.6 fps; packaged 30.7, 27.2 fps |
| 2026-12-09 | GitHub runners | [48443529020](https://github.com/materia-technologies-inc/chamterm/actions/runs/48443529020) | euro lost (dev and installed) | 22.2 fps; packaged 35.6, 15.2 fps |

Every run used WebGL. macOS's frame rates on runners are well below the Electron spike's on the same runners (about
60 fps), from 15 to 52 fps; only a real Mac can say whether that is WKWebView or the runner.

The page paints 349–379 ms after the process starts on Mark's machine, against the 300 ms target. On runners it is
2–7 s, which says little: runners are slow and vary.

## Defect: Windows loses the euro sign from typed input

Typing `echo 'héllo € 1'` and nine more like it, the shell often receives `echo 'héllo  1'`: the `€` is gone, the `é`
arrives. It happens in most runs on Windows, on runners and on Mark's machine, and never on macOS.

- The text reaches Bun intact: the Bun process logged the right UTF-8 bytes (`e2 82 ac`) for runs that then lost it.
- Writing bytes to `Bun.Terminal` instead of a string loses it too.
- Bun alone, the same `Bun.Terminal` writing the same lines to pwsh, never lost it in 70 lines, with Bun 1.4.5 and
  with Electrobun's bundled 1.4.4.
- The native host (`spikes/native-poc`), writing the same bytes to Windows' own ConPTY, never lost it.
- The Electron spike, through node-pty, keeps it on runners but loses it on Mark's machine on the first line of every
  run (2026-12-09).
- PowerShell sees code page 437 for input and output in all three hosts, so the code page does not explain it.
- **Not the Electron spike's cause:** that one was Windows PowerShell 5.1, started in place of a Store-installed PowerShell
  7 (`spikes/electron-poc/notes.md`). This spike finds that PowerShell 7, since Bun's `existsSync` sees the alias,
  and Windows PowerShell 5.1 lost nearly every line in a test, not some.

**To reproduce:** on Windows, `pnpm build && pnpm exec electrobun build --env=dev && bun check.ts`; the `unicode` check
fails with the screen showing the line without its `€`. The cause is not yet isolated.
