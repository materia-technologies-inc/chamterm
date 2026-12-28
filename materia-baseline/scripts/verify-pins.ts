/**
 * Copyright 2026 Materia Technologies, Inc.
 * SPDX-License-Identifier: MIT
 */

/**
 * @fileoverview Checks that every file that names a tool's version for someone without the bootstrap, such as an
 * outside contributor or a hosted service, names the version toolchain.jsonc pins.
 *
 * Run from the root of a repository: bun materia-baseline/scripts/verify-pins.ts
 */

import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { basename } from 'node:path';
import process from 'node:process';

import { loadToolchainConfig, type ToolchainConfig } from './bootstrap-environment/environment-utilities.ts';

type Pins = Pick<ToolchainConfig, 'bun' | 'node' | 'pnpm' | 'rust'>;

/** The versions one file names that are not the pins, as sentences. A file of another kind names none. */
export function pinProblems(path: string, text: string, pins: Pins): string[] {
  const expect = (what: string, found: string | undefined, pin: string) => found === undefined || found === pin ? [] : [`${path}: ${what} is ${found}, and the pin is ${pin}`];
  switch (basename(path)) {
    case '.node-version':
    case '.nvmrc':
      return expect('Node', text.trim().replace(/^v/, ''), pins.node);
    case 'rust-toolchain.toml':
      return expect('Rust', /^\s*channel\s*=\s*"([^"]*)"/m.exec(text)?.[1], pins.rust);
    case 'package.json': {
      const json = JSON.parse(text.replace(/^\uFEFF/, '')) as { packageManager?: string } & Record<string, Record<string, string> | undefined>;
      const bunTypes = ['dependencies', 'devDependencies'].map((block) => json[block]?.['@types/bun']).find((version) => version);
      // A packageManager may carry the archive's hash after a plus sign.
      return [...expect('packageManager', json.packageManager?.split('+')[0], `pnpm@${pins.pnpm}`), ...expect('@types/bun', bunTypes, pins.bun)];
    }
    default:
      return [];
  }
}

if (import.meta.main) {
  const listing = spawnSync('git', ['ls-files', '-z'], { encoding: 'utf8', maxBuffer: 1 << 28 });
  if (listing.status !== 0) {
    console.error(`git ls-files failed: ${listing.stderr}`);
    process.exit(1);
  }
  const pins = loadToolchainConfig();
  const problems = listing.stdout.split('\0').filter((path) => /(?:^|\/)(?:\.node-version|\.nvmrc|rust-toolchain\.toml|package\.json)$/.test(path) && existsSync(path))
    .flatMap((path) => pinProblems(path, readFileSync(path, 'utf8'), pins));
  if (problems.length > 0) {
    console.error(problems.join('\n'));
    process.exit(1);
  }
  console.log('Every tool version named in this repository is the pinned one.');
}
