import { mkdirSync, readFileSync, realpathSync, renameSync, watch, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, posix, win32 } from 'node:path';
import process from 'node:process';
import { parse, stringify } from 'smol-toml';

/** What the config file holds. With an error it could not be read, and the defaults count. */
export type Config = { path: string; values: Record<string, unknown>; error?: string };

/** Where the config file is (requirements 3.8). A relative XDG_CONFIG_HOME does not count, as its specification has it. */
export function configPath(platform: NodeJS.Platform = process.platform, env: Record<string, string | undefined> = process.env, home = homedir()): string {
  if (platform === 'win32') return win32.join(env.APPDATA || win32.join(home, 'AppData', 'Roaming'), 'chamterm', 'config.toml');
  const base = env.XDG_CONFIG_HOME;
  return posix.join(base && posix.isAbsolute(base) ? base : posix.join(home, '.config'), 'chamterm', 'config.toml');
}

const HEADER = '# ChamTerm\'s options. Every key is described in docs/dev/configuration.md; one that is not here has its default.\n';

/** The text of the file; empty when there is none. */
function textAt(path: string): string {
  try {
    return readFileSync(path, 'utf8').replace(/^\uFEFF/, '');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return '';
    throw error;
  }
}

export function readConfig(path: string): Config {
  try {
    return { path, values: parse(textAt(path)) };
  } catch (error) {
    return { path, values: {}, error: (error as Error).message.split('\n')[0]! };
  }
}

/** The file's text with one key changed, or taken out for null. The rest stays as the user wrote it, comments included. */
export function withValue(text: string, key: string, value: unknown): string {
  const wanted = { ...parse(text), [key]: value };
  if (value === null) delete wanted[key];
  const line = value === null ? '' : `${stringify({ [key]: value }).trimEnd()}\n`;
  const old = new RegExp(`^[ \\t]*${key}[ \\t]*=.*(?:\\r?\\n|$)`, 'm');
  const kept = text === '' || text.endsWith('\n') ? text : `${text}\n`;
  // At the top when it is new: below a table, it would be the table's.
  const edited = old.test(text) ? text.replace(old, () => line) : text.startsWith('#') ? kept.replace(/^(#.*\r?\n)+/, (comment) => comment + line) : line + kept;
  // A value over several lines, or a key written another way, is beyond this; then the comments go.
  try {
    if (stringify(parse(edited)) === stringify(parse(stringify(wanted))) || same(parse(edited), wanted)) return edited;
  } catch {
    // The edit broke the file.
  }
  return HEADER + stringify(wanted);
}

/** Whether two tables hold the same, in any order. */
function same(a: unknown, b: unknown): boolean {
  const sorted = (_: string, value: unknown) => value && typeof value === 'object' && !Array.isArray(value) ? Object.fromEntries(Object.entries(value).sort(([x], [y]) => x < y ? -1 : 1)) : value;
  return JSON.stringify(a, sorted) === JSON.stringify(b, sorted);
}

/** Changes keys of the file, and takes out those that are null. Throws, and changes nothing, when the file has an error. */
export function writeConfig(path: string, changes: Record<string, unknown>): void {
  save(path, Object.entries(changes).reduce((text, [key, value]) => withValue(text, key, value), textAt(path) || HEADER));
}

/** Makes the file when there is none, for an editor to open. */
export function createConfig(path: string): void {
  if (!textAt(path)) save(path, HEADER);
}

/** All of it at once, so that another instance never reads half a file. A link, as to a user's dotfiles, stays one. */
function save(path: string, text: string): void {
  mkdirSync(dirname(path), { recursive: true });
  let target = path;
  try {
    target = realpathSync(path);
  } catch {
    // There is none yet.
  }
  const next = `${target}.${process.pid}`;
  writeFileSync(next, text);
  renameSync(next, target);
}

/** Hears of each change to the file, whoever makes it; returns what ends that. The file need not be there. */
export function watchConfig(path: string, changed: (config: Config) => void, settle = 50): () => void {
  mkdirSync(dirname(path), { recursive: true });
  let last = JSON.stringify(readConfig(path));
  let timer: ReturnType<typeof setTimeout> | undefined;
  const look = () => {
    const config = readConfig(path);
    const now = JSON.stringify(config);
    if (now === last) return;
    last = now;
    changed(config);
  };
  // The directory, since a file that is replaced takes its watcher with it. An editor's save is several events.
  const watcher = watch(dirname(path), (_, name) => {
    if (name !== null && name !== basename(path)) return;
    clearTimeout(timer);
    timer = setTimeout(look, settle);
  });
  // The directory went away; the options stay as they are.
  watcher.on('error', () => watcher.close());
  return () => {
    clearTimeout(timer);
    watcher.close();
  };
}
