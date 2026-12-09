# Electron proof of concept: notes

## Scroll benchmark results

`bench-scroll.ts` floods the terminal with 300,000 lines, and the meter (`renderer/bench.ts`) reports frames per second
on screen. `check.ts` runs it in CI with the window brought to the front.

| Date | Where | Run | Windows | macOS |
| :--- | :---- | :-- | ------: | ----: |
| 2026-12-09 | GitHub runners | [48337255260](https://github.com/materia-technologies-inc/chamterm/actions/runs/48337255260) | 61.6 fps | 60.4 fps |
| 2026-12-09 | GitHub runners | [48392276760](https://github.com/materia-technologies-inc/chamterm/actions/runs/48392276760) | 62.0 fps | 47.7 fps |
| 2026-12-09 | Mark's Windows machine | local | 58.6 fps | — |

Both runs used WebGL. The second run came after the Tauri trial was removed and the meter and benchmark moved into
this directory, but the code that renders and measures did not change.

**macOS fell from 60.4 to 47.7 fps with no change to the code.** The likeliest cause is the GitHub `macos-latest`
runner: a shared virtual machine with no real GPU, whose speed varies from run to run. A CI virtual machine therefore
cannot settle the 60 fps target. CI proves the spike works on macOS; the frame rate needs a real Mac.
