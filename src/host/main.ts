import { app } from 'electron';
import { APP_ID } from './identity.ts';
import { setMenu } from './menu.ts';
import { endTerminals } from './terminal.ts';
import { openWindow } from './window.ts';

app.setAppUserModelId(APP_ID);
setMenu();
app.on('window-all-closed', () => app.quit());
// ChamTerm ends once its shells have, so that it leaves no program behind.
app.on('will-quit', (event) => {
  const ending = endTerminals();
  if (!ending) return;
  event.preventDefault();
  void ending.then(() => app.quit());
});
void app.whenReady().then(openWindow);
