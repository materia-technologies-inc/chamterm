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

import type { Terminal as Xterm } from '@xterm/xterm';

/** Not in xterm.js's public interface, which can move the cursor only after the output that waits to be drawn. */
type Core = { _core: { buffer: { x: number; y: number } } };

/**
 * Resizes a terminal that wraps the cursor's line anew, and keeps the cursor on its character. xterm.js moves the text
 * only, and the cursor would be elsewhere in the line until the program places it again.
 */
export function resizeWithCursor(xterm: Xterm, resize: () => void): void {
  const buffer = xterm.buffer.active;
  const { cols } = xterm;
  const row = buffer.baseY + buffer.cursorY;
  const offset = (row - firstRow(xterm, row)) * cols + buffer.cursorX;
  resize();
  // A full-screen program has the alternate buffer, which is not wrapped anew.
  if (xterm.cols === cols || buffer.type === 'alternate') return;
  const first = firstRow(xterm, buffer.baseY + buffer.cursorY);
  let to = first + Math.floor(offset / xterm.cols);
  let x = offset % xterm.cols;
  // Right behind a line that fills its last row, the cursor waits at the end of that row.
  if (to > first && !buffer.getLine(to)?.isWrapped) [to, x] = [to - 1, xterm.cols];
  const y = to - buffer.baseY;
  if (y < 0 || y >= xterm.rows) return;
  Object.assign((xterm as unknown as Core)._core.buffer, { x, y });
}

/** The first row of the line that a row belongs to. */
function firstRow(xterm: Xterm, row: number): number {
  let first = row;
  while (first > 0 && xterm.buffer.active.getLine(first)?.isWrapped) first--;
  return first;
}
