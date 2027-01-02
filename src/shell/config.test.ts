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

import { afterAll, expect, test } from 'bun:test';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { type Config, configPath, createConfig, readConfig, watchConfig, withValue, writeConfig } from './config.ts';

const directory = mkdtempSync(join(tmpdir(), 'chamterm-config-'));
afterAll(() => rmSync(directory, { recursive: true, force: true }));

test('the file is in the platform\'s config directory', () => {
  expect(configPath('win32', { APPDATA: 'C:\\Users\\ann\\AppData\\Roaming' }, 'C:\\Users\\ann')).toBe('C:\\Users\\ann\\AppData\\Roaming\\chamterm\\config.toml');
  expect(configPath('win32', {}, 'C:\\Users\\ann')).toBe('C:\\Users\\ann\\AppData\\Roaming\\chamterm\\config.toml');
  for (const platform of ['darwin', 'linux'] as const) {
    expect(configPath(platform, {}, '/home/ann')).toBe('/home/ann/.config/chamterm/config.toml');
    expect(configPath(platform, { XDG_CONFIG_HOME: '/etc/ann' }, '/home/ann')).toBe('/etc/ann/chamterm/config.toml');
    expect(configPath(platform, { XDG_CONFIG_HOME: 'here' }, '/home/ann')).toBe('/home/ann/.config/chamterm/config.toml');
  }
});

test('a missing file has no values and no error, and one with an error has its error and no values', () => {
  expect(readConfig(join(directory, 'none.toml'))).toEqual({ path: join(directory, 'none.toml'), values: {} });
  const path = join(directory, 'bad.toml');
  writeFileSync(path, 'font-size = 14\ntheme = dark\n');
  const { values, error } = readConfig(path);
  expect(values).toEqual({});
  expect(error).toMatch(/invalid/i);
  expect(() => writeConfig(path, { 'font-size': 12 })).toThrow();
  expect(readFileSync(path, 'utf8')).toBe('font-size = 14\ntheme = dark\n');
});

test('a change keeps the rest of the file as it is', () => {
  const text = '# Mine\n\nfont-size = 14 # big\ntheme = "dark"\n';
  expect(withValue(text, 'font-size', 12)).toBe('# Mine\n\nfont-size = 12\ntheme = "dark"\n');
  expect(withValue(text, 'theme', null)).toBe('# Mine\n\nfont-size = 14 # big\n');
  expect(withValue(text, 'notifications', false)).toBe('# Mine\nnotifications = false\n\nfont-size = 14 # big\ntheme = "dark"\n');
  expect(withValue('a = 1', 'b', '$&')).toBe('b = "$&"\na = 1\n');
  expect(withValue('', 'group-colors', ['Blue #000000 #ffffff'])).toBe('group-colors = [ "Blue #000000 #ffffff" ]\n');
});

test('a new key does not land in a table, and a value over several lines is replaced whole', () => {
  const values = (text: string) => {
    const path = join(directory, 'values.toml');
    writeFileSync(path, text);
    return readConfig(path).values;
  };
  expect(values(withValue('[other]\na = 1\n', 'theme', 'dark'))).toEqual({ theme: 'dark', other: { a: 1 } });
  expect(values(withValue('group-colors = [\n  "a",\n  "b",\n]\ntheme = "dark"\n', 'group-colors', ['c']))).toEqual({ 'group-colors': ['c'], theme: 'dark' });
  expect(values(withValue('"theme" = "dark"\n', 'theme', 'light'))).toEqual({ theme: 'light' });
});

test('the file is made when it is written first, and nothing is left beside it', () => {
  const path = join(directory, 'new', 'config.toml');
  writeConfig(path, { theme: 'dark' });
  writeConfig(path, { 'font-size': 12 });
  expect(readConfig(path).values).toEqual({ theme: 'dark', 'font-size': 12 });
  writeConfig(path, { a: 1, b: 2 });
  writeConfig(path, { a: null, b: null });
  createConfig(path);
  expect(readConfig(path).values).toEqual({ theme: 'dark', 'font-size': 12 });
  expect(readdirSync(join(directory, 'new'))).toEqual(['config.toml']);
  createConfig(join(directory, 'made', 'config.toml'));
  expect(existsSync(join(directory, 'made', 'config.toml'))).toBe(true);
});

test('each change is heard, by whoever makes it, also of a file that was not there', async () => {
  const path = join(directory, 'watched', 'config.toml');
  let heard: (config: Config) => void = () => {};
  const next = () => new Promise<Config>((resolve) => { heard = resolve; });
  const stop = watchConfig(path, (config) => heard(config), 5);
  let change = next();
  writeConfig(path, { theme: 'dark' });
  expect((await change).values).toEqual({ theme: 'dark' });
  change = next();
  writeFileSync(path, 'theme = "light"\n');
  expect((await change).values).toEqual({ theme: 'light' });
  stop();
});
