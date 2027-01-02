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

// Checks in a real window that the tab of a terminal out of view shows what its program does, that a desktop
// notification comes only while the window is not focused, and that output is taken in at full speed out of view. Exits
// non-zero at the first check that fails.
//
//   bun tests/window/activity.ts                 the build in dist/
//   bun tests/window/activity.ts <executable>    a packaged or installed app
//
// Leaves a picture of the marks in release/window-check/.
import { strict as assert } from 'node:assert';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { App, newDirectory, within } from './app.ts';

const PICTURES = `${import.meta.dir}/../../release/window-check`;
const windows = process.platform === 'win32';
const [executable] = process.argv.slice(2);
const saw = (check: string, detail: string) => console.log(`${check.padEnd(9)} ${detail}`);

const directory = newDirectory('work');
// Writes what each line that it gets has in base64, asks for the status protocol first, and prints a flood for `flood`.
writeFileSync(join(directory, 'says.mjs'), `import { createInterface } from 'node:readline';
process.stdin.setRawMode(true);
let all = '';
process.stdout.write('\\x1b]7501;?\\x1b\\\\\\x1b[c');
process.stdin.on('data', (data) => {
  if (all === null) return;
  all += data;
  if (!/\\x1b\\[\\?[\\d;]*c/.test(all)) return;
  process.stdout.write((all.startsWith('\\x1b]7501;?\\x1b\\\\') ? 'supported' : 'unsupported ' + JSON.stringify(all)) + '\\r\\n');
  all = null;
});
createInterface({ input: process.stdin }).on('line', (line) => {
  const word = line.split(' ').at(-1);
  if (word === 'flood') process.stdout.write(('x'.repeat(99) + '\\n').repeat(100_000) + 'flooded\\r\\n');
  else if (word) process.stdout.write(Buffer.from(word, 'base64'));
});
`);

const app = await App.start(executable, [], directory);
/** Has the program in a terminal write something, in view or not. */
const say = (terminal: number, text: string) => app.evaluate(`chamterm.writeTerminal(${terminal}, ${JSON.stringify(` ${text === 'flood' ? text : Buffer.from(text).toString('base64')}\r`)})`);
const mark = (at: number) => `document.querySelectorAll('cw-secondary-tab')[${at}].querySelector('.dot').dataset.mark`;
const marked = (at: number, what: string) => app.waitFor(`the mark "${what}" on tab ${at + 1}`, `${mark(at)} === '${what}'`);
const status = (state: string, message = '') => `\x1b]7501;state=${state}:msg=${Buffer.from(message).toString('base64')}\x1b\\`;
const noted = () => app.evaluate<[number, string, string][]>('globalThis.noted.splice(0)');

