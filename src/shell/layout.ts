/**
 * @license
 * Copyright 2026 - 2027 Materia Technologies, Inc.
 *
 * SPDX-License-Identifier: MIT
 */

/*
 *  2026-12-29  Mark Stega & Claude
 *              Created
 */

// The layout that a directory's instance comes back with (requirements 3.1), in a file of its own.
import { readFileSync, renameSync, rmSync } from 'node:fs';
import { replaceFile } from './replace-file.ts';

/** How a group arranges its terminals, each by its place in the group: src/ui/tiles.ts has the same, by their numbers. */
export type SavedTiles = number | { down: boolean; parts: { node: SavedTiles; share: number }[] };

export type SavedTerminal = {
  /** The name that the user gave it; empty for none. */
  name: string;
  /** The id of its shell; empty for the default one. */
  shell: string;
  directory: string;
};

export type Layout = {
  /** The place of the selected group. */
  selected: number;
  groups: {
    name: string;
    color: { name: string; light: string; dark: string };
    /** The place of the terminal selected last. */
    focused: number;
    /** Null in tabbed mode. */
    tiles: SavedTiles | null;
    terminals: SavedTerminal[];
  }[];
};

/** Raised when an older ChamTerm could not read what this one writes. */
const VERSION = 1;

/** Reads the text of a layout file. Throws for anything but a whole layout, since half of one could not be shown. */
export function parseLayout(text: string): Layout {
  const { version, selected, groups } = JSON.parse(text) as Record<string, any>;
  must(version === VERSION, 'the version');
  must(Array.isArray(groups) && groups.length > 0, 'the groups');
  must(isPlace(selected, groups.length), 'the selected group');
  return {
    selected,
    groups: groups.map(({ name, color, focused, tiles, terminals }: Record<string, any>) => {
      must(isText(name) && name.trim() !== '', 'the name of a group');
      must(isText(color?.name) && [color.light, color.dark].every((each) => isText(each) && /^#[0-9a-f]{6}$/i.test(each)), 'the color of a group');
      must(Array.isArray(terminals) && terminals.length > 0, 'the terminals of a group');
      must(isPlace(focused, terminals.length), 'the selected terminal of a group');
      if (tiles !== null) {
        const placed = placesIn(tiles);
        must(placed.length === terminals.length && new Set(placed).size === placed.length && placed.every((at) => isPlace(at, terminals.length)), 'the arrangement of a group');
      }
      return {
        name, color: { name: color.name, light: color.light, dark: color.dark }, focused, tiles,
        terminals: terminals.map(({ name, shell, directory }: Record<string, any>) => {
          must(isText(name) && isText(shell) && isText(directory), 'a terminal');
          return { name, shell, directory };
        }),
      };
    }),
  };
}

const isText = (value: unknown): value is string => typeof value === 'string';
const isPlace = (value: unknown, count: number) => Number.isInteger(value) && (value as number) >= 0 && (value as number) < count;

function must(holds: boolean, what: string): asserts holds {
  if (!holds) throw new Error(`${what} is wrong`);
}

/** The places in an arrangement, whose shares have to add up to the whole. */
function placesIn(tiles: any): number[] {
  if (typeof tiles === 'number') return [tiles];
  must(typeof tiles?.down === 'boolean' && Array.isArray(tiles.parts) && tiles.parts.length > 1, 'a split');
  must(tiles.parts.every(({ share }: { share: unknown }) => typeof share === 'number' && share > 0), 'a share');
  must(Math.abs(tiles.parts.reduce((sum: number, { share }: { share: number }) => sum + share, 0) - 1) < 0.001, 'the sum of the shares');
  return tiles.parts.flatMap(({ node }: { node: unknown }) => placesIn(node));
}

/**
 * The layout saved in a file, or null for none. A file that cannot be read is set aside, in place of the last one that
 * was, so that it never stops a directory from opening; `setAside` says where it is.
 */
export function readLayout(path: string): { layout: Layout | null; setAside?: string } {
  try {
    return { layout: parseLayout(readFileSync(path, 'utf8')) };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return { layout: null };
    const aside = path.replace(/(\.\w+)?$/, '-damaged$1');
    try {
      rmSync(aside, { recursive: true, force: true });
      renameSync(path, aside);
      return { layout: null, setAside: aside };
    } catch {
      // It stays where it is, and the next layout replaces it if it can.
      return { layout: null, setAside: path };
    }
  }
}

export function writeLayout(path: string, layout: Layout): void {
  replaceFile(path, `${JSON.stringify({ version: VERSION, ...layout }, null, 1)}\n`);
}

export function forgetLayout(path: string): void {
  rmSync(path, { recursive: true, force: true });
}
