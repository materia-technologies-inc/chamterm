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

import { type BrowserWindow, Notification } from 'electron';

/** The least time between two notifications about one terminal: a program can ask for as many as it likes. */
const APART_MS = 1000;
/** How long the system has to show one, or to say why not. */
const ANSWER_MS = 5000;

/** Shows the page's notifications while its window is not focused. */
export function serveNotifications(window: BrowserWindow, bringToFront: () => void): void {
  const shown = new Map<number, { notification: Notification; at: number }>();
  const closeAll = () => {
    for (const { notification } of shown.values()) notification.close();
    shown.clear();
  };
  window.on('focus', closeAll);
  window.on('closed', closeAll);

  window.webContents.ipc.handle('notification:show', (_, id: number, title: string, text: string) => {
    if (window.isFocused()) return 'the window is focused';
    if (!Notification.isSupported()) return 'not supported';
    const last = shown.get(id);
    if (last && performance.now() - last.at < APART_MS) return 'too soon after the last one';
    last?.notification.close();
    const notification = new Notification({ title, body: text });
    shown.set(id, { notification, at: performance.now() });
    notification.on('click', () => {
      bringToFront();
      window.webContents.send('notification:clicked', id);
    });
    return new Promise<string>((resolve) => {
      notification.on('show', () => resolve('shown'));
      notification.on('failed', (_event, error) => resolve(`failed: ${error}`));
      setTimeout(() => resolve('no answer from the system'), ANSWER_MS);
      notification.show();
    });
  });
}
