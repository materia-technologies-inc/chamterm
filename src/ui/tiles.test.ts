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
import { type Rect, Tiles } from './tiles.ts';

/** Every terminal's place as `x,y width×height`, in percent. */
const places = (tiles: Tiles) => Object.fromEntries([...tiles.layout().places].map(([terminal, at]) => [terminal, show(at)]));
const percent = (fraction: number) => Math.round(fraction * 100);
const show = ({ x, y, width, height }: Rect) => `${percent(x)},${percent(y)} ${percent(width)}×${percent(height)}`;

test('the default arrangement has about as many columns as rows', () => {
  expect(places(new Tiles([1]))).toEqual({ 1: '0,0 100×100' });
  expect(places(new Tiles([1, 2]))).toEqual({ 1: '0,0 50×100', 2: '50,0 50×100' });
  // As drawn in requirements 6.2.
  expect(places(new Tiles([1, 2, 3]))).toEqual({ 1: '0,0 50×100', 2: '50,0 50×50', 3: '50,50 50×50' });
  expect(places(new Tiles([1, 2, 3, 4]))).toEqual({ 1: '0,0 50×50', 2: '0,50 50×50', 3: '50,0 50×50', 4: '50,50 50×50' });
  expect(new Tiles([1, 2, 3, 4, 5, 6, 7]).layout().places.size).toBe(7);
});

test('a split halves the terminal, again and again and in both directions', () => {
  const tiles = new Tiles([1]);
  tiles.split(1, 2, 'right');
  tiles.split(2, 3, 'right');
  expect(places(tiles)).toEqual({ 1: '0,0 50×100', 2: '50,0 25×100', 3: '75,0 25×100' });
  tiles.split(2, 4, 'down');
  tiles.split(4, 5, 'right');
  expect(places(tiles)).toEqual({ 1: '0,0 50×100', 2: '50,0 25×50', 4: '50,50 13×50', 5: '63,50 13×50', 3: '75,0 25×100' });
});

test('closing a terminal undoes its split', () => {
  const tiles = new Tiles([1, 2]);
  const before = places(tiles);
  tiles.split(1, 3, 'down');
  tiles.close(3);
  expect(places(tiles)).toEqual(before);
  tiles.split(1, 3, 'right');
  tiles.close(1);
  expect(places(tiles)).toEqual({ 3: '0,0 50×100', 2: '50,0 50×100' });
  tiles.close(3);
  expect(places(tiles)).toEqual({ 2: '0,0 100×100' });
});

test('a closed terminal in the middle leaves its place to the one before it', () => {
  const tiles = new Tiles([1]);
  tiles.split(1, 2, 'right');
  tiles.split(2, 3, 'right');
  tiles.close(2);
  expect(places(tiles)).toEqual({ 1: '0,0 75×100', 3: '75,0 25×100' });
});

test('a split left with one part that runs the same way joins the one around it', () => {
  const tiles = new Tiles([1, 2]);
  tiles.split(2, 3, 'down');
  tiles.split(3, 4, 'right');
  tiles.close(2);
  expect(places(tiles)).toEqual({ 1: '0,0 50×100', 3: '50,0 25×100', 4: '75,0 25×100' });
  const { dividers } = tiles.layout();
  expect(new Set(dividers.map(({ split }) => split)).size).toBe(1);
  expect(dividers.map(({ index }) => index)).toEqual([0, 1]);
});

test('a divider moves the two parts beside it, and leaves each the least', () => {
  const tiles = new Tiles([1]);
  tiles.split(1, 2, 'right');
  tiles.split(2, 3, 'right');
  const [, second] = tiles.layout().dividers;
  tiles.resize(second!.split, second!.index, 0.9);
  expect(places(tiles)).toEqual({ 1: '0,0 50×100', 2: '50,0 40×100', 3: '90,0 10×100' });
  tiles.resize(second!.split, second!.index, 2, 0.05);
  expect(places(tiles)).toEqual({ 1: '0,0 50×100', 2: '50,0 45×100', 3: '95,0 5×100' });
  tiles.resize(second!.split, second!.index, 0, 0.05);
  expect(places(tiles)).toEqual({ 1: '0,0 50×100', 2: '50,0 5×100', 3: '55,0 45×100' });
  tiles.resize(second!.split, 7, 0.5);
  expect(places(tiles)).toEqual({ 1: '0,0 50×100', 2: '50,0 5×100', 3: '55,0 45×100' });
});

test('each divider says where it is, and where its split is', () => {
  const [columns, rows] = new Tiles([1, 2, 3]).layout().dividers.map(({ at, from, size, split }) => [split.down, show(at), from, size]);
  expect(columns).toEqual([false, '50,0 0×100', 0, 1]);
  expect(rows).toEqual([true, '50,50 50×0', 0, 1]);
});

test('the neighbor is the one across from the middle, and there is none at the edge', () => {
  const tiles = new Tiles([1, 2, 3]);
  expect(tiles.neighbor(1, 'right')).toBe(3);
  expect(tiles.neighbor(2, 'left')).toBe(1);
  expect(tiles.neighbor(3, 'left')).toBe(1);
  expect(tiles.neighbor(2, 'down')).toBe(3);
  expect(tiles.neighbor(3, 'up')).toBe(2);
  for (const direction of ['left', 'up', 'down'] as const) expect(tiles.neighbor(1, direction)).toBeUndefined();
  expect(tiles.neighbor(3, 'right')).toBeUndefined();
});

test('an arrangement comes back for other terminals, and changes on its own', () => {
  const tiles = new Tiles([5, 6]);
  tiles.split(6, 7, 'down');
  tiles.resize(tiles.layout().dividers[0]!.split, 0, 0.3);
  const saved = tiles.saved([7, 5, 6]);
  const back = Tiles.from(JSON.parse(JSON.stringify(saved)), [1, 2, 3]);
  expect(places(back)).toEqual({ 2: '0,0 30×100', 3: '30,0 70×50', 1: '30,50 70×50' });
  back.close(2);
  expect(places(tiles)).toEqual({ 5: '0,0 30×100', 6: '30,0 70×50', 7: '30,50 70×50' });
  expect(tiles.saved([7, 5, 6])).toEqual(saved);
});
