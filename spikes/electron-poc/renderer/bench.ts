/**
 * @license
 * Copyright 2026 - 2027 Materia Technologies, Inc.
 *
 * SPDX-License-Identifier: MIT
 */

/*
 *  2026-12-09  Mark Stega & Claude
 *              Created
 */

// The meter for the scroll benchmark (bench-scroll.ts). Development builds only.
//
// The script writes `OSC 7701 ; start BEL`, a large file, then `OSC 7701 ; end BEL`. Between the two, this counts the
// frames the webview draws, then writes the result on the screen: `bench-scroll: renderer=… fps=… frames=… seconds=…`.
// It does not answer on the program's input: Windows' pseudo-console drops an OSC sequence sent as input.
import type { IDisposable } from "@xterm/xterm";

export const BENCH_OSC = 7701;

/// The part of xterm.js's Terminal the meter uses.
export interface BenchHost {
  readonly parser: {
    registerOscHandler(ident: number, callback: (data: string) => boolean): IDisposable;
  };
  write(data: string): void;
}

export interface Clock {
  now(): number;
  requestFrame(callback: () => void): void;
}

const browserClock: Clock = {
  now: () => performance.now(),
  requestFrame: (callback) => requestAnimationFrame(callback),
};

export function installBenchMeter(
  term: BenchHost,
  renderer: () => string,
  clock: Clock = browserClock,
): IDisposable {
  let run: { started: number; frames: number } | undefined;
  // Each run counts its own frames, so a frame still pending from an earlier run is not counted twice.
  const countFrames = (counting: { frames: number }) => {
    const frame = () => {
      if (run !== counting) return;
      counting.frames += 1;
      clock.requestFrame(frame);
    };
    clock.requestFrame(frame);
  };
  return term.parser.registerOscHandler(BENCH_OSC, (data) => {
    if (data === "start") {
      run = { started: clock.now(), frames: 0 };
      countFrames(run);
    } else if (data === "end" && run) {
      const seconds = (clock.now() - run.started) / 1000;
      const fps = seconds > 0 ? run.frames / seconds : 0;
      const result = `renderer=${renderer()} fps=${fps.toFixed(1)} frames=${run.frames} seconds=${seconds.toFixed(2)}`;
      run = undefined;
      term.write(`\r\nbench-scroll: ${result}\r\n`);
    } else {
      return false;
    }
    return true;
  });
}
