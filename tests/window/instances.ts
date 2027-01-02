/**
 * @license
 * Copyright 2026 - 2027 Materia Technologies, Inc.
 *
 * SPDX-License-Identifier: MIT
 */

/*
 *  2026-12-29  Mark Stega & Claude
 *              Created
 */

// Checks that a directory has one instance of ChamTerm, and that instances are apart from each other. Exits non-zero at
// the first check that fails.
//
//   bun tests/window/instances.ts                 the build in dist/
//   bun tests/window/instances.ts <executable>    a packaged or installed app
import { dlopen } from 'bun:ffi';
import { strict as assert } from 'node:assert';
import { type ChildProcess, spawn, spawnSync } from 'node:child_process';
import { existsSync, symlinkSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { App, command, freePort, gone, newDirectory, temporary, testOptions, within } from './app.ts';

const executable = process.argv[2] && resolve(process.argv[2]);
const windows = process.platform === 'win32';
const mac = process.platform === 'darwin';
const saw = (check: string, detail: string) => console.log(`${check.padEnd(9)} ${detail}`);

const started = new Set<ChildProcess>();

/** Starts ChamTerm, which may hand over to an instance that runs already and end. */
async function launch(cwd: string, ...args: string[]) {
  const [file, ...before] = command(executable);
  const port = await freePort();
  const child = spawn(file, [...before, ...testOptions(port), ...args], { cwd, stdio: ['ignore', 'ignore', 'pipe'] });
  let errors = '';
  child.stderr!.on('data', (data: Buffer) => { errors += data; });
  started.add(child);
  const ended = new Promise<number | null>((done) => child.on('exit', (code) => {
    started.delete(child);
    done(code);
  }));
  return { child, port, ended, errors: () => errors };
}

async function open(directory: string): Promise<{ app: App; pid: number; ended: Promise<number | null> }> {
  const { child, port, ended } = await launch(directory);
  const app = await App.connect(port);
  await app.shellReady();
  return { app, pid: child.pid!, ended };
}

/** Starts ChamTerm where an instance runs already, and expects it to end. */
async function handOver(what: string, cwd: string, ...args: string[]): Promise<void> {
  const { ended } = await launch(cwd, ...args);
  assert.equal(await within(20, `the launch through ${what} to hand over`, ended), 0, 'the exit code');
}

/** Checks that the shell of an instance still answers. */
let answers = 0;
async function answersStill(app: App, when: string): Promise<void> {
  const word = `answer${++answers}`;
  await app.type(windows ? `echo ('${word}' + '-here')` : `echo ${word}''-here`);
  await app.until(`the other instance to answer after ${when}`, new RegExp(`^${word}-here$`, 'm'));
}

/** The process whose window is in front. */
function inFront(): number {
  if (mac) return Number(spawnSync('osascript', ['-e', 'tell application "System Events" to get unix id of first process whose frontmost is true'], { encoding: 'utf8' }).stdout);
  const { GetForegroundWindow, GetWindowThreadProcessId } = dlopen('user32.dll', {
    GetForegroundWindow: { args: [], returns: 'ptr' },
    GetWindowThreadProcessId: { args: ['ptr', 'ptr'], returns: 'u32' },
  }).symbols;
  const owner = new Uint32Array(1);
  GetWindowThreadProcessId(GetForegroundWindow(), owner);
  return owner[0]!;
}

async function comesToFront(pid: number, which: string): Promise<void> {
  let front = 0;
  await within(10, `${which} to come to the front`, (async () => {
    while ((front = inFront()) !== pid) await Bun.sleep(50);
  })()).catch((error: Error) => { throw new Error(`${error.message}; process ${front} is, and not ${pid}`); });
}

try {
  const first = newDirectory('First');
  const second = newDirectory('Second');
  const a = await open(first);
  let b = await open(second);
  assert.notEqual(a.pid, b.pid);
  saw('two', 'two directories have two processes');

  // Both by a second launch, so that each has to pass the other.
  for (const [directory, { pid }, which] of [[first, a, 'the first instance'], [second, b, 'the second instance'], [first, a, 'the first instance again']] as const) {
    await handOver('the same directory', directory);
    if (windows || mac) await comesToFront(pid, which);
  }
  saw('again', `a second launch in a directory ends${windows || mac ? ', and its instance comes to the front' : ''}`);

  const link = join(temporary, 'link');
  symlinkSync(first, link, 'junction');
  await handOver('a link', temporary, link);
  await handOver('a relative path', second, '../First/');
  const otherCase = join(temporary, 'FIRST');
  const sameCase = existsSync(otherCase);
  assert.ok(sameCase || !windows);
  if (sameCase) await handOver('other letter case', temporary, otherCase);
  await answersStill(a.app, 'the launches');
  saw('spelling', `a link${sameCase ? ', other letter case' : ''} and a relative path lead to the same instance`);

  b.app.send('Page.crash').catch(() => {});
  await answersStill(a.app, 'the page of the second crashed');
  process.kill(b.pid, 'SIGKILL');
  await b.ended;
  await answersStill(a.app, 'the second was killed');
  saw('crash', 'the first instance outlives the crash of the page and the end of the process of the second');

  b = await open(second);
  saw('after', 'a launch after the kill opens a new instance');

  if (!windows) {
    // A shell that ignores the request to end keeps ChamTerm for two seconds after its window has closed.
    await b.app.type("trap '' HUP");
    await answersStill(b.app, 'the trap');
    void b.app.evaluate('window.close()').catch(() => {});
    await within(10, 'the window to close', b.app.exited);
    const late = await launch(second);
    const app = await App.connect(late.port);
    await app.shellReady();
    assert.equal(await within(10, 'the instance that was ending to end', b.ended), 0);
    void app.evaluate('window.close()').catch(() => {});
    await within(10, 'the new window to close', app.exited);
    saw('closing', 'a launch while an instance ends opens a new one after it');
  }

  const third = newDirectory('Third');
  const ten = await Promise.all(Array.from({ length: 10 }, () => launch(third)));
  let left = ten.length;
  await within(60, 'nine of ten launches to end', new Promise<void>((done) => {
    for (const { ended } of ten) void ended.then(() => { if (--left <= 1) done(); });
  })).catch((error: Error) => {
    const running = ten.filter(({ child }) => child.exitCode === null && child.signalCode === null);
    throw new Error([`${error.message}; ${left} are left`, ...running.map(({ child, errors }) => `process ${child.pid} wrote: ${errors().trim()}`)].join('\n'));
  });
  const winner = ten.find(({ child }) => child.exitCode === null && child.signalCode === null);
  assert.ok(winner, 'all ten launches ended');
  const app = await App.connect(winner.port);
  await app.shellReady();
  assert.equal(left, 1, 'instances left of ten launches');
  assert.deepEqual(ten.filter((one) => one !== winner).map(({ child }) => child.exitCode), Array(9).fill(0), 'the exit codes of the others');
  saw('ten', 'ten launches at the same moment end with one instance');

  for (const instance of [app, a.app, ...(windows ? [b.app] : [])]) {
    void instance.evaluate('window.close()').catch(() => {});
    await within(15, 'a window to close', instance.exited);
  }
  await within(15, 'every instance to end', Promise.all([a.ended, winner.ended, ...(windows ? [b.ended] : [])]));
  assert.equal(started.size, 0, 'instances still running');
} catch (error) {
  console.error(`FAILED: ${error instanceof Error ? error.message : error}`);
  const left = [...started];
  for (const child of left) child.kill('SIGKILL');
  await Promise.allSettled(left.map(({ pid }) => within(5, 'the end', gone(pid!))));
  process.exit(1);
}
process.exit(0);
