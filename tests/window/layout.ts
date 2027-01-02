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

// Checks that the layout of a directory comes back in the next instance there, and that it can be forgotten. Exits
// non-zero at the first check that fails.
//
//   bun tests/window/layout.ts                 the build in dist/
//   bun tests/window/layout.ts <executable>    a packaged or installed app
import { dlopen } from 'bun:ffi';
import { strict as assert } from 'node:assert';
import { spawn } from 'node:child_process';
import { existsSync, readFileSync, rmdirSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { directoryKey } from '../../src/host/directory-key.ts';
import { App, command, newDirectory, temporary, testOptions, within } from './app.ts';

const executable = process.argv[2] && resolve(process.argv[2]);
const windows = process.platform === 'win32';
const saw = (check: string, detail: string) => console.log(`${check.padEnd(9)} ${detail}`);

const directory = newDirectory('layout');
const inner = newDirectory(join('layout', 'inner directory'));
const doomed = newDirectory(join('layout', 'doomed'));
const file = join(temporary, 'data', 'instances', directoryKey(directory), 'layout.json');
const NOTICE = `document.querySelector('#notice')`;
const START = 'workspace.groups.list.length === 1 && workspace.groups.terminals.length === 1';

let app = undefined as unknown as App;
const start = async (...args: string[]) => {
  app = await App.start(executable, args, directory);
  // The page has loaded a moment before its script has run.
  await app.waitFor('the groups', 'globalThis.workspace?.active');
};

/** Closes the window and waits for ChamTerm to end, which saves the layout. */
async function close(): Promise<void> {
  void app.evaluate('window.close()').catch(() => {});
  await within(15, 'the app to end', app.exited);
  assert.deepEqual(app.errors, []);
}

const savedDirectories = () => (JSON.parse(readFileSync(file, 'utf8')) as { groups: { terminals: { directory: string }[] }[] }).groups.flatMap(({ terminals }) => terminals.map((each) => each.directory));

/** What comes back: everything about the groups, and of the terminals their names and shells. */
const groups = () => app.evaluate<object>(`workspace.groups.layout((id) => { const { name, shell } = workspace.terminals.get(id).described; return { name, shell }; })`);

/** Goes to a directory in the selected terminal, or only says where it is. */
async function place(cmd = false, to?: string): Promise<string> {
  if (!cmd) await app.shellReady();
  else await app.until('the prompt of cmd', /^[A-Z]:.*>$/m);
  if (to) await app.type(`cd "${to}"`);
  await app.type(cmd ? 'echo at:%CD%:' : windows ? 'echo "at:${PWD}:"' : 'echo "at:$PWD:"');
  return (await app.until('the shell to say where it is', to ? new RegExp(`^at:(.*${to.split(/[\\/]/).at(-1)}):$`, 'm') : /^at:([^%$]+):$/m))[1]!;
}

/** Asks the window whether Windows may end, as Windows does before it ends every program. */
async function windowsEnds(): Promise<void> {
  const { FindWindowW, SendMessageW } = dlopen('user32.dll', {
    FindWindowW: { args: ['ptr', 'ptr'], returns: 'ptr' },
    SendMessageW: { args: ['ptr', 'u32', 'usize', 'i64'], returns: 'i64' },
  }).symbols;
  const window = FindWindowW(null, Buffer.from(`${await app.evaluate<string>('document.title')}\0`, 'utf16le'));
  assert.ok(window, 'the window is not found');
  const WM_QUERYENDSESSION = 0x11;
  assert.equal(Number(SendMessageW(window, WM_QUERYENDSESSION, 0, 0)), 1, 'ChamTerm keeps Windows from ending');
}

try {
  await start();
  await place();
  const shells = await app.evaluate<{ id: string }[]>('chamterm.shells()');
  // Not just any other: the last one in /etc/shells can be tmux.
  const other = windows ? 'cmd' : shells.find(({ id }) => id.endsWith('/sh'))!.id;
  // The first group is tabbed, with a terminal in a directory that goes away; the second is tiled, with another shell.
  await app.evaluate('void workspace.open()');
  await place(false, doomed);
  await app.evaluate(`void workspace.openGroup(${JSON.stringify(other)})`);
  await app.waitFor('the second group', 'workspace.groups.list.length === 2');
  await place(windows, inner);
  await app.evaluate(`(() => {
    const group = workspace.groups.list[1];
    workspace.active.givenName = 'build';
    workspace.groups.rename(group, 'tests');
    group.color = workspace.groups.colors[5];
    workspace.split('down');
  })()`);
  await place();
  await app.evaluate(`workspace.split('right')`);
  await place();
  await app.evaluate(`workspace.select(workspace.groups.list[1].terminals[0])`);
  // Not in its middle, where the other divider ends.
  await app.waitFor('the dividers', `document.querySelectorAll('.divider').length === 2`);
  const { x, y } = await app.evaluate<{ x: number; y: number }>(`(() => { const { x, y, width, height } = document.querySelector('.divider.down').getBoundingClientRect(); return { x: x + width / 4, y: y + height / 2 }; })()`);
  await app.drag({ x, y }, { x, y: y - 90 });
  await app.waitFor('the names of the shells', `[...workspace.terminals.values()].every(({ shell }) => shell.name)`);
  const before = await groups();
  await close();
  rmdirSync(doomed);

  await start();
  await app.waitFor('the shells', `workspace.terminals.size === 5 && [...workspace.terminals.values()].every(({ shell }) => shell.name)`);
  assert.deepEqual(await groups(), before);
  assert.equal(await app.evaluate('workspace.active.name'), 'build');
  assert.equal(await place(windows), inner, 'the directory of the other shell');
  await app.evaluate('workspace.select(workspace.groups.list[1].terminals[1])');
  assert.equal(await place(), inner, 'the directory of a split');
  await app.evaluate('workspace.select(workspace.groups.list[0].terminals[1])');
  assert.equal(await place(), directory, 'the directory instead of one that is gone');
  saw('layout', 'groups, names, colors, arrangement, shells and directories come back');

  // As when the machine restarts, or ChamTerm crashes.
  await app.evaluate(`workspace.groups.rename(workspace.groups.list[0], 'renamed'); void workspace.select(workspace.groups.terminals[0])`);
  await within(10, 'the layout to be saved', (async () => { while (!/"renamed"/.test(readFileSync(file, 'utf8'))) await Bun.sleep(50); })());
  const killed = await groups();
  const directories = savedDirectories();
  assert.deepEqual(directories, [directory, directory, inner, inner, inner]);
  app.process.kill('SIGKILL');
  await app.exited;
  await start();
  assert.deepEqual(await groups(), killed);
  // The first save comes before the shells say where they are.
  await within(10, 'the first save', (async () => { while (statSync(file).mtimeMs < app.launched) await Bun.sleep(5); })());
  assert.deepEqual(savedDirectories(), directories, 'the directories saved before the shells ran');
  saw('kill', 'the layout comes back after ChamTerm was killed');

  if (windows) {
    await windowsEnds();
    // The shells end before ChamTerm, one by one.
    await app.evaluate('while (workspace.groups.terminals.length > 1) workspace.close(workspace.groups.terminals[0])');
    await app.shellReady();
    await app.type('exit');
    await within(15, 'the app to end', app.exited);
    await start();
    assert.deepEqual(await groups(), killed);
    saw('restart', 'the layout comes back after Windows ended');
  }

  await close();
  writeFileSync(file, readFileSync(file, 'utf8').slice(0, 200));
  await start();
  await app.waitFor('the notice', `/could not be read/.test(${NOTICE}.textContent) && !${NOTICE}.hidden`);
  assert.equal(await app.evaluate(START), true, 'one group with one terminal');
  assert.ok(existsSync(file.replace('.json', '-damaged.json')), 'the damaged file is not set aside');
  saw('damaged', 'a layout that cannot be read is set aside, and the window says so and has one group');

  await app.shellReady();
  await app.evaluate('void workspace.open()');
  await close();
  await start();
  assert.equal(await app.evaluate(START), false, 'a layout is saved again');
  await app.click('#nav-bar cw-toggle-icon-button:nth-child(2)');
  await app.click('.forget-layout');
  await app.click('cw-dialog [slot="actions"] cw-button:last-child');
  await within(10, 'the layout to go', (async () => { while (existsSync(file)) await Bun.sleep(20); })());
  await app.evaluate('void workspace.open()');
  await close();
  assert.ok(!existsSync(file), 'a layout is saved after it was forgotten');
  await start();
  assert.equal(await app.evaluate(START), true, 'the forgotten layout is gone');
  saw('forget', 'Forget saved layout in the options clears it, for this instance too');

  await app.evaluate('void workspace.open()');
  await close();
  await start('--forget-layout');
  assert.equal(await app.evaluate(START), true, 'the layout is gone');
  await app.evaluate('void workspace.open()');
  await within(10, 'the layout to be saved', (async () => { while (!existsSync(file)) await Bun.sleep(20); })());
  const [program, ...itsArgs] = command(executable);
  const second = spawn(program, [...itsArgs, ...testOptions(0), '--forget-layout'], { cwd: directory, stdio: ['ignore', 'ignore', 'pipe'] });
  await within(20, 'the second launch to end', new Promise((done) => second.on('exit', done)));
  await close();
  assert.ok(!existsSync(file), 'the layout is saved after chamterm --forget-layout');
  saw('command', 'chamterm --forget-layout clears it, also where an instance is open');

  await start();
  await app.shellReady();
  await within(10, 'the layout to be saved', (async () => { while (!existsSync(file)) await Bun.sleep(20); })());
  await app.type('exit');
  await within(15, 'the app to end', app.exited);
  assert.ok(!existsSync(file), 'a layout is left after the last terminal closed');
  saw('last', 'no layout is left when the last terminal closes');
} catch (error) {
  console.error(`FAILED: ${(error as Error).message}`);
  for (const line of app?.errors ?? []) console.error(`the page logged: ${line}`);
  process.exitCode = 1;
  app?.process.kill();
  await app?.exited;
}
process.exit();
