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

import { afterAll, expect, test } from 'bun:test';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { forgetLayout, type Layout, parseLayout, readLayout, writeLayout } from './layout.ts';

const directory = mkdtempSync(join(tmpdir(), 'chamterm-layout-'));
afterAll(() => rmSync(directory, { recursive: true, force: true }));
let count = 0;
const newPath = () => join(directory, String(++count), 'layout.json');

const color = { name: 'Blue', light: '#1a5fb4', dark: '#6cb6ff' };
const terminal = (name: string) => ({ name, shell: 'pwsh', directory: 'D:\\code' });
const layout: Layout = {
  selected: 1,
  groups: [
    { name: 'api', color, focused: 0, tiles: null, terminals: [terminal('claude')] },
    {
      name: 'docs', color, focused: 2, terminals: [terminal(''), terminal('b'), terminal('c')],
      tiles: { down: false, parts: [{ node: 1, share: 0.3 }, { node: { down: true, parts: [{ node: 0, share: 0.5 }, { node: 2, share: 0.5 }] }, share: 0.7 }] },
    },
  ],
};

test('a layout is read as it was written, and leaves no other file', () => {
  const path = newPath();
  writeLayout(path, layout);
  writeLayout(path, layout);
  expect(readLayout(path)).toEqual({ layout });
  expect(readdirSync(join(path, '..'))).toEqual(['layout.json']);
});

test('a directory without a layout has none', () => {
  expect(readLayout(newPath())).toEqual({ layout: null });
});

test('a file that cannot be read is set aside, in place of the last one, and the next start finds none', () => {
  const path = newPath();
  for (const text of ['{ "version": 1, "gro', 'later']) {
    mkdirSync(join(path, '..'), { recursive: true });
    writeFileSync(path, text);
    const aside = join(path, '..', 'layout-damaged.json');
    expect(readLayout(path)).toEqual({ layout: null, setAside: aside });
    expect(readFileSync(aside, 'utf8')).toBe(text);
    expect(readLayout(path)).toEqual({ layout: null });
  }
});

test('a forgotten layout is gone, and forgetting none is no error', () => {
  const path = newPath();
  writeLayout(path, layout);
  forgetLayout(path);
  forgetLayout(path);
  expect(existsSync(path)).toBe(false);
});

const wrong: [string, (layout: any) => void][] = [
  ['another version', (each) => { each.version = 2; }],
  ['no groups', (each) => { each.groups = []; }],
  ['a selected group that is not there', (each) => { each.selected = 2; }],
  ['a group without a name', (each) => { each.groups[0].name = ' '; }],
  ['a color that is none', (each) => { each.groups[0].color.dark = 'url(x)'; }],
  ['a group without terminals', (each) => { each.groups[0].terminals = []; }],
  ['a selected terminal that is not there', (each) => { each.groups[0].focused = 1; }],
  ['a terminal without a directory', (each) => { delete each.groups[0].terminals[0].directory; }],
  ['an arrangement without one of its terminals', (each) => { each.groups[1].tiles = { down: true, parts: [{ node: 0, share: 0.5 }, { node: 1, share: 0.5 }] }; }],
  ['an arrangement with a terminal twice', (each) => { each.groups[1].tiles.parts[0].node = 2; }],
  ['an arrangement with a terminal that is not there', (each) => { each.groups[1].tiles.parts[0].node = 3; }],
  ['shares that are not the whole', (each) => { each.groups[1].tiles.parts[0].share = 0.5; }],
  ['a share below nothing', (each) => { each.groups[1].tiles.parts[0].share = -0.3; each.groups[1].tiles.parts[1].share = 1.3; }],
  ['a split of one part', (each) => { each.groups[1].tiles = { down: true, parts: [{ node: each.groups[1].tiles, share: 1 }] }; }],
];
test.each(wrong)('a layout with %s cannot be read', (_, change) => {
  const text = JSON.stringify({ version: 1, ...layout });
  expect(parseLayout(text)).toEqual(layout);
  const changed = JSON.parse(text);
  change(changed);
  expect(() => parseLayout(JSON.stringify(changed))).toThrow();
});
