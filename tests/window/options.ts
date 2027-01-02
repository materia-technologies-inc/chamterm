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

// Checks the options in real windows: a change in the Options pane or in the config file reaches every open instance,
// and a faulty file is shown and does no harm. Exits non-zero at the first check that fails.
//
//   bun tests/window/options.ts                 the build in dist/
//   bun tests/window/options.ts <executable>    a packaged or installed app
//
// Leaves pictures of the Options pane in release/window-check/. The config file is one of the check's own.
import { strict as assert } from 'node:assert';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { App, configFile, newDirectory } from './app.ts';

const PICTURES = `${import.meta.dir}/../../release/window-check`;
const mac = process.platform === 'darwin';
const [executable] = process.argv.slice(2);
const saw = (check: string, detail: string) => console.log(`${check.padEnd(9)} ${detail}`);
const picture = async (app: App, name: string) => {
  mkdirSync(PICTURES, { recursive: true });
  writeFileSync(`${PICTURES}/${process.platform}-${name}.png`, Buffer.from((await app.send('Page.captureScreenshot')).data as string, 'base64'));
};
const config = () => readFileSync(configFile, 'utf8');
const fontSize = (size: number) => `terminal.options.fontSize === ${size}`;
const NOTICE = `document.querySelector('#notice')`;

