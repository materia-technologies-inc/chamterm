/**
 * @license
 * Copyright 2026 - 2027 Materia Technologies, Inc.
 *
 * SPDX-License-Identifier: MIT
 */

// The page's only way to the main process: these five calls, and nothing else of Node or Electron.
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("chamterm", {
  start: (rows, cols) => ipcRenderer.invoke("pty:start", rows, cols),
  write: (data) => ipcRenderer.send("pty:write", data),
  resize: (rows, cols) => ipcRenderer.send("pty:resize", rows, cols),
  onData: (listener) => ipcRenderer.on("pty:data", (_event, data) => listener(data)),
  openLink: (url) => ipcRenderer.invoke("link:open", url),
});
