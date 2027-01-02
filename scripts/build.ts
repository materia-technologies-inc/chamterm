/**
 * @license
 * Copyright 2026 - 2027 Materia Technologies, Inc.
 *
 * SPDX-License-Identifier: MIT
 */

/*
 *  2026-12-28  Mark Stega & Claude
 *              Created
 *
 *  2027-01-02  Mark Stega & Claude
 *              Checks the header of every source file first, as every Materia build does
 */

// Builds ChamTerm into dist/: the page with Vite, and the main process and the preload script with Bun's bundler.
import { cpSync, existsSync, rmSync } from 'node:fs';
import { build as buildPage } from 'vite';

process.chdir(`${import.meta.dir}/..`);

// The check asks Git for the files, so a source archive builds without it.
if (existsSync('.git')) {
  const { exitCode } = Bun.spawnSync([process.execPath, 'materia-baseline/scripts/source-headers.ts'], { stdio: ['ignore', 'inherit', 'inherit'] });
  if (exitCode !== 0) process.exit(exitCode);
}

rmSync('dist', { recursive: true, force: true });

const host = { outdir: 'dist/host', target: 'node' as const, external: ['electron', 'node-pty'] };
await Promise.all([
  buildPage({ logLevel: 'warn' }),
  Bun.build({ ...host, entrypoints: ['src/host/main.ts', 'src/host/cli.ts'], format: 'esm' }),
  Bun.build({ ...host, entrypoints: ['src/host/preload.ts'], format: 'cjs', naming: '[name].cjs' }),
]);
cpSync('src/shell/integration', 'dist/host/integration', { recursive: true });
