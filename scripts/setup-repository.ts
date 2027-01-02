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

// ChamTerm's own setup, which materia-baseline's startup.ps1 and startup.sh run once the machine is ready.
import process from 'node:process';

// The product, and the Electron spike it grows from. The other spikes are evidence, and install only when used.
for (const cwd of ['.', 'spikes/electron-poc']) {
  const install = Bun.spawnSync(['pnpm', 'install', '--frozen-lockfile'], { cwd, stdio: ['inherit', 'inherit', 'inherit'] });
  if (install.exitCode !== 0) process.exit(install.exitCode);
}
