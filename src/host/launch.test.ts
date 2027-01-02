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
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { directoryAt, LaunchError, parseLaunch, type Place } from './launch.ts';

const windows: Place = { platform: 'win32', cwd: 'C:\\code\\app', home: 'C:\\Users\\me', open: () => {} };
const mac: Place = { platform: 'darwin', cwd: '/code/app', home: '/Users/me', open: () => {} };
const on = (place: Place, ...args: string[]) => parseLaunch(args, place).directory;

test('no path names no directory, and "." names the working directory', () => {
  expect(parseLaunch([], mac)).toEqual({ directory: null, forgetLayout: false });
  expect(on(mac, '.')).toBe('/code/app');
  expect(on(windows, '.')).toBe('C:\\code\\app');
});

test('relative and absolute paths', () => {
  expect(on(mac, '../other')).toBe('/code/other');
  expect(on(mac, '/tmp/')).toBe('/tmp');
  expect(on(windows, '..\\other')).toBe('C:\\code\\other');
  expect(on(windows, 'D:/work')).toBe('D:\\work');
});

test('~ is the home directory, but not inside a name', () => {
  expect(on(mac, '~')).toBe('/Users/me');
  expect(on(mac, '~/src')).toBe('/Users/me/src');
  expect(on(windows, '~\\src')).toBe('C:\\Users\\me\\src');
  expect(on(mac, '~backup')).toBe('/code/app/~backup');
  expect(on(mac, '~\\src')).toBe('/code/app/~\\src');
});

test('a path with spaces, and the quote that Windows leaves behind "...\\"', () => {
  expect(on(mac, 'my code')).toBe('/code/app/my code');
  expect(on(windows, 'D:\\my code"')).toBe('D:\\my code');
});

test('--forget-layout, before or after the path', () => {
  expect(parseLaunch(['--forget-layout'], mac)).toEqual({ directory: null, forgetLayout: true });
  expect(parseLaunch(['--forget-layout', '/tmp'], mac)).toEqual({ directory: '/tmp', forgetLayout: true });
  expect(parseLaunch(['/tmp', '--forget-layout'], mac)).toEqual({ directory: '/tmp', forgetLayout: true });
});

test('what follows -- is a path', () => {
  expect(on(mac, '--', '--forget-layout')).toBe('/code/app/--forget-layout');
});

test('the options of the checks in a real window are not paths', () => {
  expect(parseLaunch(['--remote-debugging-port=0', '--user-data-dir=/tmp/data', '--no-sandbox', '/code'], mac)).toEqual({ directory: '/code', forgetLayout: false });
});

test('an unknown option, two paths and an empty path are mistakes', () => {
  for (const args of [['--forget'], ['-h'], ['a', 'b'], ['']]) expect(() => parseLaunch(args, mac)).toThrow(LaunchError);
});

test('a missing directory and a file are mistakes, and a real directory is not', () => {
  const directory = mkdtempSync(join(tmpdir(), 'chamterm launch '));
  try {
    const file = join(directory, 'file');
    writeFileSync(file, '');
    expect(directoryAt(directory)).toBe(directory);
    expect(() => directoryAt(join(directory, 'missing'))).toThrow(/^there is no directory .*missing$/);
    expect(() => directoryAt(file)).toThrow(/^this is not a directory: .*file$/);
  } finally {
    rmSync(directory, { recursive: true });
  }
});

test('a directory that cannot be read is a mistake', () => {
  const open = () => { throw Object.assign(new Error(), { code: 'EACCES' }); };
  expect(() => directoryAt('/root', { ...mac, open })).toThrow('no permission to read /root');
});
