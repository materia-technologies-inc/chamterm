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

// Starts ChamTerm and drives its page through the Chrome DevTools Protocol, for the checks in a real window.
import { dlopen } from 'bun:ffi';
import { type ChildProcess, spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, statSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const root = join(import.meta.dir, '..', '..');
const ELECTRON = { win32: 'electron.exe', darwin: 'Electron.app/Contents/MacOS/Electron' }[process.platform as string] ?? 'electron';

/** This run's own directory, for ChamTerm's data and for the shells to start in. It is removed at the end. */
export const temporary = realpathSync.native(mkdtempSync(join(tmpdir(), 'chamterm-window-')));
process.on('exit', () => {
  try {
    rmSync(temporary, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  } catch {
    // Windows keeps a file while a program that a failed check left behind has it open.
  }
});

/** Where ChamTerm has its config file in the checks, which leave the user's own alone. */
export const configFile = join(temporary, 'config', 'chamterm', 'config.toml');
process.env[process.platform === 'win32' ? 'APPDATA' : 'XDG_CONFIG_HOME'] = join(temporary, 'config');
mkdirSync(join(temporary, 'config', 'chamterm'), { recursive: true });

/** Whether the check runs as administrator, as it does on GitHub's Windows runner. */
export const administrator = process.platform === 'win32' && dlopen('shell32.dll', { IsUserAnAdmin: { args: [], returns: 'bool' } }).symbols.IsUserAnAdmin();

/** What the window title starts with. */
export const TITLE = `${administrator ? 'Administrator: ' : ''}ChamTerm - `;

/** What makes ChamTerm listen for its debugger, and keep its data and its instances apart from the user's own. */
export const testOptions = (port: number | string) => [`--remote-debugging-port=${port}`, `--user-data-dir=${join(temporary, 'data')}`];

/** A new directory: ChamTerm has one instance for each. */
export function newDirectory(name: string): string {
  const directory = join(temporary, name);
  mkdirSync(directory, { recursive: true });
  return directory;
}

/** What starts the packaged executable, or the build in dist/ when there is none, or the build in another directory. */
export const command = (executable?: string): [string, ...string[]] =>
  executable && !statSync(executable).isDirectory() ? [resolve(executable)] : [join(root, 'node_modules/electron/dist', ELECTRON), resolve(executable ?? root)];

/** Rejects after the time given, so that a check fails by name rather than hangs. */
export function within<T>(seconds: number, what: string, promise: Promise<T>): Promise<T> {
  let timer: Timer;
  const late = new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error(`timed out after ${seconds} s waiting for ${what}`)), seconds * 1000); });
  return Promise.race([promise, late]).finally(() => clearTimeout(timer));
}

type Message = { id?: number; method?: string; params?: Record<string, any>; result?: any; error?: { message: string } };

export class App {
  /** The errors the page has logged, a blocked request or an unlicensed component among them. */
  readonly errors: string[] = [];
  readonly exited: Promise<number | null>;
  private nextId = 0;
  private readonly waiting = new Map<number, { resolve: (value: any) => void; reject: (error: Error) => void }>();

  /** `launched` is the time the process was started, in ms since 1970. */
  private constructor(private readonly child: ChildProcess | null, readonly launched: number, private readonly socket: WebSocket) {
    const closed = new Promise<null>((resolve) => {
      socket.onclose = () => {
        for (const { reject } of this.waiting.values()) reject(new Error('the window closed'));
        this.waiting.clear();
        resolve(null);
      };
    });
    this.exited = child ? new Promise((resolve) => child.on('exit', resolve)) : closed;
    socket.onmessage = (event) => this.receive(JSON.parse(String(event.data)) as Message);
  }

  /** The process, of an app that `start` started. */
  get process(): ChildProcess {
    if (!this.child) throw new Error('this app was started by something else');
    return this.child;
  }

