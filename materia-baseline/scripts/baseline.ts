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

/**
 * @fileoverview Copies one release of materia-baseline into a repository, and checks that the copy is still exact.
 *
 * Run from the root of the repository that uses the baseline:
 *
 *   bun materia-baseline/scripts/baseline.ts check             every file is as the manifest records it (offline)
 *   bun materia-baseline/scripts/baseline.ts check --release   and as materia-baseline released it (needs the network)
 *   bun materia-baseline/scripts/baseline.ts update [tag]      move to a release; the newest when no tag is given
 *
 * The first time, run `update` from a clone of materia-baseline: bun <clone>/baseline/scripts/baseline.ts update
 *
 * The copy is exact, so `update` refuses when a file was edited, removed or added, and changes nothing. It never merges:
 * a fix belongs in materia-baseline, and a repository's additions belong in its own files.
 *
 * A skill's SKILL.md is also written to .claude/skills/, the only place Claude Code finds it, and checked there too.
 */

import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import process from 'node:process';

import { compareReleases, isRelease } from './releases.ts';

const DEFAULT_SOURCE = 'https://github.com/materia-technologies-inc/materia-baseline.git';
/** Where the copy sits in a repository that uses it. */
const COPY = 'materia-baseline';
/** What is copied, in materia-baseline itself. */
const ORIGINAL = 'baseline';
const MANIFEST = 'manifest.json';
/** Files an operating system drops into any directory it shows. */
const IGNORED = new Set(['.DS_Store', 'Thumbs.db']);

interface Manifest {
  readonly source: string;
  readonly release: string;
  /** Path under the copy, with forward slashes, to the SHA-256 of its content. */
  readonly files: Record<string, string>;
}

/** Line endings are normalized first, so that a CRLF checkout is not reported as an edit. */
function hash(path: string): string {
  const content = readFileSync(path).toString('latin1').replaceAll('\r\n', '\n');
  return createHash('sha256').update(content, 'latin1').digest('hex');
}

function listFiles(directory: string, root = directory): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return listFiles(path, root);
    return IGNORED.has(entry.name) ? [] : [relative(root, path).replaceAll('\\', '/')];
  });
}

function hashAll(directory: string): Record<string, string> {
  return Object.fromEntries(listFiles(directory).sort().map((file) => [file, hash(join(directory, file))]));
}

/** The files that must also sit elsewhere in the repository: path from its root, to the SHA-256 of the content. */
function placed(files: Record<string, string>): Record<string, string> {
  return Object.fromEntries(Object.entries(files).filter(([file]) => /^skills\/[^/]+\/SKILL\.md$/.test(file)).map(([file, sum]) => [`.claude/${file}`, sum]));
}

/** What differs between the placed files a release has and the ones that are here. */
function placedDifferences(files: Record<string, string>): string[] {
  return Object.entries(placed(files)).flatMap(([path, sum]) => {
    if (!existsSync(path)) return [`missing: ${path}`];
    return hash(path) === sum ? [] : [`edited: ${path}`];
  });
}

function readManifest(): Manifest | null {
  const path = join(COPY, MANIFEST);
  return existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) as Manifest : null;
}

/** What differs between the files a release has and the files that are here. */
function differences(expected: Record<string, string>, actual: Record<string, string>): string[] {
  const names = [...new Set([...Object.keys(expected), ...Object.keys(actual)])].filter((name) => name !== MANIFEST).sort();
  return names.flatMap((name) => {
    if (!(name in actual)) return [`missing: ${COPY}/${name}`];
    if (!(name in expected)) return [`not from the baseline: ${COPY}/${name}`];
    return expected[name] === actual[name] ? [] : [`edited: ${COPY}/${name}`];
  });
}

function git(...args: string[]): string {
  const result = Bun.spawnSync(['git', ...args]);
  if (result.exitCode !== 0) throw new Error(`git ${args[0]} failed: ${result.stderr.toString().trim()}`);
  return result.stdout.toString();
}

/**
 * The newest release: 1.0.0-preview.1, 1.0.0-preview.2, 1.0.0, 1.1.0, in that order. A repository on a full release is
 * not moved to a preview; one that is on a preview, or on nothing while there are only previews, is.
 */
function newestRelease(source: string, current: string | undefined): string {
  const releases = [...git('ls-remote', '--tags', '--refs', source).matchAll(/refs\/tags\/(\S+)$/gm)].map((match) => match[1]!).filter(isRelease);
  const full = releases.filter((release) => !release.includes('-preview.'));
  const candidates = current?.includes('-preview.') || full.length === 0 ? releases : full;
  const newest = candidates.sort(compareReleases).at(-1);
  if (!newest) throw new Error(`${source} has no release yet.`);
  return newest;
}

