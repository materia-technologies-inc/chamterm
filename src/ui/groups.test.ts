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
import { Groups } from './groups.ts';

/** Groups of terminals numbered in order: `filled(2, 1)` has 1 and 2 in one group, and 3, the selected one, in another. */
function filled(...sizes: number[]): Groups {
  const groups = new Groups();
  let id = 0;
  for (const size of sizes) {
    groups.create(++id, 'code');
    for (let i = 1; i < size; i++) groups.open(++id);
  }
  return groups;
}
const members = (groups: Groups) => groups.list.map(({ terminals }) => terminals);

test('a new group holds one terminal, which is selected', () => {
  const groups = filled(1);
  expect(members(groups)).toEqual([[1]]);
  expect(groups.active).toBe(1);
});

test('a new terminal joins the group of the selected one, at its end, and is selected', () => {
  const groups = filled(2, 1);
  groups.select(1);
  groups.open(4);
  expect(members(groups)).toEqual([[1, 2, 4], [3]]);
  expect(groups.active).toBe(4);
  expect(groups.terminals).toEqual([1, 2, 4, 3]);
});

test('a terminal is in one group only', () => {
  const groups = filled(2, 1);
  expect(() => groups.open(1)).toThrow('already');
  expect(() => groups.create(1, 'code')).toThrow('already');
  expect(() => new Groups().open(1)).toThrow('no group');
});

test('selecting a terminal that is not there changes nothing', () => {
  const groups = filled(2);
  groups.select(9);
  groups.select(undefined);
  expect(groups.active).toBe(2);
});

test('closing a terminal that is not selected keeps the selected one', () => {
  const groups = filled(3);
  groups.close(1);
  expect(members(groups)).toEqual([[2, 3]]);
  expect(groups.active).toBe(3);
});

test.each([
  ['the next one of its group', 2, 3],
  ['the one before it, at the end of its group', 4, 3],
  ['the next group\'s first, when its group closes', 5, 6],
  ['the group before it, when the last group closes', 6, 5],
])('closing the selected terminal selects %s', (_, closed, selected) => {
  const groups = filled(4, 1, 1);
  groups.select(closed);
  groups.close(closed);
  expect(groups.active).toBe(selected);
  expect(groups.terminals).not.toContain(closed);
});

test('a group closes with its last terminal, and the numbers of the others stay 1 to n', () => {
  const groups = filled(1, 1, 2);
  groups.close(2);
  expect(members(groups)).toEqual([[1], [3, 4]]);
});

test('nothing is left after the last terminal of the last group', () => {
  const groups = filled(1);
  groups.close(1);
  groups.close(1);
  expect(groups.list).toEqual([]);
  expect(groups.active).toBeNull();
});

test('a group\'s default name gets a number when another group has it', () => {
  const groups = filled(1, 1, 1);
  expect(groups.list.map(({ name }) => name)).toEqual(['code', 'code (2)', 'code (3)']);
  groups.close(2);
  expect(groups.create(4, 'code').name).toBe('code (2)');
});

test('a new group gets the next color that no group has, and the least used one when all are taken', () => {
  const groups = filled(1, 1, 1);
  expect(groups.list.map(({ color }) => color.name)).toEqual(['Blue', 'Green', 'Orange']);
  groups.close(2);
  expect(groups.create(4, 'code').color.name).toBe('Green');
  for (let id = 5; groups.list.length < GROUP_COLORS.length; id++) groups.create(id, 'code');
  expect(new Set(groups.list.map(({ color }) => color)).size).toBe(GROUP_COLORS.length);
  expect(groups.create(99, 'code').color.name).toBe('Blue');
  expect(groups.create(100, 'code').color.name).toBe('Green');
});

test('a terminal can be opened in a group that is not the selected one\'s', () => {
  const groups = filled(1, 1);
  groups.open(3, groups.list[0]);
  expect(members(groups)).toEqual([[1, 3], [2]]);
  expect(groups.active).toBe(3);
});

test('a moved terminal goes to the end of the other group, and what is selected stays', () => {
  const groups = filled(2, 2);
  groups.move(1, groups.list[1]!);
  expect(members(groups)).toEqual([[2], [3, 4, 1]]);
  expect(groups.active).toBe(4);
});