  /** Starts the packaged executable, or the build in dist/ when there is none, and waits for its page to load. */
  static async start(executable?: string, args: string[] = [], cwd = newDirectory('work')): Promise<App> {
    const launched = Date.now();
    const [file, ...before] = command(executable);
    const child = spawn(file, [...before, ...testOptions(0), ...args], { cwd, stdio: ['ignore', 'inherit', 'pipe'] });
    try {
      const port = await within(60, 'the app to start', new Promise<string>((resolve, reject) => {
        let output = '';
        child.stderr!.on('data', (data: Buffer) => {
          output += data;
          const listening = /DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)/.exec(output);
          if (listening) resolve(listening[1]!);
        });
        child.on('error', reject);
        child.on('exit', (code) => reject(new Error(`the app ended with code ${code}: ${output}`)));
      }));
      return await App.connect(port, child, launched);
    } catch (error) {
      child.kill();
      throw error;
    }
  }

  /** Drives an app that something else started with --remote-debugging-port, once its page has loaded. */
  static async connect(port: string | number, child: ChildProcess | null = null, launched = 0): Promise<App> {
    const socket = new WebSocket(await within(30, 'the page', pageAddress(port)));
    await within(10, 'the debugger', new Promise((resolve) => { socket.onopen = resolve; }));
    const app = new App(child, launched, socket);
    // Each of these also reports what the page logged before now.
    await Promise.all([app.send('Runtime.enable'), app.send('Log.enable'), app.send('Page.enable')]);
    await within(30, 'the page to load', app.loaded());
    return app;
  }

  /** Waits for ChamTerm's page. A new window first holds an empty one, which has "loaded" and is then replaced. */
  private async loaded(): Promise<void> {
    for (;;) {
      const ready = await this.evaluate<boolean>(`location.protocol === 'file:' && document.readyState === 'complete'`).catch((error: Error) => {
        if (/context was destroyed|cannot find .*context/i.test(error.message)) return false;
        throw error;
      });
      if (ready) return;
      await Bun.sleep(10);
    }
  }

  send(method: string, params: object = {}): Promise<any> {
    const id = ++this.nextId;
    this.socket.send(JSON.stringify({ id, method, params }));
    return new Promise((resolve, reject) => this.waiting.set(id, { resolve, reject }));
  }

  /** The value of an expression in the page, awaited if it is a promise. */
  async evaluate<T>(expression: string): Promise<T> {
    const { result, exceptionDetails } = await this.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (exceptionDetails) throw new Error(`the page threw: ${exceptionDetails.exception?.description ?? exceptionDetails.text}`);
    return result.value as T;
  }

  /** Types a line into the terminal and presses Enter, through Chromium's own input. */
  async type(line: string): Promise<void> {
    await this.send('Input.insertText', { text: line });
    const enter = { key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 };
    await this.send('Input.dispatchKeyEvent', { type: 'keyDown', text: '\r', ...enter });
    await this.send('Input.dispatchKeyEvent', { type: 'keyUp', ...enter });
  }

  /** Presses a key with the modifiers given, such as `ctrl shift`. */
  async press(key: string, code: string, held = ''): Promise<void> {
    const modifiers = held.split(' ').reduce((sum, name) => sum + ({ alt: 1, ctrl: 2, meta: 4, shift: 8 }[name] ?? 0), 0);
    const event = { key, code, modifiers, windowsVirtualKeyCode: code.at(-1)!.charCodeAt(0) };
    await this.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...event });
    await this.send('Input.dispatchKeyEvent', { type: 'keyUp', ...event });
  }

  /**
   * The middle of an element, scrolled into view, once it stays there and a click reaches it: an element that is new has no
   * size before it is drawn, and moves while what is above it gets its own.
   */
  async middle(selector: string): Promise<{ x: number; y: number }> {
    return within(15, `${selector} to be there for a click`, this.evaluate(`(async () => {
      for (let last = '';;) {
        const element = document.querySelector(${JSON.stringify(selector)});
        if (element) {
          const { x, y, width, height } = element.getBoundingClientRect();
          const at = { x: x + width / 2, y: y + height / 2 };
          const reached = element.contains(document.elementFromPoint(at.x, at.y));
          if (reached && last === at.x + ' ' + at.y) return at;
          last = at.x + ' ' + at.y;
          if (!reached) element.scrollIntoView({ block: 'nearest' });
        }
        await new Promise(requestAnimationFrame);
      }
    })()`));
  }

  /** Clicks in the middle of an element. */
  async click(selector: string, button: 'left' | 'right' = 'left'): Promise<void> {
    const at = await this.middle(selector);
    for (const type of ['mousePressed', 'mouseReleased']) await this.send('Input.dispatchMouseEvent', { type, ...at, button, clickCount: 1 });
  }

  /** Drags what is at a place, or in the middle of an element, to another, and drops it there. */
  async drag(what: string | { x: number; y: number }, to: string | { x: number; y: number }): Promise<void> {
    const from = typeof what === 'string' ? await this.middle(what) : what;
    const end = typeof to === 'string' ? await this.middle(to) : to;
    const mouse = (type: string, at: { x: number; y: number }) => this.send('Input.dispatchMouseEvent', { type, ...at, button: 'left', buttons: 1, clickCount: 1 });
    await mouse('mousePressed', from);
    for (let i = 1; i <= 5; i++) await mouse('mouseMoved', { x: from.x + (end.x - from.x) * i / 5, y: from.y + (end.y - from.y) * i / 5 });
    await mouse('mouseReleased', end);
  }

  /** Waits until an expression in the page is true. */
  async waitFor(what: string, expression: string, seconds = 15): Promise<void> {
    await within(seconds, what, this.evaluate(`(async () => { while (!(${expression})) await new Promise(requestAnimationFrame); })()`));
  }

  /** Waits until the terminal's text matches, and gives the match. */
  async until(what: string, pattern: RegExp, seconds = 15): Promise<string[]> {
    // Without the spaces at the end of a line, with which ConPTY sometimes clears the rest of it.
    const text = `(() => { const { active } = terminal.buffer; let text = '';
      for (let i = 0; i < active.length; i++) { const line = active.getLine(i); text += (i && !line.isWrapped ? '\\n' : '') + line.translateToString(true); }
      return text.replace(/ +$/gm, ''); })()`;
    const matched = this.evaluate<string[]>(`new Promise((resolve) => {
      const look = () => { const match = ${pattern}.exec(${text}); if (match) { written.dispose(); resolve([...match]); } };
      const written = terminal.onWriteParsed(look);
      look();
    })`);
    try {
      return await within(seconds, what, matched);
    } catch (error) {
      const lines = (await this.evaluate<string>(text)).trimEnd().split('\n').slice(-8).join('\n');
      throw new Error(`${(error as Error).message}; the terminal ends:\n${lines}`);
    }
  }

  /** Waits until the shell answers. */
  async shellReady(): Promise<void> {
    // The page counts as focused although another window may be in front.
    await this.send('Emulation.setFocusEmulationEnabled', { enabled: true });
    await within(15, 'the terminal', this.evaluate('(async () => { while (!globalThis.terminal) await new Promise(requestAnimationFrame); })()'));
    await this.until('the shell\'s first output', /\S/, 30);
    // Nothing that the checks type goes into the user's history. PowerShell writes a line there before it runs it, but
    // for one that seems to set a secret. Its suggestions, from that history, would be drawn over what the checks read.
    await this.type(process.platform === 'win32' ? "$token = 'none'; Set-PSReadLineOption -HistorySaveStyle SaveNothing -PredictionSource None" : 'unset HISTFILE');
    await this.type(process.platform === 'win32' ? 'echo ("shell-" + "ready")' : "echo shell-''ready");
    await this.until('the shell', /^shell-ready$/m, 30);
  }

  private receive({ id, method, params, result, error }: Message): void {
    if (id !== undefined) {
      const waiting = this.waiting.get(id);
      this.waiting.delete(id);
      if (error) waiting?.reject(new Error(error.message));
      else waiting?.resolve(result);
    } else if (method === 'Runtime.exceptionThrown') this.errors.push(params!.exceptionDetails.exception?.description ?? params!.exceptionDetails.text);
    else if (method === 'Log.entryAdded' && params!.entry.level === 'error') this.errors.push(params!.entry.text);
    else if (method === 'Runtime.consoleAPICalled' && params!.type === 'error') this.errors.push(params!.args.map((arg: any) => arg.value ?? arg.description).join(' '));
  }
}

