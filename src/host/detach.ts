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

// Starts ChamTerm apart from the shell that asked for it.
import { spawn } from 'node:child_process';
import process from 'node:process';
import { appImage } from '../shell/app-image.ts';
import { isChromiumOption, type Launch } from './launch.ts';

/**
 * Starts ChamTerm again in a process that belongs to no console or terminal, with what the command line asked for.
 * `app` is the app's directory when Electron is not packaged.
 */
export function startDetached({ directory, forgetLayout }: Launch, args: string[], app: string | null): void {
  const { ELECTRON_RUN_AS_NODE: _, ...env } = process.env;
  // The files inside an AppImage are gone once the process that mounted them has ended.
  spawn(appImage(process.env)?.file ?? process.execPath, [
    ...(app === null ? [] : [app]),
    ...args.filter(isChromiumOption),
    ...(forgetLayout ? ['--forget-layout'] : []),
    '--',
    directory ?? process.cwd(),
  ], { detached: true, stdio: 'ignore', env: { ...env, ELECTRON_NO_ATTACH_CONSOLE: '1' } }).unref();
}
