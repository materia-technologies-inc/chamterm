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

// What the command line asks for: chamterm [--forget-layout] [path] (requirements 3.1 and 3.8).
import { opendirSync } from 'node:fs';
import { homedir } from 'node:os';
import { posix, win32 } from 'node:path';

export type Launch = {
  /** The absolute path of the directory asked for; null when none was. */
  directory: string | null;
  /** Clears the directory's saved layout (step 1.13). */
  forgetLayout: boolean;
};

/** A mistake in the command line, in words for the person who typed it. */
export class LaunchError extends Error {}

/**
 * Chromium's own options, which only the checks in a real window use, and an AppImage's starter: that turns the sandbox off
 * where the system does not let a program have one.
 */
export const isChromiumOption = (arg: string) => /^--(remote-debugging-port=|user-data-dir=|no-sandbox$)/.test(arg);

const USAGE = 'usage: chamterm [--forget-layout] [path]';

/** Where the command line is read, so that a test can stand in for it. */
export type Place = { platform: NodeJS.Platform; cwd: string; home: string; open(directory: string): void };

/** Throws unless the directory is there and can be read. */
const open = (directory: string) => opendirSync(directory).closeSync();

const here = (): Place => ({ platform: process.platform, cwd: process.cwd(), home: homedir(), open });

/** Reads the arguments after the program's own; throws a LaunchError. */
export function parseLaunch(args: string[], place: Place = here()): Launch {
  const paths: string[] = [];
  let forgetLayout = false;
  let optionsEnded = false;
  for (const arg of args) {
    if (optionsEnded || !arg.startsWith('-')) paths.push(arg);
    else if (arg === '--') optionsEnded = true;
    else if (arg === '--forget-layout') forgetLayout = true;
    else if (!isChromiumOption(arg)) throw new LaunchError(`there is no option ${arg}\n${USAGE}`);
  }
  if (paths.length > 1) throw new LaunchError(`one path at a time, not ${paths.length}; put quotes around a path with spaces\n${USAGE}`);
  return { directory: paths.length ? directoryAt(paths[0]!, place) : null, forgetLayout };
}

/** The absolute path of a directory that is there and can be read; throws a LaunchError. */
export function directoryAt(path: string, { platform, cwd, home, open }: Place = here()): string {
  const { resolve } = platform === 'win32' ? win32 : posix;
  // "D:\my code\" reaches a program on Windows with its last quote and without its last backslash.
  let typed = platform === 'win32' ? path.replace(/"$/, '') : path;
  if (typed === '') throw new LaunchError('the path is empty');
  // cmd does not know ~, and no shell expands it inside quotes.
  if (typed === '~' || typed.startsWith('~/') || (platform === 'win32' && typed.startsWith('~\\'))) typed = resolve(home, `.${typed.slice(1)}`);
  const directory = resolve(cwd, typed);
  try {
    open(directory);
  } catch (error) {
    const reasons: Record<string, string> = { ENOENT: 'there is no directory', ENOTDIR: 'this is not a directory:', EACCES: 'no permission to read', EPERM: 'no permission to read' };
    throw new LaunchError(`${reasons[(error as NodeJS.ErrnoException).code ?? ''] ?? 'cannot open'} ${directory}`);
  }
  return directory;
}
