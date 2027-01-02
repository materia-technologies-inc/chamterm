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

import { join } from 'node:path';
import { app, BrowserWindow, nativeTheme } from 'electron';
import { firstConfig, serveConfig } from './config.ts';
import { isElevated, updatesPath } from './instance.ts';
import { type KeptLayout, serveLayout } from './layout.ts';
import { serveNotifications } from './notifications.ts';
import { placeAt, serveTerminals } from './terminal.ts';
import { serveUpdateCheck } from './update-check.ts';

/** Brings a window to the front, and gives it the keyboard. */
export function bringToFront(window: BrowserWindow): void {
  if (window.isMinimized()) window.restore();
  window.show();
  if (process.platform === 'darwin') app.focus({ steal: true });
  window.focus();
}

/** Opens the instance window, whose shells start in `directory`, on the built page in dist/, with the layout saved in a file. */
export async function openWindow(directory: string, savedIn: string): Promise<{ window: BrowserWindow; layout: KeptLayout }> {
  const place = await placeAt(directory);
  const elevated = isElevated();
  const instance = { directory, elevated, groupName: place.repository?.name ?? place.directory, config: firstConfig() };
  const window = new BrowserWindow({
    title: `${elevated ? 'Administrator: ' : ''}ChamTerm - ${directory}`,
    width: 960,
    height: 600,
    // The theme's surface, so that the window does not flash before the page paints.
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#120b1a' : '#fff7ff',
    webPreferences: {
      preload: join(import.meta.dirname, 'preload.cjs'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      spellcheck: false,
      // For the preload script.
      additionalArguments: [`--chamterm-instance=${encodeURIComponent(JSON.stringify(instance))}`],
      // A terminal behind other windows still takes in its program's output at full speed.
      backgroundThrottling: false,
    },
  });
  // The page never leaves ChamTerm, and never opens a window of its own.
  window.webContents.on('will-navigate', (event) => event.preventDefault());
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  const layout = serveLayout(window, savedIn, serveTerminals(window.webContents, directory));
  const updates = serveUpdateCheck(window, updatesPath(), app.getVersion());
  updates.configured(instance.config.values);
  serveConfig(window, ({ values }) => updates.configured(values));
  serveNotifications(window, () => bringToFront(window));
  void window.loadFile(join(import.meta.dirname, '..', 'ui', 'index.html'));
  return { window, layout };
}
