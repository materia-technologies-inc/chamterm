import type { Host } from './host.ts';

export type TabAction = 'new' | 'close' | { /** From 0. */ select: number };

/** What a key does to the tabs (requirements 3.7); null for every key that belongs to the program in the terminal. */
export function tabAction(event: Pick<KeyboardEvent, 'key' | 'code' | 'ctrlKey' | 'shiftKey' | 'altKey' | 'metaKey'>, platform: Host['platform']): TabAction | null {
  const held = `${event.ctrlKey ? 'ctrl ' : ''}${event.shiftKey ? 'shift ' : ''}${event.altKey ? 'alt ' : ''}${event.metaKey ? 'meta' : ''}`.trim();
  if (held === (platform === 'darwin' ? 'meta' : 'ctrl shift')) {
    // The letter on the key, wherever the layout has it. A layout without Latin letters has the key where a US one has it.
    const letter = /^[a-z]$/i.test(event.key) ? event.key.toUpperCase() : event.code.replace('Key', '');
    if (letter === 'T') return 'new';
    if (letter === 'W') return 'close';
  }
  // By the key's place: with a French layout, a digit needs Shift.
  const digit = /^Digit([1-9])$/.exec(event.code)?.[1];
  return digit && held === (platform === 'darwin' ? 'meta' : 'alt') ? { select: Number(digit) - 1 } : null;
}
