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
 * @fileoverview The only way an agent creates a GitHub issue. Run it from the root of the repository:
 *
 *   bun materia-baseline/skills/repository-issue/scripts/file-issue.ts --list-values
 *   … --print-template bug
 *   … --title '<scope>: <symptom>' --type bug --area <area> --assignee <login> --body-file <path>
 *   … (the same) --commit --token <token>
 *   … --batch <plan.jsonl>                                     several issues, with one token
 *   … --comment-on <number> --body-file <path> [--commit]      add to an issue instead of filing a second one
 *   … --set-type --issue <number> --type <type>                finish an issue that was left without a type
 *
 * It files nothing without --commit and the token that the dry run printed. The token is a hash of everything that would
 * be published, so a draft that changed after a person approved it is refused.
 *
 * Exit codes: 0 done, or a clean dry run; 2 a mistake, nothing was touched; 3 already filed; 4 gh failed; 5 filed, but
 * without its type; 6 filed, but its number is not in the source document.
 */

import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import process from 'node:process';

import { annotate, approvalToken, buildIssue, type Issue, normalizeTitle } from './issue.ts';
import { BLOCKED_LABEL, bodyTemplate, isTypeKey, loadVocabulary, PRIORITIES, type TypeKey, TYPES, UsageError } from './taxonomy.ts';

export interface GhResult {
  readonly code: number;
  readonly stdout: string;
  readonly stderr: string;
}
/** Runs the GitHub CLI. `ownLogin` leaves out GH_TOKEN and GITHUB_TOKEN, so that gh uses the login it stored. */
export type Gh = (args: string[], ownLogin: boolean) => GhResult;

class ExitError extends Error {
  constructor(readonly code: number, message: string) {
    super(message);
  }
}

interface Hit {
  readonly number: number;
  readonly title: string;
  readonly url: string;
  readonly state: string;
}

const FLAGS = new Set(['list-values', 'commit', 'blocked', 'force', 'set-type']);
const VALUES = new Set(['print-template', 'title', 'type', 'area', 'source', 'priority', 'assignee', 'body-file', 'source-doc', 'anchor', 'batch', 'token', 'repo', 'comment-on', 'issue']);

function parseArgs(argv: readonly string[]) {
  const flags = new Set<string>();
  const values = new Map<string, string[]>();
  for (let i = 0; i < argv.length; i++) {
    const [, name = '', inline] = /^--([a-z-]+)(?:=([\s\S]*))?$/.exec(argv[i]!) ?? [];
    if (FLAGS.has(name) && inline === undefined) flags.add(name);
    else if (VALUES.has(name)) {
      const value = inline ?? argv[++i];
      if (value === undefined) throw new UsageError(`--${name} needs a value.`);
      values.set(name, [...(values.get(name) ?? []), value]);
    } else throw new UsageError(`Unknown argument: ${argv[i]}`);
  }
  return {
    has: (name: string) => flags.has(name) || values.has(name),
    one: (name: string) => values.get(name)?.at(-1),
    many: (name: string) => (values.get(name) ?? []).flatMap((value) => value.split(',')).map((value) => value.trim()).filter(Boolean)
  };
}

function readText(path: string, flag: string): string {
  try {
    return readFileSync(path, 'utf8');
  } catch {
    throw new UsageError(`Cannot read the ${flag} ${path}`);
  }
}

/** One JSON object per line, each naming the file that holds its body. */
function batchDrafts(path: string) {
  const lines = readText(path, '--batch').replace(/^\uFEFF/, '').split('\n').map((line) => line.trim()).filter(Boolean);
  if (lines.length === 0) throw new UsageError(`${path} has no entries.`);
  return lines.map((line, index) => {
    let entry: Record<string, unknown>;
    try {
      entry = JSON.parse(line) as Record<string, unknown>;
    } catch {
      throw new UsageError(`Line ${index + 1} of ${path} is not valid JSON.`);
    }
    const text = (key: string) => {
      const value = entry[key];
      if (value !== undefined && typeof value !== 'string') throw new UsageError(`"${key}" on line ${index + 1} of ${path} must be text.`);
      return value;
    };
    const list = (key: string) => {
      const value = entry[key] ?? [];
      if (!Array.isArray(value) || value.some((item) => typeof item !== 'string')) throw new UsageError(`"${key}" on line ${index + 1} of ${path} must be a list of text.`);
      return value as string[];
    };
    return {
      title: text('title') ?? '',
      type: text('type') ?? '',
      areas: list('areas'),
      sources: list('sources'),
      priority: text('priority'),
      blocked: entry.blocked === true,
      assignees: list('assignees'),
      rawBody: readText(text('body_file') ?? '', 'body_file'),
      sourceDoc: text('source_doc'),
      anchor: text('anchor')
    };
  });
}

