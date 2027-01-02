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

// What the config file can set (requirements 3.8), each key with its default. documentation/reference/configuration.md describes them.
import { DARK, LIGHT } from './colors.ts';
import { GROUP_COLORS, type GroupColor } from './group-colors.ts';
import type { Host, Shell } from './host.ts';
import { type Bindings, defaultKey, KEYS, readKey } from './keys.ts';

export type Theme = 'system' | 'light' | 'dark';
export type Colors = Record<keyof typeof LIGHT, string>;

export type Options = {
  /** The id of a shell; empty for the first one found. */
  shell: string;
  /** The ids of the shells that the menu beside + leaves out. */
  hiddenShells: readonly string[];
  /** Empty for ChamTerm's own choice. */
  fontFamily: string;
  fontSize: number;
  theme: Theme;
  colors: { light: Colors; dark: Colors };
  groupColors: readonly GroupColor[];
  numbersInList: boolean;
  numbersOnTabs: boolean;
  notifications: boolean;
  /** In seconds. */
  notifyAfter: number;
  checkForUpdates: boolean;
  /** The key of each action by its name in `KEYS`; empty for none. */
  keys: Record<string, string>;
  bindings: Bindings;
};

/** The shell that a new terminal gets; undefined while none is known. */
export const defaultShell = (shells: readonly Shell[], { shell }: Pick<Options, 'shell'>) => shells.find(({ id }) => id === shell) ?? shells[0];

/** The shells to choose from: those not hidden, and the default one in any case. */
export const offeredShells = (shells: readonly Shell[], options: Pick<Options, 'shell' | 'hiddenShells'>): Shell[] =>
  shells.filter((shell) => shell === defaultShell(shells, options) || !options.hiddenShells.includes(shell.id));

export const FONT_SIZES = { least: 6, most: 72 };
export const COLOR = /^#[0-9a-f]{6}$/i;

/** `brightRed` as the config file has it: `bright-red`. */
export const colorKey = (theme: 'light' | 'dark', name: string): string => `${theme}-${name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}`;
export const groupColorText = ({ name, light, dark }: GroupColor): string => `${name} ${light} ${dark}`;

/** The options in the values of a config file, and what is wrong with it. A key that is missing or wrong has its default. */
export function readOptions(values: Record<string, unknown>, platform: Host['platform']): { options: Options; problems: string[] } {
  const problems: string[] = [];
  const known = new Set<string>();
  /** The value of a key when `read` takes it: `read` gives undefined for a value that is wrong. */
  const take = <T>(key: string, otherwise: T, expected: string, read: (value: unknown) => T | undefined): T => {
    known.add(key);
    if (!Object.hasOwn(values, key)) return otherwise;
    const value = read(values[key]);
    if (value === undefined) problems.push(`${key} must be ${expected}`);
    return value ?? otherwise;
  };
  const flag = (key: string, otherwise: boolean) => take(key, otherwise, 'true or false', (value) => typeof value === 'boolean' ? value : undefined);
  const text = (key: string, expected: string) => take(key, '', expected, (value) => typeof value === 'string' ? value.trim() : undefined);
  const number = (key: string, otherwise: number, least: number, most: number) =>
    take(key, otherwise, `a number from ${least} to ${most}`, (value) => typeof value === 'number' && value >= least && value <= most ? value : undefined);
  const colors = (theme: 'light' | 'dark', defaults: Colors) => Object.fromEntries(Object.entries(defaults).map(([name, color]) =>
    [name, take(colorKey(theme, name), color, 'a color such as "#1a5fb4"', (value) => typeof value === 'string' && COLOR.test(value) ? value.toLowerCase() : undefined)])) as Colors;

  const keys: Record<string, string> = {};
  const bindings = new Map<string, (typeof KEYS)[number]['action']>();
  for (const key of KEYS) {
    keys[key.name] = take(`key-${key.name}`, defaultKey(key, platform), 'a key with Ctrl, Alt or Cmd, such as "ctrl+shift+t", or "" for none', (value) =>
      typeof value !== 'string' ? undefined : value.trim() === '' ? '' : readKey(value) ?? undefined);
  }
  // A key that the user chose goes before the default of another action.
  const chosen = (name: string) => Object.hasOwn(values, `key-${name}`);
  for (const { name, action } of KEYS.toSorted((a, b) => Number(chosen(b.name)) - Number(chosen(a.name)))) {
    const key = keys[name]!;
    if (!key) continue;
    if (!bindings.has(key)) {
      bindings.set(key, action);
      continue;
    }
    if (chosen(name)) problems.push(`key-${name} has a key that another action has: ${key}`);
    keys[name] = '';
  }

  const options: Options = {
    shell: text('default-shell', 'the id of a shell, as text'),
    hiddenShells: take<readonly string[]>('hidden-shells', [], 'a list of the ids of shells, such as ["cmd"]', (value) => Array.isArray(value) && value.every((id) => typeof id === 'string') ? value : undefined),
    fontFamily: text('font-family', 'the name of a font, as text'),
    fontSize: number('font-size', 14, FONT_SIZES.least, FONT_SIZES.most),
    theme: take<Theme>('theme', 'system', '"system", "light" or "dark"', (value) => value === 'system' || value === 'light' || value === 'dark' ? value : undefined),
    colors: { light: colors('light', LIGHT), dark: colors('dark', DARK) },
    groupColors: take<readonly GroupColor[]>('group-colors', GROUP_COLORS, 'a list with a name, a color for light and one for dark in each, such as ["Blue #1a5fb4 #6cb6ff"]', readGroupColors),
    numbersInList: flag('group-numbers-in-list', false),
    numbersOnTabs: flag('group-numbers-on-tabs', false),
    notifications: flag('notifications', true),
    notifyAfter: number('notify-after', 10, 0, 86_400),
    checkForUpdates: flag('check-for-updates', false),
    keys,
    bindings,
  };
  for (const key of Object.keys(values)) if (!known.has(key)) problems.push(`${key} is no option`);
  return { options, problems };
}

function readGroupColors(value: unknown): GroupColor[] | undefined {
  if (!Array.isArray(value) || value.length === 0) return undefined;
  const colors: GroupColor[] = [];
  for (const each of value) {
    const [, name, light, dark] = /^\s*(\S.*?)\s+(#[0-9a-f]{6})\s+(#[0-9a-f]{6})\s*$/i.exec(typeof each === 'string' ? each : '') ?? [];
    if (!name || colors.some((other) => other.name === name)) return undefined;
    colors.push({ name, light: light!.toLowerCase(), dark: dark!.toLowerCase() });
  }
  return colors;
}
