/**
 * @license
 * Copyright 2026 - 2027 Materia Technologies, Inc.
 *
 * SPDX-License-Identifier: MIT
 */

/*
 *  2027-01-02  Mark Stega & Claude
 *              Created
 */

import { expect, test } from 'bun:test';
import { opensLink } from './link-click.ts';

const click = (held: string) => ({ ctrlKey: held.includes('ctrl'), metaKey: held.includes('cmd'), shiftKey: held.includes('shift') });

test('Ctrl+click opens a link, and Cmd+click on macOS; a plain click does not', () => {
  expect(['', 'shift', 'ctrl', 'cmd'].map((held) => opensLink(click(held), 'win32', false))).toEqual([false, false, true, false]);
  expect(['', 'shift', 'ctrl', 'cmd'].map((held) => opensLink(click(held), 'darwin', false))).toEqual([false, false, false, true]);
});

test('a program that has the mouse opens its links itself, unless Shift keeps the click from it', () => {
  expect(['', 'shift', 'ctrl', 'ctrl shift'].map((held) => opensLink(click(held), 'win32', true))).toEqual([false, false, false, true]);
  expect(['cmd', 'cmd shift'].map((held) => opensLink(click(held), 'darwin', true))).toEqual([false, true]);
});