/** Fetches one release into a temporary directory, hands its files to `use`, and removes it again. */
function withRelease<T>(source: string, release: string, use: (directory: string) => T): T {
  const temporary = mkdtempSync(join(tmpdir(), 'materia-baseline-'));
  try {
    git('init', '--quiet', temporary);
    // Not `clone --branch`, which takes a branch with a release's name before its tag; `fetch` takes the tag.
    const from = existsSync(source) ? resolve(source) : source;
    git('-C', temporary, 'fetch', '--quiet', '--depth', '1', from, release);
    git('-C', temporary, '-c', 'core.autocrlf=false', '-c', 'advice.detachedHead=false', 'checkout', '--quiet', 'FETCH_HEAD');
    const directory = join(temporary, ORIGINAL);
    if (!existsSync(directory)) throw new Error(`${release} of ${source} has no ${ORIGINAL}/ directory.`);
    return use(directory);
  } finally {
    rmSync(temporary, { recursive: true, force: true });
  }
}

/** `releasedAt` is the repository to compare with, or null to compare with the manifest alone. */
function check(releasedAt: string | null): void {
  const manifest = readManifest();
  if (!manifest) throw new Error(`There is no ${COPY}/${MANIFEST} here. Run this from the root of a repository that uses the baseline.`);
  const actual = hashAll(COPY);
  // The manifest is part of the copy, so what it says about its own origin is not taken as true.
  if (releasedAt !== null && manifest.source !== releasedAt) throw new Error(`${COPY}/ was copied from ${manifest.source}, not from ${releasedAt}. Take a release from there.`);
  if (releasedAt !== null && !isRelease(manifest.release)) throw new Error(`${COPY}/ is a copy of '${manifest.release}', which is not a release. Take one with: update`);
  const expected = releasedAt !== null ? withRelease(releasedAt, manifest.release, hashAll) : manifest.files;
  const problems = differences(expected, actual);
  if (problems.length > 0) {
    throw new Error(
      `${COPY}/ is not an exact copy of ${manifest.release}:\n  ${problems.join('\n  ')}\n` +
        `Undo the change, and make it in materia-baseline or in this repository's own files instead.`
    );
  }
  const misplaced = placedDifferences(expected);
  if (misplaced.length > 0) {
    throw new Error(
      `Files that ${manifest.release} puts outside ${COPY}/ are not as it released them:\n  ${misplaced.join('\n  ')}\n` +
        `Undo an edit, or remove the file; then write what is missing with: update ${manifest.release}`
    );
  }
  console.log(`${COPY}/ is an exact copy of ${manifest.release}${releasedAt !== null ? ', compared with the release itself' : ''}.`);
}

function update(tag: string | undefined, from: string | undefined): void {
  if (!existsSync('.git')) throw new Error('Run this from the root of a git repository.');
  const current = readManifest();
  if (!current && existsSync(COPY)) throw new Error(`${COPY}/ is already here without a ${MANIFEST}, so it may not be a copy of the baseline. Move it away first.`);
  if (current) {
    const problems = differences(current.files, hashAll(COPY));
    if (problems.length > 0) throw new Error(`Nothing was updated, because ${COPY}/ has local changes that would be lost:\n  ${problems.join('\n  ')}`);
  }
  const source = from ?? current?.source ?? DEFAULT_SOURCE;
  const release = tag ?? newestRelease(source, current?.release);
  withRelease(source, release, (directory) => {
    const files = hashAll(directory);
    const before = placed(current?.files ?? {});
    const after = placed(files);
    // A file there that is neither release's is the repository's own, or an edit. An absent one is written: an update made
    // by a baseline.ts from before files were placed leaves it out.
    const clashes = [...new Set([...Object.keys(before), ...Object.keys(after)])].filter((path) => existsSync(path) && ![before[path], after[path]].includes(hash(path)));
    if (clashes.length > 0) throw new Error(`Nothing was updated, because these files are not from the baseline and would be lost:\n  ${clashes.join('\n  ')}`);
    for (const path of Object.keys(before)) if (!(path in after)) rmSync(path, { force: true });
    for (const path of Object.keys(after)) {
      mkdirSync(dirname(path), { recursive: true });
      cpSync(join(directory, path.slice('.claude/'.length)), path);
    }
    for (const file of Object.keys(current?.files ?? {})) if (!(file in files)) rmSync(join(COPY, file), { force: true });
    for (const file of Object.keys(files)) {
      mkdirSync(dirname(join(COPY, file)), { recursive: true });
      cpSync(join(directory, file), join(COPY, file));
    }
    const manifest: Manifest = { source, release, files };
    writeFileSync(join(COPY, MANIFEST), `${JSON.stringify(manifest, null, 2)}\n`);
  });
  console.log(current ? `${COPY}/ moved from ${current.release} to ${release}.` : `${COPY}/ holds ${release}.`);
}

function main(args: string[]): void {
  const [command, ...rest] = args;
  // --from names another source, such as a local clone, to try a baseline before it is published.
  const at = rest.indexOf('--from');
  const from = at === -1 ? undefined : rest.splice(at, 2)[1];
  if (at === -1 || from) {
    if (command === 'check' && rest.length === 0 && !from) return check(null);
    if (command === 'check' && rest.length === 1 && rest[0] === '--release') return check(from ?? DEFAULT_SOURCE);
    if (command === 'update' && rest.length <= 1 && !rest[0]?.startsWith('-')) return update(rest[0], from);
  }
  throw new Error('Usage: baseline.ts check [--release [--from <source>]] | update [tag] [--from <source>]');
}

try {
  main(process.argv.slice(2));
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}
