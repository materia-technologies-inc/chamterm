/**
 * @license
 * Copyright 2026 - 2027 Materia Technologies, Inc.
 *
 * SPDX-License-Identifier: MIT
 */

/*
 *  2026-12-29  Mark Stega & Claude
 *              Created
 */

import { mkdirSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import process from 'node:process';

/** How often, and how many ms apart, Windows is asked again to replace a file that another program reads. */
const TRIES = 25;
const PAUSE_MS = 20;

/**
 * Writes all of a file at once, so that another instance never reads half of it, and a loss of power leaves the old one
 * or the new. A link, as to a user's dotfiles, stays one.
 */
export function replaceFile(path: string, text: string): void {
  mkdirSync(dirname(path), { recursive: true });
  let target = path;
  try {
    target = realpathSync(path);
  } catch {
    // There is none yet.
  }
  const next = `${target}.${process.pid}`;
  writeFileSync(next, text, { flush: true });
  for (let tries = 1; ; tries++) {
    try {
      return renameSync(next, target);
    } catch (error) {
      // Windows does not replace a file while a virus scanner, a backup or another instance has it open.
      if (process.platform === 'win32' && tries < TRIES && /^(EPERM|EACCES|EBUSY)$/.test((error as NodeJS.ErrnoException).code ?? '')) {
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, PAUSE_MS);
        continue;
      }
      rmSync(next, { force: true });
      throw error;
    }
  }
}
