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
 * @fileoverview Builds `<name>.review.md` from a document and its proposed rewrite.
 *
 * For a review that rewrites rather than corrects: the reviewer writes the whole proposed
 * text, and this marks it up against the original so the author can accept or reject each
 * change. A hand-marked copy of a heavy rewrite goes wrong in ways the author never sees
 * (a stranded space, a mark that does not parse, a deletion spanning a heading), so the
 * markup is generated, and checked by resolving it with `resolve-review.ts`.
 *
 * The markup follows the skill's rules:
 *
 * - Blocks are compared first. A block that survives unchanged is left alone.
 * - Within a changed stretch, each new block is paired with the old block it most resembles,
 *   in order, so a rewritten block sits beside the block it replaces.
 * - A paired paragraph is compared sentence by sentence, and each rewritten sentence sits
 *   beside its original: a small fix shows as a small mark.
 * - A heading is marked inline (`## ~~Old~~++New++`), and a `<del>` or `<ins>` block never
 *   spans one, because a site may start a section at every heading.
 * - A deletion never strands a space at the start or end of a paragraph.
 * - A bare `<div>` wrapper tag inside a deletion is dropped: split across a heading, the
 *   browser would nest it wrongly and let the rest of the deletion escape.
 *
 * Usage:
 *   build-review-copy.ts <document.md> <proposed.md>            # dry run
 *   build-review-copy.ts <document.md> <proposed.md> --apply    # write <document>.review.md
 */

import { readStamp, resolve } from './resolve-review.ts';
import { readFileSync, writeFileSync } from 'node:fs';
import process from 'node:process';

const HEAD = /^(#{1,6}) (.+)$/;

/** Splits markdown into blocks at blank lines, keeping a fenced block whole. */
export function blocks(text: string): string[] {
  const out: string[] = [];
  let current: string[] = [];
  let fence: string | null = null;
  for (const line of text.split('\n')) {
    const open = /^\s*(```+|~~~+)/.exec(line);
    if (fence !== null) {
      current.push(line);
      if (open && open[1]![0] === fence[0] && open[1]!.length >= fence.length) fence = null;
      continue;
    }
    if (open) {
      fence = open[1]!;
      current.push(line);
      continue;
    }
    if (line.trim() === '') {
      if (current.length > 0) out.push(current.join('\n'));
      current = [];
    } else {
      current.push(line);
    }
  }
  if (current.length > 0) out.push(current.join('\n'));
  return out;
}

/** A one-line paragraph of prose: the only kind of block marked sentence by sentence. */
function prose(block: string): boolean {
  return !block.includes('\n') && !HEAD.test(block) &&
    !/^(```|<|\||:::|\[\^)/.test(block) && !/^(\s*[-*]|\s*\d+\.)\s/.test(block);
}

/** Splits a paragraph into sentences, never inside a code span or a link. */
export function sentences(text: string): string[] {
  const spans: string[] = [];
  const masked = text.replace(/`[^`]*`|\[[^\]]*\]\([^)]*\)/g, (match) => {
    spans.push(match);
    return `\u0000${spans.length - 1}\u0000`;
  });
  return masked.split(/(?<=[.!?:])\s+(?=[A-Z`*[\u0000])/)
    .map((part) => part.replace(/\u0000(\d+)\u0000/g, (_, index) => spans[Number(index)]!));
}

/** Similarity from 0 to 1: twice the longest common subsequence over the total length. */
export function similarity(a: string, b: string): number {
  if (a.length === 0 && b.length === 0) return 1;
  if (Math.min(a.length, b.length) / Math.max(a.length, b.length) < 0.3) return 0;
  let previous = new Uint16Array(b.length + 1);
  let row = new Uint16Array(b.length + 1);
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      row[j] = a[i - 1] === b[j - 1] ? previous[j - 1]! + 1 : Math.max(previous[j]!, row[j - 1]!);
    }
    [previous, row] = [row, previous];
  }
  return (2 * previous[b.length]!) / (a.length + b.length);
}

type Op = { tag: 'equal' | 'delete' | 'insert' | 'replace'; i1: number; i2: number; j1: number; j2: number };

