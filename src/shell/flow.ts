/**
 * @license
 * Copyright 2026 - 2027 Materia Technologies, Inc.
 *
 * SPDX-License-Identifier: MIT
 */

/*
 *  2026-12-28  Mark Stega & Claude
 *              Created
 */

/** The output that may be on its way to the page before the shell has to wait, and what is left when it goes on. */
const MOST = 2 * 1024 * 1024;
const LEAST = MOST / 4;

/**
 * Holds a shell back while the page is behind with its output. Without it, a program that prints a large file fills the
 * memory, and xterm.js throws away what comes when 50 MB are waiting.
 */
export function flowControl(source: { pause(): void; resume(): void }) {
  let behind = 0;
  let paused = false;
  return {
    sent(bytes: number) {
      behind += bytes;
      if (paused || behind <= MOST) return;
      paused = true;
      source.pause();
    },
    /** The page has drawn this many of the bytes. */
    taken(bytes: number) {
      behind -= bytes;
      if (!paused || behind > LEAST) return;
      paused = false;
      source.resume();
    },
  };
}
