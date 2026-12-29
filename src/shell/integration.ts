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

/**
 * Starts the user's own shell in a WSL distribution, as wsl.exe does, but in the same way as `integrated`. A distribution
 * that cannot see the drives of Windows cannot read ChamTerm's files, and its shell starts without them.
 */
const IN_WSL = 'shell=${SHELL:-/bin/sh}; files=$CHAMTERM_INTEGRATION; unset CHAMTERM_INTEGRATION; '
  + 'case ${shell##*/} in '
  + 'bash) if [ -r "$files/bash.sh" ]; then export CHAMTERM_LOGIN=1; exec "$shell" --init-file "$files/bash.sh"; fi;; '
  + 'zsh) if [ -r "$files/.zshenv" ]; then if [ -n "$ZDOTDIR" ]; then export CHAMTERM_ZDOTDIR="$ZDOTDIR"; fi; export ZDOTDIR="$files"; fi;; '
  + 'esac; exec "$shell" -l';

/** How wsl.exe starts the shell of a distribution (Mark). WSLENV has it hand over the path of the files, as Linux sees it. */
export function integratedInWsl(distribution: string, env: Record<string, string | undefined>): { args: string[]; env: Record<string, string> } {
  return {
    args: ['--distribution', distribution, '--exec', '/bin/sh', '-c', IN_WSL],
    env: { CHAMTERM_INTEGRATION: FILES, WSLENV: [env.WSLENV, 'CHAMTERM_INTEGRATION/p'].filter(Boolean).join(':') },
  };
}
