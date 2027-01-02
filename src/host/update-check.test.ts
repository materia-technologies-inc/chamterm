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

import { afterAll, expect, test } from 'bun:test';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { isNewer, latestRelease, newest } from './update-check.ts';

const folder = mkdtempSync(join(tmpdir(), 'chamterm-update-'));
afterAll(() => rmSync(folder, { recursive: true, force: true }));
const HOUR = 60 * 60 * 1000;
const START = Date.UTC(2027, 0, 1);

test('versions are compared by their numbers', () => {
  expect(isNewer('v1.10.0', '1.9.3')).toBe(true);
  expect(isNewer('2.0.0', '1.9.9')).toBe(true);
  expect(isNewer('v1.2.4', '1.2.3')).toBe(true);
  expect(isNewer('v1.2.3', '1.2.3')).toBe(false);
  expect(isNewer('v1.9.0', '1.10.0')).toBe(false);
});

test('a preview is older than its release, and only a preview is told of newer previews', () => {
  expect(isNewer('v1.0.0', '1.0.0-preview.2')).toBe(true);
  expect(isNewer('v1.1.0-preview.1', '1.0.0')).toBe(false);
  expect(isNewer('v1.0.0-preview.2', '1.0.0-preview.1')).toBe(true);
  expect(isNewer('v1.0.0-preview.10', '1.0.0-preview.9')).toBe(true);
  expect(isNewer('v1.0.0-preview.1', '1.0.0-preview.1')).toBe(false);
  expect(isNewer('v1.0.0-preview.1', '1.0.0-preview.2')).toBe(false);
  expect(isNewer('nightly', '1.0.0')).toBe(false);
});

test('the newest release is found in any order, whatever else is in the list', () => {
  const releases = ['v1.0.0-preview.9', 'nightly', 'v1.0.0-preview.10', 'v0.9.0', 'v1.0.0-preview.2'];
  expect(newest(releases, '1.0.0-preview.1')).toBe('v1.0.0-preview.10');
  expect(newest(releases, '0.8.0')).toBe('v0.9.0');
  expect(newest([...releases, 'v1.0.0'], '1.0.0-preview.1')).toBe('v1.0.0');
  expect(newest([], '1.0.0')).toBeNull();
});

test('GitHub is asked at most once a day, by all instances together', async () => {
  const file = join(folder, 'day.db');
  let asked = 0;
  const ask = async () => `v1.0.${++asked}`;
  expect(await latestRelease(file, START, ask)).toBe('v1.0.1');
  expect(await latestRelease(file, START + 23 * HOUR, ask)).toBe('v1.0.1');
  expect(asked).toBe(1);
  expect(await latestRelease(file, START + 24 * HOUR, ask)).toBe('v1.0.2');
  // Before the first has its answer.
  await Promise.all([1, 2, 3].map(() => latestRelease(file, START + 48 * HOUR, ask)));
  expect(asked).toBe(3);
});

test('a question that fails counts, and keeps the release known', async () => {
  const file = join(folder, 'fails.db');
  let asked = 0;
  const fail = async () => { asked++; throw new Error('offline'); };
  expect(await latestRelease(file, START, fail)).toBeNull();
  expect(await latestRelease(file, START + HOUR, fail)).toBeNull();
  expect(asked).toBe(1);
  await latestRelease(file, START + 24 * HOUR, async () => 'v1.0.0');
  expect(await latestRelease(file, START + 48 * HOUR, fail)).toBe('v1.0.0');
});

test('a clock that was ahead does not stop the check', async () => {
  const file = join(folder, 'clock.db');
  await latestRelease(file, START + 1000 * HOUR, async () => 'v1.0.0');
  expect(await latestRelease(file, START, async () => 'v1.0.1')).toBe('v1.0.1');
});
