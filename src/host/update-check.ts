/**
 * @license
 * Copyright 2026 - 2027 Materia Technologies, Inc.
 *
 * SPDX-License-Identifier: MIT
 */

/*
 *  2026-12-30  Mark Stega & Claude
 *              Created
 */

// The only module that may reach the network (requirements, section 5): with `check-for-updates = true` in the config file,
// off by default, it asks GitHub for the latest release at most once a day. It never downloads anything.
import { DatabaseSync } from 'node:sqlite';
import type { BrowserWindow } from 'electron';

const RELEASES = 'https://api.github.com/repos/materia-technologies-inc/chamterm/releases?per_page=30';
const DAY_MS = 24 * 60 * 60 * 1000;

/** How often an instance looks whether a day is over, or another instance has learned of a release. */
const LOOK_MS = 60 * 60 * 1000;

const VERSION = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$/;

/** Which of two versions is later, as a sort has it, by the rules of semver.org: a preview comes before its release. */
function compare(a: string, b: string): number {
  const [[, ...x], [, ...y]] = [VERSION.exec(a)!, VERSION.exec(b)!];
  for (const part of [0, 1, 2]) if (x[part] !== y[part]) return Number(x[part]) - Number(y[part]);
  if (x[3] === undefined || y[3] === undefined) return Number(x[3] === undefined) - Number(y[3] === undefined);
  const [p, q] = [x[3].split('.'), y[3].split('.')];
  for (let i = 0; i < Math.min(p.length, q.length); i++) {
    if (p[i] === q[i]) continue;
    const [m, n] = [/^\d+$/.test(p[i]!), /^\d+$/.test(q[i]!)];
    if (m && n) return Number(p[i]) - Number(q[i]);
    if (m !== n) return m ? -1 : 1;
    return p[i]! < q[i]! ? -1 : 1;
  }
  return p.length - q.length;
}

const isPreview = (version: string) => VERSION.exec(version)?.[4] !== undefined;

/** The newest of these releases for this ChamTerm; only a preview is told of previews (Mark). */
export function newest(releases: string[], own: string): string | null {
  return releases.filter((release) => VERSION.test(release) && (isPreview(own) || !isPreview(release))).sort(compare).at(-1) ?? null;
}

/** Whether a release is newer than this ChamTerm, and one to tell it of. */
export function isNewer(release: string, own: string): boolean {
  return VERSION.test(own) && newest([release], own) !== null && compare(release, own) > 0;
}

/** Asks GitHub for the tag of the newest release; null when it has none to tell. */
async function askGitHub(own: string): Promise<string | null> {
  const response = await fetch(RELEASES, {
    // GitHub answers no request without a user agent. Nothing else says who asks.
    headers: { 'Accept': 'application/vnd.github+json', 'User-Agent': 'ChamTerm' },
    redirect: 'error',
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) return null;
  const releases = await response.json() as { tag_name?: unknown }[];
  return newest(releases.map(({ tag_name: tag }) => String(tag)), own);
}

/**
 * The latest release known, after asking for it when nobody has for a day. All instances share the file, and SQLite lets
 * one at a time look and note the time, so that only one asks. A question that fails counts too.
 */
export async function latestRelease(file: string, now: number, ask: () => Promise<string | null>): Promise<string | null> {
  const store = new DatabaseSync(file, { timeout: 2000 });
  try {
    store.exec('BEGIN IMMEDIATE; CREATE TABLE IF NOT EXISTS latest (only INTEGER PRIMARY KEY CHECK (only = 1), asked INTEGER NOT NULL, release TEXT)');
    const known = store.prepare('SELECT asked, release FROM latest').get() as { asked: number; release: string | null } | undefined;
    // A time to come is from a clock that was wrong.
    const due = !known || now - known.asked >= DAY_MS || known.asked > now;
    if (due) store.prepare('INSERT INTO latest VALUES (1, ?, NULL) ON CONFLICT DO UPDATE SET asked = excluded.asked').run(now);
    store.exec('COMMIT');
    if (!due) return known.release;
    const release = await ask().catch(() => null);
    if (release === null) return known?.release ?? null;
    store.prepare('UPDATE latest SET release = ?').run(release);
    return release;
  } finally {
    store.close();
  }
}

/** Tells the page of a newer release while the option is on. `configured` takes the option, at the start and at each change. */
export function serveUpdateCheck(window: BrowserWindow, file: string, own: string): { configured(values: Record<string, unknown>): void } {
  const page = window.webContents;
  let on = false;
  let newer: string | null = null;
  const tell = (release: string | null) => {
    if (release === newer || page.isDestroyed()) return;
    newer = release;
    page.send('update:newer', newer);
  };
  async function look(): Promise<void> {
    if (!on) return;
    try {
      const release = await latestRelease(file, Date.now(), () => askGitHub(own));
      if (on) tell(release && isNewer(release, own) ? release.replace(/^v/, '') : null);
    } catch (error) {
      console.error(`chamterm: no check for updates: ${(error as Error).message}`);
    }
  }
  page.ipc.handle('update:newer', () => newer);
  const timer = setInterval(() => void look(), LOOK_MS);
  window.on('closed', () => clearInterval(timer));
  return {
    configured(values) {
      const wanted = values['check-for-updates'] === true;
      if (wanted === on) return;
      on = wanted;
      if (on) void look();
      else tell(null);
    },
  };
}
