// Windows only: a launch as administrator in a directory whose instance is not, or the other way around (requirements
// 3.1). Electron's instance lock works between the two, but only from the launch to the instance, so the launch waits at
// a named pipe for what the instance says. The pipe also tells it when the instance has ended.
import { randomUUID } from 'node:crypto';
import { connect, createServer, type Socket } from 'node:net';

/** What an instance does about a launch in its directory. */
export type Response =
  /** Comes to the front. */
  | 'show'
  /** Is ending already, and starts the launch's successor after it. */
  | 'succeed'
  /** Asks the person whether to close. */
  | 'ask'
  /** Is ending already, and the launch opens after it. */
  | 'close';

export function respond(launch: { elevated: boolean }, instance: { elevated: boolean; ending: boolean }): Response {
  if (launch.elevated === instance.elevated) return instance.ending ? 'succeed' : 'show';
  return instance.ending ? 'close' : 'ask';
}

/** What an instance says to the launch: that it stays open, that it is asking the person, or that it is closing. */
export type Answer = 'stays' | 'asks' | 'closes';

/** What a launch does in the end: it ends, it opens, or it says why it cannot. */
export type Outcome = 'end' | 'open' | 'no answer' | 'does not close';

const NAME = /^\\\\\.\\pipe\\chamterm-[0-9a-f-]{36}$/;

/** How long an instance has to answer, and to end once it said that it closes: its layout alone may take 5 s. */
const LIMITS = { answer: 10_000, end: 30_000 };

/** The launch's end: a pipe to name to the instance, and what comes of it. */
export function awaitAnswer(limits = LIMITS): { pipe: string; outcome: Promise<Outcome>; close(): void } {
  const pipe = `\\\\.\\pipe\\chamterm-${randomUUID()}`;
  const { promise: outcome, resolve } = Promise.withResolvers<Outcome>();
  let timer = setTimeout(resolve, limits.answer, 'no answer');
  const server = createServer((socket) => {
    socket.setEncoding('utf8').on('data', (text: string) => {
      const last = text.trim().split('\n').at(-1);
      if (last === 'stays') resolve('end');
      clearTimeout(timer);
      if (last === 'closes') timer = setTimeout(resolve, limits.end, 'does not close');
    });
    socket.on('error', () => {});
    // The instance has ended, also when it crashed while it asked.
    socket.on('close', () => resolve('open'));
  });
  // An ordinary instance cannot write to the pipe of an administrator otherwise. Nothing secret goes through it.
  server.listen({ path: pipe, readableAll: true, writableAll: true });
  const close = () => {
    clearTimeout(timer);
    server.close();
  };
  void outcome.then(close);
  return { pipe, outcome, close };
}

/** The instance's end. It stays connected until the instance ends, unless it stays open. */
export function answerAt(pipe: string): (answer: Answer) => void {
  // The name comes from another process, and must not lead to another machine.
  if (!NAME.test(pipe)) return () => {};
  const socket: Socket = connect(pipe);
  socket.on('error', () => {});
  socket.unref();
  return (answer) => {
    if (answer === 'stays') socket.end(`${answer}\n`);
    else socket.write(`${answer}\n`);
  };
}

/** What the instance asks. */
export function question(directory: string, elevated: boolean, programs: string[], layoutKept: boolean): { message: string; detail: string } {
  const how = elevated ? 'as administrator' : 'without administrator rights';
  const names = new Intl.ListFormat('en-US').format(programs);
  return {
    message: `Close ChamTerm and reopen it ${how}?`,
    detail: [
      `It is open in ${directory}, and was started there again ${how}.`,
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
