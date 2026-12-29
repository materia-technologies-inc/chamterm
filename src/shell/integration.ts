import { join, posix } from 'node:path';

/** The startup files, beside this module and beside its bundle. A packaged app has them outside its archive, for the shells. */
const FILES = join(import.meta.dirname, 'integration').replace(/app\.asar(?=[\\/])/, 'app.asar.unpacked');

/**
 * How to start a shell on macOS or Linux so that it says when a command has finished (Mark): zsh and bash do not on their
 * own. They read the user's startup files as ever. A terminal on macOS starts a login shell, since nothing has read the
 * user's profile before it.
 */
export function integrated(file: string, login: boolean, env: Record<string, string | undefined>): { args: string[]; env?: Record<string, string> } {
  const args = login ? ['-l'] : [];
  const name = posix.basename(file);
  if (name === 'zsh') return { args, env: { ZDOTDIR: FILES, ...(env.ZDOTDIR === undefined ? {} : { CHAMTERM_ZDOTDIR: env.ZDOTDIR }) } };
  if (name === 'bash') return { args: ['--init-file', join(FILES, 'bash.sh')], ...(login ? { env: { CHAMTERM_LOGIN: '1' } } : {}) };
  return { args };
}
