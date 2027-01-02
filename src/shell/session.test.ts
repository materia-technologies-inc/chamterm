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
import { sessionEnvironment } from './session.ts';

test('the shell learns which terminal it is in, and gets a UTF-8 locale on macOS when it has none', () => {
  expect(sessionEnvironment({ A: 'a', B: undefined, TERM: 'dumb' }, 'win32')).toEqual({ A: 'a', TERM: 'xterm-256color', COLORTERM: 'truecolor', TERM_PROGRAM: 'ChamTerm' });
  expect(sessionEnvironment({}, 'darwin').LANG).toBe('en_US.UTF-8');
  expect(sessionEnvironment({ LANG: 'de_DE.UTF-8' }, 'darwin').LANG).toBe('de_DE.UTF-8');
  expect(sessionEnvironment({ LC_ALL: 'C' }, 'darwin').LANG).toBeUndefined();
});

test('the shell does not take ChamTerm for the terminal that ChamTerm was started from', () => {
  const others = { WT_SESSION: '1', WT_PROFILE_ID: '1', TERM_PROGRAM_VERSION: '3', ITERM_SESSION_ID: '1', KITTY_WINDOW_ID: '1', ConEmuANSI: 'ON', TMUX: '/tmp/tmux' };
  expect(sessionEnvironment({ ...others, WT: 'a', TMUX_TMPDIR: '/tmp' }, 'win32')).toEqual({ WT: 'a', TMUX_TMPDIR: '/tmp', TERM: 'xterm-256color', COLORTERM: 'truecolor', TERM_PROGRAM: 'ChamTerm' });
});
