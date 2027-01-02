/**
 * @license
 * Copyright 2026 - 2027 Materia Technologies, Inc.
 *
 * SPDX-License-Identifier: MIT
 */

// ChamTerm on Electron, proof of concept: the main process. One window per process, one shell per window.
//
// The shell runs in node-pty here, in the main process. The page talks to it only through preload.cjs, and has no
// Node access of its own.
import { app, BrowserWindow, ipcMain, shell } from "electron";
import pty from "node-pty";
import { lstatSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const MAX_MESSAGE = 64 * 1024;

/** Whether a file is there. lstat, because PowerShell 7 from the Microsoft Store is an app execution alias, which
 * Node's existsSync reports as missing: the spike then started Windows PowerShell 5.1, which loses typed euro signs. */
function present(file) {
  try {
    lstatSync(file);
    return true;
  } catch {
    return false;
  }
}

/** The user's shell: pwsh, else Windows PowerShell, on Windows; the login shell on macOS and Linux. */
function userShell() {
  if (process.platform === "win32") {
    for (const dir of (process.env.PATH ?? "").split(path.delimiter)) {
      if (dir && present(path.join(dir, "pwsh.exe"))) return { file: path.join(dir, "pwsh.exe"), args: ["-NoLogo"] };
    }
    return { file: "powershell.exe", args: ["-NoLogo"] };
  }
  return { file: process.env.SHELL || "/bin/zsh", args: ["-l"] };
}

/** Only `http` and `https` links with a host leave for the browser. */
function mayOpen(url) {
  try {
    const parsed = new URL(url);
    return (parsed.protocol === "http:" || parsed.protocol === "https:") && parsed.hostname !== "" && !/[\s\p{Cc}]/u.test(url);
  } catch {
    return false;
  }
}

/** The window's one session; a reload replaces it, and only the current one closes the window when it ends. */
const sessions = new Map();

function startSession(contents, rows, cols) {
  sessions.get(contents.id)?.kill();
  const { file, args } = userShell();
  const session = pty.spawn(file, args, {
    name: "xterm-256color",
    rows,
    cols,
    cwd: process.cwd(),
    env: { ...process.env, TERM: "xterm-256color", COLORTERM: "truecolor", TERM_PROGRAM: "ChamTerm" },
  });
  sessions.set(contents.id, session);

  // Output already waiting is joined into one message of up to 64 KiB.
  let pending = "";
  let flushing = false;
  const flush = () => {
    flushing = false;
    if (!contents.isDestroyed() && pending) contents.send("pty:data", pending);
    pending = "";
  };
  session.onData((data) => {
    pending += data;
    if (pending.length >= MAX_MESSAGE) flush();
    else if (!flushing) {
      flushing = true;
      setImmediate(flush);
    }
  });
  session.onExit(() => {
    if (sessions.get(contents.id) !== session) return;
    sessions.delete(contents.id);
    flush();
    BrowserWindow.fromWebContents(contents)?.close();
  });
}

function createWindow() {
  const win = new BrowserWindow({
    title: "ChamTerm",
    width: 960,
    height: 600,
    backgroundColor: "#120b1a",
    webPreferences: {
      preload: path.join(here, "preload.cjs"),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      // A terminal behind other windows still takes in its program's output at full speed.
      backgroundThrottling: false,
    },
  });
  const contents = win.webContents;
  // The page never leaves ChamTerm, and never opens a window of its own.
  contents.on("will-navigate", (event) => event.preventDefault());
  contents.setWindowOpenHandler(() => ({ action: "deny" }));
  contents.on("destroyed", () => {
    sessions.get(contents.id)?.kill();
    sessions.delete(contents.id);
  });
  win.loadFile(path.join(here, "dist", "index.html"));
}

ipcMain.handle("pty:start", (event, rows, cols) => startSession(event.sender, rows, cols));
// Typed text arrives as a string; mouse reports that are not UTF-8 arrive as bytes.
ipcMain.on("pty:write", (event, data) =>
  sessions.get(event.sender.id)?.write(typeof data === "string" ? data : Buffer.from(data)),
);
ipcMain.on("pty:resize", (event, rows, cols) => {
  if (rows > 0 && cols > 0) sessions.get(event.sender.id)?.resize(cols, rows);
});
ipcMain.handle("link:open", (_event, url) => {
  if (!mayOpen(url)) throw new Error(`ChamTerm opens only http and https links, not ${JSON.stringify(url)}`);
  return shell.openExternal(url);
});

app.whenReady().then(() => {
  const started = performance.now();
  createWindow();
  console.log(`ChamTerm: window created ${Math.round(started)} ms after the process started`);
});
app.on("window-all-closed", () => app.quit());
