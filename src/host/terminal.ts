import { ipcMain, shell, type WebContents } from 'electron';
import { batch } from '../shell/batch.ts';
import { flowControl } from '../shell/flow.ts';
import { shellProfiles } from '../shell/profiles.ts';
import { type Session, startSession } from '../shell/session.ts';
import { mayOpen } from './links.ts';

const running = new Set<Session>();

type Terminal = { session?: Session; size: [number, number]; flow: ReturnType<typeof flowControl> };

/** Answers the page's calls (src/ui/host.ts) with shells in `cwd`, and calls `ended` when the last of them has ended. */
export function serveTerminals(page: WebContents, cwd: string, ended: () => void): void {
  const terminals = new Map<number, Terminal>();

  async function start(id: number, terminal: Terminal): Promise<void> {
    const [profile] = await shellProfiles();
    if (!profile) throw new Error('no shell is installed');
    const output = batch((bytes) => {
      if (page.isDestroyed()) return;
      page.send('terminal:output', id, bytes);
      terminal.flow.sent(bytes.length);
    });
    const [cols, rows] = terminal.size;
    const session = startSession({ shell: profile, cwd, cols, rows, output: output.add });
    terminal.session = session;
    running.add(session);
    void session.exited.then(() => {
      running.delete(session);
      output.flush();
      terminals.delete(id);
      if (terminals.size === 0) ended();
    });
  }

  page.ipc.handle('terminal:start', async (_, id: number, cols: number, rows: number) => {
    if (terminals.has(id)) throw new Error(`terminal ${id} has started already`);
    const terminal: Terminal = {
      size: [cols, rows],
      flow: flowControl({ pause: () => terminal.session?.pause(), resume: () => terminal.session?.resume() }),
    };
    terminals.set(id, terminal);
    try {
      await start(id, terminal);
    } catch (error) {
      terminals.delete(id);
      throw error;
    }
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
}

ipcMain.handle('link:open', (_, url: string) => {
  if (!mayOpen(url)) throw new Error(`only http and https links open, not ${JSON.stringify(url)}`);
  return shell.openExternal(url);
});

/** Ends every shell still running and the programs in it; null when there is none. */
export function endTerminals(): Promise<unknown> | null {
  return running.size === 0 ? null : Promise.all([...running].map((session) => session.end()));
}
