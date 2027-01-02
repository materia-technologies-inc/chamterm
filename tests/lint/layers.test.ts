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

// Every file in fixtures/forbidden breaks one rule on the layers or the network, and none in fixtures/allowed breaks any.
import { expect, test } from 'bun:test';
import { spawnSync } from 'node:child_process';
import { join, sep } from 'node:path';

const root = join(import.meta.dir, '..', '..');
const fixtures = join(import.meta.dir, 'fixtures');
const RULES = ['eslint(no-restricted-imports)', 'eslint(no-restricted-globals)', 'eslint(no-restricted-properties)', 'typescript(no-require-imports)', 'unicorn(prefer-node-protocol)'];

function brokenRules(directory: string): Map<string, string[]> {
  const lint = spawnSync(process.execPath, [join(root, 'node_modules/oxlint/bin/oxlint'), '--config', join(root, '.oxlintrc.json'), '--format=json', directory], { cwd: root, encoding: 'utf8' });
  if (lint.error || !lint.stdout.startsWith('{')) throw new Error(`oxlint did not run: ${lint.error ?? lint.stdout + lint.stderr}`);
  const files = new Map<string, string[]>();
  for (const { filename, code } of JSON.parse(lint.stdout).diagnostics as { filename: string; code: string }[]) {
    const path = filename.replaceAll('\\', '/').split(/\/(?:forbidden|allowed)\//)[1]!;
    files.set(path, [...(files.get(path) ?? []), code]);
  }
  return files;
}

const filesIn = (directory: string) => [...new Bun.Glob('**/*.ts').scanSync(directory)].map((path) => path.replaceAll(sep, '/')).sort();

const forbidden = brokenRules(join(fixtures, 'forbidden'));
for (const path of filesIn(join(fixtures, 'forbidden'))) {
  test(`fails the lint: ${path}`, () => {
    expect(forbidden.get(path) ?? []).toHaveLength(1);
    expect(RULES).toContain(forbidden.get(path)![0]!);
  });
}

test('the imports each layer may use pass the lint', () => {
  expect(filesIn(join(fixtures, 'allowed'))).toHaveLength(5);
  expect(Object.fromEntries(brokenRules(join(fixtures, 'allowed')))).toEqual({});
});
