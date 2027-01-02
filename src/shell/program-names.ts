/**
 * @license
 * Copyright 2026 - 2027 Materia Technologies, Inc.
 *
 * SPDX-License-Identifier: MIT
 */

/*
 *  2026-12-30  Mark Stega & Claude
 *              Created
 */

import { execFile } from 'node:child_process';
import { win32 } from 'node:path';
import process from 'node:process';

/** The names in what `tasklist /fo csv /nh` prints, in the order of the ids, each once: `node (2)` for two of them. */
export function namesIn(list: string, pids: number[]): string[] {
  const names = new Map([...list.matchAll(/^"([^"]*)","(\d+)"/gm)].map(([, name, pid]) => [Number(pid), name!.replace(/\.exe$/i, '')]));
  const counts = new Map<string, number>();
  for (const pid of pids) {
    const name = names.get(pid);
    if (name) counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  return [...counts].map(([name, count]) => count > 1 ? `${name} (${count})` : name);
}

/** The names of the programs with these process ids that still run. Windows only. */
export function programNames(pids: number[]): Promise<string[]> {
  if (pids.length === 0) return Promise.resolve([]);
  return new Promise((resolve) => {
    const tasklist = win32.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tasklist.exe');
    execFile(tasklist, ['/fo', 'csv', '/nh'], { windowsHide: true, timeout: 5000 }, (_, output) => resolve(namesIn(output, pids)));
  });
}
