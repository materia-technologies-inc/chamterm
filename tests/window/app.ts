// Starts ChamTerm and drives its page through the Chrome DevTools Protocol, for the checks in a real window.
import { type ChildProcess, spawn } from 'node:child_process';
import { join } from 'node:path';

const root = join(import.meta.dir, '..', '..');
const ELECTRON = { win32: 'electron.exe', darwin: 'Electron.app/Contents/MacOS/Electron' }[process.platform as string] ?? 'electron';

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
  private constructor(readonly process: ChildProcess, readonly executable: string, readonly launched: number, private readonly socket: WebSocket) {
    this.exited = new Promise((resolve) => process.on('exit', resolve));
    socket.onmessage = (event) => this.receive(JSON.parse(String(event.data)) as Message);
    socket.onclose = () => {
      for (const { reject } of this.waiting.values()) reject(new Error('the window closed'));
      this.waiting.clear();
    };
  }

  /** Starts the packaged executable, or the build in dist/ when there is none, and waits for its page to load. */
  static async start(executable?: string): Promise<App> {
    const debug = '--remote-debugging-port=0';
    const file = executable ?? join(root, 'node_modules/electron/dist', ELECTRON);
    const launched = Date.now();
    const child = spawn(file, executable ? [debug] : [root, debug], { stdio: ['ignore', 'inherit', 'pipe'] });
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
      const socket = new WebSocket(await within(30, 'the page', pageAddress(port)));
      await within(10, 'the debugger', new Promise((resolve) => { socket.onopen = resolve; }));
      const app = new App(child, file, launched, socket);
      // Each of these also reports what the page logged before now.
      await Promise.all([app.send('Runtime.enable'), app.send('Log.enable'), app.send('Page.enable')]);
      await within(30, 'the page to load', app.loaded());
      return app;
    } catch (error) {
      child.kill();
      throw error;
    }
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

  /** Waits until the terminal's text matches, and gives the match. */
  async until(what: string, pattern: RegExp, seconds = 15): Promise<string[]> {
    const text = `(() => { const { active } = terminal.buffer; let text = '';
      for (let i = 0; i < active.length; i++) { const line = active.getLine(i); text += (i && !line.isWrapped ? '\\n' : '') + line.translateToString(true); }
      return text; })()`;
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

async function pageAddress(port: string): Promise<string> {
  for (;;) {
    const targets = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()) as { type: string; url: string; webSocketDebuggerUrl: string }[];
    const page = targets.find(({ type, url }) => type === 'page' && url.startsWith('file:'));
    if (page) return page.webSocketDebuggerUrl;
    await Bun.sleep(50); // The debugger answers before the window opens, and has no signal for it over HTTP.
  }
}
