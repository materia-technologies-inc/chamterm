// Runs the machine's own default shell in a real pseudoterminal. The tests run at the same time, each with a session of
// its own, because a shell can take seconds to start.
import { afterAll, expect, test } from 'bun:test';
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { shellProfiles } from './profiles.ts';
import { type Session, sessionEnvironment, startSession } from './session.ts';

const WINDOWS = process.platform === 'win32';
const SLOW = 15_000;
const directory = realpathSync(mkdtempSync(join(tmpdir(), 'chamterm-session-')));
const started: Session[] = [];

afterAll(async () => {
  await Promise.all(started.map((session) => session.end()));
  rmSync(directory, { recursive: true, force: true });
});

/** A session in the default shell, and a way to wait for its output. Wide, so that no line wraps. */
async function start(cwd = directory) {
  const [shell] = await shellProfiles();
  let bytes = Buffer.alloc(0);
  let wake = () => {};
  const session = startSession({
    shell: shell!, cwd, cols: 300, rows: 50,
    output: (more) => {
      bytes = Buffer.concat([bytes, more]);
      wake();
    },
  });
  started.push(session);
  const seen = () => bytes.toString();
  /** Waits until the output matches; the test's own time limit ends a wait that never does. */
  const until = async (pattern: RegExp) => {
    for (;;) {
      const match = pattern.exec(seen());
      if (match) return match;
      await new Promise<void>((resolve) => { wake = resolve; });
    }
  };
  return { session, seen, until, type: (line: string) => session.write(`${line}\r`) };
}

const isRunning = (pid: number) => {
  try {
    return process.kill(pid, 0);
  } catch {
    return false;
  }
};

// The output looked for never stands in the typed line itself, which the shell shows too.
test.concurrent('echo returns its output', async () => {
  const { type, until } = await start();
  type(WINDOWS ? 'echo ("ret" + "urned")' : "echo ret''urned");
  await until(/returned/);
}, SLOW);

test.concurrent('the shell starts in the directory asked for', async () => {
  const { type, until } = await start();
  type('echo "at:${PWD}:"');
  expect((await until(/at:([^$\r\n]+):/))[1]).toBe(directory);
}, SLOW);

test.concurrent('a resize reaches the program', async () => {
  const { session, type, until } = await start();
  session.resize(123, 45);
  type(WINDOWS ? 'echo "size:$($Host.UI.RawUI.WindowSize.Height) $($Host.UI.RawUI.WindowSize.Width):"' : 'echo "size:$(stty size):"');
  expect((await until(/size:(\d+ \d+):/))[1]).toBe('45 123');
}, SLOW);

test.concurrent('all output has come by the time the exit is reported', async () => {
  const { session, seen, type } = await start();
  type(WINDOWS ? '1..500 | % { "row$_" }; "la" + "st"; exit' : "for i in $(seq 500); do echo row$i; done; echo la''st; exit");
  await session.exited;
  expect(seen()).toMatch(/last\r?\n/);
}, SLOW);

test.concurrent('the exit code is reported, and a resize or a write after the exit does nothing', async () => {
  const { session, type } = await start();
  type('exit 3');
  expect(await session.exited).toBe(3);
  session.resize(80, 24);
  session.write('x');
  expect(await session.end()).toBe(3);
}, SLOW);

test.concurrent('ending a session leaves no process behind, in front, in the background or below another', async () => {
  // Starts itself once more, and both stay until they are ended.
  const program = join(directory, 'stay.mjs');
  writeFileSync(program, `import { spawn } from 'node:child_process';
    console.log(process.argv[2] + '=' + process.pid + ':');
    if (!process.argv[2].endsWith('-child')) spawn(process.execPath, [import.meta.filename, process.argv[2] + '-child'], { stdio: 'inherit' });
    setInterval(() => {}, 1000);`);
  const { session, type, until } = await start();
  type(WINDOWS ? `Start-Process -NoNewWindow '${process.execPath}' '${program}','back'` : `'${process.execPath}' '${program}' back &`);
  const pids = [session.pid, Number((await until(/back=(\d+):/))[1]), Number((await until(/back-child=(\d+):/))[1])];
  type(`${WINDOWS ? '& ' : ''}'${process.execPath}' '${program}' front`);
  pids.push(Number((await until(/front=(\d+):/))[1]), Number((await until(/front-child=(\d+):/))[1]));
  expect(pids.filter(isRunning)).toEqual(pids);
  await session.end();
  while (pids.some(isRunning)) await new Promise(setImmediate);
}, SLOW);

test.concurrent('héllo € typed ten times comes back intact', async () => {
  const { type, until } = await start();
  for (let i = 1; i <= 10; i++) type(WINDOWS ? `echo ('héllo €' + ${i} + ':')` : `echo 'héllo €'${i}':'`);
  for (let i = 1; i <= 10; i++) await until(new RegExp(`héllo €${i}:`));
}, SLOW);

test('the shell learns which terminal it is in, and gets a UTF-8 locale on macOS when it has none', () => {
  expect(sessionEnvironment({ A: 'a', B: undefined, TERM: 'dumb' }, 'win32')).toEqual({ A: 'a', TERM: 'xterm-256color', COLORTERM: 'truecolor', TERM_PROGRAM: 'ChamTerm' });
  expect(sessionEnvironment({}, 'darwin').LANG).toBe('en_US.UTF-8');
  expect(sessionEnvironment({ LANG: 'de_DE.UTF-8' }, 'darwin').LANG).toBe('de_DE.UTF-8');
  expect(sessionEnvironment({ LC_ALL: 'C' }, 'darwin').LANG).toBeUndefined();
});
