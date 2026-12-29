// One instance per launch directory (requirements 3.1). Each has a data folder of its own, named from its directory, and
// Electron's instance lock belongs to that folder: the system frees it when an instance crashes.
import { mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import process from 'node:process';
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
 * Takes a directory for this instance. False when another instance has it, which is then told: it hears
 * `second-instance`, with `args`. Before Electron is ready, since Chromium then opens the data folder.
 */
export function claimDirectory(directory: string, args: string[]): boolean {
  useFolder(join('instances', directoryKey(directory)));
  return app.requestSingleInstanceLock({ args });
}
