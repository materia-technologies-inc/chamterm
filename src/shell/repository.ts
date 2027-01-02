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

// The Git repository that a directory is in, read from its files: no git has to be installed (requirements 3.2).
import { readFile, stat } from 'node:fs/promises';
import { basename, dirname, join, resolve } from 'node:path';

/** `branch` is the short commit id when no branch is checked out, and null when it cannot be told. */
export type Repository = { name: string; branch: string | null };

export async function repositoryAt(directory: string): Promise<Repository | null> {
  for (let at = directory; ; at = dirname(at)) {
    const folder = await gitFolder(join(at, '.git'));
    const head = folder && await text(join(folder, 'HEAD'));
    if (folder && head) return { name: await repositoryName(folder, at), branch: branchOf(head) };
    if (dirname(at) === at) return null;
  }
}

/** What `.git` stands for: the folder itself, or the one that a file in a linked worktree or a submodule names. */
async function gitFolder(path: string): Promise<string | null> {
  const found = await stat(path).catch(() => null);
  if (found?.isDirectory()) return path;
  const target = found && /^gitdir: (.+)$/m.exec(await text(path) ?? '')?.[1];
  return target ? resolve(dirname(path), target.trim()) : null;
}

/** Every worktree of a repository has the name of the repository, not of its own directory. */
async function repositoryName(folder: string, top: string): Promise<string> {
  const common = await text(join(folder, 'commondir'));
  if (!common) return basename(top) || top;
  const main = resolve(folder, common.trim());
  return basename(main) === '.git' ? basename(dirname(main)) : basename(main, '.git');
}

function branchOf(head: string): string | null {
  const branch = /^ref: refs\/heads\/(.+)$/m.exec(head)?.[1]?.trim();
  // In a repository with reftables HEAD says this, and the branch is in a file of another format.
  if (branch) return branch === '.invalid' ? null : branch;
  return /^[0-9a-f]{40,64}$/m.exec(head)?.[0].slice(0, 7) ?? null;
}

const text = (path: string) => readFile(path, 'utf8').catch(() => null);
