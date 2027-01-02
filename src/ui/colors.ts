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

import type { ITheme } from '@xterm/xterm';

// The terminal's colors in light and in dark. The backgrounds are the Chameleon theme's surfaces. Each of the 16 colors
// has a contrast of at least 4.5:1 with its background, so "white" is a gray in light, and "black" one in dark.
// Selected text needs a color of its own: xterm.js marks it with a white that cannot be seen on a light background.

export const LIGHT = {
  background: '#fff7ff', foreground: '#1e1a20', cursor: '#1e1a20', cursorAccent: '#fff7ff', selectionBackground: '#a9c8f8',
  black: '#1f1f1f', red: '#b3261e', green: '#116b00', yellow: '#7a5a00',
  blue: '#1a5fb4', magenta: '#8e2c99', cyan: '#00707a', white: '#6b6b6b',
  brightBlack: '#5e5e5e', brightRed: '#c01c28', brightGreen: '#1a7a00', brightYellow: '#8a6500',
  brightBlue: '#2457c5', brightMagenta: '#a13aae', brightCyan: '#00757f', brightWhite: '#454545',
} satisfies ITheme;

export const DARK = {
  background: '#120b1a', foreground: '#e9e0eb', cursor: '#e9e0eb', cursorAccent: '#120b1a', selectionBackground: '#3f5486',
  black: '#858585', red: '#f2777a', green: '#8fd06a', yellow: '#e5c76b',
  blue: '#6cb6ff', magenta: '#d68cf0', cyan: '#5fd7d7', white: '#d0d0d0',
  brightBlack: '#9a9a9a', brightRed: '#ff9a9c', brightGreen: '#a8e890', brightYellow: '#ffe08a',
  brightBlue: '#9ccfff', brightMagenta: '#e8b0ff', brightCyan: '#8ff0f0', brightWhite: '#ffffff',
} satisfies ITheme;
