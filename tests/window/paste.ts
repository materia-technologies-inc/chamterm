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

// Checks copy, paste and the right-click menu in a real window, with the clipboard of the computer, which it leaves with
// text of its own. Exits non-zero at the first check that fails.
//
//   bun tests/window/paste.ts                 the build in dist/
//   bun tests/window/paste.ts <executable>    a packaged or installed app
//
// Leaves a picture of the right-click menu in release/window-check/.
import { strict as assert } from 'node:assert';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { App, newDirectory, within } from './app.ts';

const PICTURES = `${import.meta.dir}/../../release/window-check`;
const windows = process.platform === 'win32';
const mac = process.platform === 'darwin';
const saw = (check: string, detail: string) => console.log(`${check.padEnd(9)} ${detail}`);

const directory = newDirectory('work');
// A program that asks for bracketed paste, as Claude Code does, and for the mouse, as vim does, and shows every character
// that it gets. q ends it.
writeFileSync(join(directory, 'keys.mjs'), `process.stdin.setRawMode(true);
const [run] = process.argv.slice(2);
process.stdout.write('\\x1b[?2004h\\x1b[?1000h\\x1b[?1006hready ' + run + '\\r\\n');
let all = '';
process.stdin.on('data', (data) => {
  all += data;
  if (all.endsWith('q')) { process.stdout.write('\\x1b[?2004l\\x1b[?1000l\\x1b[?1006lgot ' + run + ' ' + JSON.stringify(all) + '\\r\\n'); process.exit(); }
});
`);

async function setClipboard(app: App, to: { text: string } | 'image'): Promise<void> {
  await app.evaluate(to === 'image'
    ? `(async () => {
        const canvas = new OffscreenCanvas(8, 8);
        canvas.getContext('2d').fillRect(0, 0, 8, 8);
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': await canvas.convertToBlob({ type: 'image/png' }) })]);
      })()`
    : `navigator.clipboard.writeText(${JSON.stringify(to.text)})`);
}
const clipboardText = (app: App) => app.evaluate<string>('chamterm.readClipboard().then(({ text }) => text)');

const command = (label: string) => `.menu > .command[data-label='${label}']`;
/** Opens the menu of the selected terminal with a right-click, and names its commands, a disabled one in brackets. */
async function rightClick(app: App, pane = 1): Promise<string[]> {
  await app.click(`.pane:nth-child(${pane}) .screen`, 'right');
  await app.waitFor('the menu', `document.querySelector('.menu')?.matches(':popover-open')`);
  return app.evaluate(`[...document.querySelector('.menu').querySelectorAll(':scope > .command')].map(({ disabled, dataset }) => disabled ? '[' + dataset.label + ']' : dataset.label)`);
}
async function choose(app: App, label: string): Promise<void> {
  await app.click(command(label));
  await app.waitFor('the menu to close', `!document.querySelector('.menu')`);
}

let runs = 0;
/** What a program gets while `act` runs. */
async function received(app: App, act: () => Promise<void>): Promise<string> {
  const run = `run${++runs}`;
  await app.type(`node keys.mjs ${run}`);
  await app.until('the program to read', new RegExp(`^ready ${run}$`, 'm'), 30);
  // The paste is on its way when the key has been handled, and the q must come after it.
  await app.evaluate(`void (globalThis.sent = 0, globalThis.sending?.dispose(), globalThis.sending = terminal.onData(() => { sent++; }))`);
  await act();
  await app.waitFor('the paste', 'sent > 0');
  await app.send('Input.insertText', { text: 'q' });
  // Up to the prompt: Windows can take an Enter that comes while a program ends for the letter m.
  return JSON.parse((await app.until('what the program got, and the prompt', new RegExp(`^got ${run} (".*")\\n[^]*\\S`, 'm')))[1]!);
}
const pasteKey = (app: App) => app.press('v', 'KeyV', mac ? 'meta' : 'ctrl');
const copyKey = (app: App) => app.press('c', 'KeyC', mac ? 'meta' : 'ctrl');

