/**
 * @license
 * Copyright 2027 Materia Technologies, Inc.
 *
 * SPDX-License-Identifier: MIT
 */

/*
 *  2027-01-02  Mark Stega & Claude
 *              Created
 *
 *  2027-01-02  Mark Stega & Claude
 *              --base judges a file by the last commit that changed its code: one that wrote only the header, or
 *              renamed the file, was reported as a change with no entry. A description above our copyright line is no
 *              longer taken for another owner's notice, and code in a folder named documentation/ is checked
 */

/**
 * @fileoverview Checks the header of every source file, and writes what can be written without a person. The rules are in
 * materia-baseline/rules/source-headers.md. Run it from the root of the repository:
 *
 *   bun materia-baseline/scripts/source-headers.ts                       checks every file git tracks, or is about to
 *   … --base origin/main                                                 and that each file this branch changed says so
 *   … --apply                                                            writes license blocks, years and first entries
 *
 * `--apply` takes a missing log's first entry from git: the date and author of the commit that added the file. It never
 * writes what changed, moves code or touches another owner's notice; it names the files that need a person.
 *
 * Exit codes: 0 every header is right; 1 some are not; 2 a mistake in the arguments or the settings.
 */

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import process from 'node:process';

/** The year every copyright line ends with. A release moves it, so that no check starts to fail on New Year's Day. */
export const LAST_YEAR = 2027;
const OWNER = 'Materia Technologies, Inc.';
export const SETTINGS = 'source-headers.jsonc';

export class UsageError extends Error {}

export interface Settings {
  /** What follows `SPDX-License-Identifier:`. */
  readonly license: string;
  /** Globs of files that carry no header: fixtures a test reads line by line, copies of someone else's code. */
  readonly exclude: readonly string[];
}

export interface Finding {
  readonly path: string;
  readonly rule: string;
  /** 1-based. */
  readonly line: number;
  readonly message: string;
}

interface Language {
  readonly open: string;
  readonly prefix: string;
  readonly close: string;
  /** Whether the license block names `@license`, which bundlers look for. */
  readonly tag: boolean;
  /** Whether a change log is required. */
  readonly log: boolean;
}

const script = (log: boolean): Language => ({ open: '/**', prefix: ' *', close: ' */', tag: true, log });
const slashes = (log: boolean): Language => ({ open: '//', prefix: '//', close: '//', tag: false, log });
const hashes: Language = { open: '#', prefix: '#', close: '#', tag: false, log: false };
const markup: Language = { open: '<!--', prefix: ' ', close: '-->', tag: true, log: false };

const LANGUAGES: Record<string, Language> = {
  ts: script(true), tsx: script(true), mts: script(true), cts: script(true),
  js: script(false), jsx: script(false), mjs: script(false), cjs: script(false),
  cs: slashes(true), rs: slashes(true), swift: slashes(true), scss: slashes(false),
  css: { open: '/*', prefix: ' *', close: ' */', tag: false, log: false },
  razor: { open: '@*', prefix: ' *', close: ' *@', tag: false, log: false },
  svelte: markup, vue: markup,
  ps1: hashes, psm1: hashes, sh: hashes, py: hashes
};

/** Files that are not source but can name the owner and the years: package metadata, generators' settings, workflows. */
const METADATA = /(^|\/)LICENSE(\.\w+)?$|\.(props|targets|csproj|json|jsonc|ya?ml|toml|nsh|html|plist|xml)$/;
/**
 * Directories whose files are quoted, generated or copied, never written here. Documents are in a kind's folder, which
 * documentation.md lists: a folder such as `source/documentation/` holds code.
 */
