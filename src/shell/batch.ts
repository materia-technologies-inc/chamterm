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

/** The most bytes that wait for one message. */
const FULL = 64 * 1024;

/**
 * Joins the output that arrives in one turn of the event loop into one message, in order, so that a flood of small
 * reads does not become a flood of messages. Bytes stay as they came: xterm.js puts together a character or an escape
 * sequence that is split between two messages.
 */
export function batch(send: (bytes: Uint8Array) => void, nextTurn: (run: () => void) => void = setImmediate) {
  let waiting: Uint8Array[] = [];
  let size = 0;
  let scheduled = false;

  function flush() {
    if (size === 0) return;
    const message = new Uint8Array(size);
    let at = 0;
    for (const bytes of waiting) {
      message.set(bytes, at);
      at += bytes.length;
    }
    waiting = [];
    size = 0;
    send(message);
  }

  return {
    add(bytes: Uint8Array) {
      waiting.push(bytes);
      size += bytes.length;
      if (size >= FULL) flush();
      else if (!scheduled) {
        scheduled = true;
        nextTurn(() => {
          scheduled = false;
          flush();
        });
      }
    },
    /** Sends what is waiting now, before something that must come after it. */
    flush,
  };
}
