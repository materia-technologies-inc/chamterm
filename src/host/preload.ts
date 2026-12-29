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

/** How src/host/window.ts hands the page what it needs from the start. */
const INSTANCE = '--chamterm-instance=';
const { directory, groupName } = JSON.parse(decodeURIComponent(process.argv.find((arg) => arg.startsWith(INSTANCE))!.slice(INSTANCE.length))) as Pick<Host, 'directory' | 'groupName'>;

const bridge: Host = {
  platform: process.platform as Host['platform'],
  directory,
  groupName,
  startTerminal: (id, cols, rows, from) => ipcRenderer.invoke('terminal:start', id, cols, rows, from),
  placesOf: (terminals) => ipcRenderer.invoke('terminal:places', terminals),
  countBusy: (ids) => ipcRenderer.invoke('terminal:busy', ids),
  closeTerminal: (id) => {
    forget(id);
    ipcRenderer.send('terminal:close', id);
  },
  onTerminalEnded: (id, listener) => void endings.set(id, listener),
  writeTerminal: (id, data) => ipcRenderer.send('terminal:write', id, data),
  resizeTerminal: (id, cols, rows) => ipcRenderer.send('terminal:resize', id, cols, rows),
  onTerminalOutput: (id, listener) => void listeners.set(id, listener),
  terminalOutputTaken: (id, bytes) => ipcRenderer.send('terminal:taken', id, bytes),
  readClipboard: () => ipcRenderer.invoke('clipboard:read'),
  copyText: (text) => ipcRenderer.invoke('clipboard:copy', text),
  notify: (id, title, text) => ipcRenderer.invoke('notification:show', id, title, text),
  onNotificationClicked: (listener) => void ipcRenderer.on('notification:clicked', (_, id: number) => listener(id)),
  openLink: (url) => ipcRenderer.invoke('link:open', url),
};
contextBridge.exposeInMainWorld('chamterm', bridge);
