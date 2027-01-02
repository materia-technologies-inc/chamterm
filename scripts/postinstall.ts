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

// After `pnpm install`: makes node-pty's macOS helper executable. node-pty starts every shell through `spawn-helper`,
// and its prebuilt copy can arrive without the execute bit, which fails each start with "posix_spawnp failed".
import { chmodSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import process from 'node:process';

const helper = join(import.meta.dirname, '..', 'node_modules', 'node-pty', 'prebuilds', `${process.platform}-${process.arch}`, 'spawn-helper');
if (existsSync(helper)) chmodSync(helper, 0o755);
