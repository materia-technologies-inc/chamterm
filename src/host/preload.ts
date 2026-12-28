// The page's only way to the host. The page is sandboxed, so this is built as one CommonJS file.
import { contextBridge, ipcRenderer } from 'electron';
import type { Host } from '../ui/host.ts';

const bridge: Host = {
  platform: process.platform as Host['platform'],
  startTerminal: (cols, rows) => ipcRenderer.invoke('terminal:start', cols, rows),
  writeTerminal: (data) => ipcRenderer.send('terminal:write', data),
  resizeTerminal: (cols, rows) => ipcRenderer.send('terminal:resize', cols, rows),
  onTerminalOutput: (listener) => void ipcRenderer.on('terminal:output', (_, bytes: Uint8Array) => listener(bytes)),
  terminalOutputTaken: (bytes) => ipcRenderer.send('terminal:taken', bytes),
  openLink: (url) => ipcRenderer.invoke('link:open', url),
};
contextBridge.exposeInMainWorld('chamterm', bridge);
