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
 * @fileoverview Turns `<name>.review.md` back into a clean document.
 *
 * The review copy carries `++insertions++` and `~~deletions~~`. The author
 * accepts, rejects or changes each one by editing that file directly — which is
 * the point: judgment stays with the person who can exercise it, and this script
 * does only the mechanical part.
 *
 * | Author wants          | Author does                          |
 * | :-------------------- | :----------------------------------- |
 * | accept an insertion   | leave `++text++` alone               |
 * | reject an insertion   | delete the whole `++text++` span     |
 * | accept a deletion     | leave `~~text~~` alone               |
 * | reject a deletion     | unwrap it — remove the `~~` markers  |
 * | something different   | edit the words inside the markers    |
 *
 * Then this script resolves what is left: `++x++` becomes `x`, `~~x~~` goes, and
 * nothing else changes.
 *
 * Two spellings, one meaning. `++x++`/`~~x~~` are the markdown ones. `<ins>x</ins>`
 * and `<del>x</del>` are for text inside a raw HTML block, where markdown is not
 * parsed at all and the markdown spelling would reach the reader as literal
 * punctuation. Both resolve the same way.
 *
 * Code is never touched. Fenced blocks and inline spans are masked before the
 * markers are resolved, because `~~` and `++` inside code are code — the same
 * rule that governs the en-US sweep, and for the same reason.
 *
 * Usage:
 *   resolve-review.ts <file.review.md>            # dry run: counts and target
 *   resolve-review.ts <file.review.md> --apply    # write the original
 *   resolve-review.ts <file.review.md> --apply --out other.md
 *   resolve-review.ts <file.review.md> --stamp [--date=YYYY-MM-DD]  # stamp an already-resolved copy
 *   resolve-review.ts <file.review.md> --new-round  # date an applied copy out of the way
 *
 * The stamp is one line at the top of the review copy, after the BOM:
 *
 *   <!-- style-review:applied 2026-10-15 +12 -4 sha256:<hex> -->
 *
 * The hash is of the page as resolving wrote it, normalized (no BOM, LF line
 * endings), so a viewer can tell whether the page has been edited since. The stamp
 * describes the review, so it is review scaffolding: it never reaches the page.
 */

import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import process from 'node:process';

const INSERTION = /\+\+([\s\S]*?)\+\+/g;
const DELETION = /~~([\s\S]*?)~~/g;

// The same two marks spelled as HTML. Markdown inside a raw HTML block is not
// parsed — a `<p class="lede">` line is one — so `++x++` there reaches the reader
// as literal plus signs. Tags pass straight through instead, and render from the
// same stylesheet, so a finding inside an HTML block is marked this way and
// resolves identically.
const INSERTION_TAG = /<ins>([\s\S]*?)<\/ins>/g;
const DELETION_TAG = /<del>([\s\S]*?)<\/del>/g;

/** A masked region and the placeholder standing in for it. */
interface Mask {
  token: string;
  text: string;
}

/**
 * Replaces code with placeholders: fenced blocks, indented code blocks and inline spans.
 *
 * The placeholder carries a private-use character no document contains, so a
 * document that happens to write `++` in prose is still resolved while one that
 * writes it inside code is left exactly as the author typed it.
 *
 * Fences open with three or more backticks or tildes at any indentation, so a
 * fence inside a list item counts, and close on a run of the same character at
 * least as long; an unclosed fence runs to the end. A span is a run of backticks
 * closed by a run of the same length. An indented block (four spaces or a tab)
 * counts only after a blank line whose nearest preceding text sits at the margin
 * and is no list item: inside a list the same indentation is a paragraph, and
 * leaving it unmasked is the safe mistake.
 */