test('a group closes when its last terminal moves away', () => {
  const groups = filled(1, 1);
  groups.move(2, groups.list[0]!);
  expect(members(groups)).toEqual([[1, 2]]);
  expect(groups.active).toBe(2);
});

test('moving to the same group, or to one that has closed, changes nothing', () => {
  const groups = filled(2, 1);
  const closed = groups.list[1]!;
  groups.move(1, groups.list[0]!);
  groups.close(3);
  groups.move(1, closed);
  expect(members(groups)).toEqual([[1, 2]]);
});

test('a group is renamed, but not to nothing', () => {
  const groups = filled(1);
  groups.rename(groups.list[0]!, ' API fix ');
  groups.rename(groups.list[0]!, '  ');
  expect(groups.list[0]!.name).toBe('API fix');
});

const channels = (hex: string) => [1, 3, 5].map((at) => {
  const value = parseInt(hex.slice(at, at + 2), 16) / 255;
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}) as [number, number, number];
const luminance = (hex: string) => {
  const [r, g, b] = channels(hex);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
/** The color in OKLab, where a distance is about what the eye sees. */
const oklab = (hex: string) => {
  const [r, g, b] = channels(hex);
  const [l, m, s] = [0.4122 * r + 0.5363 * g + 0.0515 * b, 0.2119 * r + 0.6807 * g + 0.1074 * b, 0.0883 * r + 0.2817 * g + 0.63 * b].map(Math.cbrt) as [number, number, number];
  return [0.2105 * l + 0.7936 * m - 0.0041 * s, 1.978 * l - 2.4286 * m + 0.4506 * s, 0.0259 * l + 0.7828 * m - 0.8087 * s];
};

test.each([['light', LIGHT.background], ['dark', DARK.background]] as const)('the colors stand out from the page and from each other in %s', (scheme, background) => {
  for (const [i, color] of GROUP_COLORS.entries()) {
    const [high, low] = [luminance(color[scheme]), luminance(background)].sort((a, b) => b - a) as [number, number];
    expect((high + 0.05) / (low + 0.05), `${color.name} on the page`).toBeGreaterThan(4.5);
    for (const other of GROUP_COLORS.slice(i + 1)) {
      const [a, b] = [oklab(color[scheme]), oklab(other[scheme])];
      expect(Math.hypot(...a.map((value, at) => value - b[at]!)), `${color.name} and ${other.name}`).toBeGreaterThan(0.07);
    }
  }
});

test('a tiled group has one tab, which selects the terminal that was selected last', () => {
  const groups = new Groups();
  const code = groups.create(1, 'code');
  groups.open(2);
  groups.open(3);
  groups.create(4, 'docs');
  groups.select(2);
  groups.tile(code, true);
  expect(groups.tabs.map(({ terminal }) => terminal)).toEqual([2, 4]);
  groups.select(4);
  expect(groups.tabs.map(({ terminal }) => terminal)).toEqual([2, 4]);
  groups.select(3);
  expect(groups.tabs.map(({ terminal }) => terminal)).toEqual([3, 4]);
  groups.tile(code, false);
  expect(groups.tabs.map(({ terminal }) => terminal)).toEqual([1, 2, 3, 4]);
  expect(groups.active).toBe(3);
});

test('the tiles follow what opens, closes and moves', () => {
  const groups = new Groups();
  const code = groups.create(1, 'code');
  groups.tile(code, true);
  groups.open(2, code, 'down');
  const docs = groups.create(3, 'docs');
  const tiled = () => [...code.tiles!.layout().places.keys()];
  expect(tiled()).toEqual([1, 2]);
  expect(code.tiles!.neighbor(1, 'down')).toBe(2);
  // Beside the terminal in focus there, 2, and without taking the focus from it.
  groups.create(4, 'more');
  groups.move(3, code);
  expect(groups.groupOf(3)).toBe(code);
  expect(groups.list).not.toContain(docs);
  expect(code.tiles!.neighbor(2, 'right')).toBe(3);
  expect([code.focused, groups.active]).toEqual([2, 4]);
  groups.close(2);
  expect(tiled()).toEqual([1, 3]);
  expect(code.focused).toBe(3);
  groups.select(1);
  groups.move(1, groups.groupOf(4)!);
  expect(tiled()).toEqual([3]);
  expect(code.focused).toBe(3);
  expect(groups.groupOf(4)!.focused).toBe(1);
});

test('a new terminal takes half the place of the one selected in the tiled group', () => {
  const groups = new Groups();
  const code = groups.create(1, 'code');
  groups.open(2);
  groups.tile(code, true);
  groups.open(3, code, 'down');
  expect(code.tiles!.neighbor(2, 'down')).toBe(3);
  expect(code.tiles!.neighbor(1, 'down')).toBeUndefined();
});

test('a group that is tiled already keeps its arrangement, and one tiled again starts from the default', () => {
  const groups = new Groups();
  const code = groups.create(1, 'code');
  groups.tile(code, true);
  groups.open(2, code, 'down');
  groups.tile(code, true);
  expect(code.tiles!.neighbor(1, 'down')).toBe(2);
  groups.tile(code, false);
  groups.tile(code, true);
  expect(code.tiles!.neighbor(1, 'right')).toBe(2);
});

test('when a group closes, the tiled group next to it comes back as it was', () => {
  const groups = new Groups();
  const code = groups.create(1, 'code');
  groups.open(2);
  groups.select(1);
  groups.tile(code, true);
  groups.create(3, 'docs');
  groups.close(3);
  expect([code.focused, groups.active]).toEqual([1, 1]);
});

test('with another palette a group has the color in its place, and a new one the next of it', () => {
  const groups = new Groups();
  for (const id of [1, 2, 3]) groups.create(id, 'code');
  const [a, b, c] = [{ name: 'A', light: '#000000', dark: '#ffffff' }, { name: 'B', light: '#111111', dark: '#eeeeee' }, { name: 'C', light: '#222222', dark: '#dddddd' }];
  groups.colors = [a!, b!];
  expect(groups.list.map(({ color }) => color.name)).toEqual(['A', 'B', GROUP_COLORS[2]!.name]);
  groups.colors = [a!, b!, c!];
  expect(groups.create(4, 'code').color).toBe(c!);
});

test('a layout comes back: order, names, colors, modes, arrangements and what is selected', () => {
  const groups = filled(2, 3, 1);
  const [first, second] = groups.list;
  groups.rename(second!, 'docs');
  second!.color = GROUP_COLORS[5]!;
  groups.tile(second!, true);
  groups.select(1);
  groups.select(4);
  const saved = JSON.parse(JSON.stringify(groups.layout((terminal) => `terminal ${terminal}`)));

  const back = new Groups();
  let last = 10;
  const described = back.restore<string>(saved, () => ++last);
  expect([...described]).toEqual([1, 2, 3, 4, 5, 6].map((terminal) => [terminal + 10, `terminal ${terminal}`]));
  expect(members(back)).toEqual([[11, 12], [13, 14, 15], [16]]);
  expect(back.list.map(({ name, color, focused }) => [name, color, focused])).toEqual([['code', first!.color, 11], ['docs', GROUP_COLORS[5]!, 14], ['code (3)', groups.list[2]!.color, 16]]);
  expect(back.active).toBe(14);
  expect(back.list.map(({ tiles }) => tiles?.layout().places.size)).toEqual([undefined, 3, undefined]);
  expect(back.layout((terminal) => described.get(terminal))).toEqual(saved);
  // The next group is one more, and not another of these.
  expect(back.list.map(({ id }) => id)).not.toContain(back.create(20, 'new').id);
});

test('a color of a layout has the shades that the palette has now, or its own when the palette lost it', () => {
  const saved = filled(1, 1).layout(() => null);
  const back = new Groups();
  const blue = { name: 'Blue', light: '#000001', dark: '#000002' };
  back.colors = [blue];
  let last = 0;
  back.restore(saved, () => ++last);
  expect(back.list.map(({ color }) => color)).toEqual([blue, GROUP_COLORS[1]!]);
});
