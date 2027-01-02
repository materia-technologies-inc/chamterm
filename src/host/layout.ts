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

import type { BrowserWindow } from 'electron';
import { forgetLayout, readLayout, writeLayout } from '../shell/layout.ts';
import type { Layout, OpenTerminal } from '../ui/host.ts';
import type { DirectoriesOf } from './terminal.ts';

/** How long changes gather before they are written. */
const GATHER_MS = 500;

/** How long the last layout may take: a directory on a network that is gone answers late. */
const FINISH_MS = 5000;

export type KeptLayout = {
  /** Clears the saved layout, and saves none from now on. */
  forget(): void;
  /** Whether it was forgotten. */
  readonly forgotten: boolean;
  /** Saves the layout as it is at the end, while the shells still run and can say where they are. */
  finish(): Promise<void>;
};

/**
 * Gives the page the layout saved in the file, and saves each one that it has after that. Not only at the end: Windows
 * ends ChamTerm without a word when the machine restarts.
 */
export function serveLayout(window: BrowserWindow, path: string, directoriesOf: DirectoriesOf): KeptLayout {
  const page = window.webContents;
  const saved = readLayout(path);
  let latest: Layout<OpenTerminal> | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  /** Counts the writes, of which only the last one counts. */
  let turn = 0;
  let forgotten = false;
  let systemEnds = false;

  async function write(): Promise<void> {
    clearTimeout(timer);
    timer = undefined;
    const mine = ++turn;
    if (!latest) return;
    const { selected, groups } = latest;
    const directories = await directoriesOf(groups.flatMap(({ terminals }) => terminals.map(({ origin }) => origin)));
    if (mine !== turn) return;
    try {
      writeLayout(path, { selected, groups: groups.map((group) => ({ ...group, terminals: group.terminals.map(({ name, shell }) => ({ name, shell, directory: directories.shift()! })) })) });
    } catch (error) {
      console.error(`chamterm: the layout is not saved: ${(error as Error).message}`);
    }
  }

  function clear(): void {
    clearTimeout(timer);
    timer = undefined;
    turn++;
    forgetLayout(path);
  }

  page.ipc.on('layout:saved', (event) => { event.returnValue = saved; });
  page.ipc.handle('layout:keep', (_, layout: Layout<OpenTerminal> | null) => {
    latest = layout;
    // The shells end one by one with the system, and the layout is not to go with them.
    if (forgotten || systemEnds) return;
    if (layout) timer ??= setTimeout(() => void write(), GATHER_MS);
    else clear();
  });
  const forget = () => {
    forgotten = true;
    clear();
  };
  page.ipc.handle('layout:forget', forget);

  // Windows only.
  window.on('query-session-end', () => {
    if (timer) void write();
    systemEnds = true;
  });
  // The user is back: another program has kept the system from ending.
  window.on('focus', () => {
    if (!systemEnds) return;
    systemEnds = false;
    if (!forgotten) void write();
  });

  return {
    forget,
    get forgotten() { return forgotten; },
    async finish() {
      if (forgotten || systemEnds) return;
      await Promise.race([write(), new Promise((resolve) => { setTimeout(resolve, FINISH_MS); })]);
    },
  };
}