/** Opcodes over two sequences of exact strings, from their longest common subsequence. */
function opcodes(a: string[], b: string[]): Op[] {
  const m = a.length, n = b.length;
  const table = Array.from({ length: m + 1 }, () => new Uint16Array(n + 1));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      table[i]![j] = a[i] === b[j] ? table[i + 1]![j + 1]! + 1 : Math.max(table[i + 1]![j]!, table[i]![j + 1]!);
    }
  }
  const ops: Op[] = [];
  let i = 0, j = 0, gapI = 0, gapJ = 0;
  const gap = () => {
    if (gapI < i || gapJ < j) {
      const tag = gapI < i && gapJ < j ? 'replace' : gapI < i ? 'delete' : 'insert';
      ops.push({ tag, i1: gapI, i2: i, j1: gapJ, j2: j });
    }
  };
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      gap();
      const last = ops[ops.length - 1];
      if (last?.tag === 'equal' && last.i2 === i && last.j2 === j) {
        last.i2++;
        last.j2++;
      } else {
        ops.push({ tag: 'equal', i1: i, i2: i + 1, j1: j, j2: j + 1 });
      }
      i++;
      j++;
      gapI = i;
      gapJ = j;
    } else if (table[i + 1]![j]! >= table[i]![j + 1]!) {
      i++;
    } else {
      j++;
    }
  }
  i = m;
  j = n;
  gap();
  return ops;
}

/**
 * Pairs the items of two sequences by similarity, in order, maximizing the total of the
 * similarities that clear the threshold. Returns the walk: a pair, or an unpaired item.
 */
function alignBySimilarity(
  olds: string[],
  news: string[],
  threshold: number,
  comparable: (o: string, n: string) => boolean,
): Array<{ old?: string; new?: string }> {
  const m = olds.length, n = news.length;
  const sim = olds.map((o) =>
    news.map((x) => {
      if (!comparable(o, x)) return 0;
      const r = similarity(o, x);
      return r > threshold ? r : 0;
    })
  );
  const score = Array.from({ length: m + 1 }, () => new Float64Array(n + 1));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      score[i]![j] = Math.max(score[i + 1]![j]!, score[i]![j + 1]!, sim[i]![j] ? score[i + 1]![j + 1]! + sim[i]![j]! : 0);
    }
  }
  const walk: Array<{ old?: string; new?: string }> = [];
  let i = 0, j = 0;
  while (i < m && j < n) {
    if (sim[i]![j] && Math.abs(score[i]![j]! - (score[i + 1]![j + 1]! + sim[i]![j]!)) < 1e-9) {
      walk.push({ old: olds[i++], new: news[j++] });
    } else if (score[i + 1]![j]! >= score[i]![j + 1]!) {
      walk.push({ old: olds[i++] });
    } else {
      walk.push({ new: news[j++] });
    }
  }
  while (i < m) walk.push({ old: olds[i++] });
  while (j < n) walk.push({ new: news[j++] });
  return walk;
}

/** Marks a run of sentences, each rewritten one beside its original. */
function markSentenceRun(olds: string[], news: string[], atStart: boolean, atEnd: boolean): string {
  const out: string[] = [];
  let dels: string[] = [], ins: string[] = [];
  const flush = () => {
    if (dels.length && ins.length) out.push(`~~${dels.join(' ')}~~++${ins.join(' ')}++`);
    else if (dels.length) out.push(`~~${dels.join(' ')}~~`);
    else if (ins.length) out.push(`++${ins.join(' ')}++`);
    dels = [];
    ins = [];
  };
  for (const step of alignBySimilarity(olds, news, 0.5, () => true)) {
    if (step.old !== undefined && step.new !== undefined) {
      if (atStart && out.length === 0 && dels.length && !ins.length) {
        // A deletion opening the paragraph would leave a leading space: fold it in.
        out.push(`~~${[...dels, step.old].join(' ')}~~++${step.new}++`);
        dels = [];
      } else {
        flush();
        out.push(`~~${step.old}~~++${step.new}++`);
      }
    } else if (step.old !== undefined) {
      dels.push(step.old);
    } else {
      ins.push(step.new!);
    }
  }
  const lastPair = /^~~([\s\S]*)~~\+\+([\s\S]*)\+\+$/.exec(out[out.length - 1] ?? '');
  if (atEnd && dels.length && !ins.length && lastPair) {
    // A deletion closing the paragraph would leave a trailing space: fold it into the last pair.
    out[out.length - 1] = `~~${lastPair[1]} ${dels.join(' ')}~~++${lastPair[2]}++`;
    dels = [];
  }
  flush();
  return out.join(' ');
}

