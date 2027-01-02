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
import { terminalName } from './terminal-name.ts';

test('a terminal has the title of its program', () => {
  expect(terminalName('', '✳ Fix the token refresh', 'PowerShell')).toBe('✳ Fix the token refresh');
  expect(terminalName('', 'mark@mac: ~/code', 'zsh')).toBe('mark@mac: ~/code');
});

test('without a title, or with the path of the shell itself, it has the name of the shell', () => {
  expect(terminalName('', '', 'zsh')).toBe('zsh');
  expect(terminalName('', '  ', 'zsh')).toBe('zsh');
  expect(terminalName('', 'C:\\Program Files\\PowerShell\\7\\pwsh.exe', 'PowerShell')).toBe('PowerShell');
});

test('the name that the user gave comes before any title', () => {
  expect(terminalName(' build ', '✳ Fix the token refresh', 'PowerShell')).toBe('build');
  expect(terminalName('  ', '✳ Fix the token refresh', 'PowerShell')).toBe('✳ Fix the token refresh');
});