const app = await App.start(process.argv[2], [], directory);
try {
  await app.shellReady();
  await setClipboard(app, { text: 'one\ntwo ✓\x1b[201~' });
  assert.equal(await received(app, () => pasteKey(app)), '\x1b[200~one\rtwo ✓[201~\x1b[201~q');
  assert.equal(await received(app, async () => { await rightClick(app); await choose(app, 'Paste'); }), '\x1b[200~one\rtwo ✓[201~\x1b[201~q');
  saw('text', 'text arrives as one bracketed paste, from the key and from the menu, and cannot end it');

  await setClipboard(app, 'image');
  const imageKey = windows ? '\x1bvq' : '\x16q';
  assert.equal(await received(app, () => pasteKey(app)), imageKey);
  assert.equal(await received(app, async () => { await rightClick(app); await choose(app, 'Paste'); }), imageKey);
  saw('image', `an image gives the program ${windows ? 'Alt+V' : 'Ctrl+V'}, from the key and from the menu`);

  await app.type(windows ? "echo ('copy' + '-this')" : "echo copy''-this");
  await app.until('the text to copy', /^copy-this$/m);
  assert.deepEqual(await rightClick(app), ['[Copy]', 'Paste', 'Select All', 'Split Right', 'Split Down', '[Move to Group]', 'Close Terminal']);
  mkdirSync(PICTURES, { recursive: true });
  writeFileSync(`${PICTURES}/${process.platform}-right-click.png`, Buffer.from((await app.send('Page.captureScreenshot')).data, 'base64'));
  await choose(app, 'Select All');
  assert.equal((await rightClick(app))[0], 'Copy', 'a right-click keeps the selection');
  await choose(app, 'Copy');
  assert.match(await clipboardText(app), /^copy-this$/m);
  const select = `(() => { const { active } = terminal.buffer; for (let i = 0; i < active.length; i++) if (active.getLine(i).translateToString(true) === 'copy-this') terminal.select(0, i, 4); })()`;
  await app.evaluate(select);
  await copyKey(app);
  await app.waitFor('the copy', `await chamterm.readClipboard().then(({ text }) => text === 'copy')`);
  saw('copy', 'the selected text is copied with the key and from the menu');

  if (!mac) {
    // With nothing selected any more, the same key is the program's, and interrupts it.
    await app.waitFor('the selection to go', '!terminal.hasSelection()');
    await app.type(windows ? "echo ('wait' + 'ing'); ping -n 600 127.0.0.1 | Out-Null" : "echo wait''ing; sleep 600");
    await app.until('the program to run', /^waiting$/m);
    await copyKey(app);
    // Windows throws away what is typed before the program has ended.
    await app.until('the prompt after Ctrl+C', /^waiting\n[^]*\S/m);
    await app.type(windows ? "echo ('inter' + 'rupted')" : "echo inter''rupted");
    await app.until('the shell after Ctrl+C', /^interrupted$/m);
    saw('interrupt', 'Ctrl+C with no text selected interrupts the program');
  }

  await app.type(`node -e "process.stdout.write('\\x1b]52;c;${Buffer.from('from a program ✓').toString('base64')}\\x07')"`);
  await app.waitFor('the copy of a program', `await chamterm.readClipboard().then(({ text }) => text === 'from a program ✓')`);
  saw('request', 'a program puts text on the clipboard with OSC 52');

  await rightClick(app);
  await choose(app, 'Split Down');
  await app.waitFor('the split', 'workspace.terminals.size === 2');
  await app.shellReady();
  await app.evaluate('workspace.openGroup().then(() => 0)');
  await app.shellReady();
  await app.press('1', 'Digit1', mac ? 'meta' : 'alt');
  await rightClick(app, 1);
  assert.equal(await app.evaluate('workspace.groups.active'), 1, 'a right-click selects the terminal');
  await app.click(command('Move to Group'));
  await app.click(`.menu .menu .command[data-label='work (2)']`);
  await app.waitFor('the terminal to move', 'workspace.groups.list[1].terminals.length === 2');
  await app.waitFor('the menu to close', `!document.querySelector('.menu')`);
  // The keyboard goes up and down the menu, and Escape closes it.
  await rightClick(app, 1);
  for (const key of ['ArrowUp', 'ArrowDown']) await app.press(key, key);
  assert.equal(await app.evaluate('document.activeElement.dataset.label'), 'Paste');
  await app.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await app.waitFor('the menu to close', `!document.querySelector('.menu')`);
  assert.ok(await app.evaluate('workspace.active.element.contains(document.activeElement)'), 'the terminal has the keyboard again');
  await rightClick(app, 1);
  await choose(app, 'Close Terminal');
  await app.waitFor('the terminal to close', 'workspace.terminals.size === 2');
  saw('menu', 'the right-click menu splits, moves and closes the terminal under it, also with the keyboard');

  assert.deepEqual(app.errors, [], 'the page logged errors');
  void app.evaluate('window.close()').catch(() => {});
  assert.equal(await within(15, 'the app to end', app.exited), 0);
} catch (error) {
  console.error(`FAILED: ${error instanceof Error ? error.message : error}`);
  for (const logged of app.errors) console.error(`the page logged: ${logged}`);
  app.process.kill();
  process.exit(1);
}
process.exit(0);
