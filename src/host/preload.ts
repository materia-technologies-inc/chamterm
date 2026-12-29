// The page's only way to the host. The page is sandboxed, so this is built as one CommonJS file.
import { contextBridge, ipcRenderer } from 'electron';
import type { Host } from '../ui/host.ts';

const listeners = new Map<number, (bytes: Uint8Array) => void>();
const endings = new Map<number, () => void>();
ipcRenderer.on('terminal:output', (_, id: number, bytes: Uint8Array) => listeners.get(id)?.(bytes));
ipcRenderer.on('terminal:ended', (_, id: number) => {
  const ended = endings.get(id);
  forget(id);
  ended?.();
});

function forget(id: number): void {
  listeners.delete(id);
  endings.delete(id);
}

/** How src/host/window.ts hands the page the name of the directory. */
const DIRECTORY = '--chamterm-directory=';

const bridge: Host = {
  platform: process.platform as Host['platform'],
  directory: decodeURIComponent(process.argv.find((arg) => arg.startsWith(DIRECTORY))?.slice(DIRECTORY.length) ?? ''),
  startTerminal: (id, cols, rows, from) => ipcRenderer.invoke('terminal:start', id, cols, rows, from),
  closeTerminal: (id) => {
    forget(id);
    ipcRenderer.send('terminal:close', id);
  },
  onTerminalEnded: (id, listener) => void endings.set(id, listener),
  writeTerminal: (id, data) => ipcRenderer.send('terminal:write', id, data),
  resizeTerminal: (id, cols, rows) => ipcRenderer.send('terminal:resize', id, cols, rows),
  onTerminalOutput: (id, listener) => void listeners.set(id, listener),
  terminalOutputTaken: (id, bytes) => ipcRenderer.send('terminal:taken', id, bytes),
  openLink: (url) => ipcRenderer.invoke('link:open', url),
};
contextBridge.exposeInMainWorld('chamterm', bridge);
