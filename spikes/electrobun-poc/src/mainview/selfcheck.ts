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

// The checks of a check run (check.ts), run inside the page, so they need no remote debugging: WKWebView offers
// none. The same checks as the Electron spike's check.ts: types into the terminal as a person would (xterm.js's
// input, which goes to the shell), and reads the terminal's buffer back. Each result goes to the host as a line.
import type { Terminal } from "@xterm/xterm";

export interface CheckHost {
  result(line: string): void;
  /** Brings the window to the front. */
  front(): void;
}

export async function runChecks(term: Terminal, bench: string, host: CheckHost): Promise<void> {
  const started = performance.now();
  const result = (name: string, detail: string) => host.result(`${name.padEnd(10)} ${detail}`);
  const screen = () => {
    const b = term.buffer.active;
    const out: string[] = [];
    for (let i = 0; i < b.length; i++) out.push(b.getLine(i)!.translateToString(true));
    return out.join("\n");
  };
  const type = (text: string) => term.input(text, true);
  // Waits on the screen's own changes, not on a clock: xterm.js reports each write it has parsed.
  const waitFor = (what: string, test: (text: string) => boolean, seconds: number) =>
    new Promise<string>((resolve, reject) => {
      const check = () => {
        const text = screen();
        if (!test(text)) return false;
        listener.dispose();
        clearTimeout(timer);
        resolve(text);
        return true;
      };
      const listener = term.onWriteParsed(check);
      const timer = setTimeout(() => {
        listener.dispose();
        reject(new Error(`timed out waiting for ${what}; the screen ends:\n${screen().trimEnd().split("\n").slice(-8).join("\n")}`));
      }, seconds * 1000);
      check();
    });

  const windows = navigator.userAgent.includes("Windows");
  try {
    await waitFor("the shell's first output", (t) => t.trim() !== "", 30);
    type("echo chamterm-ready\r");
    await waitFor("the shell", (t) => /^chamterm-ready$/m.test(t), 30);
    result("prompt", `the shell answered ${Math.round(performance.now() - started)} ms after the page started it`);

    if (windows) {
      // The console code pages PowerShell sees, which bear on how typed non-ASCII text reaches it.
      type("\"codepages $([Console]::InputEncoding.CodePage) $([Console]::OutputEncoding.CodePage)\"\r");
      const pages = await waitFor("the code pages", (t) => /^codepages \d+ \d+$/m.test(t), 10);
      result("codepages", pages.match(/^codepages (\d+ \d+)$/m)![1].replace(" ", " in, ") + " out");
      type("\"shell $($PSVersionTable.PSVersion) $((Get-Module PSReadLine).Version)\"\r");
      const shell = await waitFor("the shell's version", (t) => /^shell \S+ \S+$/m.test(t), 10);
      result("shell", shell.match(/^shell (\S+) (\S+)$/m)!.slice(1).reduce((v, r) => `PowerShell ${v}, PSReadLine ${r}`));
    }

    // Ten times: on Windows, Electrobun lost the euro sign in some runs and not others.
    for (let i = 1; i <= 10; i++) {
      type(`echo 'héllo € ${i}'\r`);
      await waitFor(`echo ${i}`, (t) => new RegExp(`^héllo € ${i}$`, "m").test(t), 10);
    }
    result("unicode", "héllo € came back intact, 10 times of 10");

    term.resize(101, 33);
    // PowerShell 7 repaints the screen after a resize, and the repaint can land on the answer: ask up to three times.
    const sizeQuery = windows
      ? '"size $($Host.UI.RawUI.WindowSize.Width) $($Host.UI.RawUI.WindowSize.Height)"\r'
      : 'echo "size $(tput cols) $(tput lines)"\r';
    for (let attempt = 1; ; attempt++) {
      type(sizeQuery);
      try {
        await waitFor("the new size", (t) => /^size 101 33\s*$/m.test(t), 3);
        break;
      } catch (error) {
        if (attempt === 3) throw error;
      }
    }
    result("resize", "the shell sees 101 x 33");

    type(windows ? '1..3 | % { "paste line $_" }\r' : 'for i in 1 2 3; do echo "paste line $i"; done\r');
    await waitFor("the pasted lines", (t) => /paste line 1\npaste line 2\npaste line 3/.test(t), 10);
    result("input", "a pipeline ran as typed");

    result("renderer", document.querySelector(".xterm canvas") ? "webgl canvas present" : "no canvas: DOM renderer");

    host.front();
    term.resize(120, 30);
    type(`bun "${bench}"\r`);
    const out = await waitFor("the benchmark", (t) => /^bench-scroll: renderer=.*$/m.test(t), 300);
    for (const line of out.match(/^bench-scroll: .*$/gm)!.slice(-2)) result("bench", line);

    result("checks", "all passed");
    // Last: the shell's exit closes the window, and the app with it.
    type("exit\r");
  } catch (error) {
    host.result(`FAILED: ${error instanceof Error ? error.message : String(error)}`);
    type("exit\r");
  }
}
