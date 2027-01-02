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

import { createHash } from 'node:crypto';
import { realpathSync } from 'node:fs';
import process from 'node:process';

/** The same name for every path to one directory: links, junctions, drives and letter case are resolved. */
export function directoryKey(directory: string, resolve: (path: string) => string = realpathSync.native): string {
  let path: string;
  try {
    path = resolve(directory);
  } catch {
    // Some virtual drives on Windows cannot say what a path resolves to.
    path = process.platform === 'win32' ? directory.toLowerCase() : directory;
  }
  return createHash('sha256').update(path).digest('hex').slice(0, 16);
}
