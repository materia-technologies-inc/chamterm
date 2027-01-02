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

/**
 * @fileoverview Finds, and when told to deletes, the .NET SDKs and Playwright browsers that newer pins have superseded.
 * startup.sh runs it after the tools are checked, from the repository's root. macOS and Linux only.
 *
 * A path is removed only when it can be shown to be superseded:
 *
 *   .NET SDK      not pinned, and a pinned SDK of the same major is newer
 *   runtime/pack  no kept SDK names its version, no workload record names a kept SDK's feature band, and the runtime a
 *                 kept SDK bundles is newer and of the same major
 *   Playwright    its revision belongs neither to the Playwright this repository locks nor to any playwright-core on
 *                 disk, which Playwright's own .links name, so another repository's browsers stay
 *
 * Anything else stays: a layout it does not recognize, a .NET root outside the home directory, sdk-manifests (a
 * prerelease SDK resolves manifests from older preview bands), host/fxr and templates.
 *
 * MATERIA_PRUNE_TOOLCHAINS is dry-run, delete or off. Unset, the first line of ~/.materia/prune-toolchains is read. The
 * default is a dry run. It never fails its caller: every error is a warning, and the exit code is 0.
 */

import { type Dirent, readFileSync } from 'node:fs';
import { lstat, readdir, readFile, realpath, rm } from 'node:fs/promises';
import { homedir } from 'node:os';
import process from 'node:process';

import { loadToolchainConfig, requiredDotnetSdks } from './environment-utilities.ts';

export type PruneMode = 'dry-run' | 'delete' | 'off';

export interface PruneInputs {
  home: string;
  platform: string;
  /** Exact pinned .NET SDK versions. */
  dotnetSdks: string[];
  /** Absent: .NET is not pruned. */
  dotnetRoot?: string;
  /** Absent: Playwright is not pruned, since no pin can be read. */
  repoRoot?: string;
  playwrightBrowsersPath?: string;
}

export interface PruneCandidate {
  category: '.NET' | 'Playwright';
  path: string;
  bytes: number;
  reason: string;
  /** Goes with the candidate before it, as a pack's workload record does: a later run would not find it alone. */
  withPrevious?: boolean;
}

export interface PrunePlan {
  candidates: PruneCandidate[];
  notes: string[];
}

export const MARKER_RELATIVE_PATH = '.materia/prune-toolchains';
const MODES: readonly PruneMode[] = ['dry-run', 'delete', 'off'];

// ── Versions ────────────────────────────────────────────────────────────────

const VERSION = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$/;
const VERSION_IN_TEXT = /\b\d+\.\d+\.\d+(?:-[0-9A-Za-z][0-9A-Za-z.-]*[0-9A-Za-z])?\b/g;

export function isVersion(value: string): boolean {
  return VERSION.test(value);
}

function major(version: string): number {
  return Number(VERSION.exec(version)![1]);
}

/** Semantic-version order, prerelease identifiers included (preview < rc < release). */
export function compareVersions(a: string, b: string): number {
  const pa = VERSION.exec(a)!;
  const pb = VERSION.exec(b)!;
  for (let i = 1; i <= 3; i++) {
    const d = Number(pa[i]) - Number(pb[i]);
    if (d !== 0) return d;
  }
  const preA = pa[4];
  const preB = pb[4];
  if (preA === undefined || preB === undefined) {
    return preA === preB ? 0 : preA === undefined ? 1 : -1;
  }
  const ia = preA.split('.');
  const ib = preB.split('.');
  for (let i = 0; i < Math.max(ia.length, ib.length); i++) {
    if (ia[i] === undefined) return -1;
    if (ib[i] === undefined) return 1;
    const [x, y] = [ia[i]!, ib[i]!];
    const na = /^\d+$/.test(x);
    const nb = /^\d+$/.test(y);
    if (na && nb) {
      const d = Number(x) - Number(y);
      if (d !== 0) return d;
    } else if (na !== nb) {
      return na ? -1 : 1;
    } else if (x !== y) {
      return x < y ? -1 : 1;
    }
  }
  return 0;
}

/** The SDK feature band a workload record names: 10.0.401 -> 10.0.400, 11.0.100-rc.1.x -> 11.0.100-rc.1. */
export function sdkFeatureBand(sdkVersion: string): string {
  const m = /^(\d+)\.(\d+)\.(\d+)(?:-([A-Za-z]+)\.(\d+))?/.exec(sdkVersion);
  if (!m) return sdkVersion;
  const band = `${m[1]}.${m[2]}.${Math.floor(Number(m[3]) / 100) * 100}`;
  return m[4] ? `${band}-${m[4]}.${m[5]}` : band;
}

