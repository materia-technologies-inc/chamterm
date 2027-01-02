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

import { afterAll, expect, test } from 'bun:test';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { repositoryAt } from './repository.ts';

const root = mkdtempSync(join(tmpdir(), 'chamterm-repository-'));
afterAll(() => rmSync(root, { recursive: true, force: true }));

function git(directory: string, ...args: string[]): string {
  const env = { ...process.env, GIT_CONFIG_GLOBAL: join(root, 'none'), GIT_CONFIG_SYSTEM: join(root, 'none') };
  const { exitCode, stdout, stderr } = Bun.spawnSync(['git', '-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', '-C', directory, ...args], { env });
  if (exitCode !== 0) throw new Error(`git ${args.join(' ')}: ${stderr}`);
  return stdout.toString().trim();
}

const api = join(root, 'api');
mkdirSync(join(api, 'src', 'deep'), { recursive: true });
git(api, 'init', '-q', '-b', 'main');
git(api, 'commit', '-q', '--allow-empty', '-m', 'one');

test('a plain directory is in no repository', async () => {
  expect(await repositoryAt(root)).toBeNull();
  expect(await repositoryAt(join(root, 'not-here'))).toBeNull();
});

test('a repository and each directory in it have its name and branch', async () => {
  expect(await repositoryAt(api)).toEqual({ name: 'api', branch: 'main' });
  expect(await repositoryAt(join(api, 'src', 'deep'))).toEqual({ name: 'api', branch: 'main' });
});

test('a linked worktree has the name of its repository, and a branch of its own', async () => {
  git(api, 'worktree', 'add', '-q', '-b', 'fix/auth', join(root, 'elsewhere'));
  expect(await repositoryAt(join(root, 'elsewhere'))).toEqual({ name: 'api', branch: 'fix/auth' });
});

test('a worktree of a bare repository has the name without .git', async () => {
  git(root, 'clone', '-q', '--bare', api, 'site.git');
  git(join(root, 'site.git'), 'worktree', 'add', '-q', join(root, 'site-main'), 'main');
  expect(await repositoryAt(join(root, 'site-main'))).toEqual({ name: 'site', branch: 'main' });
});

test('a detached HEAD shows the commit', async () => {
  const other = join(root, 'other');
  git(root, 'clone', '-q', api, other);
  git(other, 'checkout', '-q', '--detach');
  expect(await repositoryAt(other)).toEqual({ name: 'other', branch: git(other, 'rev-parse', 'HEAD').slice(0, 7) });
});

test('a .git that is not Git\'s is passed over', async () => {
  const odd = join(api, 'odd');
  mkdirSync(join(odd, '.git'), { recursive: true });
  expect(await repositoryAt(odd)).toEqual({ name: 'api', branch: 'main' });
  const file = join(api, 'file');
  mkdirSync(file);
  writeFileSync(join(file, '.git'), 'nothing');
  expect(await repositoryAt(file)).toEqual({ name: 'api', branch: 'main' });
});

test('a repository whose HEAD names no branch still has its name', async () => {
  const tables = join(root, 'tables');
  mkdirSync(join(tables, '.git'), { recursive: true });
  writeFileSync(join(tables, '.git', 'HEAD'), 'ref: refs/heads/.invalid\n');
  expect(await repositoryAt(tables)).toEqual({ name: 'tables', branch: null });
});
