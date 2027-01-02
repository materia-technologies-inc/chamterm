/**
 * @license
 * Copyright 2027 Materia Technologies, Inc.
 *
 * SPDX-License-Identifier: MIT
 */

/*
 *  2027-01-02  Mark Stega & Claude
 *              Created
 */

import type { Terminal } from '@xterm/xterm';

// A program's request to put text on the clipboard, OSC 52, as Claude Code sends it over SSH, where it cannot reach this
// computer's clipboard itself. A program that asks what is on the clipboard gets no answer.

/** The longest text taken, in characters of base64. */
const LONGEST = 1_000_000;

/** The text to copy, from what follows `52;`; null for a request that is not followed. */
export function textToCopy(data: string): string | null {
  const end = data.indexOf(';');
  const [targets, encoded] = [data.slice(0, end), data.slice(end + 1)];
  // `c` is the clipboard, and nothing means the default. The others, such as X11's primary selection, are not ChamTerm's.
  if (end < 0 || targets && !targets.includes('c') || encoded.length > LONGEST) return null;
  try {
    // An empty text would only clear the clipboard.
    return new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(atob(encoded), (character) => character.charCodeAt(0))) || null;
  } catch {
    return null;
  }
}

/** Calls `copy` for each text that the program in `xterm` wants on the clipboard. */
export function hearCopyRequests(xterm: Terminal, copy: (text: string) => void): void {
  xterm.parser.registerOscHandler(52, (data) => {
    const text = textToCopy(data);
    if (text !== null) copy(text);
    return true;
  });
}
