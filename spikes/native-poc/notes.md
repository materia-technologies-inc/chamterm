# Native clients proof of concept: notes

One page in two native hosts:

- **Windows (`windows/`):** C# on .NET 10, a plain Win32 window holding WebView2, the shell through ConPTY
  (`ConPty.cs`). No WinForms or WPF; self-contained, compiled ahead of time with ReadyToRun. The page is served from
  the app folder at `https://chamterm.example/`.
- **macOS (`macos/`):** Swift on AppKit, a window holding WKWebView, the page served from the bundle on a `chamterm://`
  scheme, and the shell started by `forkpty` in a few lines of C (`Sources/CPty`), since Swift cannot fork.
- **The page (`page/`):** the Electron spike's xterm.js page, renderer fallback and benchmark meter; the Electrobun
  spike's in-page checks; and `bridge.ts`, the JSON messages between page and host.

Run it from here: `pnpm install`, `pnpm build`, then build a host: `dotnet publish windows -c Release -o
build/windows` on Windows (in PowerShell), `bash macos/bundle.sh` on macOS. `bun check.ts` runs the checks against
the build. The macOS host has been built and run only on GitHub's runners.

## Package sizes

| | Windows x64 | macOS arm64 |
| :-- | --: | --: |
| Download (the folder zipped, or the disk image) | 36.1 MB | 0.4 MB |
| Installed (the folder, or the `.app`) | 79.8 MB | 0.6 MB |

Measured in run [48443528887](https://github.com/materia-technologies-inc/chamterm/actions/runs/48443528887),
2026-12-09.

- **Windows:** nearly all of it is the .NET runtime, carried so that users need not install it. There is no installer
  yet; the download is the folder, zipped.
- **macOS:** the app is the host and the page; WKWebView and everything else come with macOS. The universal (Intel and
  Apple silicon) build would be about twice as large and still under 2 MB.

## Checks and scroll benchmark

| Date | Where | Run | Windows | macOS |
| :--- | :---- | :-- | ------: | ----: |
| 2026-12-26 | Simon's Mac (M5 Max), quiet, built-in display | `spikes/mac-results/` | — | 57.1–60.2 fps, median 59.7 |
| 2026-12-13 | Simon's Mac (M5 Max), indexing, 6K display at 60 Hz | `spikes/mac-results/` | — | 42.3–59.0 fps |
| 2026-12-09 | Mark's Windows machine | local | 53.7–57.6 fps | — |
| 2026-12-09 | GitHub runners | [48442069789](https://github.com/materia-technologies-inc/chamterm/actions/runs/48442069789) | 62.6 fps | 57.5 fps |
| 2026-12-09 | GitHub runners | [48443528887](https://github.com/materia-technologies-inc/chamterm/actions/runs/48443528887) | 60.7 fps | 51.2 fps |

Every check passed in every run on both platforms, including the euro sign typed ten times. Every run used WebGL.

On a quiet real Mac the frame rate sits at 60 fps while Electron, on the same display, reaches 122: WKWebView likely
holds a page's animation frames to 60 fps by default. Whether a native host can lift that is untested.

**Launch:** on Mark's machine a warm launch paints the page 413–437 ms after the process starts; the first launch
after a build takes 2.5–4.3 s while Windows loads the new files. Without ReadyToRun a warm launch took about
1,000 ms. On runners it is 3–5 s, which says little.

## What the spike did not cover

- An installer for Windows, and signing.
- One WebView2 browser process per instance: every instance here shares the data folder
  `%LOCALAPPDATA%\tech.materia.chamterm.poc\WebView2`, so WebView2 may share one browser process between instances.
- Linux, which would need a third host on GTK and WebKitGTK.
