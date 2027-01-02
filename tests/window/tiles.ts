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

// Checks tiled mode in a real window: splits, their keys and dividers, and that switching modes keeps every shell. Exits
// non-zero at the first check that fails.
//
//   bun tests/window/tiles.ts                 the build in dist/
//   bun tests/window/tiles.ts <executable>    a packaged or installed app
//
// Leaves a picture of a tiled group beside a tabbed one in release/window-check/.
import { strict as assert } from 'node:assert';
import { mkdirSync, writeFileSync } from 'node:fs';
import { App, gone, within } from './app.ts';

const PICTURES = `${import.meta.dir}/../../release/window-check`;
const windows = process.platform === 'win32';
const mac = process.platform === 'darwin';
const saw = (check: string, detail: string) => console.log(`${check.padEnd(9)} ${detail}`);

const split = (app: App, side: 'right' | 'down') => mac
  ? app.press('d', 'KeyD', side === 'right' ? 'meta' : 'shift meta')
  : side === 'right' ? app.press('+', 'Equal', 'alt shift') : app.press('_', 'Minus', 'alt shift');
const focus = (app: App, direction: 'Left' | 'Right' | 'Up' | 'Down') => app.press(`Arrow${direction}`, `Arrow${direction}`, mac ? 'alt meta' : 'shift alt');

type Tile = { left: number; top: number; width: number; height: number };
/** The terminals in view and their places, in percent of the client area. */
const tiles = (app: App) => app.evaluate<Record<number, Tile>>(`(() => {
  const scrolled = [document.scrollingElement, document.body, ...document.querySelectorAll('#client, #terminals, .pane, .screen')].filter((element) => element.scrollTop || element.scrollLeft);
  if (scrolled.length) throw new Error('scrolled: ' + scrolled.map(({ tagName, id, className }) => tagName + '#' + id + '.' + className));
  const view = document.getElementById('terminals').getBoundingClientRect();
  return Object.fromEntries([...workspace.terminals].filter(([, { element }]) => element.offsetParent).map(([id, { element }]) => {
    const { x, y, width, height } = element.closest('.pane').getBoundingClientRect();
    const percent = (part, all) => Math.round(part / all * 100);
    return [id, { left: percent(x - view.x, view.width), top: percent(y - view.y, view.height), width: percent(width, view.width), height: percent(height, view.height) }];
  }));
})()`);
const tabs = (app: App) => app.evaluate<string[]>(`[...document.querySelectorAll('cw-secondary-tab .label')].map((label) => label.textContent)`);
const active = (app: App) => app.evaluate<number>('workspace.groups.active');
const hasKeyboard = (app: App) => app.evaluate<boolean>('workspace.active.element.contains(document.activeElement)');

const processId = async (app: App) => {
  await app.type(windows ? 'echo "pid:${PID}:"' : 'echo "pid:$$:"');
  return Number((await app.until('the shell\'s process id', /^pid:(\d+):$/m, 30))[1]);
};
/** The prompt can be wrapped; it ends with a space, which is before the cursor. */
const CURSOR_AT_END = `(() => {
  const { cols, buffer: { active } } = workspace.active.xterm;
  const row = active.baseY + active.cursorY;
  let text = active.getLine(row).translateToString(false, 0, active.cursorX);
  for (let at = row; active.getLine(at).isWrapped; at--) text = active.getLine(at - 1).translateToString(false, 0, cols) + text;
  const rest = active.getLine(row).translateToString(false, active.cursorX) + (active.getLine(row + 1)?.translateToString(true) ?? '');
  return /[>$%#] $/.test(text) && rest.trim() === '';
})()`;
let asked = 0;
/** Waits until the shell has the size that its terminal shows, and returns the columns. */
async function sameSize(app: App): Promise<number> {
  const deadline = Date.now() + 15_000;
  for (;;) {
    const mark = `size${++asked}`;
    await app.type(windows ? `echo "${mark}:$([Console]::WindowWidth)x$([Console]::WindowHeight):"` : `echo "${mark}:$(stty size | awk '{ print $2 "x" $1 }'):"`);
    const [, seen] = await app.until('the size that the shell has', new RegExp(`^${mark}:(\\d+x\\d+):$`, 'm'));
    const shown = await app.evaluate<string>('`${workspace.active.xterm.cols}x${workspace.active.xterm.rows}`');
    if (seen === shown) return Number(shown.split('x')[0]);
    assert.ok(Date.now() < deadline, `the shell has ${seen}, and the terminal ${shown}`);
  }
}

