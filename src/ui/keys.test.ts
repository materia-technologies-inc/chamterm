import { expect, test } from 'bun:test';
import { tabAction } from './keys.ts';

/** A key as the browser reports it: `key('ctrl+shift', 'T', 'KeyT')`. */
const key = (held: string, name: string, code: string) => ({
  key: name, code, ctrlKey: held.includes('ctrl'), shiftKey: held.includes('shift'), altKey: held.includes('alt'), metaKey: held.includes('meta'),
});

test.each(['win32', 'linux'] as const)('on %s, Ctrl+Shift+T and W and Alt+1 to 9 are the tabs\'', (platform) => {
  expect(tabAction(key('ctrl+shift', 'T', 'KeyT'), platform)).toBe('new');
  expect(tabAction(key('ctrl+shift', 'W', 'KeyW'), platform)).toBe('close');
  expect(tabAction(key('alt', '1', 'Digit1'), platform)).toEqual({ select: 0 });
  expect(tabAction(key('alt', '9', 'Digit9'), platform)).toEqual({ select: 8 });
});

test('on macOS they have Cmd', () => {
  expect(tabAction(key('meta', 't', 'KeyT'), 'darwin')).toBe('new');
  expect(tabAction(key('meta', 'w', 'KeyW'), 'darwin')).toBe('close');
  expect(tabAction(key('meta', '3', 'Digit3'), 'darwin')).toEqual({ select: 2 });
});

test.each([
  ['Ctrl+T', key('ctrl', 't', 'KeyT'), 'win32'],
  ['Ctrl+W', key('ctrl', 'w', 'KeyW'), 'win32'],
  ['Ctrl+Shift+E', key('ctrl+shift', 'E', 'KeyE'), 'win32'],
  ['Alt+T', key('alt', 't', 'KeyT'), 'win32'],
  ['Alt+0', key('alt', '0', 'Digit0'), 'win32'],
  ['Ctrl+1', key('ctrl', '1', 'Digit1'), 'win32'],
  ['1', key('', '1', 'Digit1'), 'win32'],
  ['AltGr+2, which the browser reports as Ctrl+Alt', key('ctrl+alt', '²', 'Digit2'), 'win32'],
  ['Ctrl+T on macOS', key('ctrl', 't', 'KeyT'), 'darwin'],
  ['Ctrl+Shift+T on macOS', key('ctrl+shift', 'T', 'KeyT'), 'darwin'],
  ['Option+1 on macOS, which types a character', key('alt', '¡', 'Digit1'), 'darwin'],
  ['Cmd+Shift+T', key('shift+meta', 'T', 'KeyT'), 'darwin'],
] as const)('%s belongs to the program', (_, event, platform) => {
  expect(tabAction(event, platform)).toBeNull();
});

test('a letter is where the layout has it, and in its US place on a layout without Latin letters', () => {
  // Dvorak has T where US has K.
  expect(tabAction(key('ctrl+shift', 'T', 'KeyK'), 'win32')).toBe('new');
  expect(tabAction(key('ctrl+shift', 'Y', 'KeyT'), 'win32')).toBeNull();
  expect(tabAction(key('ctrl+shift', 'Е', 'KeyT'), 'win32')).toBe('new');
  expect(tabAction(key('alt', '&', 'Digit1'), 'win32')).toEqual({ select: 0 });
});
