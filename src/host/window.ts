import { basename, join } from 'node:path';
import { BrowserWindow, nativeTheme } from 'electron';
import { serveTerminals } from './terminal.ts';

/** Opens the instance window, whose shells start in `directory`, on the built page in dist/. */
export function openWindow(directory: string): BrowserWindow {
  const window = new BrowserWindow({
    title: 'ChamTerm',
    width: 960,
    height: 600,
    // The theme's surface, so that the window does not flash before the page paints.
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#120b1a' : '#fff7ff',
    webPreferences: {
      preload: join(import.meta.dirname, 'preload.cjs'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      // For the preload script. A drive's root has no name but its path.
      additionalArguments: [`--chamterm-directory=${encodeURIComponent(basename(directory) || directory)}`],
      // A terminal behind other windows still takes in its program's output at full speed.
      backgroundThrottling: false,
    },
  });
  // The page never leaves ChamTerm, and never opens a window of its own.
  window.webContents.on('will-navigate', (event) => event.preventDefault());
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  serveTerminals(window.webContents, directory);
  void window.loadFile(join(import.meta.dirname, '..', 'ui', 'index.html'));
  return window;
}