function run(argv: readonly string[], runGh: Gh): number {
  const args = parseArgs(argv);
  const vocabulary = loadVocabulary();
  let ownLogin = false;
  const gh = (...command: string[]) => runGh(command, ownLogin);
  const ghText = (context: string, ...command: string[]) => {
    const result = gh(...command);
    if (result.code !== 0) throw new ExitError(4, `${context} failed.\n${result.stderr || result.stdout}`);
    return result.stdout;
  };
  const ghJson = <T>(context: string, ...command: string[]): T => {
    const output = ghText(context, ...command);
    try {
      return JSON.parse(output) as T;
    } catch {
      throw new ExitError(4, `${context} gave output that is not JSON.\n${output.slice(0, 400)}`);
    }
  };

  if (args.has('list-values')) {
    const list = (title: string, values: [string, string][]) => console.log(`${title}\n${values.map(([key, text]) => `  ${key.padEnd(18)} ${text}`).join('\n')}\n`);
    const described = (values: Record<string, { description: string }>) => Object.entries(values).map(([key, { description }]): [string, string] => [key, description]);
    list('--type, one:', Object.entries(TYPES).map(([key, { githubType }]) => [key, `GitHub issue type "${githubType}"`]));
    list('--area, at least one:', described(vocabulary.areas));
    if (Object.keys(vocabulary.sources).length > 0) list('--source, optional, who hit it:', described(vocabulary.sources));
    list('--priority, optional:', described(PRIORITIES));
    console.log(`--assignee, at least one GitHub login. There is no default: ask who owns it.\n--blocked adds the label "${BLOCKED_LABEL}".\n\nThere is no flag for any other label. Never invent one.`);
    return 0;
  }

  if (args.has('print-template')) {
    const type = args.one('print-template')!;
    if (!isTypeKey(type)) throw new UsageError(`Unknown type "${type}". There are: ${Object.keys(TYPES).join(', ')}`);
    console.log(bodyTemplate(type, vocabulary));
    return 0;
  }

  // The draft is checked before anything reaches the network.
  const commenting = args.has('comment-on');
  const typing = args.has('set-type');
  const batch = args.one('batch');
  let issues: Issue[] = [];
  if (!commenting && !typing) {
    if (batch === undefined && (!args.one('title') || !args.one('body-file'))) throw new UsageError('An issue needs --title, --type, --area, --assignee and --body-file. Start with --print-template <type>.');
    const drafts = batch !== undefined ? batchDrafts(batch) : [{
      title: args.one('title')!,
      type: args.one('type') ?? '',
      areas: args.many('area'),
      sources: args.many('source'),
      priority: args.one('priority'),
      blocked: args.has('blocked'),
      assignees: args.many('assignee'),
      rawBody: readText(args.one('body-file')!, '--body-file'),
      sourceDoc: args.one('source-doc'),
      anchor: args.one('anchor')
    }];
    issues = drafts.map((draft) => buildIssue(draft, vocabulary));
    if (new Set(issues.map((issue) => issue.fingerprint)).size < issues.length) throw new UsageError('Two entries of the batch have the same type and title.');
    for (const { sourceDoc, anchor } of issues) {
      if (sourceDoc && annotate(readText(sourceDoc, '--source-doc'), anchor!, 0, '') === null) throw new UsageError(`The anchor must be in ${sourceDoc} exactly once:\n${anchor}`);
    }
  }

  const named = args.one('repo');
  const { nameWithOwner: repository, visibility } = ghJson<{ nameWithOwner: string; visibility: string }>('Finding the repository', 'repo', 'view', ...(named ? [named] : []), '--json', 'nameWithOwner,visibility');
  const organization = repository.split('/')[0]!;
  const issueNumber = (flag: string) => {
    const value = args.one(flag) ?? '';
    if (!/^[1-9]\d*$/.test(value)) throw new UsageError(`--${flag} needs an issue's number.`);
    return Number(value);
  };

  if (commenting) {
    const number = issueNumber('comment-on');
    const file = args.one('body-file');
    if (!file) throw new UsageError('--comment-on needs --body-file.');
    const text = readText(file, '--body-file');
    if (!args.has('commit')) {
      console.log(`DRY RUN  nothing was posted. This would be a comment on #${number} of ${repository} (${visibility}):\n\n${text.trimEnd()}\n\nShow it to the person. Only if they approve, run the same command with --commit.`);
      return 0;
    }
    console.log(`COMMENT  ${ghText(`Commenting on #${number}`, 'issue', 'comment', String(number), '--repo', repository, '--body-file', file)}`);
    return 0;
  }

  // A token in the environment, such as a CI job's, often cannot read the organization's issue types; gh's own login may.
  const typesPath = `orgs/${organization}/issue-types`;
  if (gh('api', typesPath).code !== 0) ownLogin = true;
  const available = ghJson<{ name: string; node_id: string; is_enabled: boolean }[]>(`Reading the issue types of ${organization} (try: gh auth refresh -s read:org)`, 'api', typesPath);
  const typeIds = new Map(available.filter((type) => type.is_enabled).map((type) => [type.name, type.node_id]));
  const setType = (number: number, type: TypeKey): boolean => {
    const { githubType } = TYPES[type];
    const node = gh('issue', 'view', String(number), '--repo', repository, '--json', 'id', '-q', '.id');
    const query = 'mutation($id: ID!, $type: ID!) { updateIssue(input: { id: $id, issueTypeId: $type }) { issue { issueType { name } } } }';
    const result = node.code === 0 ? gh('api', 'graphql', '-f', `query=${query}`, '-f', `id=${node.stdout}`, '-f', `type=${typeIds.get(githubType)}`, '-q', '.data.updateIssue.issue.issueType.name') : node;
    if (result.code === 0 && result.stdout === githubType) {
      console.log(`TYPE-SET #${number} ${githubType}`);
      return true;
    }
    console.error(`FAILED   #${number} has no type yet. Finish it with: --set-type --issue ${number} --type ${type}\n${result.stderr || result.stdout}`);
    return false;
  };
  const requireType = (type: TypeKey) => {
    if (!typeIds.has(TYPES[type].githubType)) throw new UsageError(`${organization} has no issue type "${TYPES[type].githubType}". An administrator adds it at https://github.com/organizations/${organization}/settings/issue-types`);
  };

  if (typing) {
    const type = args.one('type') ?? '';
    if (!isTypeKey(type)) throw new UsageError(`--set-type needs --type, one of: ${Object.keys(TYPES).join(', ')}`);
    requireType(type);
    return setType(issueNumber('issue'), type) ? 0 : 5;
  }

  issues.forEach((issue) => requireType(issue.type));
  const labels = new Set(ghJson<{ name: string }[]>('Reading the labels', 'label', 'list', '--repo', repository, '--limit', '1000', '--json', 'name').map((label) => label.name));
  const missing = [...new Set(issues.flatMap((issue) => issue.labels))].filter((label) => !labels.has(label));
  if (missing.length > 0) throw new UsageError(`${repository} has no label ${missing.join(', ')}. A person creates labels, with:\n  bun materia-baseline/skills/repository-issue/scripts/ensure-labels.ts`);

  const search = (query: string) => ghJson<Hit[]>('Searching for duplicates', 'issue', 'list', '--repo', repository, '--state', 'all', '--limit', '10', '--search', query, '--json', 'number,title,url,state');
  const found = issues.map((issue) => {
    const words = issue.title.toLowerCase().split(/[^a-z0-9-]+/).filter((word) => word.length >= 4).slice(0, 5);
    const similar = words.length > 0 ? search(`${words.join(' ')} in:title`) : [];
    const same = [...search(`"fingerprint=${issue.fingerprint}" in:body`), ...similar.filter((hit) => normalizeTitle(hit.title) === normalizeTitle(issue.title))];
    return { same: same[0], similar: similar.filter((hit) => !same.some(({ number }) => number === hit.number)) };
  });
  const token = approvalToken(repository, issues);

  if (!args.has('commit')) {
    issues.forEach((issue, index) => {
      const { same, similar } = found[index]!;
      console.log(`PLAN     ${issue.title}`);
      console.log(`PLAN     repository=${repository} (${visibility}) type=${TYPES[issue.type].githubType} labels=${issue.labels.join(',')} assignees=${issue.assignees.join(',')}`);
      if (issue.sourceDoc) console.log(`PLAN     the number is written into ${issue.sourceDoc}`);
      if (same) console.log(`DUPE     ALREADY FILED as #${same.number} (${same.state}) ${same.url}. Use --comment-on ${same.number} to add to it.`);
      for (const hit of similar) console.log(`DUPE     possibly related: #${hit.number} (${hit.state}) ${hit.title}`);
      if (!same && similar.length === 0) console.log('DUPE     none found by fingerprint or by the words of the title');
      console.log(`\n──── BODY: ${issue.title} ────\n${issue.body.trimEnd()}\n${'─'.repeat(78)}\n`);
    });
    if (visibility === 'PUBLIC') console.log(`PUBLIC   Anyone can read issues in ${repository}. Check for customers' names, secrets and private details.\n`);
    console.log(`DRY RUN  nothing was filed.\napproval-token: ${token}\n\nSTOP. Show all of this to the person, the body included, and wait. Only if they approve, run the same command with:\n  --commit --token ${token}`);
    return 0;
  }

  if (args.one('token') !== token) throw new UsageError('The token is not for this content: it changed after the dry run, or there was none. Run the dry run again and show the person the new one.');
  // A batch that failed partway is run again as it was, and passes over what it filed. A single issue is a mistake.
  if (batch === undefined && found[0]!.same && !args.has('force')) throw new ExitError(3, `Already filed as #${found[0]!.same.number}. Add to it with: --comment-on ${found[0]!.same.number} --body-file <path>`);

  let exit = 0;
  let created = 0;
  let passed = 0;
  issues.forEach((issue, index) => {
    const same = found[index]!.same;
    let number = same?.number;
    let url = same?.url;
    if (same && batch !== undefined) {
      console.log(`SKIP     #${same.number} is already filed: ${issue.title}`);
      passed++;
    } else {
      const directory = mkdtempSync(join(tmpdir(), 'repository-issue-'));
      try {
        const file = join(directory, 'body.md');
        writeFileSync(file, issue.body);
        const result = gh('issue', 'create', '--repo', repository, '--title', issue.title, '--body-file', file, ...issue.labels.flatMap((label) => ['--label', label]), ...issue.assignees.flatMap((login) => ['--assignee', login]));
        url = result.stdout.match(/https:\/\/\S+\/issues\/\d+/)?.[0];
        if (result.code !== 0 || !url) {
          console.error(`FAILED   ${issue.title}\n${result.stderr || result.stdout}`);
          exit = 4;
          return;
        }
      } finally {
        rmSync(directory, { recursive: true, force: true });
      }
      number = Number(url.split('/').at(-1));
      created++;
      console.log(`CREATED  #${number} ${url}`);
      if (!setType(number, issue.type)) exit ||= 5;
    }
    if (issue.sourceDoc) {
      try {
        // Read again: an earlier entry of the batch may have changed the same document.
        const text = readFileSync(issue.sourceDoc, 'utf8');
        const annotated = annotate(text, issue.anchor!, number!, url!);
        if (annotated === null) throw new Error('the anchor is no longer there exactly once');
        if (annotated !== text) writeFileSync(issue.sourceDoc, annotated);
        console.log(`WROTE    #${number} into ${issue.sourceDoc}`);
      } catch (error) {
        console.error(`FAILED   #${number} is not in ${issue.sourceDoc}: ${error instanceof Error ? error.message : error}`);
        exit ||= 6;
      }
    }
  });
  console.log(`DONE     ${created} created, ${passed} already filed, ${issues.length - created - passed} failed`);
  return exit;
}

export function main(argv: readonly string[], gh: Gh): number {
  try {
    return run(argv, gh);
  } catch (error) {
    if (!(error instanceof UsageError || error instanceof ExitError)) throw error;
    console.error(`ERROR    ${error.message}`);
    return error instanceof ExitError ? error.code : 2;
  }
}

export const runGh: Gh = (args, ownLogin) => {
  const env = { ...process.env };
  if (ownLogin) {
    delete env.GH_TOKEN;
    delete env.GITHUB_TOKEN;
  }
  try {
    const { exitCode, stdout, stderr } = Bun.spawnSync(['gh', ...args], { env });
    return { code: exitCode, stdout: stdout.toString().trim(), stderr: stderr.toString().trim() };
  } catch {
    return { code: 127, stdout: '', stderr: 'Cannot run gh, the GitHub CLI. It must be installed and on the PATH.' };
  }
};

if (import.meta.main) process.exit(main(process.argv.slice(2), runGh));
