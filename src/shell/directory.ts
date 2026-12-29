// Which directory a terminal is in, so that a new one opened from it starts there (requirements 3.2).
import { execFile } from 'node:child_process';
import { statSync } from 'node:fs';
import { readlink } from 'node:fs/promises';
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

/** The working directory of a process; null where it cannot be read, which is always on Windows. */
export async function processDirectory(pid: number): Promise<string | null> {
  if (process.platform === 'linux') return readlink(`/proc/${pid}/cwd`).catch(() => null);
  if (process.platform !== 'darwin') return null;
  return new Promise((resolve) => {
    execFile('/usr/sbin/lsof', ['-a', '-p', String(pid), '-d', 'cwd', '-Fn'], { timeout: 2000 }, (_, output) => resolve(/^n(\/.*)$/m.exec(output)?.[1] ?? null));
  });
}

/** The first of the candidates that is a directory. */
export function firstDirectory(...candidates: (string | null | undefined)[]): string | undefined {
  return candidates.find((path): path is string => {
    try {
      return Boolean(path) && statSync(path!).isDirectory();
    } catch {
      return false;
    }
  });
}
