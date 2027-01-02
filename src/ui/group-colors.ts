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

export type GroupColor = { readonly name: string; readonly light: string; readonly dark: string };

/** The colors a group can have, in the order new groups get them; each with a shade for light and one for dark. */
export const GROUP_COLORS: readonly GroupColor[] = [
  { name: 'Blue', light: '#1a5fb4', dark: '#6cb6ff' },
  { name: 'Green', light: '#1a7a00', dark: '#8fd06a' },
  { name: 'Orange', light: '#b84a00', dark: '#ff9f55' },
  { name: 'Pink', light: '#c2186b', dark: '#ff8ac0' },
  { name: 'Teal', light: '#00757f', dark: '#4fd8d0' },
  { name: 'Purple', light: '#7a35c9', dark: '#bd97ff' },
  { name: 'Yellow', light: '#806000', dark: '#f0d050' },
  { name: 'Red', light: '#b3141c', dark: '#ff6b6b' },
];
