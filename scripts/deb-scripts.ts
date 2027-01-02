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

// Writes the scripts that the .deb runs when it is installed and removed, into release/deb/: electron-builder's own, with
// `chamterm` on PATH being the command, which gives the shell back its prompt, and not the app's program.
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';

const builder = dirname(Bun.resolveSync('electron-builder/package.json', import.meta.dir));
const templates = join(dirname(Bun.resolveSync('app-builder-lib/package.json', builder)), 'templates/linux');
const PROGRAM = '/opt/${sanitizedProductName}/${executable}';
const COMMAND = '/opt/${sanitizedProductName}/resources/bin/${executable}';
const target = join(import.meta.dir, '../release/deb');
mkdirSync(target, { recursive: true });
for (const name of ['after-install.tpl', 'after-remove.tpl']) {
  const script = await Bun.file(join(templates, name)).text();
  if (!script.includes(PROGRAM)) throw new Error(`${name} of electron-builder no longer links ${PROGRAM}`);
  await Bun.write(join(target, name), script.replaceAll(PROGRAM, COMMAND));
}
