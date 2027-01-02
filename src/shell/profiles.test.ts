/**
 * @license
 * Copyright 2026 - 2027 Materia Technologies, Inc.
 *
 * SPDX-License-Identifier: MIT
 */

/*
 *  2026-12-28  Mark Stega & Claude
 *              Created
 */

import { expect, test } from 'bun:test';
import { type Machine, shellProfiles } from './profiles.ts';

const SYSTEM = 'C:\\Windows\\System32';
const WINDOWS_SHELLS = [`${SYSTEM}\\WindowsPowerShell\\v1.0\\powershell.exe`, `${SYSTEM}\\cmd.exe`];
const STORE = 'C:\\Users\\ann\\AppData\\Local\\Microsoft\\WindowsApps\\pwsh.exe';

/**
 * A machine with these files: each path with its text, or with `alias` for an app execution alias, which only lstat
 * sees and nothing can follow, or with `-> path` for a link.
 */
function machine(platform: NodeJS.Platform, files: Record<string, string>, more: Partial<Machine> = {}): Machine {
  const missing = (path: string) => Object.assign(new Error(`ENOENT: ${path}`), { code: 'ENOENT' });
  const lstatSync = (path: string) => {
    if (files[path] === undefined) throw missing(path);
    return {};
  };
  const realpathSync = (path: string) => {
    lstatSync(path);
    if (files[path] === 'alias') throw missing(path);
    return files[path]!.startsWith('-> ') ? files[path]!.slice(3) : path;
  };
  return {
    platform,
    env: platform === 'win32' ? { SystemRoot: 'C:\\Windows', ProgramFiles: 'C:\\Program Files', LOCALAPPDATA: 'C:\\Users\\ann\\AppData\\Local', PATH: '' } : {},
    files: {
      lstatSync,
      realpathSync,
      readdirSync: (path) => {
        const names = Object.keys(files).filter((file) => file.startsWith(`${path}\\`)).map((file) => file.slice(path.length + 1).split('\\')[0]!);
        if (names.length === 0) throw missing(path);
        return [...new Set(names)];
      },
      readFileSync: (path) => {
        lstatSync(path);
        return files[path]!;
      },
    },
    loginShell: () => null,
    registry: () => Promise.reject(new Error('no such key')),
    ...more,
  };
}

const present = (...paths: string[]) => Object.fromEntries(paths.map((path) => [path, '']));
const files = async (from: Machine) => (await shellProfiles(from)).map(({ file }) => file);
const names = async (from: Machine) => (await shellProfiles(from)).map(({ name }) => name);

test('Windows: PowerShell 7 from the Microsoft Store is found, and is the default', async () => {
  expect(await files(machine('win32', { ...present(...WINDOWS_SHELLS), [STORE]: 'alias' }))).toEqual([STORE, ...WINDOWS_SHELLS]);
});

test('Windows: the newest installed PowerShell comes before the Store\'s, and a preview is not offered', async () => {
  const installed = ['7', '10', '11-preview'].map((version) => `C:\\Program Files\\PowerShell\\${version}\\pwsh.exe`);
  expect(await files(machine('win32', { ...present(...WINDOWS_SHELLS, ...installed), [STORE]: 'alias' }))).toEqual([installed[1]!, ...WINDOWS_SHELLS]);
});

test('Windows: a shell that is missing is not offered, nor is a preview of PowerShell on its own', async () => {
  expect(await names(machine('win32', present(`${SYSTEM}\\cmd.exe`, 'C:\\Program Files\\PowerShell\\8-preview\\pwsh.exe')))).toEqual(['Command Prompt']);
});

test('Windows: without PowerShell 7, Windows PowerShell is the default', async () => {
  expect(await names(machine('win32', present(...WINDOWS_SHELLS)))).toEqual(['Windows PowerShell', 'Command Prompt']);
});

test('Windows: each installed WSL distribution is offered, but not one still installing', async () => {
  const key = 'HKEY_CURRENT_USER\\Software\\Microsoft\\Windows\\CurrentVersion\\Lxss';
  const registry = async () => [
    '', key, '    DefaultDistribution    REG_SZ    {1}',
    '', `${key}\\{1}`, '    State    REG_DWORD    0x1', '    DistributionName    REG_SZ    Ubuntu', '    Version    REG_DWORD    0x2',
    '', `${key}\\{2}`, '    State    REG_DWORD    0x3', '    DistributionName    REG_SZ    Debian', '',
  ].join('\r\n');
  const wsl = (await shellProfiles(machine('win32', present(...WINDOWS_SHELLS, `${SYSTEM}\\wsl.exe`), { registry }))).slice(2);
  expect(wsl.map(({ id, name, file, args }) => [id, name, file, args.slice(0, 2)])).toEqual([['wsl:Ubuntu', 'Ubuntu', `${SYSTEM}\\wsl.exe`, ['--distribution', 'Ubuntu']]]);
  expect(wsl[0]!.env!.WSLENV).toBe('CHAMTERM_INTEGRATION/p');
});

