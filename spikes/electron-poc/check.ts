/**
 * @license
 * Copyright 2026 - 2027 Materia Technologies, Inc.
 *
 * SPDX-License-Identifier: MIT
 */

/*
 *  2026-12-09  Mark Stega & Claude
 *              Created
 */

// Starts the proof of concept, drives it through Chromium's remote debugging, and prints what each check saw.
//
//   pnpm build && bun check.ts
//   pnpm package && bun check.ts <packaged executable>   (the installed or unpacked app instead)
//
// Types into the terminal as a person would (xterm.js's input, which goes to the shell), and reads the terminal's
// buffer back. The scroll benchmark is bench-scroll.ts. Exits non-zero if a check fails.
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const PORT = 9223;
const here = fileURLToPath(new URL(".", import.meta.url));
const BENCH = fileURLToPath(new URL("./bench-scroll.ts", import.meta.url)).replaceAll("\\", "/");
const ELECTRON = fileURLToPath(
  new URL(
    process.platform === "win32"
      ? "node_modules/electron/dist/electron.exe"
      : "node_modules/electron/dist/Electron.app/Contents/MacOS/Electron",
    import.meta.url,
  ),
);

const packaged = process.argv[2];
const app = packaged
  ? spawn(packaged, [`--remote-debugging-port=${PORT}`], { stdio: "inherit" })
  : spawn(ELECTRON, [".", `--remote-debugging-port=${PORT}`], { cwd: here, stdio: "inherit" });
const appEnded = new Promise<number | null>((resolve) => app.on("exit", resolve));
const fail = (error: Error) => {
  console.error(`FAILED: ${error.message}`);
  app.kill();
  process.exit(1);
};
process.on("uncaughtException", fail);
process.on("unhandledRejection", (reason) => fail(reason instanceof Error ? reason : new Error(String(reason))));

async function pageTarget(): Promise<string> {
  const deadline = Date.now() + 60_000;
  for (;;) {
    try {
      const targets = (await (await fetch(`http://127.0.0.1:${PORT}/json`)).json()) as { type: string; webSocketDebuggerUrl: string }[];
      const page = targets.find((t) => t.type === "page");
      if (page) return page.webSocketDebuggerUrl;
    } catch {
      // Not listening yet.
    }
    if (Date.now() > deadline) throw new Error("the app's page did not appear within 60 s");
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
}

const launched = Date.now();
const ws = new WebSocket(await pageTarget());
await new Promise((resolve) => (ws.onopen = resolve));
let nextId = 0;
const waiting = new Map<number, (value: unknown) => void>();
ws.onmessage = (event) => {
  const message = JSON.parse(String(event.data));
  waiting.get(message.id)?.(message.result?.result?.value);
  waiting.delete(message.id);
};
function command(method: string): Promise<unknown> {
  const id = ++nextId;
  ws.send(JSON.stringify({ id, method }));
  return new Promise((resolve) => waiting.set(id, resolve));
}
function evaluate<T>(expression: string): Promise<T> {
  const id = ++nextId;
  ws.send(JSON.stringify({ id, method: "Runtime.evaluate", params: { expression, returnByValue: true, awaitPromise: true } }));
  return new Promise((resolve) => waiting.set(id, resolve as (value: unknown) => void));
}

const screen = () =>
  evaluate<string>(`(() => { if (typeof chamtermDebug === "undefined") return ""; const b = chamtermDebug.buffer.active; const out = [];
    for (let i = 0; i < b.length; i++) out.push(b.getLine(i).translateToString(true)); return out.join("\\n"); })()`);
const type = (text: string) => evaluate(`chamtermDebug.input(${JSON.stringify(text)}, true)`);

async function waitFor(what: string, test: (text: string) => boolean, seconds: number): Promise<string> {
  const deadline = Date.now() + seconds * 1000;
  for (;;) {
    const text = await screen();
    if (test(text)) return text;
    if (Date.now() > deadline) throw new Error(`timed out waiting for ${what}; the screen ends:\n${text.trimEnd().split("\n").slice(-8).join("\n")}`);
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
}

const result = (name: string, detail: string) => console.log(`${name.padEnd(10)} ${detail}`);

const windows = process.platform === "win32";
await waitFor("the shell's first output", (t) => t.trim() !== "", 30);
await type("echo chamterm-ready\r");
await waitFor("the shell", (t) => /^chamterm-ready$/m.test(t), 30);
result("prompt", `the shell answered ${Date.now() - launched} ms after launch`);

if (windows) {
  // The console code pages PowerShell sees, which bear on how typed non-ASCII text reaches it.
  await type("\"codepages $([Console]::InputEncoding.CodePage) $([Console]::OutputEncoding.CodePage)\"\r");
  const pages = await waitFor("the code pages", (t) => /^codepages \d+ \d+$/m.test(t), 10);
  result("codepages", pages.match(/^codepages (\d+ \d+)$/m)![1].replace(" ", " in, ") + " out");
  await type("\"shell $($PSVersionTable.PSVersion) $((Get-Module PSReadLine).Version)\"\r");
  const shell = await waitFor("the shell's version", (t) => /^shell \S+ \S+$/m.test(t), 10);
  result("shell", shell.match(/^shell (\S+) (\S+)$/m)!.slice(1).reduce((v, r) => `PowerShell ${v}, PSReadLine ${r}`));
}

// Ten times, as in the other spikes: on Windows, Electrobun lost the euro sign in some runs and not others.
for (let i = 1; i <= 10; i++) {
  await type(`echo 'héllo € ${i}'\r`);
  await waitFor(`echo ${i}`, (t) => new RegExp(`^héllo € ${i}$`, "m").test(t), 10);
}
result("unicode", "héllo € came back intact, 10 times of 10");

await evaluate("chamtermDebug.resize(101, 33)");
await type(windows ? "$Host.UI.RawUI.WindowSize.Width; $Host.UI.RawUI.WindowSize.Height\r" : "tput cols; tput lines\r");
await waitFor("the new size", (t) => /^101\n33$/m.test(t), 10);
result("resize", "the shell sees 101 x 33");

await type(windows ? "1..3 | % { \"paste line $_\" }\r" : "for i in 1 2 3; do echo \"paste line $i\"; done\r");
await waitFor("the pasted lines", (t) => /paste line 1\npaste line 2\npaste line 3/.test(t), 10);
result("input", "a pipeline ran as typed");

const renderer = await evaluate<string>("document.querySelector('.xterm canvas') ? 'webgl canvas present' : 'no canvas: DOM renderer'");
result("renderer", renderer);

// A covered window draws no frames, so the benchmark runs with the window in front.
await command("Page.bringToFront");
await evaluate("chamtermDebug.resize(120, 30)");
await type(`bun "${BENCH}"\r`);
const bench = await waitFor("the benchmark", (t) => /^bench-scroll: renderer=.*$/m.test(t), 300);
for (const line of bench.match(/^bench-scroll: .*$/gm)!.slice(-2)) result("bench", line);

// Last: the shell's exit closes the window, and the app with it.
await type("exit\r");
const ended = await Promise.race([appEnded, new Promise<"running">((resolve) => setTimeout(() => resolve("running"), 15_000))]);
if (ended === "running") throw new Error("the app was still running 15 s after the shell exited");
result("exit", `the window closed and the app ended (code ${ended})`);
process.exit(0);
