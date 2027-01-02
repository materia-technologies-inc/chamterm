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

// ChamTerm on Electrobun, proof of concept: the Bun process. One window per process, one shell per window.
//
// The shell runs in Bun's own PTY (`Bun.spawn` with `terminal`: ConPTY on Windows, openpty on macOS). The page
// reaches it only through the messages in src/shared/rpc.ts.
import { BrowserView, BrowserWindow, Utils } from "electrobun/bun";
import { appendFileSync, lstatSync } from "node:fs";
import path from "node:path";
import type { ChamTermRPC } from "../shared/rpc.ts";

const MAX_MESSAGE = 64 * 1024;
/** A check run (check.ts) names a file for the results and the benchmark script; otherwise both are unset. */
const CHECK_FILE = process.env.CHAMTERM_CHECK;
const BENCH = process.env.CHAMTERM_BENCH ?? "";
const checkLine = (line: string) => {
  if (CHECK_FILE) appendFileSync(CHECK_FILE, `${line}\n`);
};

/** Whether a file is there. lstat, because PowerShell 7 from the Microsoft Store is an app execution alias, which
 * existsSync can report as missing: the spike then started Windows PowerShell 5.1, which loses typed euro signs. */
function present(file: string): boolean {
  try {
    lstatSync(file);
    return true;
  } catch {
    return false;
  }
}

/**
 * The user's shell: pwsh, else Windows PowerShell, on Windows; the login shell on macOS and Linux. Electrobun's launcher
 * starts this process with a PATH that holds no PowerShell folder, so pwsh's two usual homes are searched too: the
 * Microsoft Store's alias folder and the installer's folder.
 */
function userShell(): string[] {
  if (process.platform === "win32") {
    const homes = [
      ...(process.env.PATH ?? "").split(path.delimiter),
      path.join(process.env.LOCALAPPDATA ?? "", "Microsoft", "WindowsApps"),
      path.join(process.env.ProgramFiles ?? "C:\\Program Files", "PowerShell", "7"),
    ];
    for (const dir of homes) {
      if (dir && present(path.join(dir, "pwsh.exe"))) return [path.join(dir, "pwsh.exe"), "-NoLogo"];
    }
    return ["powershell.exe", "-NoLogo"];
  }
  return [process.env.SHELL || "/bin/zsh", "-l"];
}

/** Only `http` and `https` links with a host leave for the browser. */
function mayOpen(url: string): boolean {
  try {
    const parsed = new URL(url);
    return (parsed.protocol === "http:" || parsed.protocol === "https:") && parsed.hostname !== "" && !/[\s\p{Cc}]/u.test(url);
  } catch {
    return false;
  }
}

let shell: Bun.Subprocess | undefined;

const rpc = BrowserView.defineRPC<ChamTermRPC>({
  maxRequestTime: 30_000,
  handlers: {
    requests: {
      start: ({ rows, cols }) => {
        startShell(rows, cols);
        return { check: CHECK_FILE ? { bench: BENCH } : null };
      },
      openLink: ({ url }) => {
        if (!mayOpen(url)) throw new Error(`ChamTerm opens only http and https links, not ${JSON.stringify(url)}`);
        return Utils.openExternal(url);
      },
    },
    messages: {
      write: (message) => shell?.terminal?.write("data" in message ? message.data : new Uint8Array(message.bytes)),
      resize: ({ rows, cols }) => {
        if (rows > 0 && cols > 0) shell?.terminal?.resize(cols, rows);
      },
      ready: () => checkLine(`window     the page painted ${Math.round(performance.now())} ms after the process started`),
      checkResult: ({ line }) => checkLine(line),
      front: () => win.activate(),
    },
  },
});

function startShell(rows: number, cols: number): void {
  shell?.kill();
  // Output already waiting is joined into one message of up to 64 KiB.
  const decoder = new TextDecoder();
  let pending = "";
  let flushing = false;
  const flush = () => {
    flushing = false;
    if (pending) rpc.send.data({ data: pending });
    pending = "";
  };
  const shellCommand = userShell();
  checkLine(`host       starts ${shellCommand[0]}`);
  const started = Bun.spawn(shellCommand, {
    cwd: process.cwd(),
    env: { ...process.env, TERM: "xterm-256color", COLORTERM: "truecolor", TERM_PROGRAM: "ChamTerm" },
    terminal: {
      rows,
      cols,
      name: "xterm-256color",
      data: (_terminal, bytes) => {
        pending += decoder.decode(bytes, { stream: true });
        if (pending.length >= MAX_MESSAGE) flush();
        else if (!flushing) {
          flushing = true;
          setImmediate(flush);
        }
      },
    },
  });
  shell = started;
  // The shell's exit closes the window, and the app with it; a replaced shell's exit does not.
  started.exited.then(() => {
    if (shell !== started) return;
    flush();
    checkLine("exit       the shell ended; closing the window");
    win.close();
  });
}

const win = new BrowserWindow<typeof rpc>({
  title: "ChamTerm",
  url: "views://mainview/index.html",
  frame: { width: 960, height: 600 },
  rpc,
});
console.log(`ChamTerm: window created ${Math.round(performance.now())} ms after the process started`);
