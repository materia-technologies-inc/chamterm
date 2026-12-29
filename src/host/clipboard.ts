import { clipboard, ipcMain } from 'electron';
import type { Host } from '../ui/host.ts';

/** Answers the page's calls for the clipboard. */
export function serveClipboard(): void {
  ipcMain.handle('clipboard:read', async (): ReturnType<Host['readClipboard']> => {
    const [text, image] = await Promise.all([clipboard.readText(), clipboard.has('image/png')]);
    return { text, image };
  });
  ipcMain.handle('clipboard:copy', (_, text: string) => clipboard.writeText(text));
}
