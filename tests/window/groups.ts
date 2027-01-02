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

// Checks the nav bar, the side pane and the group control in a real window. Exits non-zero at the first check that fails.
//
//   bun tests/window/groups.ts                 the build in dist/
//   bun tests/window/groups.ts <executable>    a packaged or installed app
//
// Leaves pictures of the group control and a group's menu in release/window-check/.
import { strict as assert } from 'node:assert';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { App, newDirectory, TITLE, within } from './app.ts';

const PICTURES = `${import.meta.dir}/../../release/window-check`;
const windows = process.platform === 'win32';
const saw = (check: string, detail: string) => console.log(`${check.padEnd(9)} ${detail}`);

// A repository, as its files are; no commit is needed for its branch.
const repository = newDirectory('api');
newDirectory('api/.git');
newDirectory('api/src');
const checkOut = (branch: string) => writeFileSync(join(repository, '.git', 'HEAD'), `ref: refs/heads/${branch}\n`);
checkOut('main');
const plain = newDirectory('plain');

const GROUPS = '#nav-bar cw-toggle-icon-button:nth-child(1)';
const OPTIONS = '#nav-bar cw-toggle-icon-button:nth-child(2)';
/** A group's section in the control, and a terminal's row in it; both from 1. */
const section = (group: number) => `#side-pane section:nth-child(${group})`;
const row = (group: number, terminal: number) => `${section(group)} .terminal-row:nth-child(${terminal + 1})`;

type Listed = [group: string, ...terminals: [name: string, place: string][]];
/** What the control lists. */
const listed = (app: App) => app.evaluate<Listed[]>(`[...document.querySelectorAll('#side-pane section')].map((section) => [section.querySelector('.group-row .label').textContent,
  ...[...section.querySelectorAll('.terminal-row')].map((row) => [row.querySelector('.label').textContent, row.querySelector('.place').textContent])])`);
const terminals = (app: App) => app.evaluate<number[][]>('workspace.groups.list.map(({ terminals }) => terminals)');
const showsPlace = (app: App, at: string, place: string) => app.waitFor(`the place ${place}`, `document.querySelector('${at} .place')?.textContent === '${place}'`);

let words = 0;
async function answers(app: App): Promise<void> {
  const word = `word${++words}`;
  await app.type(windows ? `echo ('${word}' + '-here')` : `echo ${word}''-here`);
  await app.until(`${word} from the selected terminal`, new RegExp(`^${word}-here$`, 'm'), 30);
}

const processId = async (app: App) => {
  await app.type(windows ? 'echo "pid:${PID}:"' : 'echo "pid:$$:"');
  return Number((await app.until('the shell\'s process id', /^pid:(\d+):$/m))[1]);
};

/** Opens a menu, whose name field then has the keyboard. */
async function openMenu(app: App, selector: string, button: 'left' | 'right' = 'left'): Promise<void> {
  await app.click(selector, button);
  await app.waitFor('the menu\'s name field', `document.activeElement === document.querySelector('.menu cw-text-field')`);
  assert.deepEqual(await app.evaluate(`(({ scrollWidth, clientWidth, scrollHeight, clientHeight }) => [scrollWidth - clientWidth, scrollHeight - clientHeight])(document.querySelector('.menu'))`), [0, 0], 'the menu scrolls');
}

/** Types into the name field of the open menu, over what it has, and closes the menu with Enter. */
async function rename(app: App, name: string): Promise<void> {
  await app.evaluate(`(() => { const field = document.querySelector('.menu cw-text-field'); field.focus(); field.select(); })()`);
  if (name) await app.type(name);
  else {
    await app.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Delete', code: 'Delete', windowsVirtualKeyCode: 46 });
    await app.type('');
  }
  await app.waitFor('the menu to close', `!document.querySelector('.menu')`);
}

async function picture(app: App, name: string): Promise<void> {
  mkdirSync(PICTURES, { recursive: true });
  writeFileSync(`${PICTURES}/${process.platform}-${name}.png`, Buffer.from((await app.send('Page.captureScreenshot')).data, 'base64'));
}