/** Marks a rewritten paragraph sentence by sentence. */
export function markSentences(oldText: string, newText: string): string {
  const a = sentences(oldText), b = sentences(newText);
  const ops = opcodes(a, b);
  // A pure deletion at either edge would strand a space; fold the neighboring sentence in.
  for (let k = 0; k < ops.length && ops.length > 1; k++) {
    const op = ops[k]!;
    if (op.tag !== 'delete' || (k !== 0 && k !== ops.length - 1)) continue;
    const neighbor = (k === 0 ? ops[k + 1] : ops[k - 1])!;
    if (neighbor.tag !== 'equal') continue;
    if (k !== 0 && neighbor.i1 === neighbor.i2 && ops[k - 2]?.tag === 'replace') {
      // The opening fold already took the only kept sentence: extend that replacement instead.
      ops[k - 2] = { ...ops[k - 2]!, i2: op.i2, j2: op.j2 };
      ops.splice(k - 1, 2);
      break;
    }
    if (k === 0) {
      ops[k] = { tag: 'replace', i1: op.i1, i2: op.i2 + 1, j1: op.j1, j2: op.j2 + 1 };
      neighbor.i1++;
      neighbor.j1++;
    } else {
      ops[k] = { tag: 'replace', i1: op.i1 - 1, i2: op.i2, j1: op.j1 - 1, j2: op.j2 };
      neighbor.i2--;
      neighbor.j2--;
    }
  }
  const out: string[] = [];
  for (const op of ops) {
    const olds = a.slice(op.i1, op.i2), news = b.slice(op.j1, op.j2);
    if (op.tag === 'equal') {
      if (olds.length) out.push(olds.join(' '));
    } else if (op.tag === 'delete') {
      out.push(`~~${olds.join(' ')}~~`);
    } else if (op.tag === 'insert') {
      out.push(`++${news.join(' ')}++`);
    } else {
      out.push(markSentenceRun(olds, news, out.length === 0, op.i2 === a.length && op.j2 === b.length));
    }
  }
  return out.filter((x) => x).join(' ');
}

