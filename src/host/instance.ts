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

// One instance per launch directory (requirements 3.1). Each has a data folder of its own, named from its directory, and
// Electron's instance lock belongs to that folder: the system frees it when an instance crashes.
import { mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import process from 'node:process';
import { DatabaseSync } from 'node:sqlite';
import { app } from 'electron';
import { directoryKey } from './directory-key.ts';

/** Where the data folders are: Chromium's caches, which belong to this machine and do not roam. */
function dataRoot(): string {
  // For the checks in a real window, which leave nothing in the user's own folders.
  const asked = app.commandLine.getSwitchValue('user-data-dir');
  if (asked) return asked;
  if (process.platform === 'win32') return join(process.env.LOCALAPPDATA ?? join(homedir(), 'AppData', 'Local'), 'chamterm');
  if (process.platform === 'darwin') return join(homedir(), 'Library', 'Application Support', 'chamterm');
  return join(process.env.XDG_STATE_HOME || join(homedir(), '.local', 'state'), 'chamterm');
}

function useFolder(name: string): void {
  const folder = join(dataRoot(), name);
  mkdirSync(folder, { recursive: true });
  app.setPath('userData', folder);
  app.setPath('sessionData', folder);
}

/** For the process that shows the directory picker, which belongs to no directory. */
export const useNoDirectory = () => useFolder('picker');

/**
 * Runs one launch's request for the instance lock at a time. On macOS and Linux, Chromium takes a lock whose owner does
 * not answer yet for one that a crash left behind, unless the owner is called Chrome, and two launches at the same
 * moment then both get it. SQLite locks the file, since Node cannot; the system frees that lock when a process ends.
 */
function oneAtATime<T>(folder: string, request: () => T): T {
  if (process.platform === 'win32') return request();
  let file: DatabaseSync | undefined;
  try {
    file = new DatabaseSync(join(folder, 'launch.lock'), { timeout: 30_000 });
    file.exec('BEGIN EXCLUSIVE');
  } catch {
    // A file system without locks, or an instance that does not answer: Chromium's own lock has to do.
  }
  try {
    return request();
  } finally {
    file?.close();
  }
}

/** What a launch tells the instance that has its directory. */
export type HandedOver = { args: string[]; forgetLayout: boolean; elevated: boolean };

/** Whether this process runs as administrator, on Windows. */
export const isElevated = () => process.platform === 'win32' && app.getAppMetrics().some(({ type, integrityLevel }) => type === 'Browser' && integrityLevel === 'high');

/** Where the layout is saved that the next instance here comes back with. Call it once the directory is claimed. */
export const layoutPath = () => join(app.getPath('userData'), 'layout.json');

/** Where all instances keep what the check for updates knows. */
export const updatesPath = () => join(dataRoot(), 'update-check.db');

/** Where an instance on Windows says which rights it has, and where a launch with others can ask it. */
export const noticePath = () => join(app.getPath('userData'), 'instance.json');

/**
 * Takes a directory for this instance. False when another instance has it, which is then told: it hears
 * `second-instance`, with `launch`. Before Electron is ready, since Chromium then opens the data folder.
 */
export function claimDirectory(directory: string, launch: HandedOver): boolean {
  useFolder(join('instances', directoryKey(directory)));
  return oneAtATime(app.getPath('userData'), () => app.requestSingleInstanceLock(launch));
}
