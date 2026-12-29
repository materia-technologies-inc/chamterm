import { app, dialog } from 'electron';
import { hasConsole, startedFromDesktop } from './desktop.ts';
import { startDetached } from './detach.ts';
import { APP_ID } from './identity.ts';
import { directoryAt, type Launch, LaunchError, parseLaunch } from './launch.ts';
import { setMenu } from './menu.ts';
import { endTerminals } from './terminal.ts';
import { openWindow } from './window.ts';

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

async function start({ directory }: Launch): Promise<void> {
  await app.whenReady();
  const chosen = directory ?? (startedFromDesktop() && process.cwd() === "" ? await pickDirectory() : process.cwd());
  if (chosen === null) app.quit();
  else openWindow(chosen);
}

// startDetached's, and not for the programs in the terminals.
delete process.env.ELECTRON_NO_ATTACH_CONSOLE;
app.setAppUserModelId(APP_ID);
setMenu();
app.on('window-all-closed', () => app.quit());
// ChamTerm ends once its shells have, so that it leaves no program behind.
app.on('will-quit', (event) => {
  const ending = endTerminals();
  if (!ending) return;
  event.preventDefault();
  void ending.then(() => app.quit());
});

try {
  // Electron's own arguments are the program and, when it is not packaged, the app's directory.
  const args = process.argv.slice(app.isPackaged ? 1 : 2);
  const launch = parseLaunch(args);
  // Electron joins the console of the shell that started it. Ctrl+C there, or closing that terminal, would end ChamTerm.
  if (hasConsole()) {
    startDetached(launch, args, app.isPackaged ? null : app.getAppPath());
    app.exit(0);
  } else void start(launch);
} catch (error) {
  if (!(error instanceof LaunchError)) throw error;
  process.stderr.write(`chamterm: ${error.message}\n`);
  app.exit(1);
}
