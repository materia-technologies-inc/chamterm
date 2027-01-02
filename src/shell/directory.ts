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

// Which directory a terminal is in, so that a new one opened from it starts there (requirements 3.2).
import { execFile } from 'node:child_process';
import { readlink, stat } from 'node:fs/promises';
import { hostname } from 'node:os';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

/**
 * The path in a shell's own report: the file: URL of OSC 7, or the plain path of OSC 9;9. Null for a directory on another
 * machine, where a shell in ssh is.
 */
export function reportedPath(report: string, machine = hostname(), platform: NodeJS.Platform = process.platform): string | null {
  if (!/^file:/i.test(report)) return report.replace(/^"(.*)"$/, '$1') || null;
  try {
    const url = new URL(report);
    if (![' ', 'localhost', machine.toLowerCase()].includes(url.hostname.toLowerCase() || ' ')) return null;
    url.hostname = '';
    return fileURLToPath(url, { windows: platform === 'win32' });
  } catch {
    return null;
  }
}

/** The working directories of processes, by process id; without those that cannot be read, which on Windows are all. */
export async function processDirectories(pids: number[]): Promise<Map<number, string>> {
  const found = new Map<number, string>();
  if (process.platform === 'linux') {
    await Promise.all(pids.map(async (pid) => {
      const path = await readlink(`/proc/${pid}/cwd`).catch(() => null);
      if (path) found.set(pid, path);
    }));
  } else if (process.platform === 'darwin' && pids.length > 0) {
    const output = await new Promise<string>((resolve) => {
      execFile('/usr/sbin/lsof', ['-a', '-p', pids.join(), '-d', 'cwd', '-Fpn'], { timeout: 2000 }, (_, text) => resolve(text));
    });
    for (const [, pid, path] of output.matchAll(/^p(\d+)\n(?:f.*\n)?n(\/.*)$/gm)) found.set(Number(pid), path!);
  }
  return found;
}

/** The first of the candidates that is a directory. One in WSL can take seconds to say so, while its distribution starts. */
export async function firstDirectory(...candidates: (string | null | undefined)[]): Promise<string | undefined> {
  for (const path of candidates) {
    if (path && await stat(path).then((found) => found.isDirectory(), () => false)) return path;
  }
  return undefined;
}
