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
 * @fileoverview Keeps an older copy of the baseline from moving a machine backward.
 *
 * Two repositories on one machine can hold different releases, and most tools are installed once per machine. The
 * bootstrap therefore records the release it set the machine up with, in ~/.materia/baseline-release, and a copy older
 * than that leaves the machine alone.
 *
 * A CI runner is different: it serves branches that hold different releases, and each needs exactly the versions it
 * pins. With --ci the bootstrap always sets the machine up, and records nothing.
 *
 * Run directly, it prints `full` or `repository-only`, for startup.ps1 and startup.sh.
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

import { compareReleases, isRelease } from '../releases.ts';

export type BootstrapScope = 'full' | 'repository-only';

export const MACHINE_RELEASE_FILE = join(homedir(), '.materia', 'baseline-release');
const MANIFEST = fileURLToPath(new URL('../../manifest.json', import.meta.url));

/** The release this copy is, or null in materia-baseline itself, which has no manifest. */
export function copiedRelease(manifest = MANIFEST): string | null {
  return existsSync(manifest) ? (JSON.parse(readFileSync(manifest, 'utf8')) as { release: string }).release : null;
}

/** The release the machine was last set up with, or null. */
export function machineRelease(file = MACHINE_RELEASE_FILE): string | null {
  return existsSync(file) ? readFileSync(file, 'utf8').trim() : null;
}

/** An unreleased copy, being worked on in materia-baseline, always sets the machine up. */
export function bootstrapScope(copy: string | null, machine: string | null): BootstrapScope {
  if (copy === null || machine === null || !isRelease(copy) || !isRelease(machine)) return 'full';
  return compareReleases(copy, machine) < 0 ? 'repository-only' : 'full';
}

/** Whether this run is for a CI runner. */
export const FOR_CI = process.argv.includes('--ci');

/** What this run of the bootstrap may change. */
export function currentScope(): BootstrapScope {
  return FOR_CI ? 'full' : bootstrapScope(copiedRelease(), machineRelease());
}

/** Records the release the machine is being set up with. */
export function recordMachineRelease(copy: string | null, file = MACHINE_RELEASE_FILE): void {
  if (copy === null) return;
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, `${copy}\n`);
}

if (import.meta.main) console.log(currentScope());
