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

// The Program Status Protocol, OSC 7501, revision 0.4: https://www.superlogical.com/rex/docs/build/program-status
// A program says with it whether it works, waits for the user, or is done. Claude Code does, and to a terminal it does
// not know it sends nothing else.

export type State = 'idle' | 'working' | 'done' | 'blocked' | 'error';
export type Report = { state: State | 'clear'; id: string; message: string };

/** What a program asks with, and what the terminal answers; no more, so that nothing a program sent comes back. */
export const QUERY = '?';
export const ANSWER = '\x1b]7501;?\x1b\\';

const STATES = new Set(['idle', 'working', 'done', 'blocked', 'error', 'clear']);
const ID = /^[\w.+-]{1,32}(\/[\w.+-]{1,32}){0,7}$/;
const MOST_RECORDS = 256;
/** The protocol's 4096 bytes, without `ESC ] 7501 ;` and the end. */
const LONGEST = 4096 - 9;

/** Reads what follows `7501;`; null for a report that the protocol has a terminal ignore. */
export function parseReport(data: string): Report | null {
  if (data.length > LONGEST) return null;
  const pairs = new Map<string, string>();
  for (const pair of data.split(':')) {
    const [, key, value] = /^\s*([a-z]+)\s*=\s*([\w.,+/=-]*)\s*$/.exec(pair) ?? [];
    if (key === undefined) continue;
    if (key.length > 16) return null;
    pairs.set(key, value!);
  }
  const state = pairs.get('state') ?? '';
  const id = pairs.get('id');
  const message = decode(pairs.get('msg') ?? '', 2732);
  if (!STATES.has(state) || id !== undefined && (id.length > 128 || !ID.test(id))) return null;
  if (message === null || decode(pairs.get('title') ?? '', 256) === null) return null;
  return { state: state as Report['state'], id: id ?? '', message };
}

/** The text in base64; null when it is too long, is no text, or has a control character. */
function decode(encoded: string, longest: number): string | null {
  if (encoded.length > longest) return null;
  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(atob(encoded), (character) => character.charCodeAt(0)));
    return /\p{Cc}/u.test(text) ? null : text;
  } catch {
    return null;
  }
}

/** What the programs in one terminal last said, one record for each id. */
export class ProgramStatus {
  private readonly records = new Map<string, { state: State; message: string }>();

  report({ state, id, message }: Report): void {
    if (state === 'clear') {
      for (const key of this.records.keys()) if (!id || key === id || key.startsWith(`${id}/`)) this.records.delete(key);
      return;
    }
    // At the end, so that the first is the one that has not changed for longest.
    this.records.delete(id);
    this.records.set(id, { state, message });
    if (this.records.size > MOST_RECORDS) this.records.delete(this.records.keys().next().value!);
  }

  /** The shell is back at its prompt: what was running or waiting is over, and a result stays. */
  prompt(): void {
    for (const [id, { state }] of this.records) if (state !== 'done' && state !== 'error') this.records.delete(id);
  }

  reset(): void {
    this.records.clear();
  }

  /** The one that matters most to the user, the latest of its kind. */
  get overall(): { state: State; message: string } {
    const all = [...this.records.values()].reverse();
    for (const state of ['blocked', 'working', 'error', 'done'] as const) {
      const found = all.find((record) => record.state === state);
      if (found) return found;
    }
    return { state: 'idle', message: '' };
  }
}
