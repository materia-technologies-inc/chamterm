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

  private constructor(readonly process: ChildProcess, private readonly socket: WebSocket) {
    this.exited = new Promise((resolve) => process.on('exit', resolve));
    socket.onmessage = (event) => this.receive(JSON.parse(String(event.data)) as Message);
  }

  /** Starts the packaged executable, or the build in dist/ when there is none, and waits for its page to load. */
  static async start(executable?: string): Promise<App> {
    const debug = '--remote-debugging-port=0';
    const child = executable
      ? spawn(executable, [debug], { stdio: ['ignore', 'inherit', 'pipe'] })
      : spawn(join(root, 'node_modules/electron/dist', ELECTRON), [root, debug], { stdio: ['ignore', 'inherit', 'pipe'] });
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
      const app = new App(child, socket);
      // Each of these also reports what the page logged before now.
      await Promise.all([app.send('Runtime.enable'), app.send('Log.enable'), app.send('Page.enable')]);
      await within(30, 'the page to load', app.evaluate(`new Promise((done) => document.readyState === 'complete' ? done() : addEventListener('load', () => done()))`));
      return app;
    } catch (error) {
      child.kill();
      throw error;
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
