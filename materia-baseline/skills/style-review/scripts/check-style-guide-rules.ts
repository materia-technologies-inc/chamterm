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
 * @fileoverview The mechanical rules of the prose style guide (materia-baseline/guide/30–36).
 *
 *   bun materia-baseline/skills/style-review/scripts/check-style-guide-rules.ts <file.md>... [--json]
 *
 * Reports each finding with the guide section it breaks, so a
 * reviewer starts from a clean floor and spends judgment only where judgment is needed.
 *
 * The word lists are read from `materia-baseline/guide/33-word-choice.md` and
 * `word-map.ts` at run time, so the check follows the guide as it
 * is, not as it was when this was written. Code spans, fenced blocks, HTML tags and link
 * targets are removed first: an API's spelling is never a finding.
 *
 * `checkStyleGuideRules` is the same check for a repository's own script to build on.
 *
 * Exits 1 when any finding is an error; warnings are advice.
 */

import * as path from 'node:path';

import { WORD_MAP } from './word-map.ts';
import { readFile } from 'node:fs/promises';
import process from 'node:process';

/**
 * Words that open a clause or a sentence rather than a list item: after the comma ("a native button, so Enter and
 * Space activate it") or before it ("However, Enter and Space"), they make "X, Y and Z" two clauses, not three items.
 */
const CLAUSE_OPENERS = new Set([
  'so',
  'but',
  'yet',
  'for',
  'nor',
  'which',
  'who',
  'whose',
  'where',
  'when',
  'while',
  'because',
  'although',
  'though',
  'since',
  'unless',
  'until',
  'if',
  'as',
  'that',
  'then',
  'thus',
  'and',
  'or',
  'it',
  'its',
  'they',
  'this',
  'these',
  'each',
  'both',
  'either',
  'neither',
  'whether',
]);
const SENTENCE_ADVERBS = new Set([
  'however',
  'also',
  'otherwise',
  'instead',
  'here',
  'below',
  'above',
  'then',
  'first',
  'next',
  'finally',
  'now',
  'still',
  'therefore',
  'thus',
  'meanwhile',
  'again',
  'today',
  'yes',
  'no',
  'so',
  'similarly',
  'likewise',
  'together',
]);

/**
 * "A, B and C" with no comma before the conjunction (32 §serial comma). Two words either side of the list keep false
 * hits rare; a comma that joins two clauses ("…, so Enter and Space activate it") or follows an opening adverb
 * ("However, Enter and Space…") is not a list.
 */
export function missingSerialComma(line: string): boolean {
  if (/, (and|or) /.test(line)) return false;
  for (const match of line.matchAll(/\b(\w+), (\w+)(?: \w+)? (?:and|or) \w+\b/g)) {
    const before = match[1]!.toLowerCase();
    const after = match[2]!.toLowerCase();
    const opensSentence = match.index === 0 || /[.:;!?]\s*$/.test(line.slice(0, match.index));
    // Items that open on the same word are a list whatever that word is: "its label, its icon and its badge".
    const previous = /(\w+)\s+$/.exec(line.slice(0, match.index))?.[1]?.toLowerCase();
    if (CLAUSE_OPENERS.has(after) && previous !== after) continue;
    if (opensSentence && SENTENCE_ADVERBS.has(before)) continue;
    return true;
  }
  return false;
}
const GUIDE = path.resolve(import.meta.dir, '../../../guide');

export interface Finding {
  file: string;
  /** 1-based; 0 for a finding about the whole file. */
  line: number;
  severity: 'error' | 'warning';
  rule: string;
  text: string;
}

export interface StyleRuleOptions {
  /** True where bold is allowed on a line: a list of scanned key terms, for one. */
  allowBold?: (file: string, line: string) => boolean;
}

