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
const { directory, elevated, groupName, config } = JSON.parse(decodeURIComponent(process.argv.find((arg) => arg.startsWith(INSTANCE))!.slice(INSTANCE.length))) as Pick<Host, 'directory' | 'elevated' | 'groupName' | 'config'>;

const bridge: Host = {
  saved: ipcRenderer.sendSync('layout:saved') as Host['saved'],
  keepLayout: (layout) => ipcRenderer.invoke('layout:keep', layout),
  forgetLayout: () => ipcRenderer.invoke('layout:forget'),
  platform: process.platform as Host['platform'],
  directory,
  elevated,
  groupName,
  config,
  onConfigChanged: (listener) => void ipcRenderer.on('config:changed', (_, changed: Host['config']) => listener(changed)),
  setConfig: (changes) => ipcRenderer.invoke('config:set', changes),
  openConfig: () => ipcRenderer.invoke('config:open'),
  onNewerVersion: (listener) => {
    ipcRenderer.on('update:newer', (_, version: string | null) => listener(version));
    void ipcRenderer.invoke('update:newer').then((version: string | null) => { if (version) listener(version); });
  },
  shells: () => ipcRenderer.invoke('shells'),
  startTerminal: (id, cols, rows, from, shell) => ipcRenderer.invoke('terminal:start', id, cols, rows, from, shell),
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
