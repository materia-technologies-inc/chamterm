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
 * @fileoverview The vocabulary of a GitHub issue: what every Materia repository shares, and the areas and sources that
 * a repository names in its own .claude/repository-issue/vocabulary.jsonc. Nothing else may invent a value.
 */

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/** Where a repository keeps its own half of the vocabulary, from its root. */
export const VOCABULARY = '.claude/repository-issue/vocabulary.jsonc';

/** A mistake in the arguments, the body or the vocabulary. Nothing was touched. */
export class UsageError extends Error {}

/** `githubType` is the name of the GitHub issue type, which the organization sets. */
export const TYPES = {
  bug: { githubType: 'Bug' },
  feature: { githubType: 'Feature' },
  task: { githubType: 'Task' },
  'tech-debt': { githubType: 'Tech Debt' }
} as const;
export type TypeKey = keyof typeof TYPES;

/** Only an exception carries a label. `normal` is accepted so that an agent asked for a priority need not escalate. */
export const PRIORITIES = {
  urgent: { label: 'priority:urgent', description: 'Blocks shipping or CI, or loses data' },
  low: { label: 'priority:low', description: 'Cosmetic or nice-to-have; no urgency' },
  normal: { label: null, description: 'The default; applies no label' }
} as const;
export type PriorityKey = keyof typeof PRIORITIES;

export const BLOCKED_LABEL = 'blocked';
/** What GitHub writes for an optional form field that was left empty. */
export const NO_RESPONSE = '_No response_';
/** GitHub refuses a longer label description. */
const MAX_LABEL_DESCRIPTION = 100;

export interface Term {
  /** The option's text in the issue forms. */
  readonly display: string;
  readonly description: string;
}

export interface Label {
  readonly name: string;
  readonly color: string;
  readonly description: string;
}

export interface Vocabulary {
  /** The parts of the repository a fix can land in. */
  readonly areas: Record<string, Term>;
  /** Who hit the problem. A repository without these has no "Raised by" section. */
  readonly sources: Record<string, Term>;
  /** Labels that something else applies, kept here so that ensure-labels.ts creates them. */
  readonly extraLabels: readonly Label[];
  /** Labels that `ensure-labels.ts --prune` deletes. */
  readonly retiredLabels: readonly string[];
}

export interface Heading {
  readonly title: string;
  readonly required: boolean;
  readonly hint: string;
}

function terms(value: unknown, name: string): Record<string, Term> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new UsageError(`"${name}" in ${VOCABULARY} must be an object.`);
  for (const [key, term] of Object.entries(value as Record<string, Partial<Term> | null>)) {
    // Values are given comma-separated on the command line, and the forms' options are listed the same way.
    if (!/^[a-z0-9][a-z0-9$._-]*$/.test(key)) throw new UsageError(`"${key}" in "${name}" of ${VOCABULARY} must be lower case, with no space or comma.`);
    if (typeof term?.display !== 'string' || !term.display || term.display.includes(',')) throw new UsageError(`"${name}.${key}.display" in ${VOCABULARY} must be text with no comma.`);
    if (typeof term.description !== 'string' || !term.description) throw new UsageError(`"${name}.${key}.description" in ${VOCABULARY} is missing.`);
  }
  return value as Record<string, Term>;
}

export function parseVocabulary(text: string): Vocabulary {
  let raw: Record<string, unknown> | null;
  try {
    raw = Bun.JSONC.parse(text.replace(/^\uFEFF/, '')) as Record<string, unknown> | null;
  } catch (error) {
    throw new UsageError(`${VOCABULARY} is not valid JSONC: ${error instanceof Error ? error.message : error}`);
  }
  const unknown = Object.keys(raw ?? {}).filter((key) => !['areas', 'sources', 'extraLabels', 'retiredLabels'].includes(key));
  if (unknown.length > 0) throw new UsageError(`${VOCABULARY} has unknown keys: ${unknown.join(', ')}.`);
  const vocabulary: Vocabulary = {
    areas: terms(raw?.areas, 'areas'),
    sources: terms(raw?.sources ?? {}, 'sources'),
    extraLabels: (raw?.extraLabels ?? []) as Label[],
    retiredLabels: (raw?.retiredLabels ?? []) as string[]
  };
  if (Object.keys(vocabulary.areas).length === 0) throw new UsageError(`${VOCABULARY} names no area.`);
  for (const label of managedLabels(vocabulary)) {
    if (!label.name || !/^[0-9A-Fa-f]{6}$/.test(label.color ?? '') || !label.description) throw new UsageError(`The label "${label.name}" in ${VOCABULARY} needs a name, a six-digit color and a description.`);
    if (label.description.length > MAX_LABEL_DESCRIPTION) throw new UsageError(`The description of "${label.name}" in ${VOCABULARY} is ${label.description.length} characters. GitHub allows ${MAX_LABEL_DESCRIPTION}.`);
  }
  return vocabulary;
}

