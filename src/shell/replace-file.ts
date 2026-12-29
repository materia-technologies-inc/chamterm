import { mkdirSync, realpathSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import process from 'node:process';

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
  renameSync(next, target);
}
