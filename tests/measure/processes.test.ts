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
import { appDirectory, median, parseLinux, parseMac, parsePower, type Process, split, tree } from './processes.ts';

const one = (pid: number, parent: number, file = '', bytes = 0): Process => ({ pid, parent, file, bytes });

test('a tree holds what is below the process, at any depth, and nothing beside it', () => {
  const all = [one(1, 0), one(20, 10), one(10, 1), one(30, 20), one(40, 1), one(41, 40)];
  expect(tree(all, 10).map(({ pid }) => pid)).toEqual([10, 20, 30]);
});

test('a process that is its own parent does not repeat', () => {
  expect(tree([one(0, 0), one(4, 0)], 0).map(({ pid }) => pid)).toEqual([0, 4]);
});

test('memory is split between ChamTerm and the shells, whatever the letter case of the path', () => {
  const directory = 'C:\\Apps\\ChamTerm';
  const found = [one(1, 0, 'C:\\Apps\\ChamTerm\\ChamTerm.exe', 100), one(2, 1, 'c:\\apps\\chamterm\\resources\\OpenConsole.exe', 10), one(3, 1, 'C:\\pwsh.exe', 7)];
  expect(split(found, directory)).toEqual({ app: 110, shells: 7, count: 2 });
});

test('an app on macOS is its .app, helpers included', () => {
  expect(appDirectory('/Applications/ChamTerm.app/Contents/MacOS/ChamTerm')).toBe('/Applications/ChamTerm.app');
});

test('macOS: the memory that top shows joins the processes that ps shows', () => {
  const ps = '    1     0 /sbin/launchd\n  812     1 /Applications/ChamTerm.app/Contents/Frameworks/ChamTerm Helper (Renderer).app/Contents/MacOS/ChamTerm Helper (Renderer)\n  900   812 -zsh\n';
  const top = 'Processes: 3 total\nPhysMem: 17G used (2G wired), 6G unused.\n\nPID    MEM\n900    5632K+\n812    85M\n1      1.5G\n';
  expect(parseMac(ps, top).map(({ pid, parent, bytes }) => [pid, parent, bytes])).toEqual([[1, 0, 1.5 * 2 ** 30], [812, 1, 85 * 2 ** 20], [900, 812, 5632 * 2 ** 10]]);
  expect(parseMac(ps, top)[1]!.file).toEndWith('ChamTerm Helper (Renderer)');
});

test('the power of each sample is read, and only the combined one', () => {
  expect(parsePower('CPU Power: 90 mW\nGPU Power: 12 mW\nCombined Power (CPU + GPU + ANE): 102 mW\n\nCombined Power (CPU + GPU + ANE): 98 mW\n')).toEqual([102, 98]);
});

test('the median', () => {
  expect(median([10, 9, 100])).toBe(10);
  expect(median([10, 2, 4, 100])).toBe(7);
});

test('Linux: the parent stands behind a name that can hold anything, and only private memory that was written counts', () => {
  const smaps = '5581a000-7ffd0000 ---p 00000000 00:00 0 [rollup]\nRss: 9000 kB\nShared_Clean: 5000 kB\nPrivate_Clean: 100 kB\nPrivate_Dirty: 200 kB\n';
  expect(parseLinux(7, '/opt/ChamTerm/chamterm', '7 (a) S 1 (b) S 42 7 7 0 -1', smaps)).toEqual({ pid: 7, parent: 42, file: '/opt/ChamTerm/chamterm', bytes: 200 * 1024 });
});