function maskCode(source: string): { masked: string; masks: Mask[] } {
  const masks: Mask[] = [];
  let index = 0;

  const stash = (text: string) => {
    const token = `\uE000MASK${index++}\uE000`;
    masks.push({ token, text });
    return token;
  };

  // Blocks first, line by line: an inline span inside a block is not a span.
  const lines = source.split('\n');
  const out: string[] = [];
  const inCode: boolean[] = new Array(lines.length).fill(false);
  const isBlank = (line: string) => line.trim() === '';
  const isIndented = (line: string) => /^(?: {4}|\t)/.test(line);
  const isListItem = (line: string) => /^ {0,3}(?:[-*+]|\d{1,9}[.)])(?:[ \t]|$)/.test(line);

  for (let i = 0; i < lines.length;) {
    const line = lines[i]!;

    const fence = /^[ \t]*(`{3,}|~{3,})(.*)$/.exec(line);
    if (fence && !(fence[1]![0] === '`' && fence[2]!.includes('`'))) {
      const char = fence[1]![0] === '`' ? '`' : '~';
      const close = new RegExp(`^[ \\t]*\\${char}{${fence[1]!.length},}[ \\t]*$`);
      let j = i + 1;
      while (j < lines.length && !close.test(lines[j]!)) j++;
      const last = Math.min(j, lines.length - 1);
      inCode.fill(true, i, last + 1);
      out.push(stash(lines.slice(i, last + 1).join('\n')));
      i = last + 1;
      continue;
    }

    if (isIndented(line) && !isBlank(line) && i > 0 && isBlank(lines[i - 1]!)) {
      let k = i - 1;
      while (k >= 0 && isBlank(lines[k]!)) k--;
      const prior = k >= 0 ? lines[k]! : '';
      if (k < 0 || (!inCode[k] && !/^[ \t]/.test(prior) && !isListItem(prior) && !isInList(lines, k, isBlank, isListItem))) {
        let j = i;
        let lastCode = i;
        while (j < lines.length && (isIndented(lines[j]!) || isBlank(lines[j]!))) {
          if (!isBlank(lines[j]!)) lastCode = j;
          j++;
        }
        inCode.fill(true, i, lastCode + 1);
        out.push(stash(lines.slice(i, lastCode + 1).join('\n')));
        i = lastCode + 1;
        continue;
      }
    }

    out.push(line);
    i++;
  }

  const masked = out.join('\n')
    .replace(/(?<!`)(`+)(?!`)[^\n]*?(?<!`)\1(?!`)/g, (span) => stash(span));

  return { masked, masks };
}

/**
 * Whether the paragraph holding line `k` is a list item's: a lazy continuation
 * line at the margin still belongs to the item above it.
 */
function isInList(
  lines: string[],
  k: number,
  isBlank: (line: string) => boolean,
  isListItem: (line: string) => boolean,
): boolean {
  for (let j = k; j >= 0 && !isBlank(lines[j]!); j--) {
    if (isListItem(lines[j]!)) return true;
  }
  return false;
}

function unmaskCode(masked: string, masks: Mask[]): string {
  let restored = masked;
  for (const mask of masks) {
    // A function, so a `$&` or `$1` in the code is not read as a replacement pattern.
    restored = restored.replace(mask.token, () => mask.text);
  }
  return restored;
}

/** Applies whatever markup survived the author's edit. */
export function resolve(source: string): { text: string; insertions: number; deletions: number } {
  const { masked, masks } = maskCode(stripReviewScaffolding(source));

  const insertions = [...masked.matchAll(INSERTION)].length +
    [...masked.matchAll(INSERTION_TAG)].length;
  const deletions = [...masked.matchAll(DELETION)].length +
    [...masked.matchAll(DELETION_TAG)].length;

  // Deletions first. An insertion nested inside a deletion is text the author
  // has decided to remove, and resolving the insertion first would strand it.
  // A removed deletion leaves GAP behind, so tidying can find the spaces it stranded and
  // nothing else.
  const resolved = tidy(
    masked
      .replace(DELETION, GAP)
      .replace(DELETION_TAG, GAP)
      .replace(INSERTION, '$1')
      .replace(INSERTION_TAG, '$1'),
  );

  return { text: unmaskCode(resolved, masks), insertions, deletions };
}

/** Where a deletion was removed: a private-use character, distinct from the code mask's. */
const GAP = '\uE001';

/** A stretch of spaces holding at least one removed deletion. */
const GAP_RUN = '[ \uE001]*\uE001[ \uE001]*';

/**
 * Closes the gaps a removed deletion leaves behind, and only those.
 *
 * `We ~~leverage~~ ++use++ the pipeline` resolves to `We  use the pipeline` with
 * two spaces, and `the pipeline ~~today~~.` to `the pipeline .` — small enough to
 * miss in a diff and exactly the kind of thing that makes an edited document look
 * careless.
 *
 * Every rule is anchored on a gap. Spacing the author typed elsewhere — a padded
 * table, `| :---`, two spaces at the end of a line for a hard break, indentation —
 * is never touched.
 */