const ELSEWHERE = /(^|\/)(documentation\/(standards|guide|planning|research|analysis|runbook|reference)|node_modules|bin|obj|\.generated[^/]*|\.destination[^/]*|\.external-definitions)\//;
/** Lines a program requires to come first, before any comment of ours. */
const FIRST_LINE = /^(#!|\/\/ swift-tools-version|@charset |#.*coding[:=])/;

const OWN_COPYRIGHT = /^Copyright(?: ©| \(c\))? (20\d\d)(?: ?[-–] ?(20\d\d))? Materia Technologies, Inc\.(?: All rights reserved\.)?$/;
const ANYWHERE = /(Copyright(?: ©| \(c\)| &copy;)? )(20\d\d)(?: ?[-–] ?(20\d\d))?(?= Materia Technologies)/g;
/** Another owner's copyright line, which stays in the license block with the text around it. */
const FOREIGN = /\bCopyright\b.*\d{4}|^Original source:/;
const GENERATED = /^This work is program generated\b/i;
const DATE_LINE = /^(\d{4})-(\d{2})-(\d{2})(?=\s|$)/;
const ENTRY = /^(\d{4}-\d{2}-\d{2})\s+(\S.*?)\s*$/;
const AUTHOR = /^\p{Lu}[\p{L}'.-]*(?: \p{Lu}[\p{L}'.-]*)*(?: & Claude)?$/u;

export function languageOf(path: string): Language | null {
  return LANGUAGES[/\.([a-z0-9]+)$/.exec(path)?.[1] ?? ''] ?? null;
}

export function parseSettings(text: string): Settings {
  let raw: Record<string, unknown> | null;
  try {
    raw = Bun.JSONC.parse(text.replace(/^\uFEFF/, '')) as Record<string, unknown> | null;
  } catch (error) {
    throw new UsageError(`${SETTINGS} is not valid JSONC: ${error instanceof Error ? error.message : error}`);
  }
  const unknown = Object.keys(raw ?? {}).filter((key) => !['license', 'exclude'].includes(key));
  if (unknown.length > 0) throw new UsageError(`${SETTINGS} has unknown keys: ${unknown.join(', ')}.`);
  const license = raw?.['license'];
  const exclude = raw?.['exclude'] ?? [];
  if (typeof license !== 'string' || !license.trim()) throw new UsageError(`${SETTINGS} needs a "license", such as "MIT".`);
  if (!Array.isArray(exclude) || exclude.some((glob) => typeof glob !== 'string')) throw new UsageError(`"exclude" in ${SETTINGS} must be a list of globs.`);
  return { license, exclude: exclude as string[] };
}

export const years = (first: number): string => (first >= LAST_YEAR ? String(first) : `${first} - ${LAST_YEAR}`);

/** Brings every copyright line of ours up to the last year, wherever it is in the text. The first year stays. */
export function updateYears(text: string): string {
  return text.replace(ANYWHERE, (_, lead: string, first: string) => lead + years(Number(first)));
}

/** A comment block: its first and last line indexes, and each line's text without the comment markers. */
interface Block {
  readonly start: number;
  readonly end: number;
  readonly content: string[];
}

const PAIRS: readonly (readonly [string, string])[] = [['/*', '*/'], ['@*', '*@'], ['<!--', '-->'], ['<#', '#>']];

function readBlock(lines: readonly string[], start: number, path: string): Block | null {
  const first = lines[start]?.trimStart() ?? '';
  const pair = PAIRS.find(([open]) => first.startsWith(open));
  if (pair) {
    const [open, close] = pair;
    const content: string[] = [];
    for (let i = start; i < lines.length; i++) {
      let text = lines[i]!;
      if (i === start) text = text.trimStart().slice(open.length).replace(/^\*+(?!\/)/, '');
      const closes = text.includes(close);
      if (closes) text = text.slice(0, text.indexOf(close));
      content.push(text.replace(/^\s*\*(?!\/)\s?/, '').trim());
      if (closes) return { start, end: i, content };
    }
    return null;
  }
  const marker = languageOf(path) === hashes ? /^#+/ : /^\/\/+!?/;
  if (!marker.test(first)) return null;
  let end = start;
  while (marker.test(lines[end + 1]?.trimStart() ?? '')) end++;
  return { start, end, content: lines.slice(start, end + 1).map((line) => line.trimStart().replace(marker, '').trim()) };
}

