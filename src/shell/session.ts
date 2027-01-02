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

import { Buffer } from 'node:buffer';
import { execFile, fork } from 'node:child_process';
import { createRequire } from 'node:module';
import process from 'node:process';
import { type IPty, spawn } from 'node-pty';
import { appImage, withoutAppImage } from './app-image.ts';
import type { ShellProfile } from './profiles.ts';

/** How long a shell has to end after it is asked to, on macOS and Linux, before it is killed. */
const GRACE_MS = 2000;

/** How long the last output has to arrive after a shell on Windows has ended. */
const DRAIN_MS = 200;

export type SessionOptions = {
  shell: Pick<ShellProfile, 'file' | 'args' | 'env'>;
  cwd: string;
  cols: number;
  rows: number;
  /** Takes the output as it comes, as UTF-8 bytes. A character or an escape sequence can be split between two calls. */
  output(bytes: Uint8Array): void;
};

/** One shell in a pseudoterminal. */
export type Session = {
  /** The shell's process id; 0 on Windows until the shell has started, which is before its first output. */
  readonly pid: number;
  write(data: string | Uint8Array): void;
  resize(cols: number, rows: number): void;
  /** Stops reading the output, so that the program waits when it prints more; `resume` goes on where it stopped. */
  pause(): void;
  resume(): void;
  /** Whether a program other than the shell runs in the terminal, in front or in the background. */
  busy(): Promise<boolean>;
  /** The process ids of those programs: on Windows all, and elsewhere those that the shell itself started. */
  programs(): Promise<number[]>;
  /** Resolves with the exit code once the shell has ended and all its output has been passed on. */
  readonly exited: Promise<number>;
  /**
   * Ends the shell and the programs running in its terminal, and resolves as `exited` does. A program that left the
   * terminal on purpose keeps running: one with a window of its own, or one started with nohup.
   */
  end(): Promise<number>;
};

/** Starts a shell. Throws when its file is missing on Windows; any other failure to start is reported as an exit. */
export function startSession({ shell, cwd, cols, rows, output }: SessionOptions): Session {
  const pty = spawn(shell.file, shell.args, {
    name: 'xterm-256color',
    cwd,
    cols,
    rows,
    env: { ...sessionEnvironment(process.env, process.platform), ...shell.env },
    // On Windows, the ConPTY that comes with node-pty rather than the system's: with the system's, node-pty reports an
    // exit a second late, and ends a session through a helper that crashes when the console is gone before it looks.
    // On macOS and Linux, output as bytes; on Windows node-pty always decodes it, and has no such option.
    ...(process.platform === 'win32' ? { useConptyDll: true } : { encoding: null }),
  });
  let running = true;
  pty.onData((data: string | Uint8Array) => output(typeof data === 'string' ? Buffer.from(data, 'utf8') : data));
  const exited = shellExit(pty).then((exitCode) => {
    running = false;
    return exitCode;
  });

  return {
    get pid() { return pty.pid; },
    write: (data) => pty.write(typeof data === 'string' ? data : Buffer.from(data)),
    // node-pty throws when the shell has ended, which it can do while a resize is on its way.
    resize: (columns, lines) => { if (running) pty.resize(columns, lines); },
    pause: () => pty.pause(),
    resume: () => pty.resume(),
    busy: async () => running && (await programsIn(pty)).length > 0,
    programs: async () => running ? programsIn(pty) : [],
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

/** The programs that the shell has started and that still run. */
function programsIn(pty: IPty): Promise<number[]> {
  if (process.platform === 'win32') {
    // A process can list only its own console, so node-pty's helper joins this one and lists it, itself included.
    return new Promise((resolve) => {
      const helper = fork(createRequire(import.meta.url).resolve('node-pty/lib/conpty_console_list_agent.js'), [String(pty.pid)], { timeout: 5000 });
      helper.on('message', ({ consoleProcessList }: { consoleProcessList: number[] }) => {
        resolve(consoleProcessList.filter((pid) => pid !== pty.pid && pid !== helper.pid));
      });
      helper.on('error', () => resolve([]));
      helper.on('exit', () => resolve([]));
    });
  }
  return new Promise((resolve) => {
    execFile('ps', ['-A', '-o', 'ppid=,pid='], (_, output) => {
      resolve(output.split('\n').map((line) => line.trim().split(/\s+/).map(Number)).flatMap(([parent, pid]) => parent === pty.pid ? [pid!] : []));
    });
  });
}

/** The shell's exit code, once it has ended and its output has come. */
function shellExit(pty: IPty): Promise<number> {
  const closed = new Promise<number>((resolve) => pty.onExit(({ exitCode }) => resolve(exitCode)));
  if (process.platform !== 'win32') return closed;
  // With its own ConPTY, node-pty 1.2.0-beta.19 reports an exit when the console closes. That can be before it knows the
  // exit code, which it then reports as undefined, and it is not until every program the shell left behind has ended
  // too. So this takes the exit where node-pty's native code reports it. node-pty also never ends the thread that reads
  // the console, which would keep one for every closed terminal and the process from ending.
  const agent = (pty as unknown as { _agent: { _$onProcessExit(exitCode: number): void; _conoutSocketWorker: { dispose(): void } } })._agent;
  const report = agent._$onProcessExit.bind(agent);
  return new Promise((resolve) => {
    // A shell that could not be started has no process to report an exit: node-pty gives Windows' error code here.
    void closed.then((exitCode: number | undefined) => { if (exitCode !== undefined) resolve(exitCode); });
    agent._$onProcessExit = (exitCode) => {
      report(exitCode);
      const finish = () => {
        agent._conoutSocketWorker.dispose();
        resolve(exitCode);
      };
      const timer = setTimeout(() => {
        pty.kill();
        finish();
      }, DRAIN_MS);
      void closed.then(() => {
        clearTimeout(timer);
        finish();
      });
    };
  });
}

/**
 * By which programs recognize another terminal, or tmux and screen. ChamTerm inherits them when it is started there, and
 * its shells are not in it.
 */
const OTHER_TERMINALS = /^(WT_SESSION|WT_PROFILE_ID|TERM_PROGRAM_VERSION|TERM_SESSION_ID|LC_TERMINAL|LC_TERMINAL_VERSION|VTE_VERSION|TMUX|TMUX_PANE|STY|(ITERM|KITTY|WEZTERM|ALACRITTY|KONSOLE)_.*|ConEmu.*)$/i;

/** The environment of a terminal's shell: ChamTerm's own, and what tells programs which terminal they are in. */
export function sessionEnvironment(own: Record<string, string | undefined>, platform: NodeJS.Platform): Record<string, string> {
  const image = appImage(own);
  const from = image ? withoutAppImage(own, image.mounted) : own;
  const env: Record<string, string> = {};
  for (const [name, value] of Object.entries(from)) if (value !== undefined && !OTHER_TERMINALS.test(name)) env[name] = value;
  // An app opened from the Finder has no locale, and zsh then takes each byte of "é" for a character.
  if (platform === 'darwin' && !env.LC_ALL && !env.LC_CTYPE && !env.LANG) env.LANG = 'en_US.UTF-8';
  return { ...env, TERM: 'xterm-256color', COLORTERM: 'truecolor', TERM_PROGRAM: 'ChamTerm' };
}
