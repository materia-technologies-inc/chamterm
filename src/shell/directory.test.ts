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
import { realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import process from 'node:process';
import { firstDirectory, processDirectories, reportedPath } from './directory.ts';

test('OSC 7 reports a file: URL', () => {
  expect(reportedPath('file:///home/mark/my%20code', 'pc', 'linux')).toBe('/home/mark/my code');
  expect(reportedPath('file://pc/home/mark', 'PC', 'linux')).toBe('/home/mark');
  expect(reportedPath('file://localhost/home/mark', 'pc', 'linux')).toBe('/home/mark');
  expect(reportedPath('file:///C:/my%20code', 'pc', 'win32')).toBe('C:\\my code');
});

test('a directory on another machine is none here', () => {
  expect(reportedPath('file://server/home/mark', 'pc', 'linux')).toBeNull();
});

test('OSC 9;9 reports a path, in quotes or not', () => {
  expect(reportedPath('D:\\my code', 'pc', 'win32')).toBe('D:\\my code');
  expect(reportedPath('"D:\\my code"', 'pc', 'win32')).toBe('D:\\my code');
  expect(reportedPath('', 'pc', 'win32')).toBeNull();
});

test('a report that is no URL is no directory', () => {
  expect(reportedPath('file://%%', 'pc', 'linux')).toBeNull();
});

test('the first candidate that is a directory is taken', async () => {
  expect(await firstDirectory(null, undefined, '', join(tmpdir(), 'chamterm-is-not-here'), import.meta.path, import.meta.dir, tmpdir())).toBe(import.meta.dir);
  expect(await firstDirectory(null)).toBeUndefined();
});

// Windows does not say; its shells report their directory themselves.
test.if(process.platform !== 'win32')('the directories of processes are read from the system', async () => {
  const other = realpathSync(tmpdir());
  const children = [import.meta.dir, other].map((cwd) => Bun.spawn(['sleep', '30'], { cwd }));
  try {
    const [one, two] = children.map(({ pid }) => pid) as [number, number];
    expect(await processDirectories([one, two])).toEqual(new Map([[one, import.meta.dir], [two, other]]));
  } finally {
    for (const child of children) child.kill();
  }
});