const app = await App.start(process.argv[2]);
try {
  await app.shellReady();
  const wide = await app.evaluate<number>('terminal.cols');
  await app.click('#nav-bar cw-toggle-icon-button:nth-child(1)');
  // What is typed while the size changes can be drawn in the wrong place.
  await app.waitFor('the terminal to make room', `terminal.cols < ${wide}`);
  const pids = [await processId(app)];

  await split(app, 'right');
  await app.waitFor('the second terminal', 'workspace.terminals.size === 2');
  await app.shellReady();
  pids.push(await processId(app));
  await split(app, 'down');
  await app.waitFor('the third terminal', 'workspace.terminals.size === 3');
  await app.shellReady();
  pids.push(await processId(app));
  const arranged = { 1: { left: 0, top: 0, width: 50, height: 100 }, 2: { left: 50, top: 0, width: 50, height: 50 }, 3: { left: 50, top: 50, width: 50, height: 50 } };
  assert.deepEqual(await tiles(app), arranged);
  assert.deepEqual(await tabs(app), ['work'], 'a tiled group has one tab, named for it');
  assert.equal(await app.evaluate(`document.querySelectorAll('#terminals .divider').length`), 2);
  // Narrower than its prompt, a terminal still shows what is typed where the shell has it.
  await focus(app, 'Left');
  await app.waitFor('the cursor at the end of the prompt', CURSOR_AT_END);
  await app.type(windows ? `echo ('nar' + 'row')` : `echo nar''row`);
  await app.until('the answer below the whole command', windows ? /work> echo \('nar' \+ 'row'\)\nnarrow$/m : /echo nar''row\nnarrow$/m);
  await focus(app, 'Right');
  saw('split', 'the keys split a terminal right and down, and the group gets one tab');

  for (const [direction, expected] of [['Up', 2], ['Left', 1], ['Left', 1], ['Right', 3]] as const) {
    await focus(app, direction);
    assert.equal(await active(app), expected, `the terminal after ${direction}`);
    assert.ok(await hasKeyboard(app));
  }
  await app.click('.pane:nth-child(1) .screen');
  assert.equal(await active(app), 1, 'the terminal after a click in it');
  assert.equal(await processId(app), pids[0]);
  saw('focus', 'keys and clicks move the keyboard between the tiles');

  const before = await sameSize(app);
  const { x, y, width } = await app.evaluate<{ x: number; y: number; width: number }>(`(() => { const { x, y, width, height } = document.getElementById('terminals').getBoundingClientRect(); return { x, y: y + height / 4, width }; })()`);
  await app.drag({ x: x + width * 0.5, y }, { x: x + width * 0.7, y });
  const dragged = await tiles(app);
  assert.deepEqual([dragged[1]!.width, dragged[2]!.left, dragged[3]!.left], [70, 70, 70]);
  await app.waitFor('the cursor at the end of the prompt', CURSOR_AT_END);
  assert.ok(await hasKeyboard(app), 'the terminal keeps the keyboard while a divider is dragged');
  await app.waitFor('the terminal to have more columns', `workspace.active.xterm.cols > ${before}`);
  const wider = await sameSize(app);
  await app.click('.pane:nth-child(2) .tile-title');
  assert.ok(await active(app) === 2 && await hasKeyboard(app), 'a click on a title selects the tile');
  const narrow = await sameSize(app);
  assert.ok(narrow < before && before < wider, `columns: ${narrow}, ${before}, ${wider}`);
  await app.drag({ x: x + width * 0.7, y }, { x: x + width - 5, y });
  const least = await app.evaluate<number>(`document.querySelector('.pane:nth-child(2)').getBoundingClientRect().width`);
  assert.ok(least > 79, `a tile keeps 80 pixels, and not ${least}`);
  saw('resize', `a dragged divider resizes the sessions on both sides, from ${before} columns to ${wider} and ${narrow}`);

  const mode = async (tiled: boolean, row = '.group-row') => {
    await app.click(`${row} cw-icon-button`);
    await app.click(`.menu .choice button:nth-child(${tiled ? 2 : 1})`);
    await app.waitFor('the menu to close', `!document.querySelector('.menu')`);
  };
  await mode(false);
  assert.equal((await tabs(app)).length, 3, 'a tabbed group has a tab for each terminal');
  assert.deepEqual(Object.keys(await tiles(app)), ['2'], 'the terminals in view in tabbed mode');
  await mode(true);
  assert.deepEqual(await tiles(app), arranged, 'the default arrangement');
  for (const [i, pid] of pids.entries()) {
    await app.click(`.terminal-row:nth-child(${i + 2}) .choose`);
    assert.equal(await active(app), i + 1, 'the control reaches every tile');
    assert.equal(await processId(app), pid, `the shell of terminal ${i + 1} after switching`);
  }
  saw('switch', 'switching to tabs and back keeps all three shells, and the control reaches each');

  await app.press('g', 'KeyG', mac ? 'shift meta' : 'ctrl shift');
  await app.waitFor('the second group', 'workspace.groups.list.length === 2');
  await app.shellReady();
  pids.push(await processId(app));
  assert.equal((await tabs(app)).length, 2);
  assert.deepEqual(Object.keys(await tiles(app)), ['4']);
  const [letters, digit] = mac ? ['meta', 'meta'] : ['ctrl shift', 'alt'];
  await app.press('1', 'Digit1', digit);
  assert.equal(await active(app), 3, 'the group\'s tab selects the terminal that had the keyboard');
  assert.equal(Object.keys(await tiles(app)).length, 3);
  mkdirSync(PICTURES, { recursive: true });
  writeFileSync(`${PICTURES}/${process.platform}-tiles.png`, Buffer.from((await app.send('Page.captureScreenshot')).data, 'base64'));
  await app.press('2', 'Digit2', digit);
  assert.equal(await active(app), 4);
  await app.press('1', 'Digit1', digit);
  saw('tabs', 'a tiled and a tabbed group are side by side in the tab bar');

  await app.press('w', 'KeyW', letters);
  await app.waitFor('the tile to close', 'workspace.terminals.size === 3');
  assert.deepEqual(await tiles(app), { 1: arranged[1], 2: { ...arranged[2], height: 100 } });
  await within(5, 'its shell to end', gone(pids[2]!));
  await app.drag('.terminal-row:nth-child(2) .choose', 'section:nth-child(2)');
  assert.deepEqual(Object.keys(await tiles(app)), ['2'], 'the tile left when the other has moved to a tabbed group');
  await app.drag('section:nth-child(2) .terminal-row:nth-child(3) .choose', 'section:nth-child(1)');
  assert.deepEqual(Object.keys(await tiles(app)), ['1', '2'], 'moved to a tiled group');
  await app.click('.pane:nth-child(1) .screen');
  assert.equal(await processId(app), pids[0]);
  assert.deepEqual(Object.keys(await tiles(app)), ['1', '2']);
  await app.click('cw-secondary-tab:nth-child(1) cw-icon-button');
  await app.waitFor('the group to close', 'workspace.groups.list.length === 1');
  assert.equal(await active(app), 4);
  saw('close', 'a closed tile leaves its place to its neighbor, tiles move between groups, and the tab closes the group');

  assert.deepEqual(app.errors, [], 'the page logged errors');
  void app.evaluate('window.close()').catch(() => {});
  assert.equal(await within(15, 'the app to end', app.exited), 0);
  await within(5, 'every shell to end', Promise.all(pids.map(gone)));
} catch (error) {
  console.error(`FAILED: ${error instanceof Error ? error.message : error}`);
  for (const logged of app.errors) console.error(`the page logged: ${logged}`);
  app.process.kill();
  process.exit(1);
}
process.exit(0);
