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

import { Menu } from 'electron';

/**
 * Replaces Electron's own menu, whose keys (reload, zoom, close) belong to the program in the terminal. macOS needs a
 * menu for Quit, Copy and Paste, whose keys all have Cmd, which no program in a terminal sees.
 */
export function setMenu(): void {
  Menu.setApplicationMenu(process.platform === 'darwin' ? Menu.buildFromTemplate([{ role: 'appMenu' }, { role: 'editMenu' }, { role: 'windowMenu' }]) : null);
}
