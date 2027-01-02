/**
 * @license
 * Copyright 2026 - 2027 Materia Technologies, Inc.
 *
 * SPDX-License-Identifier: MIT
 */

/*
 *  2026-12-31  Mark Stega & Claude
 *              Created
 */

/**
 * @fileoverview Gives a repository the labels its vocabulary names. A person runs it, at first and after the vocabulary
 * changes, from the root of the repository:
 *
 *   bun materia-baseline/skills/repository-issue/scripts/ensure-labels.ts            says what it would do
 *   … --commit                                                                       creates and updates labels
 *   … --prune --commit                                                               and deletes the retired ones
 *
 * A retired label that an issue still carries is kept. Exit codes: 0 done; 2 a mistake; 4 gh failed.
 */

import process from 'node:process';

import { type Gh, runGh } from './file-issue.ts';
import { type Label, loadVocabulary, managedLabels, UsageError } from './taxonomy.ts';

export function main(argv: readonly string[], gh: Gh): number {
  const unknown = argv.filter((argument) => !['--commit', '--prune'].includes(argument));
  if (unknown.length > 0) {
    console.error(`Unknown argument: ${unknown.join(' ')}`);
    return 2;
  }
  const commit = argv.includes('--commit');
  try {
    const vocabulary = loadVocabulary();
    const run = (...args: string[]) => {
      const result = gh(args, false);
      if (result.code !== 0) throw new Error(`gh ${args.slice(0, 3).join(' ')} failed: ${result.stderr || result.stdout}`);
      return result.stdout;
    };
    const { nameWithOwner: repository } = JSON.parse(run('repo', 'view', '--json', 'nameWithOwner')) as { nameWithOwner: string };
    const existing = new Map((JSON.parse(run('label', 'list', '--repo', repository, '--limit', '1000', '--json', 'name,color,description')) as Label[]).map((label) => [label.name.toLowerCase(), label]));
    console.log(repository);
    for (const { name, color, description } of managedLabels(vocabulary)) {
      const current = existing.get(name.toLowerCase());
      if (current && current.color.toLowerCase() === color.toLowerCase() && current.description === description) continue;
      console.log(`${current ? 'UPDATE' : 'CREATE'}   ${name.padEnd(24)} ${description}`);
      if (commit) run('label', current ? 'edit' : 'create', name, '--repo', repository, '--color', color, '--description', description);
    }
    for (const name of argv.includes('--prune') ? vocabulary.retiredLabels : []) {
      if (!existing.has(name.toLowerCase())) continue;
      const used = (JSON.parse(run('issue', 'list', '--repo', repository, '--state', 'all', '--limit', '1', '--label', name, '--json', 'number')) as unknown[]).length > 0;
      console.log(`${used ? 'IN USE' : 'DELETE'}   ${name}`);
      if (commit && !used) run('label', 'delete', name, '--repo', repository, '--yes');
    }
    console.log(commit ? 'DONE' : 'DRY RUN  nothing was changed. Run it again with --commit.');
    return 0;
  } catch (error) {
    console.error(`ERROR    ${error instanceof Error ? error.message : error}`);
    return error instanceof UsageError ? 2 : 4;
  }
}

if (import.meta.main) process.exit(main(process.argv.slice(2), runGh));