try {
  await app.shellReady();
  // What the page asks the host to show.
  await app.evaluate(`(() => {
    const { host } = workspace;
    globalThis.noted = [];
    workspace.host = { ...host, notify: (...about) => { noted.push(about); return host.notify(...about); } };
  })()`);

  await app.type('node says.mjs');
  await app.until('the program to be told that the status protocol is supported', /^supported$/m, 30);
  saw('protocol', 'a program that asks learns that ChamTerm knows OSC 7501');

  await say(1, status('blocked', 'here'));
  await app.waitFor('the report', 'noted.length > 0');
  assert.equal(await app.evaluate(mark(0)), '', 'a mark on the tab in view');
  await say(1, status('idle'));

  await app.evaluate('void workspace.open()');
  await app.shellReady();
  await noted();
  await say(1, 'some output');
  await marked(0, 'working');
  await marked(0, '');
  await say(1, status('working'));
  await marked(0, 'working');
  await say(1, status('blocked', 'May I?'));
  await marked(0, 'blocked');
  assert.deepEqual((await noted()).map(([id, , text]) => [id, text]), [[1, 'May I?']], 'the notifications');
  mkdirSync(PICTURES, { recursive: true });
  const picture = async (name: string) => writeFileSync(`${PICTURES}/${process.platform}-${name}.png`, Buffer.from((await app.send('Page.captureScreenshot')).data as string, 'base64'));
  await picture('mark-blocked');
  await say(1, status('working') + status('done', 'ok'));
  await marked(0, 'finished');
  await picture('mark-finished');
  saw('status', 'the tab shows a program that works, that waits for the user, and that is done');

  await app.evaluate('workspace.select(1)');
  await marked(0, '');
  await app.evaluate('workspace.select(2)');
  assert.equal(await app.evaluate(mark(0)), '', 'the mark after the finish was seen');
  for (const [name, signal] of [['BEL', '\x07'], ['OSC 9', '\x1b]9;hello\x07'], ['OSC 777', '\x1b]777;notify;a;b\x07'], ['OSC 133', '\x1b]133;C\x07\x1b]133;D\x07']] as const) {
    await say(1, signal);
    await marked(0, 'finished').catch((error: Error) => { throw new Error(`${name}: ${error.message}`); });
    await app.evaluate('workspace.select(1), workspace.select(2)');
    await marked(0, '');
  }
  saw('signals', 'BEL, OSC 9, OSC 777 and OSC 133 show as finished, until the tab is seen');

  await app.evaluate('void workspace.select(1)');
  // The second terminal's shell runs a command out of view.
  await app.evaluate(`workspace.terminals.get(2).xterm.input('echo done\\r')`);
  await marked(1, 'finished');
  saw('command', 'the shell says when a command has finished');

  // A program that ends without giving the mouse back.
  await app.evaluate(`void (workspace.select(2), globalThis.took = false, terminal.parser.registerCsiHandler({ prefix: '?', final: 'h' }, (modes) => { took ||= modes.includes(1003); return false; }))`);
  await app.type(`node -e "process.stdout.write('\\x1b[?1003h' + 'mouse' + 'taken')"`);
  await app.waitFor('the program to take the mouse, and the prompt to give it back', `took && terminal.modes.mouseTrackingMode === 'none'`);
  const { x, y } = await app.evaluate<{ x: number; y: number }>(`(({ x, y }) => ({ x, y }))([...document.querySelectorAll('.xterm-screen')].find((screen) => screen.offsetParent).getBoundingClientRect())`);
  await app.drag({ x: x + 5, y: y + 5 }, { x: x + 200, y: y + 60 });
  assert.notEqual(await app.evaluate('terminal.getSelection().trim()'), '', 'a drag selects nothing');
  await app.evaluate('terminal.clearSelection()');
  saw('mouse', 'a drag selects text at the prompt, after a program that kept the mouse');

  // The other terminal of the group is the one that its tab selects.
  await app.evaluate(`void (workspace.select(2), workspace.tile(workspace.groups.list[0], true), workspace.openGroup())`);
  await app.waitFor('the second group', 'workspace.groups.active === 3');
  await say(1, status('blocked'));
  await marked(0, 'blocked');
  saw('tiled', 'the tab of a tiled group shows it for a terminal inside');
  await say(1, status('idle'));

  // How long the flood takes until xterm.js has it, out of view and in view.
  const flood = async () => {
    const from = performance.now();
    const line = `(() => { const { active } = workspace.terminals.get(1).xterm.buffer; return active.getLine(active.baseY + active.cursorY - 1)?.translateToString(true) === 'flooded'; })()`;
    await say(1, 'flood');
    await within(30, 'the flood', app.evaluate(`(async () => { while (!${line}) await new Promise((next) => setTimeout(next, 5)); })()`));
    await say(1, 'over\r\n');
    await app.evaluate(`(async () => { while (${line}) await new Promise((next) => setTimeout(next, 5)); })()`);
    return performance.now() - from;
  };
  // The best of three each, in turn, since another program can slow down any one of them.
  const [hidden, seen] = [[], []] as [number[], number[]];
  await flood();
  for (let i = 0; i < 3; i++) {
    await app.evaluate('workspace.select(3)');
    hidden.push(await flood());
    await app.evaluate('workspace.select(1)');
    seen.push(await flood());
  }
  saw('speed', `10 MB out of view in ${Math.min(...hidden).toFixed()} ms, in view in ${Math.min(...seen).toFixed()} ms`);
  assert.ok(Math.min(...hidden) < Math.min(...seen) * 1.5, 'output out of view is slower');

  // Focused, no notification comes; another ChamTerm in front takes the focus away. Under a number of its own, so that
  // none before it was too soon.
  const outcome = () => app.evaluate<string>(`chamterm.notify(99, 'ChamTerm check', 'A notification')`);
  if (process.env.NEVER_FOCUSED === undefined) {
    await app.send('Page.bringToFront');
    assert.equal(await outcome(), 'the window is focused');
    const other = await App.start(executable, [], newDirectory('other'));
    await other.shellReady();
    const result = await outcome();
    other.process.kill();
    await other.exited;
    saw('notify', `focused: none; not focused: ${result}`);
    // Linux's runner has nothing that shows notifications, and macOS shows them only for a signed app.
    if (windows) assert.equal(result, 'shown');
  } else {
    assert.equal(await outcome(), 'shown');
    assert.equal(await outcome(), 'too soon after the last one');
    saw('notify', 'shown by the stand-in, once a second at most');
  }
  assert.deepEqual(app.errors, []);
} catch (error) {
  console.error(`FAILED: ${(error as Error).message}`);
  for (const line of app.errors) console.error(`the page logged: ${line}`);
  process.exitCode = 1;
}
app.process.kill();
await app.exited;
process.exit();
