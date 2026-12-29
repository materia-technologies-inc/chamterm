import { join } from 'node:path';
import { BrowserWindow, nativeTheme } from 'electron';
import { placeAt, serveTerminals } from './terminal.ts';

/** Opens the instance window, whose shells start in `directory`, on the built page in dist/. */
export async function openWindow(directory: string): Promise<BrowserWindow> {
  const place = await placeAt(directory);
  const instance = { directory, groupName: place.repository?.name ?? place.directory };
  const window = new BrowserWindow({
    title: `ChamTerm - ${directory}`,
    width: 960,
    height: 600,
    // The theme's surface, so that the window does not flash before the page paints.
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#120b1a' : '#fff7ff',
    webPreferences: {
      preload: join(import.meta.dirname, 'preload.cjs'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      // For the preload script.
      additionalArguments: [`--chamterm-instance=${encodeURIComponent(JSON.stringify(instance))}`],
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
