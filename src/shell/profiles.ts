import { execFile } from 'node:child_process';
import { lstatSync, readdirSync, readFileSync, realpathSync } from 'node:fs';
import { userInfo } from 'node:os';
import { posix, win32 } from 'node:path';
import process from 'node:process';
import { parseEtcShells } from './etc-shells.ts';
import { integrated, integratedInWsl } from './integration.ts';

/** A shell that a terminal can start (requirements 3.2). */
export type ShellProfile = {
  /** Stays the same from one start to the next, for the config file and a saved layout. */
  id: string;
  name: string;
  file: string;
  args: string[];
  /** What it needs in its environment besides the rest. */
  env?: Record<string, string>;
};

/**
 * Has PowerShell report its directory with each prompt, as OSC 9;9: it does not on its own, and Windows cannot say where
 * it is. Before that it says that the last command has finished and that a prompt begins, as OSC 133 D and A. It runs
 * after the user's profile and keeps the prompt set there, which it calls first, so that the prompt still sees whether
 * the last command failed. Without double quotes, which would have to survive a command line.
 */
const PROMPT = "$global:ChamTermPrompt = $function:prompt; function global:prompt { $prompt = & $global:ChamTermPrompt; "
  + "$at = $executionContext.SessionState.Path.CurrentLocation; "
  + "if ($at.Provider.Name -eq 'FileSystem') { $prompt = '' + [char]27 + ']9;9;' + $at.ProviderPath + [char]27 + '\\' + $prompt }; "
  + "'' + [char]27 + ']133;D' + [char]7 + [char]27 + ']133;A' + [char]7 + $prompt }";
/** Has Command Prompt report its directory too, in front of the user's own prompt or cmd's default one. */
const cmdPrompt = (own = '$P$G') => `$E]9;9;$P$E\\${own}`;
const POWERSHELL_ARGS = ['-NoLogo', '-NoExit', '-Command', PROMPT];

/** What the discovery reads from the machine, so that a test can stand in for it. */
export type Machine = {
  platform: NodeJS.Platform;
  env: Record<string, string | undefined>;
  files: {
    lstatSync(path: string): unknown;
    readdirSync(path: string): string[];
    readFileSync(path: string, encoding: 'utf8'): string;
    realpathSync(path: string): string;
  };
  /** The user's shell in the account database, which a launcher's SHELL need not match. */
  loginShell(): string | null;
  /** What `reg query <key> /s` prints; rejects when there is no such key. */
  registry(key: string): Promise<string>;
};

export const thisMachine: Machine = {
  platform: process.platform,
  env: process.env,
  files: { lstatSync, readdirSync, readFileSync, realpathSync },
  loginShell: () => userInfo().shell,
  registry: (key) => new Promise((resolve, reject) => {
    const reg = win32.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'reg.exe');
    execFile(reg, ['query', key, '/s'], { windowsHide: true }, (error, output) => error ? reject(error) : resolve(output));
  }),
};

/**
 * The shells installed on this machine, the default one first. Each is looked for where it is installed and never on
 * PATH: a launcher's PATH can hide PowerShell 7.
 */
export function shellProfiles(machine: Machine = thisMachine): Promise<ShellProfile[]> {
  return machine.platform === 'win32' ? windowsProfiles(machine) : Promise.resolve(unixProfiles(machine));
}

/** What `read` returns, or `otherwise` when the file, directory or key is not there. */
function attempt<T>(read: () => T, otherwise: T): T {
  try {
    return read();
  } catch {
    return otherwise;
  }
}

/**
 * Whether a file is there. It must be lstat: PowerShell 7 from the Microsoft Store is an app execution alias, a link
 * that existsSync and stat cannot follow and report as missing.
 */
const isThere = (machine: Machine, path: string) => attempt(() => Boolean(machine.files.lstatSync(path)), false);

async function windowsProfiles(machine: Machine): Promise<ShellProfile[]> {
  const { env, files } = machine;
  const system = win32.join(env.SystemRoot ?? 'C:\\Windows', 'System32');
  const installed = win32.join(env.ProgramFiles ?? 'C:\\Program Files', 'PowerShell');
  // One directory per major version: 7, and 7-preview, which is not offered.
  const versions = attempt(() => files.readdirSync(installed), []).filter((name) => /^\d+$/.test(name)).sort((a, b) => Number(b) - Number(a));
  const powerShells = versions.map((version) => win32.join(installed, version, 'pwsh.exe'));
  if (env.LOCALAPPDATA) powerShells.push(win32.join(env.LOCALAPPDATA, 'Microsoft', 'WindowsApps', 'pwsh.exe'));
  const powerShell = powerShells.find((path) => isThere(machine, path));

  const profiles: ShellProfile[] = [
    ...(powerShell ? [{ id: 'pwsh', name: 'PowerShell', file: powerShell, args: POWERSHELL_ARGS }] : []),
    { id: 'powershell', name: 'Windows PowerShell', file: win32.join(system, 'WindowsPowerShell', 'v1.0', 'powershell.exe'), args: POWERSHELL_ARGS },
    { id: 'cmd', name: 'Command Prompt', file: win32.join(system, 'cmd.exe'), args: [], env: { PROMPT: cmdPrompt(env.PROMPT) } },
  ];
  // From the registry, because wsl.exe offers to install WSL on a machine without it.
  const lxss = await machine.registry('HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Lxss').catch(() => '');
  for (const name of wslDistributions(lxss)) {
    profiles.push({ id: `wsl:${name}`, name, file: win32.join(system, 'wsl.exe'), ...integratedInWsl(name, env) });
  }
  return profiles.filter(({ file }) => isThere(machine, file));
}

/** The WSL distributions in what `reg query` prints for the Lxss key: those installed, not one still installing. */
function wslDistributions(lxss: string): string[] {
  return lxss.split(/^HKEY_/m).flatMap((key) => {
    const name = /^\s+DistributionName\s+REG_SZ\s+(.+?)\s*$/m.exec(key)?.[1];
    return name && /^\s+State\s+REG_DWORD\s+0x1\s*$/m.test(key) ? [name] : [];
  });
}

function unixProfiles(machine: Machine): ShellProfile[] {
  const { env, files } = machine;
  const login = attempt(() => machine.loginShell(), null) || env.SHELL;
  const paths = [...(login ? [login] : []), ...parseEtcShells(attempt(() => files.readFileSync('/etc/shells', 'utf8'), ''))];
  // Where /bin is a link to /usr/bin, /etc/shells lists each shell twice. A shell that links to another, such as sh to
  // dash, is one of its own: it behaves by the name it is started with.
  const shells = new Map<string, string>();
  for (const path of paths) {
    if (!isThere(machine, path)) continue;
    const key = `${posix.basename(path)} ${attempt(() => files.realpathSync(path), path)}`;
    if (!shells.has(key)) shells.set(key, path);
  }
  const found = [...shells.values()];
  return found.map((path) => {
    const name = posix.basename(path);
    const clashes = found.filter((other) => posix.basename(other) === name).length > 1;
    return { id: path, name: clashes ? `${name} (${path})` : name, file: path, ...integrated(path, machine.platform === 'darwin', env) };
  });
}