let app = await App.start(process.argv[2], [], repository);
try {
  await app.shellReady();
  assert.ok(await app.evaluate(`document.getElementById('side-pane').hidden`), 'the side pane is open at the start');
  const wide = await app.evaluate<number>('terminal.cols');
  await app.click(GROUPS);
  await app.waitFor('the terminal to make room', `terminal.cols < ${wide}`);
  await showsPlace(app, row(1, 1), 'api [main]');
  assert.equal((await listed(app))[0]![0], 'api', 'the name of the first group');
  await app.click(OPTIONS);
  assert.equal(await app.evaluate(`document.querySelector('#side-pane h2').textContent`), 'Options');
  await app.click(OPTIONS);
  assert.ok(await app.evaluate(`document.getElementById('side-pane').hidden`), 'the same icon again closes the pane');
  await app.click(GROUPS);
  await app.click('#side-pane header cw-icon-button');
  await app.waitFor('the terminal to have its width again', `terminal.cols === ${wide}`);
  await app.click(GROUPS);
  await app.waitFor('the terminal to make room again', `terminal.cols < ${wide}`);
  await answers(app);
  // Each step waits for a frame, in which the view has its new size. A machine too slow for that tries again.
  const resizes = await within(20, 'frames that are quick enough', app.evaluate<number>(`(async () => {
    const frame = () => new Promise(requestAnimationFrame);
    for (;;) {
      await new Promise((done) => setTimeout(done, 300));
      let count = 0;
      let longest = 0;
      const counting = terminal.onResize(() => count++);
      for (let i = 0; i < 4; i++) {
        const start = performance.now();
        workspace.sideBar.toggle('groups');
        await frame();
        await frame();
        longest = Math.max(longest, performance.now() - start);
      }
      await new Promise((done) => setTimeout(done, 300));
      counting.dispose();
      if (longest < 80) return count;
    }
  })()`));
  assert.equal(resizes, 0, 'resizes of the terminal while the pane opens and closes quickly');
  saw('pane', 'the icons open and close the side pane, the terminal makes room, and keeps the keyboard');

  checkOut('fix/auth');
  await app.type('cd src');
  await showsPlace(app, row(1, 1), 'api [fix/auth]');
  await app.type(`cd '${plain}'`);
  await showsPlace(app, row(1, 1), 'plain');
  await app.type(`cd '${repository}'`);
  await showsPlace(app, row(1, 1), 'api [fix/auth]');
  saw('place', 'each terminal shows its repository and branch, or its directory, and follows cd');

  await app.click('#side-pane .content > .command');
  await app.waitFor('the second group', 'workspace.groups.list.length === 2');
  await app.shellReady();
  await app.click(`${section(1)} .group-row cw-icon-button`);
  await picture(app, 'group-menu');
  await app.click('.menu .command');
  await app.shellReady();
  assert.deepEqual(await terminals(app), [[1, 3], [2]]);
  assert.deepEqual((await listed(app)).map(([group]) => group), ['api', 'api (2)']);
  await app.click(`${row(2, 1)} .choose`);
  assert.equal(await app.evaluate('workspace.groups.active'), 2);
  assert.equal(await app.evaluate('document.title'), `${TITLE}${repository} (2)`);
  await answers(app);
  saw('groups', 'the control opens a group, opens a terminal in one, and selects a terminal');

  await app.click(`${row(1, 1)} .choose`);
  const shell = await processId(app);
  await app.drag(`${row(1, 1)} .choose`, section(2));
  assert.deepEqual(await terminals(app), [[3], [2, 1]]);
  assert.equal(await app.evaluate('workspace.groups.active'), 1, 'the selected terminal after the drag');
  assert.equal(await processId(app), shell, 'the shell after the drag');
  await app.until('the text from before the drag', new RegExp(`^word1-here$`, 'm'));
  // Dropped outside every group, it stays where it is.
  await app.drag(`${row(2, 2)} .choose`, '#terminals');
  assert.deepEqual(await terminals(app), [[3], [2, 1]]);
  saw('drag', 'a terminal dragged to another group keeps its shell and its text');

  await openMenu(app, `${section(2)} .group-row cw-icon-button`);
  await app.click('.menu .colors button:nth-child(4)');
  await rename(app, 'API fix');
  // An agent changes its title while it works, also in the middle of a click.
  const dots = await app.middle(`${row(2, 2)} cw-icon-button`);
  const mouse = (type: string) => app.send('Input.dispatchMouseEvent', { type, ...dots, button: 'left', clickCount: 1 });
  await mouse('mousePressed');
  await app.evaluate(`new Promise((done) => terminal.write('\\x1b]0;working\\x07', () => done(0)))`);
  assert.equal((await listed(app))[1]![2]![0], 'working');
  await mouse('mouseReleased');
  await app.waitFor('the menu after a click during which the title changed', `document.activeElement === document.querySelector('.menu cw-text-field')`);
  await rename(app, 'build');
  const [, second] = await listed(app);
  assert.deepEqual([second![0], second![2]![0]], ['API fix', 'build']);
  assert.equal(await app.evaluate('workspace.groups.list[1].color.name'), 'Pink');
  const label = `document.querySelector('cw-secondary-tab:nth-child(3) .label').textContent`;
  assert.equal(await app.evaluate(label), 'build');
  // The user's name stays when the program sets a title, and the title is back when the name is taken away.
  await app.evaluate(`new Promise((done) => terminal.write('\\x1b]0;from the program\\x07', () => done(0)))`);
  assert.equal(await app.evaluate(label), 'build');
  await picture(app, 'groups');
  await openMenu(app, 'cw-secondary-tab:nth-child(3) .label', 'right');
  await rename(app, '');
  assert.notEqual(await app.evaluate(label), 'build');
  // The name that the program gave is there to be changed, and stays the program's until it is.
  await openMenu(app, 'cw-secondary-tab:nth-child(3) .label', 'right');
  const shown = await app.evaluate<string>(label);
  assert.equal(await app.evaluate(`document.querySelector('.menu cw-text-field').value`), shown, 'the name in the field');
  assert.equal(await app.evaluate('workspace.active.givenName'), '');
  await app.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'ArrowRight', code: 'ArrowRight', windowsVirtualKeyCode: 39 });
  await app.type('!');
  await app.waitFor('the menu to close', `!document.querySelector('.menu')`);
  assert.equal(await app.evaluate(label), `${shown}!`);
  await openMenu(app, 'cw-secondary-tab:nth-child(3) .label', 'right');
  await rename(app, '');

  await app.evaluate(`new Promise((done) => { window.sent = []; terminal.onData((data) => sent.push(data)); terminal.focus(); terminal.write('\\x1b[?2004h', () => done(0)); })`);
  for (const modifiers of [2, 8]) {
    const enter = { key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, modifiers };
    await app.send('Input.dispatchKeyEvent', { type: 'keyDown', text: '\r', ...enter });
    await app.send('Input.dispatchKeyEvent', { type: 'keyUp', ...enter });
  }
  assert.deepEqual(await app.evaluate('sent'), ['\n', '\n'], 'Ctrl+Enter and Shift+Enter');
  await app.evaluate(`new Promise((done) => terminal.write('\\x1b[?2004l', () => done(0)))`);
  await app.press('c', 'KeyC', 'ctrl');
  await answers(app);
  saw('names', 'the menus name and color a group, and name a terminal, also from its tab');

  await app.type(windows ? "echo ('bu' + 'sy'); ping -n 600 127.0.0.1 | Out-Null" : "echo bu''sy; sleep 600");
  await app.until('the program to run', /^busy$/m);
  const closeGroup = async (group: number) => {
    await app.click(`${section(group)} .group-row cw-icon-button`);
    await app.click('.menu .command:last-child');
  };
  const answer = async (button: number) => {
    // The dialog moves while it opens.
    await app.waitFor('the question', `document.querySelector('cw-dialog')?.open`);
    await app.evaluate(`document.querySelector('cw-dialog cw-button:nth-child(${button})').click()`);
    await app.waitFor('the question to close', `!document.querySelector('cw-dialog')`);
  };
  await closeGroup(2);
  await answer(1);
  assert.deepEqual(await terminals(app), [[3], [2, 1]], 'after Cancel');
  await closeGroup(2);
  await answer(2);
  await app.waitFor('the group to close', 'workspace.groups.list.length === 1');
  const mac = process.platform === 'darwin';
  const closed = `document.getElementById('side-pane').hidden`;
  await app.press('b', 'KeyB', mac ? 'meta' : 'ctrl shift');
  assert.ok(await app.evaluate(closed), 'the key closes the groups pane');
  await app.press('b', 'KeyB', mac ? 'meta' : 'ctrl shift');
  assert.ok(!await app.evaluate(closed), 'the key opens the groups pane');
  await app.press('g', 'KeyG', mac ? 'shift meta' : 'ctrl shift');
  await app.waitFor('another group', 'workspace.groups.list.length === 2');
  await app.shellReady();
  await closeGroup(2);
  await app.waitFor('the idle group to close', 'workspace.groups.list.length === 1');
  assert.ok(!await app.evaluate(`Boolean(document.querySelector('cw-dialog'))`), 'a question for an idle group');
  saw('keys', 'the keys open and close the groups pane, and open a group');
  saw('close', 'closing a group asks first when a program runs in it, and not when none does');

  const { width, height } = await app.evaluate<{ width: number; height: number }>('({ width: innerWidth, height: innerHeight })');
  const edges = () => app.evaluate<number[]>(`['nav-bar', 'side-pane', 'client'].map((id) => document.getElementById(id).getBoundingClientRect().x)`);
  await app.drag('#nav-bar', { x: width - 10, y: height / 2 });
  assert.ok(await app.evaluate('workspace.active.element.contains(document.activeElement)'), 'the terminal keeps the keyboard while the nav bar is dragged');
  const [nav, pane, client] = await edges() as [number, number, number];
  assert.ok(client < pane && pane < nav, `on the right edge: nav bar ${nav}, pane ${pane}, terminals ${client}`);
  assert.deepEqual(app.errors, [], 'the page logged errors');
  void app.evaluate('window.close()').catch(() => {});
  assert.equal(await within(15, 'the app to end', app.exited), 0);
  app = await App.start(process.argv[2], [], repository);
  await app.shellReady();
  assert.deepEqual(await edges(), [nav, pane, client], 'after a restart');
  await app.drag('#nav-bar', { x: 10, y: height / 2 });
  assert.equal((await edges())[0], 0);
  void app.evaluate('window.close()').catch(() => {});
  assert.equal(await within(15, 'the app to end', app.exited), 0);
  saw('edge', 'the nav bar is dragged to either edge, and a restart remembers it and the open pane');
} catch (error) {
  console.error(`FAILED: ${error instanceof Error ? error.message : error}`);
  for (const logged of app.errors) console.error(`the page logged: ${logged}`);
  app.process.kill();
  process.exit(1);
}
process.exit(0);
