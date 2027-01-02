/**
 * @license
 * Copyright 2026 - 2027 Materia Technologies, Inc.
 *
 * SPDX-License-Identifier: MIT
 */

/*
 *  2026-12-30  Mark Stega & Claude
 *              Created
 */

import { expect, test } from 'bun:test';
import { namesIn, programNames } from './program-names.ts';

const LIST = '"System","4","Services","0","180 K"\r\n"node.exe","120","Console","1","53,236 K"\r\n"claude.exe","77","Console","1","9 K"\r\n"node.exe","121","Console","1","8 K"\r\n"my, tool.EXE","9","Console","1","8 K"\r\n';

test('programs are named in order, each once with its count, and without .exe', () => {
  expect(namesIn(LIST, [121, 77, 120, 9])).toEqual(['node (2)', 'claude', 'my, tool']);
});

test('a program that has ended since has no name', () => {
  expect(namesIn(LIST, [12, 77])).toEqual(['claude']);
  expect(namesIn('', [77])).toEqual([]);
});

if (process.platform === 'win32') {
  test('Windows names a running program', async () => {
    expect(await programNames([process.pid])).toEqual(['bun']);
  });
}
