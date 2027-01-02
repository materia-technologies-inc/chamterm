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
 * @fileoverview Checks that the issue forms in .github/ISSUE_TEMPLATE ask for what file-issue.ts writes: the same type,
 * headings, required fields and options. An issue filed by a person and one filed by an agent then look the same.
 *
 *   bun materia-baseline/skills/repository-issue/scripts/verify-forms.ts
 *
 * A repository without any of the forms passes. Exit codes: 0 they match; 1 they do not; 2 a mistake in the vocabulary.
 */

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import process from 'node:process';

import { bodyHeadings, loadVocabulary, type TypeKey, TYPES, UsageError, type Vocabulary } from './taxonomy.ts';

interface Form {
  readonly type?: string;
  readonly body?: { readonly type?: string; readonly attributes?: { readonly label?: string; readonly options?: string[] }; readonly validations?: { readonly required?: boolean } }[];
}

export function formProblems(type: TypeKey, yaml: string, vocabulary: Vocabulary): string[] {
  const form = Bun.YAML.parse(yaml.replace(/^\uFEFF/, '')) as Form;
  const fields = (form.body ?? []).filter((field) => field.type !== 'markdown');
  const describe = (title: string | undefined, required: boolean) => `${title}${required ? ' (required)' : ''}`;
  const problems: string[] = [];
  const expect = (what: string, actual: string, expected: string) => {
    if (actual !== expected) problems.push(`${what} is "${actual}", not "${expected}"`);
  };
  expect('its type', form.type ?? '', TYPES[type].githubType);
  expect('its list of fields', fields.map((field) => describe(field.attributes?.label, field.validations?.required === true)).join(', '), bodyHeadings(type, vocabulary).map((heading) => describe(heading.title, heading.required)).join(', '));
  for (const [label, values] of [['Area', vocabulary.areas], ['Raised by', vocabulary.sources]] as const) {
    const field = fields.find((candidate) => candidate.attributes?.label === label);
    if (field) expect(`the list under ${label}`, (field.attributes?.options ?? []).join(', '), Object.values(values).map((term) => term.display).join(', '));
  }
  return problems;
}

if (import.meta.main) {
  try {
    const vocabulary = loadVocabulary();
    const forms = (Object.keys(TYPES) as TypeKey[]).map((type) => ({ type, path: join('.github', 'ISSUE_TEMPLATE', `${type}.yml`) }));
    const present = forms.filter(({ path }) => existsSync(path));
    const problems = present.length === 0 ? [] : forms.flatMap(({ type, path }) => (existsSync(path) ? formProblems(type, readFileSync(path, 'utf8'), vocabulary).map((problem) => `${path}: ${problem}`) : [`${path} is missing`]));
    for (const problem of problems) console.error(problem);
    if (problems.length === 0) console.log(present.length === 0 ? 'There are no issue forms to check.' : 'The issue forms match the vocabulary.');
    process.exit(problems.length === 0 ? 0 : 1);
  } catch (error) {
    if (!(error instanceof UsageError)) throw error;
    console.error(error.message);
    process.exit(2);
  }
}
