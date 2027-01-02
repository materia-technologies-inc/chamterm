/**
 * @license
 * Copyright 2026 - 2027 Materia Technologies, Inc.
 *
 * SPDX-License-Identifier: MIT
 */

/*
 *  2026-12-28  Mark Stega & Claude
 *              Created
 */

import { expect, test } from 'bun:test';
import { windowTitle } from './window-title.ts';

test('the title is ChamTerm and the directory', () => {
  expect(windowTitle('D:\\code\\api', 1, false)).toBe('ChamTerm - D:\\code\\api');
});

test('the second and later groups add their number', () => {
  expect(windowTitle('/code/api', 2, false)).toBe('ChamTerm - /code/api (2)');
});

test('an instance that runs as administrator says so first', () => {
  expect(windowTitle('D:\\code\\api', 2, true)).toBe('Administrator: ChamTerm - D:\\code\\api (2)');
});
