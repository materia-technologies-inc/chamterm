import { expect, test } from 'bun:test';
import { sessionEnvironment } from './session.ts';

test('the shell learns which terminal it is in, and gets a UTF-8 locale on macOS when it has none', () => {
  expect(sessionEnvironment({ A: 'a', B: undefined, TERM: 'dumb' }, 'win32')).toEqual({ A: 'a', TERM: 'xterm-256color', COLORTERM: 'truecolor', TERM_PROGRAM: 'ChamTerm' });
  expect(sessionEnvironment({}, 'darwin').LANG).toBe('en_US.UTF-8');
  expect(sessionEnvironment({ LANG: 'de_DE.UTF-8' }, 'darwin').LANG).toBe('de_DE.UTF-8');
  expect(sessionEnvironment({ LC_ALL: 'C' }, 'darwin').LANG).toBeUndefined();
});
