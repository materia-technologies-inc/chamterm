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

import { expect, test } from 'bun:test';
import { DARK, LIGHT } from './colors.ts';

/** WCAG 2's relative luminance and contrast ratio. */
function luminance(color: string) {
  const [r, g, b] = [1, 3, 5].map((at) => parseInt(color.slice(at, at + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(one: string, other: string) {
  const [low, high] = [luminance(one), luminance(other)].sort((a, b) => a - b) as [number, number];
  return (high + 0.05) / (low + 0.05);
}

test.each([['light', LIGHT], ['dark', DARK]])('every color in %s is readable on the background', (_, { background, cursorAccent: _cursorAccent, selectionBackground: _selectionBackground, ...colors }) => {
  expect(Object.keys(colors).length).toBe(18);
  expect(Object.entries(colors).filter(([, color]) => contrast(color, background) < 4.5)).toEqual([]);
});

test.each([['light', LIGHT], ['dark', DARK]])('selected text in %s stands out from the background, and is readable', (_, { background, foreground, selectionBackground }) => {
  expect(contrast(selectionBackground, background)).toBeGreaterThan(1.5);
  expect(contrast(foreground, selectionBackground)).toBeGreaterThan(4.5);
});
