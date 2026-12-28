import { join } from 'node:path';
import { BrowserWindow, nativeTheme } from 'electron';

/** Opens the instance window on the built page in dist/. */
export function openWindow(): BrowserWindow {
  const window = new BrowserWindow({
    title: 'Wrong',
    width: 960,
    height: 600,
    // The theme's surface, so that the window does not flash before the page paints.
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#120b1a' : '#fff7ff',
    webPreferences: {
      preload: join(import.meta.dirname, 'preload.cjs'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
    },
  });
  window.on('page-title-updated', (event) => event.preventDefault());
  // The page never leaves ChamTerm, and never opens a window of its own.
  window.webContents.on('will-navigate', (event) => event.preventDefault());
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  void window.loadFile(join(import.meta.dirname, '..', 'ui', 'index.html'));
  return window;
}