async function pageAddress(port: string | number): Promise<string> {
  for (;;) {
    const page = await findPage(port);
    if (page) return page;
    await Bun.sleep(50); // The debugger answers before the window opens, and has no signal for it over HTTP.
  }
}

/** The address of ChamTerm's page; undefined while the app is not up or has no window. */
export async function findPage(port: string | number): Promise<string | undefined> {
  const answer = await fetch(`http://127.0.0.1:${port}/json`, { signal: AbortSignal.timeout(5000) }).then((response) => response.json()).catch(() => null);
  const targets = (answer ?? []) as { type: string; url: string; webSocketDebuggerUrl: string }[];
  return targets.find(({ type, url }) => type === 'page' && url.startsWith('file:'))?.webSocketDebuggerUrl;
}

/** The port that Chromium took and wrote in this file; undefined while it has not, or is still writing. */
export function portIn(file: string): string | undefined {
  try {
    return /^\d+(?=\n)/.exec(readFileSync(file, 'utf8'))?.[0];
  } catch (error) {
    // Windows refuses to open a file that another program is writing.
    if (['ENOENT', 'EBUSY', 'EPERM', 'EACCES'].includes((error as NodeJS.ErrnoException).code!)) return undefined;
    throw error;
  }
}

/** A port that nothing listens on. */
export const freePort = () => new Promise<number>((done) => {
  const server = createServer().listen(0, '127.0.0.1', () => {
    const { port } = server.address() as { port: number };
    server.close(() => done(port));
  });
});

/** Waits until a process has ended. */
export async function gone(pid: number): Promise<void> {
  for (;;) {
    try {
      process.kill(pid, 0);
    } catch {
      return;
    }
    await Bun.sleep(50);
  }
}
