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
 * @fileoverview Checks that every file that names a tool's version for someone without the bootstrap, such as an
 * outside contributor or a hosted service, names the version toolchain.jsonc pins.
 *
 * Run from the root of a repository:
 *
 *   bun materia-baseline/scripts/verify-pins.ts            names each version that is not the pin
 *   bun materia-baseline/scripts/verify-pins.ts --apply    writes the pins into those files, after a baseline update
 */

import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { basename } from 'node:path';
import process from 'node:process';

import { loadToolchainConfig, requiredDotnetSdks, type ToolchainConfig } from './bootstrap-environment/environment-utilities.ts';

type Pins = Pick<ToolchainConfig, 'bun' | 'dotnet' | 'node' | 'pnpm' | 'rust'>;

const PINNED_FILE = /(?:^|\/)(?:\.node-version|\.nvmrc|rust-toolchain\.toml|package\.json|global\.json)$/;

/** The `sdk.version` of a global.json and where it starts, or null. The file may have comments and other versions. */
function sdkVersion(text: string): { value: string; start: number } | null {
  const objects: string[] = [];
  let key = '';
  let inValue = false;
  for (const match of text.matchAll(/"((?:[^"\\]|\\.)*)"|\/\/.*|\/\*[\s\S]*?\*\/|[{}[\],:]/g)) {
    const token = match[0];
    if (token.startsWith('/')) continue;
    if (token === '{' || token === '[') objects.push(key);
    if (token === '}' || token === ']') objects.pop();
    if (token.startsWith('"')) {
      if (!inValue) key = match[1]!;
      else if (key === 'version' && objects.length === 2 && objects[1] === 'sdk') return { value: match[1]!, start: match.index + 1 };
    } else {
      inValue = token === ':';
    }
  }
  return null;
}

/** The pin for a .NET SDK: itself when it is pinned, else the last one pinned of its major, or null when none is. */
function pinnedSdk(sdk: string, pins: Pins): string | null {
  const pinned = requiredDotnetSdks(pins.dotnet);
  if (pinned.includes(sdk)) return sdk;
  return pinned.filter((pin) => pin.split('.')[0] === sdk.split('.')[0]).at(-1) ?? null;
}

/** The versions one file names that are not the pins, as sentences. A file of another kind names none. */
export function pinProblems(path: string, text: string, pins: Pins): string[] {
  const expect = (what: string, found: string | undefined, pin: string) => found === undefined || found === pin ? [] : [`${path}: ${what} is ${found}, and the pin is ${pin}`];
  switch (basename(path)) {
    case '.node-version':
    case '.nvmrc':
      return expect('Node', text.trim().replace(/^v/, ''), pins.node);
    case 'rust-toolchain.toml':
      return expect('Rust', /^\s*channel\s*=\s*"([^"]*)"/m.exec(text)?.[1], pins.rust);
    case 'global.json': {
      const sdk = sdkVersion(text)?.value;
      if (sdk === undefined) return [`${path}: it names no .NET SDK version, so any SDK is used. Name one of ${pins.dotnet}`];
      return expect('the .NET SDK', sdk, pinnedSdk(sdk, pins) ?? `one of ${pins.dotnet}`);
    }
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

/** The file with the pins in place of the versions it names. A .NET SDK of a major nobody pins is left for a person. */
export function withPins(path: string, text: string, pins: Pins): string {
  switch (basename(path)) {
    case '.node-version':
    case '.nvmrc':
      return text.replace(/\S+/, pins.node);
    case 'rust-toolchain.toml':
      return text.replace(/^(\s*channel\s*=\s*")[^"]*/m, (_, before: string) => before + pins.rust);
    case 'global.json': {
      const sdk = sdkVersion(text);
      return sdk ? text.slice(0, sdk.start) + (pinnedSdk(sdk.value, pins) ?? sdk.value) + text.slice(sdk.start + sdk.value.length) : text;
    }
    case 'package.json':
      return text.replace(/("packageManager"\s*:\s*")([^"]*)/, (whole, before: string, manager: string) => manager.split('+')[0] === `pnpm@${pins.pnpm}` ? whole : `${before}pnpm@${pins.pnpm}`)
        .replace(/("@types\/bun"\s*:\s*")[^"]*/g, (_, before: string) => before + pins.bun);
    default:
      return text;
  }
}

if (import.meta.main) {
  const listing = spawnSync('git', ['ls-files', '-z'], { encoding: 'utf8', maxBuffer: 1 << 28 });
  if (listing.status !== 0) {
    console.error(`git ls-files failed: ${listing.stderr}`);
    process.exit(1);
  }
  const pins = loadToolchainConfig();
  const files = listing.stdout.split('\0').filter((path) => PINNED_FILE.test(path) && existsSync(path));
  if (process.argv.includes('--apply')) {
    for (const path of files) {
      const text = readFileSync(path, 'utf8');
      const pinned = pinProblems(path, text, pins).length > 0 ? withPins(path, text, pins) : text;
      if (pinned === text) continue;
      writeFileSync(path, pinned);
      console.log(`Wrote the pins into ${path}. Update its lockfile if it has one.`);
    }
  }
  const problems = files.flatMap((path) => pinProblems(path, readFileSync(path, 'utf8'), pins));
  if (problems.length > 0) {
    console.error(problems.join('\n'));
    process.exit(1);
  }
  console.log('Every tool version named in this repository is the pinned one.');
}
