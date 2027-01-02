/**
 * @license
 * Copyright 2026 - 2027 Materia Technologies, Inc.
 *
 * SPDX-License-Identifier: MIT
 */

/*
 *  2027-01-02  Mark Stega & Claude
 *              Created
 */

import type { Host } from './host.ts';

/**
 * Whether a click on a link is for ChamTerm to open it: Ctrl+click, or Cmd+click on macOS. A program that has taken the
 * mouse gets that click too, and Claude Code then opens the link itself; Shift keeps a click from the program.
 */
export function opensLink(click: Pick<MouseEvent, 'ctrlKey' | 'metaKey' | 'shiftKey'>, platform: Host['platform'], programHasMouse: boolean): boolean {
  return (platform === 'darwin' ? click.metaKey : click.ctrlKey) && (click.shiftKey || !programHasMouse);
}