/** True when a version of the same major in `referenced` is newer than `version`. */
function supersededBy(version: string, referenced: Iterable<string>): string | undefined {
  let newest: string | undefined;
  for (const r of referenced) {
    if (isVersion(r) && major(r) === major(version) && compareVersions(r, version) > 0) {
      if (newest === undefined || compareVersions(r, newest) > 0) newest = r;
    }
  }
  return newest;
}

// ── Filesystem ──────────────────────────────────────────────────────────────

async function isRealDirectory(path: string): Promise<boolean> {
  try {
    const info = await lstat(path);
    return info.isDirectory();
  } catch {
    return false;
  }
}

async function exists(path: string): Promise<boolean> {
  try {
    await lstat(path);
    return true;
  } catch {
    return false;
  }
}

function entries(path: string): Promise<Dirent[]> {
  return readdir(path, { withFileTypes: true });
}

async function childDirectories(path: string): Promise<string[]> {
  const names: string[] = [];
  for (const entry of await entries(path)) {
    if (entry.isDirectory()) names.push(entry.name);
  }
  return names.sort();
}

/** Bytes on disk, never following a symlink. */
export async function diskBytes(path: string): Promise<number> {
  const info = await lstat(path);
  let total = info.blocks === undefined ? info.size : info.blocks * 512;
  if (info.isDirectory()) {
    for (const entry of await entries(path)) {
      total += await diskBytes(`${path}/${entry.name}`);
    }
  }
  return total;
}

async function realPath(path: string): Promise<string> {
  return (await realpath(path)).replace(/\/+$/, '');
}

function inside(child: string, parent: string): boolean {
  return child === parent || child.startsWith(`${parent}/`);
}

