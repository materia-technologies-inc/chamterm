// ChamTerm on Electrobun, proof of concept: the Bun process. One window per process, one shell per window.
//
// The shell runs in Bun's own PTY (`Bun.spawn` with `terminal`: ConPTY on Windows, openpty on macOS). The page
// reaches it only through the messages in src/shared/rpc.ts.
import { BrowserView, BrowserWindow, Utils } from "electrobun/bun";
import { appendFileSync, existsSync } from "node:fs";
import path from "node:path";
import type { ChamTermRPC } from "../shared/rpc.ts";

const MAX_MESSAGE = 64 * 1024;
/** A check run (check.ts) names a file for the results and the benchmark script; otherwise both are unset. */
const CHECK_FILE = process.env.CHAMTERM_CHECK;
const BENCH = process.env.CHAMTERM_BENCH ?? "";
const checkLine = (line: string) => {
  if (CHECK_FILE) appendFileSync(CHECK_FILE, `${line}\n`);
};

/** The user's shell: pwsh, else Windows PowerShell, on Windows; the login shell on macOS and Linux. */
function userShell(): string[] {
  if (process.platform === "win32") {
    for (const dir of (process.env.PATH ?? "").split(path.delimiter)) {
      if (dir && existsSync(path.join(dir, "pwsh.exe"))) return [path.join(dir, "pwsh.exe"), "-NoLogo"];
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
      write: (message) => {
        // Diagnosis: CI's Windows runners lose "€" from typed input; this records what arrived from the page.
        if ("data" in message && /[^\x00-\x7f]/.test(message.data)) {
          checkLine(`typed      ${JSON.stringify(message.data)} (${[...new TextEncoder().encode(message.data)].map((b) => b.toString(16)).join(" ")})`);
        }
        shell?.terminal?.write("data" in message ? message.data : new Uint8Array(message.bytes));
      },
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
  const started = Bun.spawn(userShell(), {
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
