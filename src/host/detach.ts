// Starts ChamTerm apart from the shell that asked for it.
import { spawn } from 'node:child_process';
import process from 'node:process';
import type { Launch } from './launch.ts';

/**
 * Starts ChamTerm again in a process that belongs to no console or terminal, with what the command line asked for.
 * `app` is the app's directory when Electron is not packaged.
 */
export function startDetached({ directory, forgetLayout }: Launch, args: string[], app: string | null): void {
  const { ELECTRON_RUN_AS_NODE: _, ...env } = process.env;
  spawn(process.execPath, [
    ...(app === null ? [] : [app]),
    ...args.filter((arg) => arg.startsWith('--remote-debugging-port=')),
    ...(forgetLayout ? ['--forget-layout'] : []),
    '--',
    directory ?? process.cwd(),
  ], { detached: true, stdio: 'ignore', env: { ...env, ELECTRON_NO_ATTACH_CONSOLE: '1' } }).unref();
}
