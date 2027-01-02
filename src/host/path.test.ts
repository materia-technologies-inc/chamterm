/**
 * @license
 * Copyright 2026 - 2027 Materia Technologies, Inc.
 *
 * SPDX-License-Identifier: MIT
 */

/*
 *  2026-12-30  Mark Stega & Claude
 *              Created
 */

import { afterAll, expect, test } from 'bun:test';

// Only Windows has a PATH in the registry; macOS and Linux have nothing to test here.
if (process.platform === 'win32') {
  const KEY = `Software\\ChamTermTest-${process.pid}`;
  const run = (file: string, ...args: string[]) => {
    const { exitCode, stdout, stderr } = Bun.spawnSync([file, ...args]);
    if (exitCode !== 0) throw new Error(`${file}: ${stderr}${stdout}`);
    return stdout.toString();
  };
  const path = (...args: string[]) => run('powershell.exe', '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', `${import.meta.dir}/path.ps1`, '-Key', KEY, ...args);
  const set = (value: string, kind: string) => run('reg.exe', 'add', `HKCU\\${KEY}`, '/v', 'Path', '/t', kind, '/d', value, '/f');
  const read = () => /Path\s+(REG_\w+)\s+(.*?)\r?\n/.exec(run('reg.exe', 'query', `HKCU\\${KEY}`, '/v', 'Path'))?.slice(1);
  const OURS = 'C:\\Users\\Zoë A\\Programs\\chamterm';
  afterAll(() => { run('reg.exe', 'delete', `HKCU\\${KEY}`, '/f'); });

  test('the directory goes on the PATH once and comes off again, and the other entries stay as they were', () => {
    // Longer than NSIS can hold, and with a variable that must not be replaced.
    const others = `%USERPROFILE%\\bin;${'C:\\some\\directory;'.repeat(600)}D:\\tools`;
    set(others, 'REG_EXPAND_SZ');
    path(OURS);
    path(OURS);
    expect(read()).toEqual(['REG_EXPAND_SZ', `${others};${OURS}`]);
    path(OURS, '-Remove');
    expect(read()).toEqual(['REG_EXPAND_SZ', others]);
    path(OURS, '-Remove');
    expect(read()).toEqual(['REG_EXPAND_SZ', others]);
  }, 30_000);

  test('a PATH that is empty or plain text works too', () => {
    run('reg.exe', 'delete', `HKCU\\${KEY}`, '/v', 'Path', '/f');
    path(OURS);
    expect(read()).toEqual(['REG_EXPAND_SZ', OURS]);
    set('C:\\one;', 'REG_SZ');
    path(OURS);
    expect(read()).toEqual(['REG_SZ', `C:\\one;${OURS}`]);
  }, 30_000);
}
