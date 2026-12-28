import { app } from 'electron';
import { APP_ID } from './identity.ts';
import { openWindow } from './window.ts';

app.setAppUserModelId(APP_ID);
app.on('window-all-closed', () => app.quit());
void app.whenReady().then(openWindow);