function licenseLines(language: Language, first: number, settings: Settings): string[] {
  const text = [...(language.tag ? ['@license'] : []), `Copyright ${years(first)} ${OWNER}`, '', `SPDX-License-Identifier: ${settings.license}`];
  return [language.open, ...text.map((line) => `${language.prefix} ${line}`.trimEnd()), language.close];
}

const isStandard = (line: string) => OWN_COPYRIGHT.test(line) || /^SPDX-License-Identifier:/.test(line) || line === '@license';

/**
 * Where a notice about the file's origin starts in its license block, or -1: whose work it derives from, or that it is
 * generated. It follows our own lines. A description is not one, even when a copyright line of ours comes after it.
 */
function noticeStart(content: readonly string[]): number {
  const at = content.findIndex((line) => line !== '' && !isStandard(line));
  if (at < 0 || !content.slice(0, at).some((line) => OWN_COPYRIGHT.test(line))) return -1;
  return content[at]!.startsWith('This work is ') || content.slice(at).some((line) => FOREIGN.test(line) && !isStandard(line)) ? at : -1;
}

function logLines(language: Language, date: string, author: string): string[] {
  const entry = [`  ${date}  ${author}`, '              Created'];
  return language.prefix === '//' ? entry.map((line) => `//${line}`) : ['/*', ...entry.map((line) => ` *${line}`), ' */'];
}

/** True when a line is an entry's date line rather than text that happens to start with a date. */
function isEntryLine(text: string): boolean {
  if (!DATE_LINE.test(text)) return false;
  if (/^\S+(\s{2,}|$)/.test(text)) return true;
  return AUTHOR.test(ENTRY.exec(text)?.[2] ?? '');
}