function tidy(text: string): string {
  return text
    // A space stranded before punctuation by a removed word.
    .replace(new RegExp(`([^\\s\uE001])${GAP_RUN}([,.;:!?)\\]])`, 'g'), '$1$2')
    // A space stranded after an opening bracket.
    .replace(new RegExp(`([([])${GAP_RUN}`, 'g'), '$1')
    // Between two words: one space if the gap held any, none if it held none.
    .replace(new RegExp(`([^\\s\uE001])(${GAP_RUN})(?=[^\\s\uE001])`, 'g'), (_, before: string, gap: string) => before + (gap.includes(' ') ? ' ' : ''))
    // A gap at the start or end of a line takes its spaces with it.
    .replace(new RegExp(`^\uE001[ \uE001]*`, 'gm'), '')
    .replace(new RegExp(`[ \uE001]*\uE001$`, 'gm'), '')
    .replaceAll(GAP, '')
    // A heading whose whole text was deleted.
    .replace(/^#{1,6}[ \t]*$\n?/gm, '')
    // The blank lines a removed block leaves; markdown reads a run of them as one.
    .replace(/\n{3,}/g, '\n\n');
}

/**
 * Drops the measured addendum, which describes the review rather than belonging
 * to the document. A repository's own report tool may write one below this sentinel; everything
 * from there to the end of the file goes.
 */
export const ADDENDUM_SENTINEL = '<!-- style-review:addendum -->';

/**
 * The drop-off marker, which sits in the body rather than below the sentinel.
 *
 * Same rule as the addendum: it describes the review, so it must not survive
 * into the document. It lives in the body because CSS dims what follows it, and
 * that only works if it is a sibling of the text it applies to.
 */
export function stripDropoff(text: string): string {
  return text
    // The marker, which is inline and may sit mid-sentence. Whole-element match
    // because it is now a tooltip wrapping an icon, not a bare anchor.
    .replace(/\n*<cw-rich-tooltip class="review-caret-tip"[\s\S]*?<\/cw-rich-tooltip>/g, '')
    // The marker, now wrapped in its trigger span. At the start of a line or straight after a
    // tag it takes the space beside it, which would otherwise indent the text that follows.
    .replace(/^[ \t]*<span class="review-caret-mark[\s\S]*?<\/span>[ \t]*/gm, '')
    .replace(/>[ \t]*<span class="review-caret-mark[\s\S]*?<\/span>[ \t]*/g, '>')
    // Elsewhere it takes the one space the report tool put after it, so moving the marker on a
    // re-run leaves no `~~ word` behind, which would no longer parse as a deletion.
    .replace(/<span class="review-caret-mark[\s\S]*?<\/span> ?/g, '')
    // The bare anchor and the block marker that preceded it, so a review copy
    // written by any earlier version still resolves clean.
    .replace(/<a class="review-caret"[\s\S]*?<\/a>/g, '')
    // The block marker the caret replaced, so a review copy written by the
    // earlier version still resolves clean.
    .replace(/\n*<div class="review-dropoff">[\s\S]*?<\/div>/g, '');
}

/** Everything the review added that is not a suggested edit. */
export function stripReviewScaffolding(text: string): string {
  return stripDropoff(stripAddendum(stripStamp(text)));
}

// ── The applied stamp ───────────────────────────────────────────────────

/** What `--apply` records about the resolve it did. */
export interface Stamp {
  date: string;
  insertions: number;
  deletions: number;
  sha256: string;
}

const STAMP_LINE = /^<!-- style-review:applied (\d{4}-\d{2}-\d{2}) \+(\d+) -(\d+) sha256:([0-9a-f]{64}) -->$/;

/** The first line, with any BOM, if it is a stamp; anything else after it is the document. */
const STAMP_AT_TOP = /^(\uFEFF?)<!-- style-review:applied [^\n]*-->[ \t]*\r?\n?/;

export function stampLine(stamp: Stamp): string {
  return `<!-- style-review:applied ${stamp.date} +${stamp.insertions} -${stamp.deletions} sha256:${stamp.sha256} -->`;
}

/** The stamp on a review copy, or `null` if it carries none. */
export function readStamp(source: string): Stamp | null {
  const first = source.replace(/^\uFEFF/, '').split(/\r?\n/, 1)[0]!.trimEnd();
  const match = STAMP_LINE.exec(first);
  return match ? { date: match[1]!, insertions: Number(match[2]), deletions: Number(match[3]), sha256: match[4]! } : null;
}

/** The review copy without its stamp line; the BOM stays. */
export function stripStamp(source: string): string {
  return source.replace(STAMP_AT_TOP, '$1');
}

/** The review copy with `stamp` as its first line, replacing any stamp already there. */
export function withStamp(source: string, stamp: Stamp): string {
  const bare = stripStamp(source);
  const bom = bare.startsWith('\uFEFF') ? '\uFEFF' : '';
  const eol = bare.includes('\r\n') ? '\r\n' : '\n';
  return `${bom}${stampLine(stamp)}${eol}${bare.slice(bom.length)}`;
}

/** The page text the hash is taken over: no BOM, LF line endings. A viewer that checks it normalizes the same way. */
export function normalizeForHash(text: string): string {
  return text.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
}

export async function pageHash(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(normalizeForHash(text)));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** Today in local time, as the stamp writes it. */
export function today(now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/**
 * Why a page cannot be stamped as resolved: the review markup still in it, one
 * reason per kind. Empty when the page is clean. Code is masked first, because
 * `++` and `~~` inside code are code.
 */
export function remainingMarkup(page: string): string[] {
  const reasons: string[] = [];

  if (page.includes(ADDENDUM_SENTINEL)) {
    reasons.push(`it contains the addendum sentinel ${ADDENDUM_SENTINEL}`);
  }

  const { masked } = maskCode(page);
  const checks: [RegExp, string][] = [
    [INSERTION, '++insertions++'],
    [DELETION, '~~deletions~~'],
    [/<ins>/, '<ins> tags'],
    [/<del>/, '<del> tags'],
  ];

  for (const [pattern, name] of checks) {
    const count = [...masked.matchAll(new RegExp(pattern.source, 'g'))].length;
    if (count > 0) {
      reasons.push(`it contains ${count} ${name} outside code`);
    }
  }

  return reasons;
}

/**
 * Where an applied review copy goes when a new round starts: `<name>.review.<date>.md`,
 * then `-2`, `-3` and so on if that name is taken.
 */
export function datedReviewPath(reviewPath: string, date: string, exists: (path: string) => boolean): string {
  const base = reviewPath.slice(0, -'.review.md'.length);

  for (let round = 1;; round += 1) {
    const candidate = `${base}.review.${date}${round === 1 ? '' : `-${round}`}.md`;
    if (!exists(candidate)) {
      return candidate;
    }
  }
}

export function stripAddendum(text: string): string {
  const at = text.indexOf(ADDENDUM_SENTINEL);

  if (at === -1) {
    return text;
  }

  // The addendum is appended after a blank line, so cutting at the sentinel
  // leaves that blank line behind and the resolved document ends one line longer
  // than the one it replaces. Restore the single trailing newline a text file has.
  return text.slice(0, at).replace(/\s*$/, '\n');
}

/** The document a review copy belongs to. */
function originalPathFor(reviewPath: string): string | null {
  return reviewPath.endsWith('.review.md') ? reviewPath.slice(0, -'.review.md'.length) + '.md' : null;
}

const apply = process.argv.slice(2).includes('--apply');
const stampOnly = process.argv.slice(2).includes('--stamp');
const newRound = process.argv.slice(2).includes('--new-round');
// `--stamp` backfills a copy resolved before stamps existed; `--date=` lets it carry the day it was resolved.
const dateFlag = process.argv.slice(2).find((a) => a.startsWith('--date='))?.slice('--date='.length);

// `--out` takes a value, so the token after it is not a positional argument. Filtering on the `--`
// prefix alone counted that value as a second file and rejected every space-separated `--out`,
// which the usage line above has always advertised.
const outIndex = process.argv.slice(2).indexOf('--out');
const outFlag = process.argv.slice(2).find((a) => a.startsWith('--out='))?.slice('--out='.length) ??
  (outIndex === -1 ? undefined : process.argv.slice(2)[outIndex + 1]);

// Guarded: `the report tool.ts` imports `resolve()` from this module, and an
// unguarded command line would run — and exit — on import.
if (import.meta.main) {
  const args = process.argv.slice(2).filter((argument, index) => !argument.startsWith('--') && !(outIndex !== -1 && index === outIndex + 1));

  if (args.length !== 1 || [apply, stampOnly, newRound].filter(Boolean).length > 1) {
    console.error('Usage: resolve-review.ts <file.review.md> [--apply [--out <path>] | --stamp [--date=YYYY-MM-DD] | --new-round]');
    process.exit(2);
  }

  if (dateFlag !== undefined && (!stampOnly || !/^\d{4}-\d{2}-\d{2}$/.test(dateFlag))) {
    console.error('--date=YYYY-MM-DD goes with --stamp only.');
    process.exit(2);
  }

  const reviewPath = args[0]!;

  let source: string;
  try {
    source = readFileSync(reviewPath, 'utf8');
  } catch {
    console.error(`Cannot read ${reviewPath}`);
    process.exit(1);
  }

  const existing = readStamp(source);

  // A new round: the applied copy is history, so it moves to its dated name and the
  // next review is written fresh at <name>.review.md.
  if (newRound) {
    if (!reviewPath.endsWith('.review.md')) {
      console.error(`${reviewPath} is not named <name>.review.md.`);
      process.exit(2);
    }
    if (!existing) {
      console.log(`[resolve-review] ${reviewPath} carries no applied stamp: it is a review in progress, left in place.`);
      process.exit(0);
    }
    const dated = datedReviewPath(reviewPath, existing.date, existsSync);
    renameSync(reviewPath, dated);
    console.log(`[resolve-review] renamed ${reviewPath}`);
    console.log(`  to ${dated} (applied ${existing.date}); write the new review at ${reviewPath}`);
    process.exit(0);
  }

  const target = outFlag ?? originalPathFor(reviewPath);

  if (!target) {
    console.error(
      `Cannot work out which document ${reviewPath} belongs to — it is not named <name>.review.md.\n` +
        'Pass --out <path> to say where the resolved text should go.',
    );
    process.exit(2);
  }

  const { text, insertions, deletions } = resolve(source);

  // Backfill: the page was resolved before stamps existed, so hash it as it stands.
  if (stampOnly) {
    let page: string;
    try {
      page = readFileSync(target, 'utf8');
    } catch {
      console.error(`Cannot read ${target}`);
      process.exit(1);
    }
    const reasons = remainingMarkup(page);
    if (reasons.length > 0) {
      console.error(`[resolve-review] not stamped: ${target} still carries review markup, so it has not been resolved.`);
      for (const reason of reasons) console.error(`  ${reason}`);
      process.exit(1);
    }
    const stamp = { date: dateFlag ?? today(), insertions, deletions, sha256: await pageHash(page) };
    writeFileSync(reviewPath, withStamp(source, stamp));
    console.log(`[resolve-review] stamped ${reviewPath}`);
    console.log(`  ${stampLine(stamp)}`);
    console.log(`  ${target} left untouched.`);
    process.exit(0);
  }

  if (!apply) {
    console.log(`[resolve-review] ${reviewPath}`);
    console.log(`  ${insertions} insertion(s) accepted, ${deletions} deletion(s) applied`);
    console.log(`  stamped: ${existing ? `yes, applied ${existing.date} (+${existing.insertions} -${existing.deletions})` : 'no'}`);
    console.log(`  would write: ${target}`);
    console.log('\nDRY RUN — nothing written. Re-run with --apply.');
    process.exit(0);
  }

  // The BOM is a repository convention for markdown; preserve whatever the review
  // copy carried so the resolved document does not silently change encoding.
  writeFileSync(target, text);

  const stamp = { date: today(), insertions, deletions, sha256: await pageHash(text) };
  writeFileSync(reviewPath, withStamp(source, stamp));

  console.log(`[resolve-review] wrote ${target}`);
  console.log(`  ${insertions} insertion(s) accepted, ${deletions} deletion(s) applied`);
  console.log(`  stamped ${reviewPath}: ${stampLine(stamp)}`);
  console.log('\nReview the result with: git diff ' + target);
}
