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

import { type BrowserWindow, nativeTheme, shell } from 'electron';
import { type Config, configPath, createConfig, readConfig, watchConfig, writeConfig } from '../shell/config.ts';
import { shellProfiles } from '../shell/profiles.ts';

const THEMES = ['system', 'light', 'dark'] as const;

/** The page, the title bar and the menus of the system all follow this. */
function setTheme({ values: { theme } }: Config): void {
  nativeTheme.themeSource = THEMES.find((each) => each === theme) ?? 'system';
}

/** The options as they are now; also gives the window about to open their theme. */
export function firstConfig(): Config {
  const config = readConfig(configPath());
  setTheme(config);
  return config;
}

/** Gives the page the config file, and each change to it, whichever instance or editor makes it. The host hears of it too. */
export function serveConfig(window: BrowserWindow, changed: (config: Config) => void): void {
  const path = configPath();
  const page = window.webContents;
  const stop = watchConfig(path, (config) => {
    setTheme(config);
    changed(config);
    page.send('config:changed', config);
  });
  window.on('closed', stop);
  page.ipc.handle('config:set', (_, changes: Record<string, unknown>) => writeConfig(path, changes));
  page.ipc.handle('config:open', async () => {
    createConfig(path);
    const error = await shell.openPath(path);
    if (error) throw new Error(error);
  });
  page.ipc.handle('shells', async () => (await shellProfiles()).map(({ id, name }) => ({ id, name })));
}