export function formatBytes(bytes: number): string {
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(2)} GiB`;
  if (bytes >= 1024 ** 2) return `${(bytes / 1024 ** 2).toFixed(1)} MiB`;
  return `${(bytes / 1024).toFixed(1)} KiB`;
}

// ── .NET ────────────────────────────────────────────────────────────────────

const PRUNED_FRAMEWORKS = ['Microsoft.NETCore.App', 'Microsoft.AspNetCore.App'];

async function planDotnet(inputs: PruneInputs, plan: PrunePlan): Promise<void> {
  if (!inputs.dotnetRoot) {
    plan.notes.push('.NET: skipped — no .NET root was given');
    return;
  }
  if (!(await isRealDirectory(inputs.dotnetRoot))) {
    plan.notes.push(`.NET: skipped — ${inputs.dotnetRoot} is not a directory`);
    return;
  }
  const root = await realPath(inputs.dotnetRoot);
  const home = await realPath(inputs.home);
  if (!inside(root, home) || root === home) {
    plan.notes.push(`.NET: skipped — ${root} is outside the home directory, and a machine-wide root is never pruned`);
    return;
  }
  if (!(await exists(`${root}/dotnet`)) || !(await isRealDirectory(`${root}/sdk`)) || !(await isRealDirectory(`${root}/shared/Microsoft.NETCore.App`))) {
    plan.notes.push(`.NET: skipped — ${root} does not have the layout of a .NET root (dotnet, sdk/, shared/Microsoft.NETCore.App/)`);
    return;
  }

  const pinned = new Set(inputs.dotnetSdks);
  const installedSdks = (await childDirectories(`${root}/sdk`)).filter(isVersion);
  const missing = inputs.dotnetSdks.filter((v) => !installedSdks.includes(v));
  if (missing.length > 0) {
    plan.notes.push(`.NET: skipped — pinned SDK(s) ${missing.join(', ')} are not installed in ${root}`);
    return;
  }

  // SDKs.
  const keptSdks = installedSdks.filter((v) => pinned.has(v) || !supersededBy(v, pinned));
  for (const sdk of installedSdks) {
    if (keptSdks.includes(sdk)) continue;
    const path = `${root}/sdk/${sdk}`;
    plan.candidates.push({
      category: '.NET',
      path,
      bytes: await diskBytes(path),
      reason: `SDK not pinned; superseded by pinned ${supersededBy(sdk, pinned)}`,
    });
  }

  // Every version string a kept SDK names: the runtime it runs on, the runtime and
  // packs it targets. A kept SDK with no bundled-versions file is a layout this
  // script does not know, so the runtimes and packs are then left alone.
  //
  // Only the runtime each kept SDK bundles can SUPERSEDE a version: the full set of
  // version strings also holds Windows SDK numbers and the like (10.0.26100), which
  // would otherwise make a runtime newer than any SDK's look superseded.
  const referenced = new Set<string>();
  const bundled = new Set<string>();
  for (const sdk of keptSdks) {
    const props = `${root}/sdk/${sdk}/Microsoft.NETCoreSdk.BundledVersions.props`;
    const runtime = (await exists(props)) ? /<BundledNETCoreAppPackageVersion>\s*([^<\s]+)\s*</.exec(await readFile(props, 'utf8'))?.[1] : undefined;
    if (!runtime || !isVersion(runtime)) {
      plan.notes.push(`.NET: runtimes and packs skipped — ${props} is missing or names no bundled runtime, so what SDK ${sdk} references is unknown`);
      return;
    }
    bundled.add(runtime);
    const sources = [props];
    for (const entry of await entries(`${root}/sdk/${sdk}`)) {
      if (entry.isFile() && entry.name.endsWith('.runtimeconfig.json')) sources.push(`${root}/sdk/${sdk}/${entry.name}`);
    }
    for (const source of sources) {
      for (const match of (await readFile(source, 'utf8')).matchAll(VERSION_IN_TEXT)) referenced.add(match[0]);
    }
  }
  const keptBands = new Set(keptSdks.map(sdkFeatureBand));

  const removable = (version: string): string | undefined => isVersion(version) && !referenced.has(version) ? supersededBy(version, bundled) : undefined;

  for (const framework of PRUNED_FRAMEWORKS) {
    const dir = `${root}/shared/${framework}`;
    if (!(await isRealDirectory(dir))) continue;
    for (const version of await childDirectories(dir)) {
      const newer = removable(version);
      if (!newer) continue;
      const path = `${dir}/${version}`;
      plan.candidates.push({ category: '.NET', path, bytes: await diskBytes(path), reason: `runtime no kept SDK references; superseded by ${newer}` });
    }
  }

  if (await isRealDirectory(`${root}/packs`)) {
    const records = `${root}/metadata/workloads/InstalledPacks/v1`;
    for (const pack of await childDirectories(`${root}/packs`)) {
      for (const version of await childDirectories(`${root}/packs/${pack}`)) {
        const newer = removable(version);
        if (!newer) continue;
        // A workload record naming a kept SDK's band means that SDK installed this pack.
        const recordDir = `${records}/${pack}/${version}`;
        const bands = (await isRealDirectory(recordDir)) ? [...(await listNames(recordDir))] : [];
        if (bands.some((band) => keptBands.has(band))) continue;
        const path = `${root}/packs/${pack}/${version}`;
        plan.candidates.push({ category: '.NET', path, bytes: await diskBytes(path), reason: `pack no kept SDK references; superseded by ${newer}` });
        if (bands.length > 0) {
          plan.candidates.push({
            category: '.NET',
            path: recordDir,
            bytes: await diskBytes(recordDir),
            reason: `workload record of the pack above (bands ${bands.join(', ')}, none installed)`,
            withPrevious: true,
          });
        }
      }
    }
  }

  plan.notes.push(`.NET: keeping SDKs ${keptSdks.join(', ')} in ${root}`);
}

async function listNames(path: string): Promise<string[]> {
  return (await readdir(path)).sort();
}

// ── Playwright ──────────────────────────────────────────────────────────────

interface BrowsersJson {
  browsers: Array<{ name: string; revision: string; revisionOverrides?: Record<string, string> }>;
}

function defaultBrowsersPath(inputs: PruneInputs): string {
  if (inputs.platform === 'darwin') return `${inputs.home}/Library/Caches/ms-playwright`;
  return `${process.env.XDG_CACHE_HOME || `${inputs.home}/.cache`}/ms-playwright`;
}

async function pinnedPlaywrightVersions(repoRoot: string): Promise<string[]> {
  const versions = new Set<string>();
  const lockfiles = [`${repoRoot}/pnpm-lock.yaml`];
  for (const dir of await childDirectories(repoRoot)) {
    if (dir !== 'node_modules' && !dir.startsWith('.')) lockfiles.push(`${repoRoot}/${dir}/pnpm-lock.yaml`);
  }
  for (const lockfile of lockfiles) {
    if (!(await exists(lockfile))) continue;
    for (const match of (await readFile(lockfile, 'utf8')).matchAll(/^ {2}'?playwright-core@(\d+\.\d+\.\d+[0-9A-Za-z.-]*)'?:/gm)) {
      versions.add(match[1]!);
    }
  }
  return [...versions].sort(compareVersions);
}

async function readPackage(packageDir: string): Promise<{ version: string; browsers: BrowsersJson } | undefined> {
  try {
    const version = JSON.parse(await readFile(`${packageDir}/package.json`, 'utf8')).version;
    const browsers = JSON.parse(await readFile(`${packageDir}/browsers.json`, 'utf8')) as BrowsersJson;
    if (typeof version !== 'string' || !Array.isArray(browsers.browsers)) return undefined;
    return { version, browsers };
  } catch {
    return undefined;
  }
}

function directoryName(browserName: string, revision: string): string {
  return `${browserName.replace(/-/g, '_')}-${revision}`;
}

async function planPlaywright(inputs: PruneInputs, plan: PrunePlan): Promise<void> {
  const browsersPath = inputs.playwrightBrowsersPath || defaultBrowsersPath(inputs);
  if (!(await isRealDirectory(browsersPath))) {
    plan.notes.push(`Playwright: nothing to do — ${browsersPath} does not exist`);
    return;
  }
  if (!inputs.repoRoot) {
    plan.notes.push('Playwright: skipped — no repository, so the pinned Playwright version is unknown');
    return;
  }
  const pinned = await pinnedPlaywrightVersions(inputs.repoRoot);
  if (pinned.length === 0) {
    plan.notes.push('Playwright: skipped — no playwright-core version found in any pnpm-lock.yaml');
    return;
  }

  // Every playwright-core still on disk, found through Playwright's own .links
  // (one file per package that installed browsers here, holding its path), plus
  // the repository's own install.
  const packages = new Map<string, BrowsersJson>();
  const live: BrowsersJson[] = [];
  const candidatesDirs = pinned.map((v) => `${inputs.repoRoot}/node_modules/.pnpm/playwright-core@${v}/node_modules/playwright-core`);
  if (await isRealDirectory(`${browsersPath}/.links`)) {
    for (const link of await listNames(`${browsersPath}/.links`)) {
      try {
        candidatesDirs.push((await readFile(`${browsersPath}/.links/${link}`, 'utf8')).trim());
      } catch { /* an unreadable link proves nothing */ }
    }
  }
  for (const dir of candidatesDirs) {
    const pkg = await readPackage(dir);
    if (!pkg) continue;
    live.push(pkg.browsers);
    if (pinned.includes(pkg.version)) packages.set(pkg.version, pkg.browsers);
  }
  const unresolved = pinned.filter((v) => !packages.has(v));
  if (unresolved.length > 0) {
    plan.notes.push(`Playwright: skipped — no browsers.json found for pinned playwright-core ${unresolved.join(', ')}, so its revisions cannot be proven`);
    return;
  }

  const keep = new Set<string>();
  const families = new Set<string>();
  for (const json of live) {
    for (const browser of json.browsers) {
      families.add(browser.name.replace(/-/g, '_'));
      keep.add(directoryName(browser.name, browser.revision));
      for (const revision of Object.values(browser.revisionOverrides ?? {})) keep.add(directoryName(browser.name, revision));
    }
  }

  for (const name of await childDirectories(browsersPath)) {
    const m = /^([a-z_]+)-(\d+)$/.exec(name);
    if (!m || !families.has(m[1]!) || keep.has(name)) continue;
    const path = `${browsersPath}/${name}`;
    plan.candidates.push({
      category: 'Playwright',
      path,
      bytes: await diskBytes(path),
      reason: `revision used by neither pinned Playwright ${pinned.join(', ')} nor any playwright-core on disk`,
    });
  }
  plan.notes.push(`Playwright: keeping revisions of ${pinned.join(', ')} and of ${live.length} playwright-core package(s) on disk`);
}

// ── Plan, execute, report ───────────────────────────────────────────────────

export async function planPrune(inputs: PruneInputs, warn: (line: string) => void = console.warn): Promise<PrunePlan> {
  const plan: PrunePlan = { candidates: [], notes: [] };
  for (const [name, step] of [['.NET', planDotnet], ['Playwright', planPlaywright]] as const) {
    const before = plan.candidates.length;
    try {
      await step(inputs, plan);
    } catch (error) {
      // A category that fails part-way plans nothing at all.
      plan.candidates.length = before;
      warn(`[WARN] [PRUNE] ${name}: planning failed, nothing will be removed for it: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  return plan;
}

