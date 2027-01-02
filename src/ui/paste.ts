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

import type { Host } from './host.ts';

type Clipboard = Awaited<ReturnType<Host['readClipboard']>>;

/**
 * What pasting does (requirements 3.2): gives the program the text, or for an image without text the key with which
 * Claude Code reads the image from the clipboard itself; null when there is neither.
 */
export function whatToPaste({ text, image }: Clipboard, platform: Host['platform']): { text: string } | { keys: string } | null {
  if (text) return { text: withoutControls(text) };
  return image ? { keys: imageKeys(platform) } : null;
}

/** Claude Code's keys for it: Alt+V on Windows and in WSL, else Ctrl+V (https://code.claude.com/docs/en/keybindings). */
function imageKeys(platform: Host['platform']): string {
  return platform === 'win32' ? '\x1bv' : '\x16';
}

/** Text from anywhere must not end the bracketed paste, or press a key that the user does not see, such as Escape. */
function withoutControls(text: string): string {
  // oxlint-disable-next-line no-control-regex
  return text.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f]/g, '');
}
