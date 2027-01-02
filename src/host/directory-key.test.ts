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
import { existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { directoryKey } from './directory-key.ts';

const root = mkdtempSync(join(tmpdir(), 'chamterm-key-'));
afterAll(() => rmSync(root, { recursive: true }));
const directory = join(root, 'Work');
mkdirSync(directory);

test('two directories have two names', () => {
  expect(directoryKey(directory)).not.toBe(directoryKey(root));
  expect(directoryKey(directory)).toMatch(/^[0-9a-f]{16}$/);
});

test('a link to a directory has the name of the directory', () => {
  const link = join(root, 'link');
  // A junction on Windows, which takes no special rights.
  symlinkSync(directory, link, 'junction');
  expect(directoryKey(link)).toBe(directoryKey(directory));
});

// Where the file system tells the two spellings apart, they are two directories.
test.if(existsSync(join(root, 'WORK')))('letter case makes no difference', () => {
  expect(directoryKey(join(root, 'WORK'))).toBe(directoryKey(directory));
});

test('a path that cannot be resolved still has a name', () => {
  const fail = () => { throw new Error('EISDIR'); };
  expect(directoryKey(directory, fail)).toBe(directoryKey(directory, fail));
  expect(directoryKey(directory, fail)).not.toBe(directoryKey(root, fail));
});

if (process.platform === 'win32') {
  test('Windows: a drive that stands for a directory leads to that directory', () => {
    const drive = [...'ZYXWVUTSRQPONMLKJIHGFE'].map((letter) => `${letter}:`).find((each) => !existsSync(`${each}\\`))!;
    const subst = (...args: string[]) => expect(Bun.spawnSync(['subst.exe', drive, ...args]).exitCode).toBe(0);
    const directory = realpathSync.native(tmpdir());
    subst(directory);
    try {
      expect(directoryKey(`${drive}\\`)).toBe(directoryKey(directory));
    } finally {
      subst('/d');
    }
  });
}
