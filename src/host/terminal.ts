/**
 * @license
 * Copyright 2026 - 2027 Materia Technologies, Inc.
 *
 * SPDX-License-Identifier: MIT
 */

/*
 *  2026-12-28  Mark Stega & Claude
 *              Created
 */

import { basename } from 'node:path';
import { ipcMain, shell, type WebContents } from 'electron';
import { batch } from '../shell/batch.ts';
import { firstDirectory, processDirectories, reportedPath } from '../shell/directory.ts';
import { flowControl } from '../shell/flow.ts';
import { programNames } from '../shell/program-names.ts';
import { shellProfiles } from '../shell/profiles.ts';
import { repositoryAt } from '../shell/repository.ts';
import { type Session, startSession } from '../shell/session.ts';
import type { Origin, Place, Shell, Start } from '../ui/host.ts';
import { mayOpen } from './links.ts';

const running = new Set<Session>();

type Terminal = { session?: Session; /** The one it starts in. */ directory?: string; size: [number, number]; flow: ReturnType<typeof flowControl> };

/** What to call a directory. A drive's root has no name but its path. */
export const placeAt = async (directory: string): Promise<Place> => ({ directory: basename(directory) || directory, repository: await repositoryAt(directory) });

/** Finds the directory that each terminal is in, or else started in. */
export type DirectoriesOf = (origins: Origin[]) => Promise<string[]>;

/** Answers the page's calls (src/ui/host.ts), with shells that start in `cwd` unless another terminal says otherwise. */
export function serveTerminals(page: WebContents, cwd: string): DirectoriesOf {
  const terminals = new Map<number, Terminal>();

  async function directoriesOf(origins: Origin[]): Promise<string[]> {
    const said = await Promise.all(origins.map(({ reported }) => firstDirectory(reported === undefined ? null : reportedPath(reported))));
    const pids = origins.map(({ id }) => terminals.get(id)?.session?.pid ?? 0);
    const read = await processDirectories(pids.filter((pid, i) => pid && !said[i]));
    return Promise.all(origins.map(async ({ id }, i) => said[i] ?? await firstDirectory(read.get(pids[i]!), terminals.get(id)?.directory) ?? cwd));
  }

  async function whereToStart(from?: Start): Promise<string> {
    if (!from) return cwd;
    return 'directory' in from ? await firstDirectory(from.directory) ?? cwd : (await directoriesOf([from]))[0]!;
  }

  async function start(id: number, terminal: Terminal, from?: Start, shellId?: string): Promise<Shell> {
    // What a layout saved before the shell runs says of it.
    if (from && 'directory' in from) terminal.directory = from.directory;
    const [profiles, directory] = await Promise.all([shellProfiles(), whereToStart(from)]);
    terminal.directory = directory;
    const profile = profiles.find((each) => each.id === shellId) ?? profiles[0];
    if (!profile) throw new Error('no shell is installed');
    const shell = { id: profile.id, name: profile.name };
    // Closed before its shell was found, alone or with the window.
    if (page.isDestroyed() || terminals.get(id) !== terminal) return shell;
    const output = batch((bytes) => {
      if (page.isDestroyed() || terminals.get(id) !== terminal) return;
      page.send('terminal:output', id, bytes);
      terminal.flow.sent(bytes.length);
    });
    const [cols, rows] = terminal.size;
    const session = startSession({ shell: profile, cwd: directory, cols, rows, output: output.add });
    terminal.session = session;
    running.add(session);
    void session.exited.then(() => {
      running.delete(session);
      output.flush();
      if (terminals.get(id) !== terminal) return;
      terminals.delete(id);
      if (!page.isDestroyed()) page.send('terminal:ended', id);
    });
    return shell;
  }

  page.ipc.handle('terminal:start', async (_, id: number, cols: number, rows: number, from?: Start, shellId?: string) => {
    if (terminals.has(id)) throw new Error(`terminal ${id} has started already`);
    const terminal: Terminal = {
      size: [cols, rows],
      flow: flowControl({ pause: () => terminal.session?.pause(), resume: () => terminal.session?.resume() }),
    };
    terminals.set(id, terminal);
    try {
      return await start(id, terminal, from, shellId);
    } catch (error) {
      terminals.delete(id);
      throw error;
    }
  });
  page.ipc.handle('terminal:places', async (_, origins: Origin[]) => Promise.all((await directoriesOf(origins)).map(placeAt)));
  page.ipc.handle('terminal:busy', async (_, ids: number[]) => {
    const busy = await Promise.all(ids.map((id) => terminals.get(id)?.session?.busy()));
    return busy.filter(Boolean).length;
  });
  page.ipc.on('terminal:close', (_, id: number) => {
    const session = terminals.get(id)?.session;
    terminals.delete(id);
    void session?.end();
  });
  page.ipc.on('terminal:write', (_, id: number, data: string | Uint8Array) => terminals.get(id)?.session?.write(data));
  page.ipc.on('terminal:taken', (_, id: number, bytes: number) => terminals.get(id)?.flow.taken(bytes));
  page.ipc.on('terminal:resize', (_, id: number, cols: number, rows: number) => {
    const terminal = terminals.get(id);
    if (!terminal) return;
    // Kept for a shell that has not started yet.
    terminal.size = [cols, rows];
    terminal.session?.resize(cols, rows);
  });
  return directoriesOf;
}

ipcMain.handle('link:open', (_, url: string) => {
  if (!mayOpen(url)) throw new Error(`only http and https links open, not ${JSON.stringify(url)}`);
  return shell.openExternal(url);
});

/** The names of the programs that run in the terminals, besides their shells. Windows only. */
export async function runningPrograms(): Promise<string[]> {
  return programNames((await Promise.all([...running].map((session) => session.programs()))).flat());
}

/** Ends every shell still running and the programs in it; null when there is none. */
export function endTerminals(): Promise<unknown> | null {
  return running.size === 0 ? null : Promise.all([...running].map((session) => session.end()));
}