/** The word lists of guide 33, read from the guide as it is today. */
export async function wordLists() {
  const guide = await readFile(path.join(GUIDE, '33-word-choice.md'), 'utf8');
  const section = (heading: string) => {
    const start = guide.indexOf(heading);
    const rest = guide.slice(start + heading.length);
    const end = rest.search(/\n##+ /);
    return end === -1 ? rest : rest.slice(0, end);
  };

  // "| use | utilize, leverage, employ |": the right column is what to replace.
  const prefer = new Map<string, string>();
  for (const row of section('## Preferred Words and Phrasings').matchAll(/^\| ([^|]+) \| ([^|]+) \|$/gm)) {
    if (/^(Prefer|:-)/.test(row[1]!)) continue;
    for (const word of row[2]!.split(/,| — /)) {
      const w = word.replace(/\(.*?\)/g, '').trim();
      if (w && !/[A-Z"]/.test(w) && w.split(' ').length <= 5) prefer.set(w, row[1]!.trim());
    }
  }
  const avoid = new Map<string, string>();
  // A word the guide allows in a technical sense ("Unless discussing networks", "Acceptable in technical contexts"),
  // and "align", which a layout means literally (text alignment), is advice rather than an error.
  const literal = new Set<string>();
  for (const row of section('### Corporate Jargon').matchAll(/^\| ([^|]+) \| ([^|]+) \|/gm)) {
    if (/^(Avoid|:-)/.test(row[1]!)) continue;
    for (const w of row[1]!.split('/')) {
      const word = w.replace(/\(.*?\)/g, '').trim();
      avoid.set(word, '33 §Corporate Jargon');
      if (/^(Unless|Acceptable)/.test(row[2]!.trim()) || /^align/.test(word)) literal.add(word);
    }
  }
  for (const [heading, cite] of [['### Filler and Hedge Words', '33 §Filler and Hedge Words'], ['### Overused Modifiers', '33 §Overused Modifiers']] as const) {
    for (const bold of section(heading).matchAll(/\*\*([^*]+)\*\*/g)) {
      for (const quoted of bold[1]!.matchAll(/"([^"]+)"/g)) avoid.set(quoted[1]!.replace(/[,.]$/, '').toLowerCase(), cite);
    }
  }
  for (const item of section('### Common Clichés to Eliminate').matchAll(/^- "([^"]+)"/gm)) avoid.set(item[1]!.toLowerCase(), '33 §Clichés');
  // "lessons" appears in the jargon table as the replacement for itself; the vocabulary gate owns that word.
  avoid.delete('lessons');
  return { prefer, avoid, literal };
}

/** Markdown reduced to the prose a reader reads, line numbers kept. */
export function prose(markdown: string): string[] {
  let fenced = false;
  let commented = false;
  return markdown.split('\n').map((whole) => {
    // An HTML comment is no reader's text, on however many lines it runs.
    let line = whole;
    if (fenced && !/^\s*```/.test(line)) return '';
    if (commented) {
      const close = line.indexOf('-->');
      if (close < 0) return '';
      commented = false;
      line = line.slice(close + 3);
    }
    // Inline code first: a `<!--` written as code opens no comment. Not on a fence line, whose
    // backticks are no code span.
    if (!/^\s*```/.test(line)) line = line.replace(/`[^`]*`/g, 'CODE');
    line = line.replace(/<!--.*?-->/g, '');
    const open = line.indexOf('<!--');
    if (open >= 0) {
      commented = true;
      line = line.slice(0, open);
    }
    if (/^\s*(```|:::)/.test(line)) {
      if (line.trim().startsWith('```')) fenced = !fenced;
      return '';
    }
    if (fenced || /^\s*\|/.test(line) && /^\s*\|\s*:?-/.test(line)) return '';
    return line
      .replace(/`[^`]*`/g, 'CODE')
      .replace(/\]\([^)]*\)/g, ']')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\{#[^}]*\}/g, '')
      .replace(/\{\.[^}]*\}/g, '');
  });
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The guide's mechanical rules over each `[name, markdown]` pair, in file, then line order. */
export async function checkStyleGuideRules(files: [string, string][], options: StyleRuleOptions = {}): Promise<Finding[]> {
  const { prefer, avoid, literal } = await wordLists();
  // A word in lower case, or capitalized only because it opens a sentence: a capital mid-sentence is a title
  // ("3.2.5 Change on Request") and is left alone.
  const plainWord = (word: string) => new RegExp(`\\b${escape(word)}\\b|(^|[.:;]\\s+|^\\s*- )${escape(word.charAt(0).toUpperCase() + word.slice(1))}\\b`);
  const gb = WORD_MAP.map(([from, to]) => [new RegExp(`\\b${escape(from)}\\b`, 'i'), from, to] as const);
  const findings: Finding[] = [];

  for (const [name, text] of files) {
    const lines = prose(text);
    const add = (line: number, severity: Finding['severity'], rule: string, found: string) => findings.push({ file: name, line: line + 1, severity, rule, text: found });

    lines.forEach((line, i) => {
      if (!line.trim()) return;
      for (const [word, cite] of avoid) {
        if (plainWord(word).test(line)) add(i, literal.has(word) ? 'warning' : 'error', cite, `"${word}"`);
      }
      for (const [word, instead] of prefer) {
        if (plainWord(word).test(line)) add(i, 'warning', '33 §Preferred Words and Phrasings', `"${word}" — prefer "${instead}"`);
      }
      for (const [pattern, from, to] of gb) {
        if (pattern.test(line)) add(i, 'error', '30 (en-US)', `"${from}" — "${to}"`);
      }
      if (/!(\s|$)/.test(line.replace(/!\[/g, ''))) add(i, 'error', '32 §Exclamation Points', 'exclamation point');
      if (/\b(e\.g\.|i\.e\.)/i.test(line) && !/^\s*\|/.test(line)) add(i, 'error', '35 (e.g. and i.e. in running prose)', 'write "for example" or "that is"');
      if (/\[(click )?here\]/i.test(line)) add(i, 'error', '35 §descriptive link text', 'link text "here"');
      if (line.includes('—')) add(i, 'error', '32 §Em Dashes', 'em dash: Materia never uses one; use commas, parentheses, a colon or a new sentence');
      if (missingSerialComma(line)) {
        add(i, 'warning', '32 §serial comma; 36 #23', 'a list of three may be missing its serial comma');
      }
      if (/\*\*[^*]+\*\*/.test(line) && !options.allowBold?.(name, line)) {
        add(i, 'warning', '35 §bold only for scanned key terms', 'bold in running prose');
      }
    });

    // Sentence length, per file (34 §Sentence length: an average of 15-20 words, variety within it).
    const body = lines.filter((l) => l.trim() && !/^\s*(#|\||- )/.test(l)).join(' ');
    const sentences = body.split(/(?<=[.?])\s+(?=[A-Z])/).map((s) => s.trim()).filter((s) => s.split(/\s+/).length > 2);
    for (const sentence of sentences) {
      const words = sentence.split(/\s+/).length;
      if (words > 35) {
        findings.push({ file: name, line: 0, severity: 'warning', rule: '34 §Sentence length', text: `${words} words: "${sentence.slice(0, 80)}…"` });
      }
    }
  }
  return findings;
}

/** Prints findings as the CLI reports them and returns the exit code: 1 when any is an error. */
export function report(findings: Finding[], subject: string, json: boolean): number {
  if (json) {
    console.log(JSON.stringify(findings, null, 2));
  } else if (findings.length === 0) {
    console.log(`${subject}: clean`);
  } else {
    for (const f of findings) console.log(`${f.severity === 'error' ? 'ERROR' : 'warn '} ${f.file}${f.line ? `:${f.line}` : ''}  ${f.text}  [${f.rule}]`);
    const errors = findings.filter((f) => f.severity === 'error').length;
    console.log(`\n${errors} error(s), ${findings.length - errors} warning(s)`);
  }
  return findings.some((f) => f.severity === 'error') ? 1 : 0;
}

if (import.meta.main) {
  const json = process.argv.slice(2).includes('--json');
  const paths = process.argv.slice(2).filter((a) => a !== '--json');
  if (paths.length === 0) {
    console.error('Usage: check-style-guide-rules.ts <file.md>... [--json]');
    process.exit(2);
  }
  const files: [string, string][] = [];
  for (const file of paths) files.push([file, (await readFile(file, 'utf8')).replace(/^﻿/, '')]);
  process.exit(report(await checkStyleGuideRules(files), paths.join(', '), json));
}
