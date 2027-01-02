/**
 * @license
 * Copyright 2026 - 2027 Materia Technologies, Inc.
 *
 * SPDX-License-Identifier: MIT
 */

/*
 *  2026-12-30  Mark Stega & Claude
 *              Created
 */

// Windows only: a launch as administrator in a directory whose instance is not, or the other way around (requirements
// 3.1). Windows blocks the message of Electron's instance lock from an ordinary process to an administrator's, so every
// instance also listens at a named pipe, and says beside its layout which pipe that is and which rights it has.
import { randomUUID } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { connect, createServer, type Server } from 'node:net';

/** What an instance says of itself. */
export type Notice = { pipe: string; elevated: boolean };

/** What it says to a launch: that it stays open, that it is asking the person, or that it is closing. */
export type Answer = 'stays' | 'asks' | 'closes';

/** What a launch does in the end: it ends, it opens, or it says why it cannot. */
export type Outcome = 'end' | 'open' | 'no answer' | 'does not close';

/** A name from a file must not lead to another machine. */
const NAME = /^\\\\\.\\pipe\\chamterm-[0-9a-f-]{36}$/;

/** How long an instance has to answer, and to end once it said that it closes: its layout alone may take 5 s. */
const LIMITS = { answer: 10_000, end: 30_000 };

/** Between two looks for an instance that has only just started. */
const LOOK_AGAIN_MS = 50;

/**
 * Has an instance listen for launches with other rights, and writes its notice. `asked` answers one; the launch then
 * stays connected until the instance ends, unless that stays open.
 */
export function listen(file: string, elevated: boolean, asked: (forgetLayout: boolean, answer: (answer: Answer) => void) => void): Server {
  const pipe = `\\\\.\\pipe\\chamterm-${randomUUID()}`;
  const server = createServer((socket) => {
    socket.on('error', () => {});
    socket.setEncoding('utf8').once('data', (request: string) => {
      asked(request.trim() === 'forget layout', (answer) => {
        if (answer === 'stays') socket.end(`${answer}\n`);
        else socket.write(`${answer}\n`);
      });
    });
  });
  server.on('error', (error) => console.error(`chamterm: no launch with other rights can ask: ${error.message}`));
  // An ordinary launch cannot reach the pipe of an administrator otherwise. All that anyone can do there is ask.
  server.listen({ path: pipe, readableAll: true, writableAll: true });
  writeFileSync(file, JSON.stringify({ pipe, elevated } satisfies Notice));
  return server;
}

/** The notice in a file; null when there is none that can be used. */
export function readNotice(file: string): Notice | null {
  try {
    const { pipe, elevated } = JSON.parse(readFileSync(file, 'utf8')) as Partial<Notice>;
    return typeof pipe === 'string' && NAME.test(pipe) && typeof elevated === 'boolean' ? { pipe, elevated } : null;
  } catch {
    return null;
  }
}

/** Has a launch ask the instance in its directory to close, unless both have the same rights: that one shows itself. */
export function askInstance(file: string, elevated: boolean, forgetLayout: boolean, limits = LIMITS): Promise<Outcome> {
  const { promise: outcome, resolve } = Promise.withResolvers<Outcome>();
  let over = false;
  let timer = setTimeout(resolve, limits.answer, 'no answer');
  void outcome.then(() => {
    over = true;
    clearTimeout(timer);
  });

  function ask(): void {
    if (over) return;
    // Looked at each time: until an instance has started, its predecessor's notice is there, or none.
    const notice = readNotice(file);
    if (notice?.elevated === elevated) return resolve('end');
    if (!notice) return void setTimeout(ask, LOOK_AGAIN_MS);
    let connected = false;
    const socket = connect(notice.pipe, () => {
      connected = true;
      socket.write(forgetLayout ? 'forget layout\n' : 'keep layout\n');
    });
    socket.setEncoding('utf8').on('data', (text: string) => {
      const last = text.trim().split('\n').at(-1);
      clearTimeout(timer);
      if (last === 'stays') resolve('end');
      else if (last === 'closes') timer = setTimeout(resolve, limits.end, 'does not close');
    });
    socket.on('error', () => {});
    // The instance has ended, also when it crashed while it asked.
    socket.on('close', () => {
      if (connected) resolve('open');
      else setTimeout(ask, LOOK_AGAIN_MS);
    });
    void outcome.then(() => socket.destroy());
  }
  ask();
  return outcome;
}

/** What the instance asks about a launch, which is `elevated` when the instance is not (Mark). */
export function question(directory: string, elevated: boolean, programs: string[], layoutKept: boolean): { message: string; detail: string } {
  const [here, there] = elevated ? ['as an ordinary user', 'as administrator'] : ['as administrator', 'as an ordinary user'];
  const names = new Intl.ListFormat('en-US').format(programs);
  return {
    message: `ChamTerm is already open here ${here}`,
    detail: [
      `You started it again in ${directory} ${there}. Close this window and reopen it ${there}?`,
      ...(programs.length ? [`Still running, and ended when it closes: ${names}.`] : []),
      ...(layoutKept ? ['The layout comes back, with a new shell in each terminal.'] : []),
    ].join('\n\n'),
  };
}

/** Why a launch does not open. */
export function refusal(directory: string, elevated: boolean, outcome: 'no answer' | 'does not close'): string {
  const why = outcome === 'no answer' ? 'It does not answer' : 'It did not close';
  return `ChamTerm is already open in ${directory}. ${why}, so this one cannot open there${elevated ? ' as administrator' : ''}. Close its window, then start ChamTerm again.`;
}