test('Windows: Command Prompt keeps the prompt that the user set, behind the report of its directory', async () => {
  const prompt = async (env: Record<string, string>) => (await shellProfiles(machine('win32', present(...WINDOWS_SHELLS), { env: { SystemRoot: 'C:\\Windows', ...env } }))).at(-1)!.env!.PROMPT;
  expect(await prompt({})).toBe('$E]9;9;$P$E\\$P$G');
  expect(await prompt({ PROMPT: '$T $G' })).toBe('$E]9;9;$P$E\\$T $G');
});

test('macOS: the login shell is the default, then the others in /etc/shells that are installed, as login shells', async () => {
  const shells = await shellProfiles(machine('darwin', { ...present('/bin/bash', '/bin/zsh', '/opt/homebrew/bin/fish'), '/etc/shells': '/bin/bash\n/bin/ksh\n/bin/zsh\n' }, { loginShell: () => '/opt/homebrew/bin/fish' }));
  expect(shells.map(({ name }) => name)).toEqual(['fish', 'bash', 'zsh']);
  const [fish, bash, zsh] = shells;
  expect([fish!.args, zsh!.args]).toEqual([['-l'], ['-l']]);
  // bash takes ChamTerm's file only as a shell that is no login shell; the file then does what a login shell does.
  expect([bash!.args[0], bash!.env]).toEqual(['--init-file', { CHAMTERM_LOGIN: '1' }]);
});

test('macOS and Linux: PowerShell reports from its prompt as on Windows, and is a login shell on macOS', async () => {
  const args = async (platform: 'darwin' | 'linux') => (await shellProfiles(machine(platform, present('/usr/local/bin/pwsh'), { loginShell: () => '/usr/local/bin/pwsh' })))[0]!.args;
  expect(await args('linux')).toEqual(['-NoLogo', '-NoExit', '-Command', expect.stringContaining(']133;D')]);
  expect(await args('darwin')).toEqual(['-l', ...await args('linux')]);
});

test('macOS: the account\'s shell wins over SHELL, which is used when the account names none', async () => {
  const shells = { ...present('/bin/bash', '/bin/zsh') };
  expect(await names(machine('darwin', shells, { env: { SHELL: '/bin/bash' }, loginShell: () => '/bin/zsh' }))).toEqual(['zsh']);
  expect(await names(machine('darwin', shells, { env: { SHELL: '/bin/bash' } }))).toEqual(['bash']);
});

test('Linux: a shell listed under /bin and /usr/bin is offered once, and sh apart from the dash it links to', async () => {
  const linux = machine('linux', {
    '/etc/shells': '/bin/sh\n/usr/bin/sh\n/bin/bash\n/usr/bin/bash\n/usr/bin/dash\n',
    '/bin/sh': '-> /usr/bin/dash', '/usr/bin/sh': '-> /usr/bin/dash', '/bin/bash': '-> /usr/bin/bash', '/usr/bin/bash': '', '/usr/bin/dash': '',
  }, { loginShell: () => '/bin/bash' });
  expect(await files(linux)).toEqual(['/bin/bash', '/bin/sh', '/usr/bin/dash']);
  expect((await shellProfiles(linux)).map(({ args: [first], env }) => [first, env])).toEqual([['--init-file', undefined], [undefined, undefined], [undefined, undefined]]);
});

test('zsh reads ChamTerm\'s startup file first, which gets the user\'s own ZDOTDIR to give back', async () => {
  const env = async (own: Record<string, string>) => (await shellProfiles(machine('linux', present('/bin/zsh'), { env: own, loginShell: () => '/bin/zsh' })))[0]!.env;
  expect((await env({}))!.ZDOTDIR).toMatch(/integration$/);
  expect(await env({})).not.toHaveProperty('CHAMTERM_ZDOTDIR');
  expect((await env({ ZDOTDIR: '/home/ann/zsh' }))!.CHAMTERM_ZDOTDIR).toBe('/home/ann/zsh');
});

test('two different shells of one name are told apart by their paths', async () => {
  const mac = machine('darwin', { ...present('/bin/bash', '/opt/homebrew/bin/bash'), '/etc/shells': '/bin/bash\n/opt/homebrew/bin/bash\n' });
  expect(await names(mac)).toEqual(['bash (/bin/bash)', 'bash (/opt/homebrew/bin/bash)']);
});
