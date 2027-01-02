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

// The `chamterm` command on macOS and Linux (src/host/chamterm.sh), run by Electron as plain Node: starts ChamTerm and
// gives the shell back its prompt, or says what is wrong with the command line. On Windows the command is ChamTerm.exe.
import { join } from 'node:path';
import process from 'node:process';
import { startDetached } from './detach.ts';
import { LaunchError, parseLaunch } from './launch.ts';

const args = process.argv.slice(2);
const root = join(import.meta.dirname, '..', '..');
try {
  startDetached(parseLaunch(args), args, root.endsWith('.asar') ? null : root);
} catch (error) {
  if (!(error instanceof LaunchError)) throw error;
  process.stderr.write(`chamterm: ${error.message}\n`);
  process.exitCode = 1;
}
