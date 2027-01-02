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

// Checks the tabs in a real window: their keys and buttons, the groups, and that no shell outlives the instance. Exits
// non-zero at the first check that fails.
//
//   bun tests/window/tabs.ts                 the build in dist/
//   bun tests/window/tabs.ts <executable>    a packaged or installed app
//
// Leaves a picture of three groups, in light and in dark, in release/window-check/.
import { strict as assert } from 'node:assert';
import { mkdirSync, writeFileSync } from 'node:fs';
import { App, gone, newDirectory, TITLE, within } from './app.ts';

const PICTURES = `${import.meta.dir}/../../release/window-check`;
const windows = process.platform === 'win32';
const mac = process.platform === 'darwin';
const [LETTERS, DIGITS] = mac ? ['meta', 'meta'] : ['ctrl shift', 'alt'];
const saw = (check: string, detail: string) => console.log(`${check.padEnd(9)} ${detail}`);

type Shown = { groups: [string, string, number[]][]; active: number; tabs: string[]; selected: number; visible: number; title: string; focused: boolean };

/** What the model says, and what the page shows. */
const shown = (app: App) => app.evaluate<Shown>(`(() => {
  const tabs = [...document.querySelectorAll('cw-secondary-tab')];
  return {
    groups: workspace.groups.list.map(({ name, color, terminals }) => [name, color.name, terminals]),
    active: workspace.groups.active, tabs: tabs.map((tab) => tab.querySelector('.label').textContent), selected: tabs.findIndex((tab) => tab.active),
    visible: [...document.querySelectorAll('.pane')].filter((element) => element.offsetParent).length, title: document.title,
    focused: workspace.active.element.contains(document.activeElement),
  };
})()`);

/** Checks the groups and the selected terminal, and that the page shows just that. */
async function expectShown(app: App, terminals: number[][], active: number): Promise<Shown> {
  // A new tab has its label once the host has found the shell.
  await within(15, 'a label on every tab', app.evaluate(`(async () => { while ([...document.querySelectorAll('.label')].some((label) => !label.textContent)) await new Promise(requestAnimationFrame); })()`));
  const seen = await shown(app);
  assert.deepEqual(seen.groups.map(([, , ids]) => ids), terminals, `the groups are ${JSON.stringify(seen.groups)}, and not ${JSON.stringify(terminals)}`);
  assert.equal(seen.active, active, 'the selected terminal');
  assert.equal(seen.tabs.length, terminals.flat().length, 'the tabs');
  assert.equal(seen.selected, terminals.flat().indexOf(active), 'the selected tab');
  assert.equal(seen.visible, 1, 'the terminals in view');
  assert.ok(seen.focused, 'the selected terminal does not have the keyboard');
  // Else the bar scrolls with room for every tab, and cuts the first one.
  const [reach, end] = await app.evaluate<[number, number]>(`(() => {
    const bar = document.querySelector('cw-tabs').tabsScrollerElement;
    const { right } = document.querySelector('cw-secondary-tab:last-of-type').getBoundingClientRect();
    return [bar.scrollWidth, Math.max(bar.clientWidth, right - bar.getBoundingClientRect().left + bar.scrollLeft)];
  })()`);
  assert.ok(reach <= end + 1, `the tab bar scrolls ${reach - end} px beyond the last tab`);
  const group = terminals.findIndex((ids) => ids.includes(active)) + 1;
  assert.equal(seen.title, `${TITLE}${newDirectory('work')}${group > 1 ? ` (${group})` : ''}`);
  return seen;
}

let words = 0;
/** Has the shell of the selected terminal say a word, and waits for it. */
async function answers(app: App): Promise<string> {
  const word = `word${++words}`;
  await app.type(windows ? `echo ('${word}' + '-here')` : `echo ${word}''-here`);
  await app.until(`${word} from the selected terminal`, new RegExp(`^${word}-here$`, 'm'), 30);
  return `${word}-here`;
}

const processId = async (app: App) => {
  await app.type(windows ? 'echo "pid:${PID}:"' : 'echo "pid:$$:"');
  return Number((await app.until('the shell\'s process id', /^pid:(\d+):$/m))[1]);
};

async function windowCloses(app: App, what: string, pids: number[]): Promise<void> {
  assert.equal(await within(15, `the app to end after ${what}`, app.exited), 0, 'the exit code');
  await within(5, `every shell to be gone after ${what}`, Promise.all(pids.map(gone)));
}

