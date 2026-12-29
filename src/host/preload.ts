// The page's only way to the host. The page is sandboxed, so this is built as one CommonJS file.
import { contextBridge, ipcRenderer } from 'electron';
import type { Host } from '../ui/host.ts';

const listeners = new Map<number, (bytes: Uint8Array) => void>();
ipcRenderer.on('terminal:output', (_, id: number, bytes: Uint8Array) => listeners.get(id)?.(bytes));

const bridge: Host = {
  platform: process.platform as Host['platform'],
  startTerminal: (id, cols, rows) => ipcRenderer.invoke('terminal:start', id, cols, rows),
  writeTerminal: (id, data) => ipcRenderer.send('terminal:write', id, data),
  resizeTerminal: (id, cols, rows) => ipcRenderer.send('terminal:resize', id, cols, rows),
  onTerminalOutput: (id, listener) => void listeners.set(id, listener),
  terminalOutputTaken: (id, bytes) => ipcRenderer.send('terminal:taken', id, bytes),
  openLink: (url) => ipcRenderer.invoke('link:open', url),
};
contextBridge.exposeInMainWorld('chamterm', bridge);
