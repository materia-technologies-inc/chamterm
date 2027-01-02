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
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { replaceFile } from './replace-file.ts';

const directory = mkdtempSync(join(tmpdir(), 'chamterm-replace-'));
afterAll(() => rmSync(directory, { recursive: true, force: true }));

if (process.platform === 'win32') {
  test('Windows: a file is replaced although another program reads it at that moment', async () => {
    const file = join(directory, 'read.json');
    replaceFile(file, 'old');
    // Closes it a moment after the new file is there, so that the first tries fail.
    const reader = Bun.spawn(['powershell.exe', '-NoProfile', '-Command', `
      $open = [IO.File]::Open('${file}', 'Open', 'Read', 'Read'); 'open'
      while (-not [IO.File]::Exists('${file}.${process.pid}')) { }
      # Start-Sleep would first load its module, which can take longer than the tries.
      [Threading.Thread]::Sleep(100)
      $open.Close()`], { stdout: 'pipe' });
    await reader.stdout.getReader().read();
    replaceFile(file, 'new');
    expect(readFileSync(file, 'utf8')).toBe('new');
    await reader.exited;
  });
}

test('a file that cannot be replaced is an error, and leaves nothing beside it', () => {
  const file = join(directory, 'taken');
  mkdirSync(join(file, 'inside'), { recursive: true });
  expect(() => replaceFile(file, 'text')).toThrow();
  expect(readdirSync(directory).filter((name) => name.startsWith('taken.'))).toEqual([]);
});