function validDate(date: string): boolean {
  const parsed = new Date(`${date}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(date);
}

export interface Entry {
  readonly date: string;
  readonly author: string;
}

export interface Report {
  readonly findings: Finding[];
  readonly entries: Entry[];
  /** The code without its header, to tell a change of the code from a change of the header alone. */
  readonly body: string;
}

interface Parts {
  readonly lines: string[];
  /** Index of the line the header starts at. */
  readonly top: number;
  readonly block: Block | null;
  /** Whether the first comment carries our copyright line. */
  readonly owned: boolean;
}

function parts(path: string, text: string): Parts {
  const lines = text.replace(/^\uFEFF/, '').replace(/\r/g, '').split('\n');
  let top = 0;
  while (FIRST_LINE.test(lines[top] ?? '')) top++;
  let start = top;
  while (start < lines.length && lines[start]!.trim() === '') start++;
  const block = readBlock(lines, start, path);
  return { lines, top, block, owned: block?.content.some((line) => OWN_COPYRIGHT.test(line)) ?? false };
}

const opensLog = (block: Block | null): block is Block => block !== null && isEntryLine(block.content.find((line) => line !== '') ?? '');

/** The code without its license block and change log, whether or not they are as they should be. */
function bodyOf(path: string, { lines, top, block, owned }: Parts): string {
  const kept: string[] = [];
  let next = top;
  if (block && owned) {
    // A description in the license block is the file's own text; a notice about its origin is part of the header.
    const notice = noticeStart(block.content);
    kept.push(...lines.slice(block.start, block.end + 1).filter((_, index) => !isStandard(block.content[index]!) && (notice < 0 || index < notice)));
    next = block.end + 1;
  }
  for (;;) {
    while (next < lines.length && lines[next]!.trim() === '') next++;
    const log = readBlock(lines, next, path);
    if (!opensLog(log)) break;
    next = log.end + 1;
  }
  return [...kept, ...lines.slice(next)].filter((line) => !/Copyright .*Materia Technologies/.test(line) && !/^\W*$/.test(line)).join('\n');
}

/** Checks one file's header. Takes the text, and reads nothing else. */
export function inspect(path: string, text: string, settings: Settings): Report {
  const language = languageOf(path)!;
  const { lines, top, block, owned } = parts(path, text);
  const findings: Finding[] = [];
  const entries: Entry[] = [];
  const add = (rule: string, index: number, message: string) => findings.push({ path, rule, line: index + 1, message });
  const body = bodyOf(path, { lines, top, block, owned });

  if (!block || !owned) {
    add('no-license', block?.start ?? top, block?.content.some((line) => /\bCopyright\b/i.test(line)) ? 'the first comment is another owner\'s notice; write this header by hand, or exclude the file' : 'no license block');
    return { findings, entries, body };
  }

  const first = Number(OWN_COPYRIGHT.exec(block.content.find((line) => OWN_COPYRIGHT.test(line))!)![1]);
  const noticeAt = noticeStart(block.content);
  const generated = block.content.some((line) => GENERATED.test(line));
  const found = lines.slice(block.start, block.end + 1).map((line) => line.trimEnd()).join('\n');
  // The years are judged by themselves, so that an old one is not reported as a wrong block.
  const actual = updateYears(found).split('\n');
  const expected = licenseLines(language, first, settings);
  const plain = actual.join('\n') === expected.join('\n');
  // A notice about the file's origin may follow the standard lines, past a blank one.
  const opening = expected.slice(0, -1);
  const withNotice = noticeAt > 0 && actual.slice(0, opening.length).join('\n') === opening.join('\n') && block.content[opening.length] === '' && noticeAt === opening.length + 1;
  if (!plain && !withNotice) add('license', block.start, 'the license block is not the standard one');
  else if (found !== actual.join('\n')) add('years', block.start, `the copyright years must read ${years(first)}`);

  let next = block.end + 1;
  const separated = (lines[next] ?? '').trim() === '';
  while (next < lines.length && lines[next]!.trim() === '') next++;
  const log = readBlock(lines, next, path);
  const startsLog = opensLog(log);
  const required = language.log && !generated && !/\.d\.[cm]?ts$/.test(path) && !(log?.content.some((line) => GENERATED.test(line)) ?? false);

  if (!startsLog) {
    if (required) {
      const below = lines.findIndex((line, index) => index >= next && /^\s*(\/\/|\/\*|\*)/.test(line) && isEntryLine(line.trim().replace(/^(\/\/+|\/\*+|\*)\s*/, '')));
      if (below >= 0) add('displaced-log', below, 'the change log must come right after the license block');
      else add('no-log', block.end, 'no change log after the license block');
    }
    return { findings, entries, body };
  }

  if (!separated) add('log', block.end + 1, 'a blank line must separate the license block from the change log');
  // A log may run on in further comments, each of which opens with an entry.
  for (let current: Block | null = log; opensLog(current);) {
    let blank = true;
    const { content, start } = current;
    content.forEach((line, offset) => {
      if (isEntryLine(line)) {
        const [, date, author] = ENTRY.exec(line) ?? [];
        // Scripts write the text on the entry's own line, after the author.
        const name = author?.split(/\s{2,}/)[0] ?? '';
        if (!date || !validDate(date) || !AUTHOR.test(name)) add('log', start + offset, `expected "YYYY-MM-DD  Name" or "YYYY-MM-DD  Name & Claude", found "${line}"`);
        else {
          entries.push({ date, author: name });
          const following = content[offset + 1];
          if (name === author && (!following || isEntryLine(following))) add('log', start + offset, 'an entry says what changed, on the lines below its date and author');
        }
        if (!blank && required) add('log', start + offset, 'a blank line must separate entries');
      }
      blank = line === '';
    });
    let after = current.end + 1;
    while (after < lines.length && lines[after]!.trim() === '') after++;
    current = readBlock(lines, after, path);
  }
  return { findings, entries, body };
}

export interface Origin {
  /** The day the file was added, as YYYY-MM-DD. */
  readonly date: string;
  readonly author: string;
}

/** The text with its license block, years and first entry in place. What needs a person is left for `inspect` to name. */
export function fix(path: string, text: string, settings: Settings, origin: () => Origin): string {
  const language = languageOf(path)!;
  const bom = text.startsWith('\uFEFF') ? '\uFEFF' : '';
  const newline = text.includes('\r\n') ? '\r\n' : '\n';
  const { lines, top, block, owned } = parts(path, updateYears(text));
  if (block && !owned && block.content.some((line) => /\bCopyright\b/i.test(line))) return text;

  const head = lines.slice(0, top);
  let rest = lines.slice(top);
  let first: number;
  if (block && owned && !inspect(path, lines.join('\n'), settings).findings.some(({ rule }) => rule === 'license' || rule === 'no-log')) return updateYears(text);
  let notice: string[] = [];
  if (block && owned) {
    first = Number(OWN_COPYRIGHT.exec(block.content.find((line) => OWN_COPYRIGHT.test(line))!)![1]);
    const after = lines.slice(block.end + 1);
    const at = noticeStart(block.content);
    if (at >= 0) {
      // As it was written, to the space.
      notice = lines.slice(block.start + at, block.end + (block.content.at(-1) === '' ? 0 : 1));
      rest = after;
    } else {
      // Anything else the comment says stays, as a comment of its own.
      const kept = lines.slice(block.start, block.end + 1).filter((_, index) => !isStandard(block.content[index]!));
      const words = (line: string | undefined) => /[\p{L}\p{N}]/u.test(line ?? '');
      const edge = (line: string) => /^\s*(\/\*\*?|\*\/|@\*|\*@|<!--|-->|<#|#>)\s*$/.test(line);
      const tidy = kept.filter((line, index) => words(line) || edge(line) || (words(kept[index - 1]) && kept.slice(index + 1).some(words)));
      rest = tidy.some(words) ? [...tidy, ...after] : after;
    }
  } else first = Number(origin().date.slice(0, 4));
  while (rest.length > 0 && rest[0]!.trim() === '') rest.shift();

  const license = licenseLines(language, first, settings);
  if (notice.length > 0) license.splice(-1, 0, language.prefix.trimEnd(), ...notice);
  const join = (log: readonly string[]) => bom + [...head, ...license, '', ...(log.length > 0 ? [...log, ''] : []), ...rest].join(newline);
  const without = join([]);
  if (!inspect(path, without, settings).findings.some(({ rule }) => rule === 'no-log')) return without;
  const { date, author } = origin();
  return join(logLines(language, date, author));
}

function git(...args: string[]): string {
  const result = Bun.spawnSync(['git', '-c', 'core.quotePath=false', ...args]);
  if (result.exitCode !== 0) throw new UsageError(`git ${args.slice(0, 3).join(' ')} failed: ${result.stderr.toString().trim()}`);
  return result.stdout.toString();
}

const list = (text: string) => text.split('\n').filter((line) => line !== '');

function today(): string {
  const now = new Date();
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((part) => String(part).padStart(2, '0')).join('-');
}

const person = () => git('config', 'user.name').trim();

function originOf(path: string): Origin {
  // The oldest commit that added it, under any earlier name. A merge can add a file twice.
  const added = git('log', '--follow', '--diff-filter=A', '--date=short', '--format=%ad%x1f%an%x1f%(trailers:key=Co-Authored-By,separator=%x2C)%x1e', '--', path).split('\x1e').filter((entry) => entry.trim() !== '').at(-1);
  // Claude Code sets CLAUDECODE in the commands it runs.
  if (!added) return { date: today(), author: person() + (process.env['CLAUDECODE'] ? ' & Claude' : '') };
  const [date, author, trailers] = added.trim().split('\x1f');
  return { date: date!, author: author! + (/\bClaude\b/.test(trailers ?? '') ? ' & Claude' : '') };
}

interface Change {
  readonly date: string;
  readonly author: string;
  /** The file's content before and after, as Git's object names. All zeros where there is none. */
  readonly before: string;
  readonly after: string;
}

const NOTHING = /^0+$/;

/** What each commit of the branch did to each file, newest first. A renamed file keeps its history under its last name. */
function changesSince(from: string): Map<string, Change[]> {
  const changes = new Map<string, Change[]>();
  /** The name a file has now, by the name it has at the commit being read. */
  const names = new Map<string, string>();
  for (const commit of git('log', '--no-merges', '-M', '--raw', '--no-abbrev', '--date=short', '--format=%x1e%ad%x1f%an', `${from}..HEAD`).split('\x1e').slice(1)) {
    const [header, ...files] = list(commit);
    const [date, author] = header!.split('\x1f') as [string, string];
    const renamed: [string, string][] = [];
    for (const file of files) {
      const [facts, path, to] = file.split('\t') as [string, string, string?];
      const [, , before, after, status] = facts.split(' ') as [string, string, string, string, string];
      const name = names.get(to ?? path) ?? to ?? path;
      changes.set(name, [...(changes.get(name) ?? []), { date, author, before, after }]);
      if (status.startsWith('R')) renamed.push([path, name]);
    }
    for (const [path, name] of renamed) names.set(path, name);
  }
  return changes;
}

/** The text of each object, read in one go: a large branch has thousands. */
function readObjects(names: Iterable<string>): Map<string, string> {
  const wanted = [...new Set(names)].filter((name) => !NOTHING.test(name));
  const texts = new Map<string, string>();
  if (wanted.length === 0) return texts;
  const result = Bun.spawnSync(['git', 'cat-file', '--batch'], { stdin: Buffer.from(`${wanted.join('\n')}\n`) });
  if (result.exitCode !== 0) throw new UsageError(`git cat-file failed: ${result.stderr.toString().trim()}`);
  let at = 0;
  for (const name of wanted) {
    const end = result.stdout.indexOf(10, at);
    const size = Number(result.stdout.subarray(at, end).toString().split(' ')[2]);
    if (!Number.isInteger(size)) throw new UsageError(`git has no content for ${name}.`);
    texts.set(name, result.stdout.subarray(end + 1, end + 1 + size).toString());
    at = end + 1 + size + 1;
  }
  return texts;
}

/**
 * What a branch adds to the check: a file whose code changed has an entry from that day or later, by who changed it. A
 * commit that changes only the header or the name needs none, and neither does one from before the file had a log.
 */
function branchFindings(base: string, paths: ReadonlySet<string>, reports: ReadonlyMap<string, Report>, settings: Settings): Finding[] {
  const from = git('merge-base', base, 'HEAD').trim();
  const since = git('log', '-1', '--format=%ad', '--date=short', from).trim();
  const changes = changesSince(from);
  const uncommitted = new Set([...list(git('diff', '--name-only', '--no-renames', 'HEAD')), ...list(git('ls-files', '--others', '--exclude-standard'))]);
  const touched = [...new Set([...changes.keys(), ...uncommitted])].filter((path) => paths.has(path) && languageOf(path)!.log && (reports.get(path)?.entries.length ?? 0) > 0);
  const texts = readObjects(touched.flatMap((path) => (changes.get(path) ?? []).flatMap(({ before, after }) => [before, after])));
  const findings: Finding[] = [];
  for (const path of touched) {
    const report = reports.get(path)!;
    const commits = changes.get(path) ?? [];
    const at = (object: string | undefined) => (object && texts.has(object) ? inspect(path, texts.get(object)!, settings) : null);
    let changed = commits.find(({ before, after }) => {
      const now = at(after);
      return now !== null && now.entries.length > 0 && at(before)?.body !== now.body;
    })?.date;
    if (uncommitted.has(path)) {
      const head = Bun.spawnSync(['git', 'show', `HEAD:${path}`]);
      if (head.exitCode !== 0 || inspect(path, head.stdout.toString(), settings).body !== report.body) changed = today();
    }
    const newest = report.entries.map(({ date }) => date).sort().at(-1)!;
    if (changed && newest < changed) findings.push({ path, rule: 'stale-log', line: 1, message: `the code changed on ${changed}, and the newest entry is from ${newest}` });

    const authors = new Set(commits.map(({ author }) => author));
    if (uncommitted.has(path)) authors.add(person());
    const old = commits.length > 0 ? at(commits.at(-1)!.before) : null;
    const known = new Set(old?.entries.map(({ date, author }) => `${date} ${author}`));
    for (const { date, author } of report.entries) {
      if (date < since || known.has(`${date} ${author}`) || authors.has(author.replace(/ & Claude$/, ''))) continue;
      findings.push({ path, rule: 'author', line: 1, message: `the entry of ${date} names ${author}, but the change is by ${[...authors].join(' and ')}` });
    }
  }
  return findings;
}

export function main(argv: readonly string[]): number {
  try {
    const args = [...argv];
    const at = args.indexOf('--base');
    const [, base] = at >= 0 ? args.splice(at, 2) : [];
    if (at >= 0 && (!base || base.startsWith('--'))) throw new UsageError('--base needs a branch or a commit, such as origin/main.');
    const apply = args.includes('--apply');
    const unknown = args.filter((argument) => argument !== '--apply');
    if (unknown.length > 0) throw new UsageError(`Unknown argument: ${unknown.join(' ')}`);
    if (!existsSync(SETTINGS)) throw new UsageError(`There is no ${SETTINGS} here. Run this from the root of the repository; if it has none, see materia-baseline/rules/source-headers.md.`);
    const settings = parseSettings(readFileSync(SETTINGS, 'utf8'));
    if (apply && git('rev-parse', '--is-shallow-repository').trim() === 'true') throw new UsageError('This clone is shallow, so git cannot say when a file was added. Run git fetch --unshallow first.');

    const excluded = settings.exclude.map((glob) => new Bun.Glob(glob));
    const all = [...new Set([...list(git('ls-files')), ...list(git('ls-files', '--others', '--exclude-standard'))])]
      .filter((path) => !path.startsWith('materia-baseline/') && !ELSEWHERE.test(path) && !excluded.some((glob) => glob.match(path)) && existsSync(path));
    const paths = new Set(all.filter((path) => languageOf(path)));
    const findings: Finding[] = [];
    const reports = new Map<string, Report>();
    let written = 0;

    for (const path of all) {
      const source = paths.has(path);
      if (!source && !METADATA.test(path)) continue;
      let text: string;
      try {
        text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(readFileSync(path));
      } catch {
        if (source) findings.push({ path, rule: 'encoding', line: 1, message: 'not UTF-8, so its header cannot be read' });
        continue;
      }
      if (source && text.trim() === '') continue;
      let current = text;
      if (apply) {
        let found: Origin | undefined;
        current = source ? fix(path, text, settings, () => (found ??= originOf(path))) : updateYears(text);
        if (current !== text) {
          writeFileSync(path, current);
          written++;
        }
      }
      if (source) {
        const report = inspect(path, current, settings);
        reports.set(path, report);
        findings.push(...report.findings);
      }
      if (updateYears(current) !== current && !findings.some((finding) => finding.path === path && ['years', 'license'].includes(finding.rule))) {
        const line = current.split('\n').findIndex((candidate) => updateYears(candidate) !== candidate);
        findings.push({ path, rule: 'years', line: line + 1, message: `a copyright line does not end with ${LAST_YEAR}` });
      }
    }
    if (base) findings.push(...branchFindings(base, paths, reports, settings));

    for (const { path, line, rule, message } of findings) console.error(`${path}:${line}  [${rule}] ${message}`);
    if (apply) console.log(`${written} files written.`);
    if (findings.length > 0) {
      console.error(`${findings.length} problems in ${new Set(findings.map(({ path }) => path)).size} files; ${paths.size} source files checked. The rules are in materia-baseline/rules/source-headers.md.${apply ? ' These need a person.' : ' --apply writes license blocks, years and first entries.'}`);
      return 1;
    }
    console.log(`The headers of ${paths.size} source files are right.`);
    return 0;
  } catch (error) {
    if (!(error instanceof UsageError)) throw error;
    console.error(error.message);
    return 2;
  }
}

if (import.meta.main) process.exit(main(process.argv.slice(2)));
