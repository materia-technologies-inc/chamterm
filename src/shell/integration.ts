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

import { join, posix } from 'node:path';

/** The startup files, beside this module and beside its bundle. A packaged app has them outside its archive, for the shells. */
const FILES = join(import.meta.dirname, 'integration').replace(/app\.asar(?=[\\/])/, 'app.asar.unpacked');

/**
 * Has PowerShell report its directory with each prompt, as OSC 9;9: it does not on its own, and its process stays where
 * it started, so that no system can say where it is. Before that it says that the last command has finished and that a
 * prompt begins, as OSC 133 D and A. It runs after the user's profile and keeps the prompt set there, which it calls
 * first, so that the prompt still sees whether the last command failed. Without double quotes, which would have to
 * survive a command line.
 */
const PROMPT = "$global:ChamTermPrompt = $function:prompt; function global:prompt { $prompt = & $global:ChamTermPrompt; "
  + "$at = $executionContext.SessionState.Path.CurrentLocation; "
  + "if ($at.Provider.Name -eq 'FileSystem') { $prompt = '' + [char]27 + ']9;9;' + $at.ProviderPath + [char]27 + '\\' + $prompt }; "
  + "'' + [char]27 + ']133;D' + [char]7 + [char]27 + ']133;A' + [char]7 + $prompt }";
export const POWERSHELL_ARGS = ['-NoLogo', '-NoExit', '-Command', PROMPT];

/**
 * How to start a shell on macOS or Linux so that it says when a command has finished (Mark): zsh, bash and PowerShell do
 * not on their own. They read the user's startup files as ever. A terminal on macOS starts a login shell, since nothing
 * has read the user's profile before it.
 */
export function integrated(file: string, login: boolean, env: Record<string, string | undefined>): { args: string[]; env?: Record<string, string> } {
  const args = login ? ['-l'] : [];
  const name = posix.basename(file);
  if (name === 'zsh') return { args, env: { ZDOTDIR: FILES, ...(env.ZDOTDIR === undefined ? {} : { CHAMTERM_ZDOTDIR: env.ZDOTDIR }) } };
  if (name === 'bash') return { args: ['--init-file', join(FILES, 'bash.sh')], ...(login ? { env: { CHAMTERM_LOGIN: '1' } } : {}) };
  // It takes -l only as its first argument.
  if (name === 'pwsh') return { args: [...args, ...POWERSHELL_ARGS] };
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
