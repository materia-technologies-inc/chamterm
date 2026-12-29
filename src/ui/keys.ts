import type { Host } from './host.ts';
import type { Direction, Side } from './tiles.ts';

export type KeyAction = 'new' | 'close' | 'new group' | 'groups pane' | 'copy' | 'paste' | { /** From 0. */ select: number } | { split: Side } | { focus: Direction };

/** What a key does in ChamTerm (requirements 3.7); null for every key that belongs to the program in the terminal. */
export function keyAction(event: Pick<KeyboardEvent, 'key' | 'code' | 'ctrlKey' | 'shiftKey' | 'altKey' | 'metaKey'>, platform: Host['platform']): KeyAction | null {
  const held = `${event.ctrlKey ? 'ctrl ' : ''}${event.shiftKey ? 'shift ' : ''}${event.altKey ? 'alt ' : ''}${event.metaKey ? 'meta' : ''}`.trim();
  const mac = platform === 'darwin';
  // The letter on the key, wherever the layout has it. A layout without Latin letters has the key where a US one has it.
  const letter = /^[a-z]$/i.test(event.key) ? event.key.toUpperCase() : event.code.replace('Key', '');
  if (held === (mac ? 'meta' : 'ctrl')) {
    if (letter === 'C') return 'copy';
    if (letter === 'V') return 'paste';
  }
  if (held === (mac ? 'meta' : 'ctrl shift')) {
    if (letter === 'T') return 'new';
    if (letter === 'W') return 'close';
    if (letter === 'B') return 'groups pane';
    if (mac && letter === 'D') return { split: 'right' };
  }
  if (mac && letter === 'D' && held === 'shift meta') return { split: 'down' };
  if (!mac && held === 'shift alt') {
    // A sign too is where the layout has it. With Shift, a US layout has + on the key of =, and _ on that of -.
    const sign = /^[!-~]$/.test(event.key) ? event.key : { Equal: '=', Minus: '-' }[event.code];
    if (sign === '=' || sign === '+') return { split: 'right' };
    if (sign === '-' || sign === '_') return { split: 'down' };
  }
  const direction = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' }[event.key] as Direction | undefined;
  if (direction && held === (mac ? 'alt meta' : 'shift alt')) return { focus: direction };
  if (letter === 'G' && held === (mac ? 'shift meta' : 'ctrl shift')) return 'new group';
  // By the key's place: with a French layout, a digit needs Shift.
  const digit = /^Digit([1-9])$/.exec(event.code)?.[1];
  return digit && held === (mac ? 'meta' : 'alt') ? { select: Number(digit) - 1 } : null;
}
