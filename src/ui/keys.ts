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

import type { Host } from './host.ts';
import type { Direction, Side } from './tiles.ts';

export type KeyAction = 'new' | 'close' | 'new group' | 'groups pane' | 'copy' | 'paste' | { /** From 0. */ select: number } | { split: Side } | { focus: Direction };

/** What the config file calls each action after `key-`, what the Options pane does, its key on Windows and Linux, and on macOS. */
export const KEYS: { name: string; label: string; action: KeyAction; others: string; mac: string }[] = [
  { name: 'new-terminal', label: 'New terminal', action: 'new', others: 'ctrl+shift+t', mac: 'cmd+t' },
  { name: 'close-terminal', label: 'Close terminal', action: 'close', others: 'ctrl+shift+w', mac: 'cmd+w' },
  { name: 'new-group', label: 'New group', action: 'new group', others: 'ctrl+shift+g', mac: 'shift+cmd+g' },
  { name: 'groups-pane', label: 'Groups pane', action: 'groups pane', others: 'ctrl+shift+b', mac: 'cmd+b' },
  { name: 'copy', label: 'Copy', action: 'copy', others: 'ctrl+c', mac: 'cmd+c' },
  { name: 'paste', label: 'Paste', action: 'paste', others: 'ctrl+v', mac: 'cmd+v' },
  { name: 'split-right', label: 'Split right', action: { split: 'right' }, others: 'shift+alt+=', mac: 'cmd+d' },
  { name: 'split-down', label: 'Split down', action: { split: 'down' }, others: 'shift+alt+-', mac: 'shift+cmd+d' },
  ...(['left', 'right', 'up', 'down'] as const).map((direction) => ({
    name: `focus-${direction}`, label: `Terminal ${{ left: 'to the left', right: 'to the right', up: 'above', down: 'below' }[direction]}`,
    action: { focus: direction }, others: `shift+alt+${direction}`, mac: `alt+cmd+${direction}`,
  })),
  ...Array.from({ length: 9 }, (_, i) => ({ name: `tab-${i + 1}`, label: `Tab ${i + 1}`, action: { select: i }, others: `alt+${i + 1}`, mac: `cmd+${i + 1}` })),
];

export const defaultKey = (key: (typeof KEYS)[number], platform: Host['platform']): string => platform === 'darwin' ? key.mac : key.others;

/** Which action a key has, by the key as `readKey` writes it. */
export type Bindings = ReadonlyMap<string, KeyAction>;

const HELD = ['ctrl', 'shift', 'alt', 'cmd'];
const SAME: Record<string, string> = { control: 'ctrl', option: 'alt', opt: 'alt', command: 'cmd', meta: 'cmd' };
const NAMED = /^([a-z0-9]|[-=[\]\\;',./`]|f([1-9]|1[0-9]|2[0-4])|left|right|up|down|enter|tab|space|backspace|delete|insert|home|end|pageup|pagedown)$/;

/** Writes a key such as `Shift+Ctrl+T` the one way that is compared, `ctrl+shift+t`; null when it is none that ChamTerm can have. */
export function readKey(text: string): string | null {
  const parts = text.toLowerCase().split('+').map((part) => part.trim());
  const key = parts.pop()!;
  const held = parts.map((part) => SAME[part] ?? part);
  if (!NAMED.test(key) || held.some((part) => !HELD.includes(part)) || new Set(held).size !== held.length) return null;
  // Without one of these, it is a key that types.
  if (!held.some((part) => part !== 'shift') && !/^f\d/.test(key)) return null;
  return [...HELD.filter((part) => held.includes(part)), key].join('+');
}

/** With Shift, what a US layout has on the key of each sign. */
const SHIFTED: Record<string, string> = { '+': '=', _: '-', '{': '[', '}': ']', '|': '\\', ':': ';', '"': "'", '<': ',', '>': '.', '?': '/', '~': '`' };
const PLACES: Record<string, string> = { Equal: '=', Minus: '-', BracketLeft: '[', BracketRight: ']', Backslash: '\\', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', Backquote: '`' };

type Pressed = Pick<KeyboardEvent, 'key' | 'code' | 'ctrlKey' | 'shiftKey' | 'altKey' | 'metaKey'>;

/** What a key that is pressed can be written as, the likeliest first. */
function keysOf(event: Pressed): string[] {
  const { key, code } = event;
  const held = `${event.ctrlKey ? 'ctrl+' : ''}${event.shiftKey ? 'shift+' : ''}${event.altKey ? 'alt+' : ''}${event.metaKey ? 'cmd+' : ''}`;
  return [
    // A letter or a sign is where the layout has it. A layout without Latin letters has the key where a US one has it.
    /^[!-~]$/.test(key) ? SHIFTED[key] ?? key.toLowerCase() : key === ' ' ? 'space' : key.length > 1 && key !== 'Dead' ? key.toLowerCase().replace('arrow', '') : /^Key[A-Z]$/.test(code) ? code.slice(3).toLowerCase() : PLACES[code],
    // A digit by its place: with a French layout, it needs Shift.
    /^Digit(\d)$/.exec(code)?.[1],
  ].filter((name) => name !== undefined).map((name) => held + name);
}

/** How the config file has a key that is pressed; null for one that it cannot have. */
export function keyOf(event: Pressed): string | null {
  // The place of a digit goes before the sign that Shift makes of it.
  return keysOf(event).reverse().map(readKey).find((key) => key !== null) ?? null;
}

/** What a key does in ChamTerm (requirements 3.7); null for every key that belongs to the program in the terminal. */
export function keyAction(event: Pressed, bindings: Bindings): KeyAction | null {
  return keysOf(event).map((key) => bindings.get(key)).find((action) => action !== undefined) ?? null;
}

/**
 * What Ctrl+Enter and Shift+Enter send, for which xterm.js sends the same as for Enter; null for another key. Claude Code
 * starts a new line at a line feed, a shell that knows no such key takes it for Enter, and ConPTY for Ctrl+Enter. A
 * program on Windows without bracketed paste, such as PowerShell, reads keys, and gets Shift+Enter as the key it is.
 */
export function lineBreak({ key, ctrlKey, shiftKey, altKey, metaKey, isComposing }: Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'shiftKey' | 'altKey' | 'metaKey' | 'isComposing'>, platform: Host['platform'], bracketedPaste: boolean): string | null {
  if (key !== 'Enter' || !(ctrlKey || shiftKey) || altKey || metaKey || isComposing) return null;
  // The key goes down and up: virtual key, scan code, character, down, Shift, count.
  return platform === 'win32' && !ctrlKey && !bracketedPaste ? '\x1b[13;28;13;1;16;1_\x1b[13;28;13;0;16;1_' : '\n';
}
