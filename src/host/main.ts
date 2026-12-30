import { app, dialog } from 'electron';
import { hasConsole, startedFromDesktop } from './desktop.ts';
import { startDetached } from './detach.ts';
import { answerAt, awaitAnswer, question, refusal, respond } from './elevation.ts';
import { APP_ID } from './identity.ts';
import { claimDirectory, type HandedOver, isElevated, layoutPath, useNoDirectory } from './instance.ts';
import { directoryAt, type Launch, LaunchError, parseLaunch } from './launch.ts';
import { forgetLayout } from '../shell/layout.ts';
import { serveClipboard } from './clipboard.ts';
import { setMenu } from './menu.ts';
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

/** Ends this launch as the instance in its directory says, or starts ChamTerm again there once that one has closed. */
async function followInstance(launch: Launch, directory: string, elevated: boolean, { outcome }: ReturnType<typeof awaitAnswer>): Promise<void> {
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
async function askToClose({ window, layout }: Awaited<ReturnType<typeof openWindow>>, directory: string, other: HandedOver): Promise<boolean> {
  bringToFront(window);
  const { response } = await dialog.showMessageBox(window, {
    type: 'question',
    title: 'ChamTerm',
    ...question(directory, other.elevated, await runningPrograms(), !layout.forgotten && !other.forgetLayout),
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
  const answer = process.platform === 'win32' ? awaitAnswer() : undefined;
  if (!claimDirectory(directory, { args, forgetLayout: launch.forgetLayout, elevated, ...(answer ? { pipe: answer.pipe } : {}) })) {
    return answer ? followInstance(launch, directory, elevated, answer) : app.exit(0);
  }
  answer?.close();
  if (launch.forgetLayout) forgetLayout(layoutPath());

  let closed = false;
  let next: string[] | undefined;
  let asking: Promise<boolean> | undefined;
  app.on('second-instance', async (_event, _argv, _cwd, data) => {
    const other = data as HandedOver;
    const answer = other.pipe === undefined ? () => {} : answerAt(other.pipe);
    const response = respond(other, { elevated, ending: closed });
    if (response === 'close') return answer('closes');
    if (response === 'ask') {
      answer('asks');
      const opened = await opening;
      asking ??= askToClose(opened, directory, other).finally(() => { asking = undefined; });
      // The window can also be closed while it asks.
      if (!await asking && !closed) return answer('stays');
      answer('closes');
      return app.quit();
    }
    // Too late to show the window, while its shells still end: the launch gets an instance of its own after this one.
    if (response === 'succeed') next = other.args;
    else if (instance) {
      if (other.forgetLayout) instance.layout.forget();
      bringToFront(instance.window);
    }
    answer('stays');
  });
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
