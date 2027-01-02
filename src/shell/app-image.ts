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

// ChamTerm as an AppImage on Linux: one file, whose content is there as a directory while it runs.

/** The variables that name the image, and those its starter puts its own directories into. */
const NAMES = ['APPIMAGE', 'APPDIR', 'ARGV0', 'OWD'];
const LISTS = ['PATH', 'LD_LIBRARY_PATH', 'XDG_DATA_DIRS', 'GSETTINGS_SCHEMA_DIR'];

/** The image that this program runs from; null when it runs from none, also when a program in one has started it. */
export function appImage(env: Record<string, string | undefined>, program = process.execPath): { file: string; mounted: string } | null {
  const { APPIMAGE: file, APPDIR: mounted } = env;
  return file && mounted && program.startsWith(`${mounted}/`) ? { file, mounted } : null;
}

/** The environment as it was before the image started: other programs are not to load its libraries. */
export function withoutAppImage(env: Record<string, string | undefined>, mounted: string): Record<string, string | undefined> {
  const clean = { ...env };
  for (const name of NAMES) delete clean[name];
  for (const name of LISTS) {
    if (clean[name] === undefined) continue;
    const kept = clean[name].split(':').filter((path) => path && path !== mounted && !path.startsWith(`${mounted}/`));
    if (kept.length) clean[name] = kept.join(':');
    else delete clean[name];
  }
  return clean;
}
