import type { Host } from './host.ts';

export type KeyAction = 'new' | 'close' | 'new group' | 'groups pane' | { /** From 0. */ select: number };

/** What a key does in ChamTerm (requirements 3.7); null for every key that belongs to the program in the terminal. */
export function keyAction(event: Pick<KeyboardEvent, 'key' | 'code' | 'ctrlKey' | 'shiftKey' | 'altKey' | 'metaKey'>, platform: Host['platform']): KeyAction | null {
  const held = `${event.ctrlKey ? 'ctrl ' : ''}${event.shiftKey ? 'shift ' : ''}${event.altKey ? 'alt ' : ''}${event.metaKey ? 'meta' : ''}`.trim();
  const mac = platform === 'darwin';
  // The letter on the key, wherever the layout has it. A layout without Latin letters has the key where a US one has it.
  const letter = /^[a-z]$/i.test(event.key) ? event.key.toUpperCase() : event.code.replace('Key', '');
  if (held === (mac ? 'meta' : 'ctrl shift')) {
    if (letter === 'T') return 'new';
    if (letter === 'W') return 'close';
    if (letter === 'B') return 'groups pane';
  }
  if (letter === 'G' && held === (mac ? 'shift meta' : 'ctrl shift')) return 'new group';
  // By the key's place: with a French layout, a digit needs Shift.
  const digit = /^Digit([1-9])$/.exec(event.code)?.[1];
  return digit && held === (mac ? 'meta' : 'alt') ? { select: Number(digit) - 1 } : null;
}
