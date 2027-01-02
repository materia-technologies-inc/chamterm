/**
 * @license
 * Copyright 2026 - 2027 Materia Technologies, Inc.
 *
 * SPDX-License-Identifier: MIT
 */

/*
 *  2026-12-30  Mark Stega & Claude
 *              Created
 */

/** The fonts of the terminals when the user chooses none: the first that is installed. */
const FONTS = ['Cascadia Mono', 'SF Mono', 'Menlo', 'Consolas', 'DejaVu Sans Mono', 'Liberation Mono'];
export const FONT_FAMILY = `${FONTS.map((name) => `"${name}"`).join(', ')}, monospace`;

let found: string | undefined;

/** The name of that font. A browser does not say which are installed, but text in one is not as wide as in the font instead. */
export function defaultFont(): string {
  if (found !== undefined) return found;
  const pen = document.createElement('canvas').getContext('2d')!;
  const width = (family: string) => {
    pen.font = `100px ${family}`;
    return pen.measureText('Will it fit?').width;
  };
  return found = FONTS.find((name) => width(`"${name}", serif`) !== width('serif')) ?? 'monospace';
}
