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

import { expect, test } from 'bun:test';
import { DARK, LIGHT } from './colors.ts';
import { GROUP_COLORS } from './group-colors.ts';
import { KEYS } from './keys.ts';
import { colorKey, groupColorText, offeredShells, readOptions } from './options.ts';

const read = (values: Record<string, unknown>, platform: 'win32' | 'darwin' = 'win32') => readOptions(values, platform);
const DOCUMENT = await Bun.file(`${import.meta.dir}/../../documentation/reference/configuration.md`).text();

test('without a config file every option has its default', () => {
  const { options, problems } = read({});
  expect(problems).toEqual([]);
  const { keys, bindings, ...rest } = options;
  expect(rest).toEqual({
    shell: '', hiddenShells: [], fontFamily: '', fontSize: 14, theme: 'system', colors: { light: LIGHT, dark: DARK }, groupColors: GROUP_COLORS,
    numbersInList: false, numbersOnTabs: false, notifications: true, notifyAfter: 10, checkForUpdates: false,
  });
  expect(bindings.size).toBe(KEYS.length);
  expect(keys['new-terminal']).toBe('ctrl+shift+t');
  expect(read({}, 'darwin').options.keys['new-terminal']).toBe('cmd+t');
});

/** Each key with a value it takes, what that sets, and values it does not take. */
const EACH: [string, unknown, (options: ReturnType<typeof read>['options']) => unknown, unknown, unknown[]][] = [
  ['default-shell', 'cmd', (options) => options.shell, 'cmd', [1, true]],
  ['hidden-shells', ['cmd', 'wsl:runners'], (options) => options.hiddenShells, ['cmd', 'wsl:runners'], ['cmd', [1], true]],
  ['font-family', ' Fira Code ', (options) => options.fontFamily, 'Fira Code', [1]],
  ['font-size', 12.5, (options) => options.fontSize, 12.5, [5, 73, '12', Number.NaN]],
  ['theme', 'dark', (options) => options.theme, 'dark', ['Dark', 1]],
  ['group-colors', ['Sky Blue #0000FF #aaaaff'], (options) => options.groupColors, [{ name: 'Sky Blue', light: '#0000ff', dark: '#aaaaff' }], [[], 'a', ['Blue #000'], ['#000000 #ffffff'], [1], ['A #000000 #ffffff', 'A #000000 #ffffff']]],
  ['group-numbers-in-list', true, (options) => options.numbersInList, true, ['true', 1]],
  ['group-numbers-on-tabs', true, (options) => options.numbersOnTabs, true, ['true', 1]],
  ['notifications', false, (options) => options.notifications, false, ['false', 0]],
  ['notify-after', 0, (options) => options.notifyAfter, 0, [-1, '10', 86_401]],
  ['check-for-updates', true, (options) => options.checkForUpdates, true, ['true', 1]],
  ...(['light', 'dark'] as const).flatMap((theme) => (Object.keys(LIGHT) as (keyof typeof LIGHT)[]).map((name): (typeof EACH)[number] =>
    [colorKey(theme, name), '#ABCDEF', (options) => options.colors[theme][name], '#abcdef', ['red', '#abc', 1]])),
  ...KEYS.map(({ name }): (typeof EACH)[number] => [`key-${name}`, 'Alt+Ctrl+Q', (options) => options.keys[name], 'ctrl+alt+q', ['q', 'shift+q', 1, ['ctrl+q']]]),
];

test.each(EACH)('%s is read, has its default for a wrong value, and is documented', (key, value, of, expected, wrong) => {
  const good = read({ [key]: value });
  expect([of(good.options), good.problems]).toEqual([expected, []]);
  for (const bad of wrong) {
    const { options, problems } = read({ [key]: bad, 'font-family': key === 'font-family' ? bad : 'Kept' });
    expect(of(options)).toEqual(of(read({}).options));
    expect(problems.length).toBe(1);
    expect(problems[0]).toStartWith(`${key} must be `);
    if (key !== 'font-family') expect(options.fontFamily).toBe('Kept');
  }
  expect(DOCUMENT).toContain(`\`${key}\``);
});

test('the document has no key that ChamTerm does not have, and the defaults that it has', () => {
  const known = new Map(EACH.map(([key]) => [key, true]));
  const rows = [...DOCUMENT.matchAll(/^\| `([a-z0-9-]+)` \| (.*)$/gm)];
  expect(rows.length).toBe(EACH.length);
  for (const [, key] of rows) expect([key, known.get(key!)]).toEqual([key, true]);
  for (const { name, others, mac } of KEYS) expect(DOCUMENT).toContain(`| \`key-${name}\` | \`"${others}"\` | \`"${mac}"\` |`);
  for (const [name, color] of Object.entries(LIGHT)) expect(DOCUMENT).toContain(`| \`${colorKey('light', name)}\` | \`"${color}"\` |`);
  for (const [name, color] of Object.entries(DARK)) expect(DOCUMENT).toContain(`| \`${colorKey('dark', name)}\` | \`"${color}"\` |`);
  for (const color of GROUP_COLORS) expect(DOCUMENT).toContain(`"${groupColorText(color)}"`);
});

test('a hidden shell is not offered, unless it is the default one', () => {
  const shells = ['pwsh', 'cmd', 'wsl:runners'].map((id) => ({ id, name: id }));
  const offered = (shell: string, hiddenShells: string[]) => offeredShells(shells, { shell, hiddenShells }).map(({ id }) => id);
  expect(offered('', [])).toEqual(['pwsh', 'cmd', 'wsl:runners']);
  expect(offered('', ['wsl:runners', 'gone'])).toEqual(['pwsh', 'cmd']);
  expect(offered('cmd', ['pwsh', 'cmd', 'wsl:runners'])).toEqual(['cmd']);
  // The default is not installed, so the first shell is it.
  expect(offered('gone', ['pwsh', 'cmd'])).toEqual(['pwsh', 'wsl:runners']);
});

test('an unknown key is named, and changes nothing', () => {
  expect(read({ 'font-sise': 12, other: { a: 1 } }).problems).toEqual(['font-sise is no option', 'other is no option']);
});

test('a key that the user gave to one action is taken from the default of another, and two of the user\'s are a problem', () => {
  const moved = read({ 'key-new-group': 'ctrl+shift+t' });
  expect([moved.problems, moved.options.keys['new-group'], moved.options.keys['new-terminal']]).toEqual([[], 'ctrl+shift+t', '']);
  expect(moved.options.bindings.get('ctrl+shift+t')).toBe('new group');
  const twice = read({ 'key-new-group': 'ctrl+j', 'key-copy': 'ctrl+j' });
  expect(twice.problems).toEqual(['key-copy has a key that another action has: ctrl+j']);
});