let app = await App.start(process.argv[2]);
try {
  await app.shellReady();
  const { groups: [group] } = await expectShown(app, [[1]], 1);
  assert.deepEqual(group, ['work', 'Blue', [1]]);
  saw('first', 'an instance starts with one group of one terminal, named for its directory');

  const directory = newDirectory('my code');
  await app.type(`cd '${directory}'`);
  const first = await answers(app);
  await app.press('T', 'KeyT', LETTERS);
  await expectShown(app, [[1, 2]], 2);
  await app.shellReady();
  await app.type(windows ? 'echo "at:${PWD}:"' : 'echo "at:$PWD:"');
  assert.equal((await app.until('the shell\'s directory', /^at:(.+):$/m))[1], directory);
  const second = await answers(app);
  saw('new', `${mac ? 'Cmd+T' : 'Ctrl+Shift+T'} opens a terminal in the group and the directory of the selected one`);

  await app.press('1', 'Digit1', DIGITS);
  await expectShown(app, [[1, 2]], 1);
  await app.until('the first terminal\'s own text', new RegExp(`^${first}$`, 'm'));
  assert.ok(!await app.evaluate(`(() => { const { active } = terminal.buffer; for (let i = 0; i < active.length; i++) if (active.getLine(i).translateToString(true) === '${second}') return true; return false; })()`), 'the first terminal shows the second\'s text');
  await app.press('9', 'Digit9', DIGITS);
  await expectShown(app, [[1, 2]], 1);
  await app.press('2', 'Digit2', DIGITS);
  await expectShown(app, [[1, 2]], 2);
  await app.click('cw-secondary-tab:nth-child(1) .label');
  await expectShown(app, [[1, 2]], 1);
  await answers(app);
  saw('select', `${mac ? 'Cmd' : 'Alt'}+1 to 9 and a click select a terminal, which then has the keyboard`);

  // The program reads the two keys itself, since shells have uses of their own for them.
  await app.type(windows
    ? "echo ('rea' + 'ding'); 1..2 | % { 'key ' + [int][Console]::ReadKey($true).KeyChar }"
    : `old=$(stty -g); stty raw -echo; printf 'rea''ding\\r\\n'; head -c 2 | od -An -tu1 | xargs printf 'key %s\\r\\n'; stty "$old"`);
  await app.until('the program to read', /^reading$/m);
  await app.press('t', 'KeyT', 'ctrl');
  await app.press('w', 'KeyW', 'ctrl');
  await app.until('Ctrl+T and Ctrl+W in the program', /^key 20\nkey 23$/m);
  await expectShown(app, [[1, 2]], 1);
  saw('program', 'Ctrl+T and Ctrl+W reach the program in the terminal');

  await app.click('.new-terminal');
  await app.shellReady();
  await expectShown(app, [[1, 2, 3]], 3);
  const closed = await processId(app);
  await app.click('cw-secondary-tab:nth-child(3) cw-icon-button');
  await expectShown(app, [[1, 2]], 2);
  await within(10, 'the shell of the closed terminal to end', gone(closed));
  saw('buttons', '+ opens a terminal, and the ✕ on a tab closes it and ends its shell');

  await app.evaluate('workspace.openGroup().then(() => 0)');
  await app.shellReady();
  await app.press('T', 'KeyT', LETTERS);
  await app.shellReady();
  await app.evaluate('workspace.openGroup().then(() => 0)');
  await app.shellReady();
  const { groups } = await expectShown(app, [[1, 2], [4, 5], [6]], 6);
  assert.deepEqual(groups.map(([name, color]) => [name, color]), [['work', 'Blue'], ['my code', 'Green'], ['my code (2)', 'Orange']]);
  mkdirSync(PICTURES, { recursive: true });
  for (const scheme of ['light', 'dark']) {
    await app.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: scheme }] });
    // The line above each group's tabs, against the color the group has.
    const lines = await app.evaluate<[string, string][]>(`(async () => {
      const probe = document.createElement('i');
      document.body.append(probe);
      await new Promise(requestAnimationFrame);
      const seen = workspace.groups.list.flatMap(({ color, terminals }) => terminals.map(() => (probe.style.color = color.${scheme}, getComputedStyle(probe).color)));
      probe.remove();
      return [...document.querySelectorAll('cw-secondary-tab')].map((tab, i) => [getComputedStyle(tab).borderTopColor, seen[i]]);
    })()`);
    for (const [line, color] of lines) assert.equal(line, color, `a group's line in ${scheme}`);
    writeFileSync(`${PICTURES}/${process.platform}-tabs-${scheme}.png`, Buffer.from((await app.send('Page.captureScreenshot')).data, 'base64'));
  }
  saw('groups', 'each group\'s tabs are together, below a line in its color');

  await app.type('exit');
  await within(15, 'the terminal to close after its shell exited', app.evaluate('(async () => { while (workspace.groups.active === 6) await new Promise(requestAnimationFrame); })()'));
  await expectShown(app, [[1, 2], [4, 5]], 5);
  await answers(app);
  await app.press('W', 'KeyW', LETTERS);
  await expectShown(app, [[1, 2], [4]], 4);
  saw('close', `a terminal closes when its shell exits and with ${mac ? 'Cmd+W' : 'Ctrl+Shift+W'}, and its group with its last one`);

  const pids: number[] = [];
  for (const digit of ['1', '2', '3']) {
    await app.press(digit, `Digit${digit}`, DIGITS);
    pids.push(await processId(app));
  }
  assert.equal(new Set(pids).size, 3);
  // One is busy: its program ends with it.
  await app.type(windows ? "echo ('bu' + 'sy'); Start-Sleep 600" : "echo bu''sy; sleep 600");
  await app.until('the program to run', /^busy$/m);
  assert.deepEqual(app.errors, [], 'the page logged errors');
  void app.evaluate('window.close()').catch(() => {});
  await windowCloses(app, 'its window closed', pids);
  saw('window', 'closing the window ends all three shells');

  // Not in the same directory, where the three come back.
  app = await App.start(process.argv[2], [], newDirectory('last'));
  await app.shellReady();
  const last = await processId(app);
  app.press('W', 'KeyW', LETTERS).catch(() => {});
  await windowCloses(app, 'its last terminal closed', [last]);
  saw('last', 'the instance ends with its last terminal, and so does the shell');
} catch (error) {
  console.error(`FAILED: ${error instanceof Error ? error.message : error}`);
  for (const logged of app.errors) console.error(`the page logged: ${logged}`);
  app.process.kill();
  process.exit(1);
}
process.exit(0);