/** Wraps blocks in `<del>` or `<ins>`, marking each heading inline so no block spans one. */
function wrap(tag: 'del' | 'ins', items: string[]): string[] {
  const mark = tag === 'del' ? '~~' : '++';
  const out: string[] = [];
  let buffer: string[] = [];
  const flush = () => {
    if (buffer.length) out.push(`<${tag}>\n\n${buffer.join('\n\n')}\n\n</${tag}>`);
    buffer = [];
  };
  for (const block of items) {
    if (tag === 'del' && /^<\/?div( class="[^"]*")?>$/.test(block.trim())) continue;
    const heading = HEAD.exec(block);
    if (heading) {
      flush();
      out.push(`${heading[1]} ${mark}${heading[2]}${mark}`);
    } else {
      buffer.push(block);
    }
  }
  flush();
  return out;
}

function kind(block: string): string {
  const heading = HEAD.exec(block);
  return heading ? `h${heading[1]}` : prose(block) ? 'p' : table(block) ? 't' : 'b';
}

/** A markdown table: every line a row. */
function table(block: string): boolean {
  return block.split('\n').every((line) => line.startsWith('|'));
}

/** A table row's cells, split on pipes outside code spans. */
function cells(row: string): string[] {
  const out: string[] = [];
  let current = '', code = false;
  for (const ch of row.slice(1, row.trimEnd().endsWith('|') ? row.trimEnd().length - 1 : undefined)) {
    if (ch === '`') code = !code;
    if (ch === '|' && !code) {
      out.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  out.push(current);
  return out;
}

/** Two tables with the same rows and columns, marked cell by cell; null when they differ in shape. */
function markTable(o: string, n: string): string | null {
  const a = o.split('\n'), b = n.split('\n');
  if (a.length !== b.length) return null;
  const rows: string[] = [];
  for (let i = 0; i < a.length; i++) {
    if (a[i] === b[i]) {
      rows.push(a[i]!);
      continue;
    }
    const ca = cells(a[i]!), cb = cells(b[i]!);
    if (ca.length !== cb.length || i === 1) return null;
    rows.push(
      '| ' + ca.map((cell, k) => {
        const x = cell.trim(), y = cb[k]!.trim();
        return x === y ? x : markSentences(x, y);
      }).join(' | ') + ' |',
    );
  }
  return rows.join('\n');
}

function markPair(o: string, n: string): string[] {
  const ho = HEAD.exec(o), hn = HEAD.exec(n);
  if (ho && hn) return [`${ho[1]} ~~${ho[2]}~~++${hn[2]}++`];
  if (table(o) && table(n)) {
    const marked = markTable(o, n);
    if (marked !== null) return [marked];
  }
  if (prose(o) && prose(n)) return [markSentences(o, n)];
  return [...wrap('del', [o]), ...wrap('ins', [n])];
}

/** Marks a stretch where the blocks differ, each new block beside the old one it replaces. */
function markStretch(olds: string[], news: string[]): string[] {
  const out: string[] = [];
  let dels: string[] = [], ins: string[] = [];
  const flush = () => {
    out.push(...wrap('del', dels), ...wrap('ins', ins));
    dels = [];
    ins = [];
  };
  for (const step of alignBySimilarity(olds, news, 0.45, (o, n) => kind(o) === kind(n))) {
    if (step.old !== undefined && step.new !== undefined) {
      flush();
      out.push(...markPair(step.old, step.new));
    } else if (step.old !== undefined) {
      dels.push(step.old);
    } else {
      ins.push(step.new!);
    }
  }
  flush();
  return out;
}

/** The review copy of `original` that proposes `proposed`. */
export function buildReviewCopy(original: string, proposed: string): string {
  const a = blocks(original.replace(/^﻿/, '')), b = blocks(proposed.replace(/^﻿/, ''));
  const out: string[] = [];
  for (const op of opcodes(a, b)) {
    const olds = a.slice(op.i1, op.i2), news = b.slice(op.j1, op.j2);
    if (op.tag === 'equal') out.push(...olds);
    else if (op.tag === 'delete') out.push(...wrap('del', olds));
    else if (op.tag === 'insert') out.push(...wrap('ins', news));
    else out.push(...markStretch(olds, news));
  }
  return out.join('\n\n') + '\n';
}

/** Markdown with runs of blank lines collapsed, which the reader cannot see. */
export function normalized(text: string): string {
  return text.replace(/^﻿/, '').replace(/\n{2,}/g, '\n\n').trim();
}

if (import.meta.main) {
  const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
  const apply = process.argv.slice(2).includes('--apply');
  if (args.length !== 2 || !args[0]!.endsWith('.md') || args[0]!.endsWith('.review.md')) {
    console.error('Usage: build-review-copy.ts <document.md> <proposed.md> [--apply]');
    process.exit(2);
  }
  const [documentPath, proposedPath] = args as [string, string];
  const proposed = readFileSync(proposedPath, 'utf8');
  const copy = buildReviewCopy(readFileSync(documentPath, 'utf8'), proposed);
  const result = resolve(copy);

  if (normalized(result.text) !== normalized(proposed)) {
    console.error('The review copy does not resolve to the proposed text, so nothing was written.');
    process.exit(1);
  }

  const reviewPath = documentPath.replace(/\.md$/, '.review.md');
  console.log(`  ${result.insertions} insertion(s), ${result.deletions} deletion(s); resolves to the proposed text`);
  if (apply) {
    let existing: string | null = null;
    try {
      existing = readFileSync(reviewPath, 'utf8');
    } catch (error) {
      if (!(error instanceof Error && (error as NodeJS.ErrnoException).code === 'ENOENT')) throw error;
    }
    const stamp = existing === null ? null : readStamp(existing);
    if (stamp) {
      console.error(`${reviewPath} is an applied review (stamped ${stamp.date}), so nothing was written.`);
      console.error(`Run \`resolve-review.ts ${reviewPath} --new-round\` to date it aside, then re-run this.`);
      process.exit(1);
    }
    writeFileSync(reviewPath, '﻿' + copy);
    console.log(`wrote ${reviewPath}`);
  } else {
    console.log(`\nNothing written. Re-run with --apply to write ${reviewPath}.`);
  }
}
