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
import { keyAction as actionOf, keyOf, lineBreak, readKey } from './keys.ts';
import { readOptions } from './options.ts';

const keyAction = (event: Parameters<typeof actionOf>[0], platform: 'win32' | 'darwin' | 'linux') => actionOf(event, readOptions({}, platform).options.bindings);

/** A key as the browser reports it: `key('ctrl+shift', 'T', 'KeyT')`. */
const key = (held: string, name: string, code: string) => ({
  key: name, code, ctrlKey: held.includes('ctrl'), shiftKey: held.includes('shift'), altKey: held.includes('alt'), metaKey: held.includes('meta'),
});

test.each(['win32', 'linux'] as const)('on %s, Ctrl+Shift+T and W and Alt+1 to 9 are the tabs\'', (platform) => {
  expect(keyAction(key('ctrl+shift', 'T', 'KeyT'), platform)).toBe('new');
  expect(keyAction(key('ctrl+shift', 'W', 'KeyW'), platform)).toBe('close');
  expect(keyAction(key('alt', '1', 'Digit1'), platform)).toEqual({ select: 0 });
  expect(keyAction(key('alt', '9', 'Digit9'), platform)).toEqual({ select: 8 });
});

test('a new group and the groups pane have keys', () => {
  expect(keyAction(key('ctrl+shift', 'G', 'KeyG'), 'win32')).toBe('new group');
  expect(keyAction(key('ctrl+shift', 'B', 'KeyB'), 'linux')).toBe('groups pane');
  expect(keyAction(key('shift+meta', 'G', 'KeyG'), 'darwin')).toBe('new group');
  expect(keyAction(key('meta', 'b', 'KeyB'), 'darwin')).toBe('groups pane');
});

test('splits have keys, and so has the way from one to the next', () => {
  expect(keyAction(key('alt+shift', '+', 'Equal'), 'win32')).toEqual({ split: 'right' });
  expect(keyAction(key('alt+shift', '_', 'Minus'), 'linux')).toEqual({ split: 'down' });
  // A German layout has = on the 0, and - where a US one has /.
  expect(keyAction(key('alt+shift', '=', 'Digit0'), 'win32')).toEqual({ split: 'right' });
  expect(keyAction(key('alt+shift', '_', 'Slash'), 'win32')).toEqual({ split: 'down' });
  expect(keyAction(key('alt+shift', '?', 'Minus'), 'win32')).toBeNull();
  expect(keyAction(key('alt+shift', 'ArrowLeft', 'ArrowLeft'), 'win32')).toEqual({ focus: 'left' });
  expect(keyAction(key('meta', 'd', 'KeyD'), 'darwin')).toEqual({ split: 'right' });
  expect(keyAction(key('shift+meta', 'D', 'KeyD'), 'darwin')).toEqual({ split: 'down' });
  expect(keyAction(key('alt+meta', 'ArrowUp', 'ArrowUp'), 'darwin')).toEqual({ focus: 'up' });
});

test('copy and paste have the keys of the platform', () => {
  expect(keyAction(key('ctrl', 'c', 'KeyC'), 'win32')).toBe('copy');
  expect(keyAction(key('ctrl', 'v', 'KeyV'), 'linux')).toBe('paste');
  expect(keyAction(key('meta', 'c', 'KeyC'), 'darwin')).toBe('copy');
  expect(keyAction(key('meta', 'v', 'KeyV'), 'darwin')).toBe('paste');
  // On macOS these are the program's: Ctrl+C interrupts it, and Ctrl+V gives Claude Code an image.
  expect(keyAction(key('ctrl', 'c', 'KeyC'), 'darwin')).toBeNull();
  expect(keyAction(key('ctrl', 'v', 'KeyV'), 'darwin')).toBeNull();
});

