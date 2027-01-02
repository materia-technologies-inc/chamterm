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

import { app, dialog } from 'electron';
import { hasConsole, startedFromDesktop } from './desktop.ts';
import { startDetached } from './detach.ts';
import { type Answer, askInstance, listen, question, refusal } from './elevation.ts';
import { APP_ID } from './identity.ts';
import { claimDirectory, type HandedOver, isElevated, layoutPath, noticePath, useNoDirectory } from './instance.ts';
import { directoryAt, type Launch, LaunchError, parseLaunch } from './launch.ts';
import { forgetLayout } from '../shell/layout.ts';
import { serveClipboard } from './clipboard.ts';
import { setMenu } from './menu.ts';
import { blockNetwork } from './network.ts';
import { endTerminals, runningPrograms } from './terminal.ts';
import { bringToFront, openWindow } from './window.ts';

// Electron's own arguments are the program and, when it is not packaged, the app's directory.
const args = process.argv.slice(app.isPackaged ? 1 : 2);
const startAgain = (launch: Launch, itsArgs: string[]) => startDetached(launch, itsArgs, app.isPackaged ? null : app.getAppPath());

/** Asks for the directory to open; null when the person cancels. */
async function pickDirectory(): Promise<string | null> {
  for (;;) {
    const { canceled, filePaths: [picked] } = await dialog.showOpenDialog({
      title: 'Open a directory in ChamTerm',
      message: 'Open a directory in ChamTerm',
      buttonLabel: 'Open',
      defaultPath: app.getPath('home'),
      properties: ['openDirectory', 'createDirectory'],
    });
    if (canceled || !picked) return null;
    try {
      return directoryAt(picked);
    } catch (error) {
      dialog.showErrorBox('ChamTerm cannot open this directory', (error as Error).message);
    }
  }
}

/** Shows the picker, and starts ChamTerm in the directory chosen: this process cannot take its data folder anymore. */
async function pickAndStart(launch: Launch): Promise<void> {
  useNoDirectory();
  await app.whenReady();
  const directory = await pickDirectory();
  if (directory !== null) startAgain({ ...launch, directory }, args);
  app.quit();
}

/** The window of this instance, once it is open. */
let instance: Awaited<ReturnType<typeof openWindow>> | undefined;

/** Ends this launch for the instance in its directory, or starts ChamTerm again there once that one has closed for it. */
async function yieldTo(launch: Launch, directory: string, elevated: boolean): Promise<void> {
  const outcome = askInstance(noticePath(), elevated, launch.forgetLayout);
  // The data folder is the other instance's.
  useNoDirectory();
  const what = await outcome;
  if (what === 'open') startAgain({ ...launch, directory }, args);
  else if (what !== 'end') {
    await app.whenReady();
    dialog.showErrorBox('ChamTerm cannot open here', refusal(directory, elevated, what));
  }
  app.exit(what === 'end' || what === 'open' ? 0 : 1);
}

/** Asks whether to close this instance for one that runs with other rights. */
async function askToClose({ window, layout }: Awaited<ReturnType<typeof openWindow>>, directory: string, elevated: boolean, forgetLayout: boolean): Promise<boolean> {
  bringToFront(window);
  const { response } = await dialog.showMessageBox(window, {
    type: 'question',
    title: 'ChamTerm',
    ...question(directory, elevated, await runningPrograms(), !layout.forgotten && !forgetLayout),
    buttons: ['Close and reopen', 'Keep open'],
    defaultId: 1,
    cancelId: 1,
    noLink: true,
  });
  return response === 0;
}

/** Opens the window on a directory, or brings the window that is open on it to the front. */
async function openInstance(launch: Launch, directory: string): Promise<void> {
  const elevated = isElevated();
  if (!claimDirectory(directory, { args, forgetLayout: launch.forgetLayout, elevated })) {
    return process.platform === 'win32' ? yieldTo(launch, directory, elevated) : app.exit(0);
  }
  if (launch.forgetLayout) forgetLayout(layoutPath());

  let closed = false;
  let next: string[] | undefined;
  app.on('second-instance', (_event, _argv, _cwd, data) => {
    const other = data as HandedOver;
    // It asks at the pipe.
    if (other.elevated !== elevated) return;
    // Too late to show the window, while its shells still end: the launch gets an instance of its own after this one.
    if (closed) next = other.args;
    else if (instance) {
      if (other.forgetLayout) instance.layout.forget();
      bringToFront(instance.window);
    }
  });
  let asking: Promise<boolean> | undefined;
  async function asked(forgetLayout: boolean, answer: (answer: Answer) => void): Promise<void> {
    if (closed) return answer('closes');
    answer('asks');
    const opened = await opening;
    asking ??= askToClose(opened, directory, !elevated, forgetLayout).finally(() => { asking = undefined; });
    // The window can also be closed while it asks.
    if (!await asking && !closed) return answer('stays');
    answer('closes');
    app.quit();
  }
  if (process.platform === 'win32') listen(noticePath(), elevated, (...request) => void asked(...request));
  app.on('window-all-closed', () => { closed = true; });
  app.on('quit', () => {
    if (!next) return;
    app.releaseSingleInstanceLock();
    startAgain({ ...launch, directory }, next);
  });

  const opening = app.whenReady().then(() => openWindow(directory, layoutPath()));
  instance = await opening;
}

// startDetached's, and not for the programs in the terminals.
delete process.env.ELECTRON_NO_ATTACH_CONSOLE;
app.setAppUserModelId(APP_ID);
blockNetwork();
setMenu();
serveClipboard();
app.on('window-all-closed', () => app.quit());
// ChamTerm ends once its shells have, so that it leaves no program behind. Before that they say where they are.
let ended = false;
app.on('will-quit', (event) => {
  if (ended || !instance) return;
  event.preventDefault();
  void instance.layout.finish().then(endTerminals).finally(() => {
    ended = true;
    app.quit();
  });
});

try {
  const launch = parseLaunch(args);
  // Electron joins the console of the shell that started it. Ctrl+C there, or closing that terminal, would end ChamTerm.
  if (hasConsole()) {
    startAgain(launch, args);
    app.exit(0);
  } else if (launch.directory === null && startedFromDesktop()) void pickAndStart(launch);
  else void openInstance(launch, launch.directory ?? process.cwd());
} catch (error) {
  if (!(error instanceof LaunchError)) throw error;
  process.stderr.write(`chamterm: ${error.message}\n`);
  app.exit(1);
}
