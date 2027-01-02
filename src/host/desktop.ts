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

// What started ChamTerm: a shell, which chose the working directory, or the desktop, which did not.
import { closeSync, fstatSync, openSync } from 'node:fs';

/** Whether the Start menu, the Dock, the Finder, a taskbar or another launcher started this process, and no shell. */
export function startedFromDesktop(): boolean {
  // The Finder and the Dock have launchd start an app.
  if (process.platform === 'darwin') return process.ppid === 1;
  // GLib, which GNOME and most launchers use, names the process that it starts.
  if (process.platform !== 'win32') return process.env.GIO_LAUNCHED_DESKTOP_FILE_PID === String(process.pid);
  // Electron joins the console of the shell that started it, unless the output is redirected. Redirected to NUL it
  // looks as it does from the desktop: `chamterm >NUL 2>&1` opens the picker, and `chamterm . >NUL 2>&1` does not.
  return !hasConsole() && !isRedirected(1) && !isRedirected(2);
}

/** Whether this process shares the console of the shell that started it, on Windows. */
export function hasConsole(): boolean {
  if (process.platform !== 'win32') return false;
  try {
    closeSync(openSync('\\\\.\\CONOUT$', 'r+'));
    return true;
  } catch {
    return false;
  }
}

/** Whether an output goes to a file or a pipe. */
function isRedirected(output: number): boolean {
  try {
    return !fstatSync(output).isCharacterDevice();
  } catch {
    return false;
  }
}
