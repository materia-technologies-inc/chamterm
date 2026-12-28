import { Buffer } from 'node:buffer';
import process from 'node:process';
import { spawn } from 'node-pty';
import type { ShellProfile } from './profiles.ts';

/** How long a shell has to end after it is asked to, on macOS and Linux, before it is killed. */
const GRACE_MS = 2000;

export type SessionOptions = {
  shell: Pick<ShellProfile, 'file' | 'args'>;
  cwd: string;
  cols: number;
  rows: number;
  /** Takes the output as it comes, as UTF-8 bytes. A character or an escape sequence can be split between two calls. */
  output(bytes: Uint8Array): void;
};

/** One shell in a pseudoterminal. */
export type Session = {
  readonly pid: number;
  write(data: string | Uint8Array): void;
  resize(cols: number, rows: number): void;
  /** Resolves with the exit code once the shell has ended and all its output has been passed on. */
  readonly exited: Promise<number>;
  /**
   * Ends the shell and the programs running in its terminal, and resolves as `exited` does. A program that left the
   * terminal on purpose keeps running: one with a window of its own, or one started with nohup.
   */
  end(): Promise<number>;
};

export function startSession({ shell, cwd, cols, rows, output }: SessionOptions): Session {
  const pty = spawn(shell.file, shell.args, {
    name: 'xterm-256color',
    cwd,
    cols,
    rows,
    env: sessionEnvironment(process.env, process.platform),
    // On Windows, the ConPTY that comes with node-pty rather than the system's: with the system's, node-pty reports an
    // exit a second late, and ends a session through a helper that crashes when the console is gone before it looks.
    // On macOS and Linux, output as bytes; on Windows node-pty always decodes it, and has no such option.
    ...(process.platform === 'win32' ? { useConptyDll: true } : { encoding: null }),
  });
  let running = true;
  pty.onData((data: string | Uint8Array) => output(typeof data === 'string' ? Buffer.from(data, 'utf8') : data));
  const exited = new Promise<number>((resolve) => pty.onExit(({ exitCode }) => {
    running = false;
    resolve(exitCode);
  }));

  return {
    pid: pty.pid,
    write: (data) => pty.write(typeof data === 'string' ? data : Buffer.from(data)),
    // node-pty throws when the shell has ended, which it can do while a resize is on its way.
    resize: (columns, lines) => { if (running) pty.resize(columns, lines); },
    exited,
    end() {
      if (!running) return exited;
      // Closes the console on Windows, which ends every program in it; elsewhere sends SIGHUP, which a shell passes on.
      pty.kill();
      if (process.platform !== 'win32') {
        const timer = setTimeout(() => pty.kill('SIGKILL'), GRACE_MS);
        void exited.then(() => clearTimeout(timer));
      }
      return exited;
    },
  };
}

/** The environment of a terminal's shell: ChamTerm's own, and what tells programs which terminal they are in. */
export function sessionEnvironment(from: Record<string, string | undefined>, platform: NodeJS.Platform): Record<string, string> {
  const env: Record<string, string> = {};
  for (const [name, value] of Object.entries(from)) if (value !== undefined) env[name] = value;
  // An app opened from the Finder has no locale, and zsh then takes each byte of "é" for a character.
  if (platform === 'darwin' && !env.LC_ALL && !env.LC_CTYPE && !env.LANG) env.LANG = 'en_US.UTF-8';
  return { ...env, TERM: 'xterm-256color', COLORTERM: 'truecolor', TERM_PROGRAM: 'ChamTerm' };
}
