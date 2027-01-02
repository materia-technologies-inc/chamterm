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
 * @fileoverview The order of baseline releases: 1.0.0-preview.1, 1.0.0-preview.2, 1.0.0, 1.1.0.
 */

const RELEASE = /^(\d+)\.(\d+)\.(\d+)(?:-preview\.(\d+))?$/;

/** Whether a name is a release's tag. */
export function isRelease(name: string): boolean {
  return RELEASE.test(name);
}

/** Below zero when `a` is the older release, above zero when it is the newer, zero when they are the same. */
export function compareReleases(a: string, b: string): number {
  const [left, right] = [a, b].map((release) => {
    const match = RELEASE.exec(release);
    if (!match) throw new Error(`'${release}' is not a baseline release.`);
    // A full release comes after its previews.
    return [match[1], match[2], match[3], match[4] ?? Number.MAX_SAFE_INTEGER].map(Number);
  }) as [number[], number[]];
  return left.map((part, i) => part - right[i]!).find((difference) => difference !== 0) ?? 0;
}
