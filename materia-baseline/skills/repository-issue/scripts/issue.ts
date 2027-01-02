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

/** @fileoverview Turns what an agent drafted into the one shape an issue may have, or says what is wrong with it. */

import { createHash } from 'node:crypto';

import { BLOCKED_LABEL, bodyHeadings, displayList, isPriorityKey, isTypeKey, NO_RESPONSE, PRIORITIES, type PriorityKey, type TypeKey, TYPES, UsageError, type Vocabulary } from './taxonomy.ts';

export interface Draft {
  readonly title: string;
  readonly type: string;
  readonly areas: readonly string[];
  readonly sources: readonly string[];
  readonly priority?: string;
  readonly blocked: boolean;
  readonly assignees: readonly string[];
  readonly rawBody: string;
  /** A document that the finding comes from, and the exact text in it to put the issue's number after. */
  readonly sourceDoc?: string;
  readonly anchor?: string;
}

export interface Issue {
  readonly title: string;
  readonly type: TypeKey;
  readonly labels: readonly string[];
  readonly assignees: readonly string[];
  /** Exactly what is published, with the comment the duplicate search looks for. */
  readonly body: string;
  readonly fingerprint: string;
  readonly sourceDoc?: string;
  readonly anchor?: string;
}

function fail(...lines: string[]): never {
  throw new UsageError(lines.join('\n'));
}

const sha8 = (text: string) => createHash('sha256').update(text).digest('hex').slice(0, 8);
export const normalizeTitle = (title: string) => title.toLowerCase().replace(/\s+/g, ' ').trim();

function validateTitle(title: string): void {
  if (title.length < 10 || title.length > 72) fail(`A title has 10 to 72 characters; this one has ${title.length}.`, title);
  if (!/^\S.*: \S/.test(title)) fail('A title is `<scope>: <symptom or outcome>`.', `Got: ${title}`);
  if (/^(bug|feature|task|tech[- ]debt|fix|issue)\s*:/i.test(title)) fail('Do not start the title with the type, which the issue type already says.', `Got: ${title}`);
  if (title.endsWith('.')) fail('A title does not end with a period.', `Got: ${title}`);
}

/** The body's `### ` sections. A heading inside a fenced block is part of the block. */
export function parseSections(body: string): { title: string; content: string }[] {
  const sections: { title: string; lines: string[] }[] = [];
  const before: string[] = [];
  let fence = '';
  for (const line of body.replace(/^\uFEFF/, '').replaceAll('\r\n', '\n').split('\n')) {
    // The template's own hints go. Any other comment is the author's.
    if (!fence && /^\s*<!-- (REQUIRED|optional): .*-->\s*$/.test(line)) continue;
    const mark = /^\s*(`{3,}|~{3,})(.*)$/.exec(line);
    if (mark) {
      if (!fence) fence = mark[1]!;
      else if (mark[1]!.startsWith(fence) && !mark[2]!.trim()) fence = '';
    }
    const heading = fence ? null : /^###\s+(.+?)\s*$/.exec(line);
    if (heading) sections.push({ title: heading[1]!, lines: [] });
    else (sections.at(-1)?.lines ?? before).push(line);
  }
  const loose = before.join('\n').trim();
  if (loose) fail('The body has text before its first "### " heading. Move it under a heading; an opening paragraph is the "### Summary".', `Found: ${loose.split('\n')[0]!.slice(0, 72)}`);
  return sections.map(({ title, lines }) => ({ title, content: lines.join('\n').trim() }));
}

const PLACEHOLDER = /^(tbd|todo|n\/a|na|\.{3}|…|see above|_no response_)\.?$/i;

function buildBody(type: TypeKey, draft: Draft, vocabulary: Vocabulary): string {
  const headings = bodyHeadings(type, vocabulary);
  const provided = new Map<string, string>();
  for (const { title, content } of parseSections(draft.rawBody)) {
    if (!headings.some((heading) => heading.title === title)) {
      fail(`A ${type} has no heading "### ${title}". It has:`, ...headings.map((heading) => `  ### ${heading.title}${heading.required ? '  (required)' : ''}`));
    }
    if (provided.has(title)) fail(`The heading "### ${title}" is there twice.`);
    provided.set(title, content);
  }
  const parts = headings.map(({ title, required, hint }) => {
    let content = provided.get(title) ?? '';
    if (title === 'Area') content = displayList(draft.areas, vocabulary.areas);
    else if (title === 'Raised by') content = displayList(draft.sources, vocabulary.sources);
    else if (required && (!content || PLACEHOLDER.test(content))) fail(`The required section "### ${title}" is empty or a placeholder.`, hint);
    return `### ${title}\n\n${content || NO_RESPONSE}\n`;
  });
  return parts.join('\n');
}