export async function executePlan(
  plan: PrunePlan,
  mode: PruneMode,
  log: (line: string) => void = console.log,
  warn: (line: string) => void = console.warn,
  /** After this time, in Date.now()'s milliseconds, no further removal starts. */
  deadline = Infinity,
): Promise<{ removedBytes: number; failures: number }> {
  let removedBytes = 0;
  let failures = 0;
  let left = 0;
  for (const note of plan.notes) log(`[PRUNE] ${note}`);
  for (const c of plan.candidates) {
    if (mode !== 'delete') {
      log(`[PRUNE] would remove ${formatBytes(c.bytes).padStart(10)}  ${c.path}  (${c.reason})`);
      continue;
    }
    if (left > 0 || (Date.now() >= deadline && !c.withPrevious)) {
      left++;
      continue;
    }
    try {
      await rm(c.path, { recursive: true });
      removedBytes += c.bytes;
      log(`[PRUNE] removed      ${formatBytes(c.bytes).padStart(10)}  ${c.path}  (${c.reason})`);
    } catch (error) {
      failures++;
      warn(`[WARN] [PRUNE] could not remove ${c.path}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  const planned = plan.candidates.reduce((sum, c) => sum + c.bytes, 0);
  if (mode === 'delete') {
    log(`[PRUNE] removed ${formatBytes(removedBytes)} in ${plan.candidates.length - failures - left} path(s)${failures ? `; ${failures} failed` : ''}${left ? `; ${left} left for the next run, for lack of time` : ''}`);
  } else {
    log(`[PRUNE] dry run: ${plan.candidates.length} path(s), ${formatBytes(planned)}, would be removed. Nothing was deleted.`);
    if (plan.candidates.length > 0) {
      log(`[PRUNE] to delete: MATERIA_PRUNE_TOOLCHAINS=delete, or 'delete' in ~/${MARKER_RELATIVE_PATH}`);
    }
  }
  return { removedBytes, failures };
}

/** The environment variable wins; otherwise the marker file; otherwise a dry run. */
export function resolveMode(env: string | undefined, home: string, warn: (line: string) => void = console.warn): { mode: PruneMode; source: string } {
  const parse = (raw: string, source: string) => {
    const value = raw.trim().toLowerCase();
    if ((MODES as readonly string[]).includes(value)) return { mode: value as PruneMode, source };
    warn(`[WARN] [PRUNE] ${source} is '${raw.trim()}', not one of ${MODES.join(', ')}; using dry-run`);
    return { mode: 'dry-run' as PruneMode, source };
  };
  if (env !== undefined && env.trim() !== '') return parse(env, 'MATERIA_PRUNE_TOOLCHAINS');
  try {
    const first = readFileSync(`${home}/${MARKER_RELATIVE_PATH}`, 'utf8').split('\n')[0]!;
    return parse(first, `~/${MARKER_RELATIVE_PATH}`);
  } catch {
    return { mode: 'dry-run', source: 'default' };
  }
}

async function main(deadline: number): Promise<void> {
  const home = homedir();
  const { mode, source } = resolveMode(process.env.MATERIA_PRUNE_TOOLCHAINS, home);
  console.log(`[PRUNE] mode: ${mode} (from ${source})`);
  if (mode === 'off') return;

  const browsers = process.env.PLAYWRIGHT_BROWSERS_PATH;
  const plan = await planPrune({
    home,
    platform: process.platform,
    dotnetSdks: requiredDotnetSdks(loadToolchainConfig().dotnet),
    dotnetRoot: process.env.DOTNET_ROOT || undefined,
    repoRoot: process.cwd(),
    // '0' keeps browsers inside each package; the default cache is then pruned as usual.
    playwrightBrowsersPath: browsers && browsers !== '0' ? browsers : undefined,
  });
  await executePlan(plan, mode, console.log, console.warn, deadline);
}

/** Rejects when `work` takes longer than `limitMs`. */
export async function withTimeLimit<T>(work: Promise<T>, limitMs: number): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const limit = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`it took longer than ${limitMs / 1000} seconds`)), limitMs);
  });
  try {
    return await Promise.race([work, limit]);
  } finally {
    clearTimeout(timer);
  }
}

if (import.meta.main) {
  try {
    // A disk that stops answering must not hold up the setup, or a runner's start. The exit below ends what still runs,
    // so no removal starts in the last five minutes: one cut short would leave part of an SDK.
    await withTimeLimit(main(Date.now() + 10 * 60_000), 15 * 60_000);
  } catch (error) {
    console.warn(`[WARN] [PRUNE] pruning failed and was skipped: ${error instanceof Error ? error.message : String(error)}`);
  }
  process.exit(0);
}