export function loadVocabulary(root = '.'): Vocabulary {
  const path = join(root, VOCABULARY);
  if (!existsSync(path)) throw new UsageError(`There is no ${VOCABULARY} here. Run this from the root of the repository; if it has none, see materia-baseline/skills/repository-issue/references/setup.md.`);
  return parseVocabulary(readFileSync(path, 'utf8'));
}

/** Every label the vocabulary owns. */
export function managedLabels(vocabulary: Vocabulary): Label[] {
  const labels = (prefix: string, color: string, values: Record<string, Term>) => Object.entries(values).map(([key, { description }]) => ({ name: `${prefix}:${key}`, color, description }));
  return [
    ...labels('area', '5E7C89', vocabulary.areas),
    ...labels('source', '1D76DB', vocabulary.sources),
    { name: PRIORITIES.urgent.label, color: 'D73A4A', description: PRIORITIES.urgent.description },
    { name: PRIORITIES.low.label, color: '449D48', description: PRIORITIES.low.description },
    { name: BLOCKED_LABEL, color: 'E5A000', description: 'Waiting on another issue or an external dependency' },
    ...vocabulary.extraLabels
  ];
}

const WHERE: Heading = { title: 'Where the work lands', required: true, hint: 'The parts of the repository that would change.' };

const HEADINGS: Record<TypeKey, readonly Heading[]> = {
  bug: [
    { title: 'Layer of origin', required: true, hint: 'Where the fix lands, which may not be where the symptom shows. Say "unknown, needs triage" rather than guess.' },
    { title: 'What happens', required: true, hint: 'The defect as seen, and its mechanism. Not "doesn\'t work".' },
    { title: 'Reproduction', required: true, hint: 'Numbered steps someone else can follow, from a clean build.' },
    { title: 'Expected', required: true, hint: 'What should happen instead.' },
    { title: 'Evidence', required: false, hint: 'Exact error text, a failing assertion, a screenshot path.' },
    { title: 'Root cause (if known)', required: false, hint: 'Why it happens, if you established it.' },
    { title: 'Affected files', required: false, hint: 'Paths, and symbols where known.' },
    { title: 'Additional context', required: false, hint: 'Related issues, documents, workarounds in place.' }
  ],
  feature: [
    WHERE,
    { title: 'What and why', required: true, hint: 'The capability, and the need it serves.' },
    { title: 'Proposed API or behavior', required: true, hint: 'What a caller or a person using it would see.' },
    { title: 'Alternatives considered', required: false, hint: 'What else was weighed, and why this one wins.' },
    { title: 'Additional context', required: false, hint: 'Related issues, prior art, documents.' }
  ],
  task: [
    WHERE,
    { title: 'Description', required: true, hint: 'The work, concretely enough to start on.' },
    { title: 'Acceptance criteria', required: true, hint: 'How we know it is done. Checkboxes are fine.' },
    { title: 'Additional context', required: false, hint: 'Related issues and documents.' }
  ],
  'tech-debt': [
    WHERE,
    { title: 'What is wrong', required: true, hint: 'It works today. Say what is wrong with how.' },
    { title: 'Why it hurts', required: true, hint: 'The cost being paid now: slower changes, repeated bugs, blocked work.' },
    { title: 'Proposed remedy', required: false, hint: 'The shape of the fix, if known.' },
    { title: 'Risk if deferred', required: false, hint: 'What gets worse, and how fast.' },
    { title: 'Additional context', required: false, hint: 'Related issues and documents.' }
  ]
};

/** A type's headings in order, which are also the field labels of its form in .github/ISSUE_TEMPLATE. */
export function bodyHeadings(type: TypeKey, vocabulary: Vocabulary): Heading[] {
  return [
    { title: 'Summary', required: true, hint: 'Two or three sentences: what is wrong or wanted, and why it matters.' },
    { title: 'Area', required: true, hint: 'Filled from --area. Leave as it is.' },
    ...(Object.keys(vocabulary.sources).length > 0 ? [{ title: 'Raised by', required: false, hint: 'Filled from --source. Leave as it is.' }] : []),
    ...HEADINGS[type]
  ];
}

export const isTypeKey = (value: string): value is TypeKey => Object.hasOwn(TYPES, value);
export const isPriorityKey = (value: string): value is PriorityKey => Object.hasOwn(PRIORITIES, value);

/** The chosen values as GitHub renders a dropdown, so that a form and this script write the same body. */
export function displayList(keys: readonly string[], values: Record<string, Term>): string {
  return keys.map((key) => values[key]!.display).join(', ');
}

/** The empty body of a type: every heading, with its hint in a comment. */
export function bodyTemplate(type: TypeKey, vocabulary: Vocabulary): string {
  return bodyHeadings(type, vocabulary).map(({ title, required, hint }) => `### ${title}\n\n<!-- ${required ? 'REQUIRED' : 'optional'}: ${hint} -->\n`).join('\n');
}