function known(values: readonly string[], allowed: Record<string, unknown>, flag: string): void {
  for (const value of values) if (!Object.hasOwn(allowed, value)) fail(`Unknown ${flag} "${value}". There are: ${Object.keys(allowed).join(', ')}`);
}

export function buildIssue(input: Draft, vocabulary: Vocabulary): Issue {
  const draft = { ...input, areas: [...new Set(input.areas)], sources: [...new Set(input.sources)] };
  validateTitle(draft.title);
  const { type, priority = 'normal' } = draft;
  if (!isTypeKey(type)) return fail(`Unknown --type "${type}". There are: ${Object.keys(TYPES).join(', ')}`);
  if (!isPriorityKey(priority)) return fail(`Unknown --priority "${priority}". There are: ${Object.keys(PRIORITIES).join(', ')}`);
  if (draft.areas.length === 0) fail(`At least one --area is required. There are: ${Object.keys(vocabulary.areas).join(', ')}`);
  known(draft.areas, vocabulary.areas, '--area');
  known(draft.sources, vocabulary.sources, '--source');
  if (draft.assignees.length === 0) fail('At least one --assignee is required, as a GitHub login. If you do not know who owns this, ask; do not pick someone.');
  for (const login of draft.assignees) if (!/^[A-Za-z\d](?:[A-Za-z\d]|-(?=[A-Za-z\d])){0,38}$/.test(login)) fail(`"${login}" is not a GitHub login. Give the bare login, not an @mention, an email address or a name.`);
  if (draft.anchor && !draft.sourceDoc) fail('--anchor needs --source-doc.');
  if (draft.sourceDoc && !draft.anchor) fail('--source-doc needs --anchor, the exact text to put the number after.');

  // From the type and title alone, so that a batch that is run again after an edit still finds what it filed.
  const fingerprint = sha8(`${type}|${normalizeTitle(draft.title)}`);
  const priorityLabel = PRIORITIES[priority as PriorityKey].label;
  return {
    title: draft.title,
    type,
    labels: [...draft.areas.map((area) => `area:${area}`), ...draft.sources.map((source) => `source:${source}`), ...(priorityLabel ? [priorityLabel] : []), ...(draft.blocked ? [BLOCKED_LABEL] : [])],
    assignees: [...new Set(draft.assignees)],
    body: `${buildBody(type, draft, vocabulary)}\n<!-- repository-issue v1 fingerprint=${fingerprint} filed-by=agent -->\n`,
    fingerprint,
    sourceDoc: draft.sourceDoc,
    anchor: draft.anchor
  };
}

/** Changes when anything that would be published changes, so an approval covers only what the person was shown. */
export function approvalToken(repository: string, issues: readonly Issue[]): string {
  return sha8(JSON.stringify([repository, issues]));
}

/** The document with the issue's number after the anchor, or null when the anchor is not there exactly once. */
export function annotate(text: string, anchor: string, number: number, url: string): string | null {
  if (text.split(anchor).length !== 2) return null;
  return text.includes(`${anchor} ([#`) ? text : text.replace(anchor, () => `${anchor} ([#${number}](${url}))`);
}