test('on macOS they have Cmd', () => {
  expect(keyAction(key('meta', 't', 'KeyT'), 'darwin')).toBe('new');
  expect(keyAction(key('meta', 'w', 'KeyW'), 'darwin')).toBe('close');
  expect(keyAction(key('meta', '3', 'Digit3'), 'darwin')).toEqual({ select: 2 });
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
  ['Ctrl+Shift+D', key('ctrl+shift', 'D', 'KeyD'), 'win32'],
  ['Alt+Left', key('alt', 'ArrowLeft', 'ArrowLeft'), 'win32'],
  ['Ctrl+D on macOS', key('ctrl', 'd', 'KeyD'), 'darwin'],
  ['Option+Left on macOS', key('alt', 'ArrowLeft', 'ArrowLeft'), 'darwin'],
  ['Option+Shift+- on macOS, which types a character', key('alt+shift', '—', 'Minus'), 'darwin'],
  ['Ctrl+B', key('ctrl', 'b', 'KeyB'), 'win32'],
  ['Ctrl+G', key('ctrl', 'g', 'KeyG'), 'win32'],
  ['Cmd+G', key('meta', 'g', 'KeyG'), 'darwin'],
  ['Ctrl+B on macOS', key('ctrl', 'b', 'KeyB'), 'darwin'],
  ['Cmd+Shift+B', key('shift+meta', 'B', 'KeyB'), 'darwin'],
  ['Cmd+Shift+T', key('shift+meta', 'T', 'KeyT'), 'darwin'],
] as const)('%s belongs to the program', (_, event, platform) => {
  expect(keyAction(event, platform)).toBeNull();
});

test('a letter is where the layout has it, and in its US place on a layout without Latin letters', () => {
  // Dvorak has T where US has K.
  expect(keyAction(key('ctrl+shift', 'T', 'KeyK'), 'win32')).toBe('new');
  expect(keyAction(key('ctrl+shift', 'Y', 'KeyT'), 'win32')).toBeNull();
  expect(keyAction(key('ctrl+shift', 'Е', 'KeyT'), 'win32')).toBe('new');
  expect(keyAction(key('alt', '&', 'Digit1'), 'win32')).toEqual({ select: 0 });
});

test('a key is written in any order and case, and has one of Ctrl, Alt and Cmd unless it is a function key', () => {
  expect(readKey('Shift + Control+T')).toBe('ctrl+shift+t');
  expect(readKey('option+command+Left')).toBe('alt+cmd+left');
  expect(readKey('F11')).toBe('f11');
  for (const bad of ['', 't', 'shift+t', 'ctrl', 'ctrl+', 'ctrl++', 'ctrl+ctrl+t', 'hyper+t', 'ctrl+tt', 'f25']) expect([bad, readKey(bad)]).toEqual([bad, null]);
});

test('a key that the config file has does its action, and the default no longer does', () => {
  const { bindings } = readOptions({ 'key-new-terminal': 'ctrl+alt+/', 'key-close-terminal': 'f4', 'key-paste': '' }, 'win32').options;
  expect(actionOf(key('ctrl+alt', '/', 'Slash'), bindings)).toBe('new');
  expect(actionOf(key('ctrl+shift', 'T', 'KeyT'), bindings)).toBeNull();
  expect(actionOf(key('', 'F4', 'F4'), bindings)).toBe('close');
  expect(actionOf(key('ctrl', 'v', 'KeyV'), bindings)).toBeNull();
});

test('a key that is pressed in the Options pane is written as the config file has it', () => {
  expect(keyOf(key('ctrl+shift', 'T', 'KeyT'))).toBe('ctrl+shift+t');
  expect(keyOf(key('alt+shift', '!', 'Digit1'))).toBe('shift+alt+1');
  expect(keyOf(key('alt+shift', '+', 'Equal'))).toBe('shift+alt+=');
  expect(keyOf(key('meta', 'ArrowUp', 'ArrowUp'))).toBe('cmd+up');
  for (const typed of [key('', 't', 'KeyT'), key('shift', 'T', 'KeyT'), key('ctrl', 'Control', 'ControlLeft'), key('ctrl', 'Escape', 'Escape')]) expect(keyOf(typed)).toBeNull();
});

test('Ctrl+Enter and Shift+Enter are not sent as Enter', () => {
  const sent = (held: string, platform: 'win32' | 'darwin', bracketedPaste: boolean, isComposing = false) => lineBreak({ ...key(held, 'Enter', 'Enter'), isComposing }, platform, bracketedPaste);
  for (const held of ['ctrl', 'shift']) for (const platform of ['win32', 'darwin'] as const) expect(sent(held, platform, true)).toBe('\n');
  // PowerShell adds a line above with one, and below with the other.
  expect(sent('ctrl', 'win32', false)).toBe('\n');
  expect(sent('shift', 'win32', false)).toBe('\x1b[13;28;13;1;16;1_\x1b[13;28;13;0;16;1_');
  expect(sent('shift', 'darwin', false)).toBe('\n');
  for (const held of ['', 'alt', 'meta', 'shift+alt']) expect(sent(held, 'win32', true)).toBeNull();
  expect(sent('shift', 'win32', true, true)).toBeNull();
  expect(lineBreak({ ...key('ctrl', 'j', 'KeyJ'), isComposing: false }, 'win32', true)).toBeNull();
});