writeFileSync(configFile, '# Mine\nfont-size = 200\nfont-sise = 12\n');
const app = await App.start(executable, [], newDirectory('one'));
const other = await App.start(executable, [], newDirectory('two'));
try {
  await Promise.all([app.shellReady(), other.shellReady()]);
  await app.waitFor('the notice', `!${NOTICE}.hidden`);
  const said = await app.evaluate<string>(`${NOTICE}.textContent`);
  assert.match(said, /font-size must be a number from 6 to 72; font-sise is no option/);
  assert.equal(await app.evaluate(fontSize(14)), true, 'the default for a wrong value');
  writeFileSync(configFile, 'theme = dark\n');
  await app.waitFor('the error', `/invalid/i.test(${NOTICE}.textContent)`);
  writeFileSync(configFile, '# Mine\ntheme = "dark"\n');
  await app.waitFor('the notice to go', `${NOTICE}.hidden`);
  await other.waitFor('the dark theme', `matchMedia('(prefers-color-scheme: dark)').matches && terminal.options.theme.background === '#120b1a'`);
  saw('file', 'what is wrong with the file is shown, and a file that is right again counts at once');

  await app.click('#nav-bar cw-toggle-icon-button:nth-child(2)');
  // An installed one, on every system.
  const font = await app.evaluate<string>(`document.querySelector('cw-text-field[data-key="font-family"]').value`);
  assert.match(font, /^(Cascadia Mono|SF Mono|Menlo|Consolas|DejaVu Sans Mono|Liberation Mono)$/, 'the font in use');
  await app.click('cw-text-field[data-key="font-size"]');
  await app.evaluate(`document.querySelector('cw-text-field[data-key="font-size"]').select()`);
  await app.type('17');
  for (const each of [app, other]) await each.waitFor('the size of the font', fontSize(17));
  assert.equal(config(), '# Mine\nfont-size = 17\ntheme = "dark"\n');
  await other.evaluate('void workspace.open()');
  assert.equal(await other.evaluate(fontSize(17)), true, 'the font of the next terminal');
  await picture(app, 'options');
  saw('pane', 'a change in the pane is in the file, and in the other instance and its next terminal');

  await app.click('cw-select[data-key="theme"]');
  // Chameleon's own mark would be the word "check": it is from an icon font, which ChamTerm does not bring.
  await app.waitFor('the mark at the theme that is chosen', `[...document.querySelectorAll('cw-select[data-key="theme"] cw-select-option > svg[slot=start]')]
    .map((mark) => getComputedStyle(mark).visibility + ' ' + mark.getBoundingClientRect().width).join() === 'hidden 24,hidden 24,visible 24'`);
  await app.click('cw-select[data-key="theme"] cw-select-option:nth-child(2)');
  for (const each of [app, other]) await each.waitFor('the light theme', `terminal.options.theme.background === '#fff7ff'`);
  await app.click('cw-checkbox[data-key="group-numbers-on-tabs"]');
  await other.waitFor('the number on a tab', `document.querySelector('cw-secondary-tab .number').textContent === '1'`);
  await app.click('cw-checkbox[data-key="group-numbers-in-list"]');
  await other.waitFor('the option', 'workspace.options.numbersInList');
  await other.click('#nav-bar cw-toggle-icon-button:nth-child(1)');
  await other.waitFor('the number in the group list', `document.querySelector('.group-row .number').checkVisibility() && document.querySelector('.group-row .number').textContent.trim() === '1'`);
  saw('controls', 'a choice and a checkbox set their options');

  await app.evaluate(`document.querySelectorAll('.options details').forEach((details) => { details.open = true; })`);
  // The system's own color dialog stands between a click and the change.
  const choose = (input: string, color: string) => app.evaluate(`(() => { const input = document.querySelector('input[${input}]'); input.value = '${color}'; input.dispatchEvent(new Event('change')); })()`);
  await choose('data-key="light-background"', '#fffbe6');
  await other.waitFor('the background', `terminal.options.theme.background === '#fffbe6'`);
  await choose('aria-label="Blue, light"', '#123456');
  await other.waitFor('the color of the group', `getComputedStyle(document.querySelector('.group-row .dot')).backgroundColor === 'rgb(18, 52, 86)'`);
  for (const at of [0, 1]) await app.evaluate(`document.querySelectorAll('.options .reset')[${at}].click()`);
  await other.waitFor('the default colors', `terminal.options.theme.background === '#fff7ff' && getComputedStyle(document.querySelector('.group-row .dot')).backgroundColor === 'rgb(26, 95, 180)'`);
  saw('colors', 'a color of a group and one of the terminals change in the other instance, and go back to the defaults');
  await app.evaluate(`document.querySelector('input[data-key="key-new-terminal"]').focus()`);
  // First a key that has an action already, which it must not do here.
  await app.press(mac ? 'b' : 'B', 'KeyB', mac ? 'meta' : 'ctrl shift');
  await other.waitFor('the key of another action', `workspace.options.keys['new-terminal'] === '${mac ? 'cmd+b' : 'ctrl+shift+b'}' && workspace.options.keys['groups-pane'] === ''`);
  await app.press('J', 'KeyJ', mac ? 'meta shift' : 'ctrl shift');
  await other.waitFor('the key', `workspace.options.keys['new-terminal'] === '${mac ? 'shift+cmd+j' : 'ctrl+shift+j'}'`);
  await picture(app, 'options-keys');
  const count = await other.evaluate<number>('workspace.groups.terminals.length');
  await other.evaluate('terminal.focus()');
  await other.press('T', 'KeyT', mac ? 'meta' : 'ctrl shift');
  await other.press('J', 'KeyJ', mac ? 'meta shift' : 'ctrl shift');
  await other.waitFor('the new terminal', `workspace.groups.terminals.length > ${count}`);
  assert.equal(await other.evaluate('workspace.groups.terminals.length'), count + 1, 'the old key opens a terminal still');
  saw('keys', 'a key pressed in the pane has the action in the other instance, and the old one no longer does');

  const shells = await app.evaluate<{ id: string; name: string }[]>('chamterm.shells()');
  const last = shells.at(-1)!;
  assert.ok(shells.length > 1, 'one shell only on this machine');
  await app.evaluate(`chamterm.setConfig({ 'default-shell': ${JSON.stringify(last.id)} })`);
  await other.waitFor('the default shell', `workspace.options.shell === ${JSON.stringify(last.id)}`);
  await other.evaluate('void workspace.open()');
  await other.waitFor('the shell of the next terminal', `workspace.active.shell.name === ${JSON.stringify(last.name)}`);
  await other.click('.choose-shell');
  await other.click('.menu .check input');
  await picture(other, 'shells');
  await other.click('.menu .command:first-child');
  await other.waitFor('a second group', 'workspace.groups.list.length === 2');
  await other.waitFor('the shell chosen', `workspace.active.shell.name === ${JSON.stringify(shells[0]!.name)}`);

  const box = (id: string) => `cw-checkbox[data-shell="${id}"]`;
  const inMenu = async () => {
    await other.click('.choose-shell');
    await other.waitFor('the menu', `document.querySelector('.menu')`);
    const labels = await other.evaluate<string[]>(`[...document.querySelectorAll('.menu .command:not(.check)')].map(({ textContent }) => textContent.trim())`);
    await other.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await other.waitFor('the menu to close', `!document.querySelector('.menu')`);
    return labels;
  };
  await app.waitFor('the default shell to stay', `document.querySelector('${box(last.id)}').disabled`);
  await app.click(box(shells[0]!.id));
  await other.waitFor('the hidden shell', 'workspace.options.hiddenShells.length === 1');
  const offered = (all: typeof shells) => all.map(({ name }) => name === last.name ? `${name} (default)` : name);
  assert.deepEqual(await inMenu(), offered(shells.slice(1)));
  await picture(app, 'options-shells');
  await app.click(box(shells[0]!.id));
  await other.waitFor('the shell again', 'workspace.options.hiddenShells.length === 0');
  assert.deepEqual(await inMenu(), offered(shells));
  saw('hidden', `the menu leaves out ${shells[0]!.name} while its checkbox is off`);

  await app.evaluate(`chamterm.setConfig({ 'default-shell': 'nothing' })`);
  await app.waitFor('the notice', `/"nothing", which is not installed/.test(${NOTICE}.textContent)`);
  saw('shell', `the next terminal has ${last.name}, and the menu beside + starts ${shells[0]!.name} in a new group`);
  assert.deepEqual([...app.errors, ...other.errors], []);
} catch (error) {
  console.error(`FAILED: ${(error as Error).message}`);
  for (const line of [...app.errors, ...other.errors]) console.error(`the page logged: ${line}`);
  process.exitCode = 1;
}
for (const each of [app, other]) each.process.kill();
await Promise.all([app.exited, other.exited]);
process.exit();
