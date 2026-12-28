import { ipcMain, shell, type WebContents } from 'electron';
import { batch } from '../shell/batch.ts';
import { flowControl } from '../shell/flow.ts';
import { shellProfiles } from '../shell/profiles.ts';
import { type Session, startSession } from '../shell/session.ts';
import { mayOpen } from './links.ts';

const running = new Set<Session>();

/** Answers the page's calls (src/ui/host.ts) with a shell in `cwd`, and calls `ended` when it has ended. */
export function serveTerminal(page: WebContents, cwd: string, ended: () => void): void {
  let session: Session | undefined;
  const flow = flowControl({ pause: () => session?.pause(), resume: () => session?.resume() });
  // Sent before the shell has started.
  let size: [number, number] | undefined;

  page.ipc.handle('terminal:start', async (_, cols: number, rows: number) => {
    if (session) throw new Error('the terminal has started already');
    const [profile] = await shellProfiles();
    if (!profile) throw new Error('no shell is installed');
    const output = batch((bytes) => {
      if (page.isDestroyed()) return;
      page.send('terminal:output', bytes);
      flow.sent(bytes.length);
    });
    const [startCols, startRows] = size ?? [cols, rows];
    const started = startSession({ shell: profile, cwd, cols: startCols, rows: startRows, output: output.add });
    session = started;
    running.add(started);
    void started.exited.then(() => {
      running.delete(started);
      output.flush();
      ended();
    });
  });
  page.ipc.on('terminal:write', (_, data: string | Uint8Array) => session?.write(data));
  page.ipc.on('terminal:taken', (_, bytes: number) => flow.taken(bytes));
  page.ipc.on('terminal:resize', (_, cols: number, rows: number) => {
    size = [cols, rows];
    session?.resize(cols, rows);
  });
}

ipcMain.handle('link:open', (_, url: string) => {
  if (!mayOpen(url)) throw new Error(`only http and https links open, not ${JSON.stringify(url)}`);
  return shell.openExternal(url);
});

/** Ends every shell still running and the programs in it; null when there is none. */
export function endTerminals(): Promise<unknown> | null {
  return running.size === 0 ? null : Promise.all([...running].map((session) => session.end()));
}
