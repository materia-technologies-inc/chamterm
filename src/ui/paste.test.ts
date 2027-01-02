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
import { whatToPaste } from './paste.ts';

test('text is pasted, also when there is an image of it', () => {
  expect(whatToPaste({ text: 'one\r\n\ttwo ✓', image: false }, 'win32')).toEqual({ text: 'one\r\n\ttwo ✓' });
  // A spreadsheet and a word processor copy both.
  expect(whatToPaste({ text: 'one', image: true }, 'win32')).toEqual({ text: 'one' });
});

test('an image alone is left on the clipboard for Claude Code, which gets the key for it', () => {
  expect(whatToPaste({ text: '', image: true }, 'darwin')).toEqual({ keys: '\x16' });
  expect(whatToPaste({ text: '', image: true }, 'win32')).toEqual({ keys: '\x1bv' });
  expect(whatToPaste({ text: '', image: true }, 'linux')).toEqual({ keys: '\x16' });
});

test('with neither, nothing is pasted', () => {
  expect(whatToPaste({ text: '', image: false }, 'win32')).toBeNull();
});

test('pasted text cannot end the paste or press a key', () => {
  expect(whatToPaste({ text: 'a\x1b[201~rm\x03\x7f\x9b1', image: false }, 'linux')).toEqual({ text: 'a[201~rm1' });
});
