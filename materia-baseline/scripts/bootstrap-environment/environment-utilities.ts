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
 * @fileoverview What the installer (bootstrap-environment.ts) and the verifier (verify-environment.ts) share: reading
 * toolchain.jsonc, the tool PATH, and finding each tool.
 *
 * Nothing here changes the machine. ensureToolPathsOnPath() and setupDotnetEnvironment() change this process's
 * environment, and only when called.
 */

import { execSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { delimiter, join } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

// ------------------------------------------------------------
// Toolchain configuration
// ------------------------------------------------------------

export interface ToolchainConfig {
  bun: string;
  gh: string;
  jq: string;
  dotnet: string;
  moon: string;
  node: string;
  pnpm: string;
  proto: string;
  rust: string;
  typescriptApi: string;
  typescriptBuild: string;
  wasmTarget: string;
  wasiTarget: string;
  mingw: string;
  mingwSha256: string;
  jqSha256LinuxAmd64: string;
  jqSha256LinuxArm64: string;
  jqSha256MacosAmd64: string;
  jqSha256MacosArm64: string;
  jqSha256WindowsAmd64: string;
  jqSha256WindowsArm64: string;
}

// Every pin toolchain.jsonc must declare, and the shape each value must have.
// This is the schema the whole bootstrap depends on: a key that silently goes
// missing (a bad merge, an over-eager edit) otherwise reaches an install
// command as `undefined` — e.g. `dotnet tool install --version undefined` —
// and the failure surfaces far from its cause. Validating here fails once,
// early, and names the key, for every entry point that loads the config.
const TOOLCHAIN_SCHEMA: ReadonlyArray<{ key: keyof ToolchainConfig; pattern: RegExp; describe: string }> = [
  { key: 'bun', pattern: /^\d+\.\d+\.\d+$/, describe: 'an exact version (e.g. 1.4.4)' },
  { key: 'gh', pattern: /^\d+\.\d+\.\d+$/, describe: 'an exact version (e.g. 2.92.0)' },
  { key: 'jq', pattern: /^\d+\.\d+(\.\d+)?$/, describe: 'an exact jq release (e.g. 1.8.2)' },
  { key: 'dotnet', pattern: /^[^,]+(,[^,]+)*$/, describe: 'a comma-separated list of exact SDK versions' },
  { key: 'moon', pattern: /^\d+\.\d+\.\d+$/, describe: 'an exact version (e.g. 2.4.4)' },
  { key: 'node', pattern: /^\d+\.\d+\.\d+$/, describe: 'an exact version (e.g. 24.14.1)' },
  { key: 'pnpm', pattern: /^\d+\.\d+\.\d+$/, describe: 'an exact version (e.g. 11.16.0)' },
  { key: 'proto', pattern: /^\d+\.\d+\.\d+$/, describe: 'an exact version (e.g. 0.58.2)' },
  { key: 'rust', pattern: /^\d+\.\d+\.\d+$/, describe: 'an exact version (e.g. 1.88.0)' },
  // Both TypeScript pins are exact: an open range once resolved to 7.x, which has no JavaScript API,
  // and broke every tool that uses it.
  { key: 'typescriptApi', pattern: /^\d+\.\d+\.\d+$/, describe: 'an exact version (e.g. 6.0.3) — the JS-API line, never a range' },
  { key: 'typescriptBuild', pattern: /^\d+\.\d+\.\d+$/, describe: 'an exact version (e.g. 7.0.2) — the native compiler, never a range' },
  { key: 'wasmTarget', pattern: /^\S+$/, describe: 'a rustup target triple (e.g. wasm32-unknown-unknown)' },
  { key: 'wasiTarget', pattern: /^\S+$/, describe: 'a rustup target triple (e.g. wasm32-wasip1)' },
  // The MinGW-w64 gcc a Windows build links and compiles C with (mingw-builds-binaries' release tag) and its
  // archive's SHA-256. Required on every platform, so the pin set is one shape everywhere; used on Windows only.
  { key: 'mingw', pattern: /^\d+\.\d+\.\d+-rt_v\d+-rev\d+$/, describe: 'a mingw-builds-binaries release tag (e.g. 16.2.0-rt_v14-rev1)' },
  { key: 'mingwSha256', pattern: /^[0-9a-f]{64}$/, describe: "the SHA-256 of the mingw release's archive, in lowercase hex" },
  // The SHA-256 of each jq release binary (JQ_SHA256_KEYS), required on every platform like mingwSha256.
  { key: 'jqSha256LinuxAmd64', pattern: /^[0-9a-f]{64}$/, describe: 'the SHA-256 of that jq release binary, in lowercase hex' },
  { key: 'jqSha256LinuxArm64', pattern: /^[0-9a-f]{64}$/, describe: 'the SHA-256 of that jq release binary, in lowercase hex' },
  { key: 'jqSha256MacosAmd64', pattern: /^[0-9a-f]{64}$/, describe: 'the SHA-256 of that jq release binary, in lowercase hex' },
  { key: 'jqSha256MacosArm64', pattern: /^[0-9a-f]{64}$/, describe: 'the SHA-256 of that jq release binary, in lowercase hex' },
  { key: 'jqSha256WindowsAmd64', pattern: /^[0-9a-f]{64}$/, describe: 'the SHA-256 of that jq release binary, in lowercase hex' },
  { key: 'jqSha256WindowsArm64', pattern: /^[0-9a-f]{64}$/, describe: 'the SHA-256 of that jq release binary, in lowercase hex' },
];

export function validateToolchainConfig(raw: unknown, sourcePath: string): ToolchainConfig {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error(`${sourcePath} must contain a JSON object of tool pins.`);
  }

  const record = raw as Record<string, unknown>;
  const problems: string[] = [];

  for (const { key, pattern, describe } of TOOLCHAIN_SCHEMA) {
    const value = record[key];
    if (value === undefined) {
      problems.push(`  • '${key}' is missing — expected ${describe}`);
    } else if (typeof value !== 'string' || value.trim() === '') {
      problems.push(`  • '${key}' is empty or not a string — expected ${describe}`);
    } else if (!pattern.test(value.trim())) {
      problems.push(`  • '${key}' is '${value}' — expected ${describe}`);
    }
  }

  if (problems.length > 0) {
    throw new Error(
      `${sourcePath} failed validation:\n${problems.join('\n')}\n` +
        `  Every pin above is required. If a tool was genuinely retired, remove its checks and installs too.`,
    );
  }

  // Unknown keys are a warning, not a failure: a pin added ahead of the code
  // that consumes it is legitimate, while a leftover key from a retired tool
  // (or a typo) is worth surfacing.
  const known = new Set<string>(TOOLCHAIN_SCHEMA.map((entry) => entry.key));
  const unknown = Object.keys(record).filter((key) => !known.has(key));
  if (unknown.length > 0) {
    console.warn(`[WARN] ${sourcePath} declares unrecognised pin(s): ${unknown.join(', ')}`);
  }

  return record as unknown as ToolchainConfig;
}

export function readJsonc(path: string): unknown {
  let raw = readFileSync(path, 'utf8');

  // Strip UTF-8 BOM
  if (raw.charCodeAt(0) === 0xfeff) {
    raw = raw.slice(1);
  }

  // Strip // comments
  raw = raw.replace(/\/\/.*$/gm, '');

  // Strip trailing commas before } or ]
  raw = raw.replace(/,\s*([}\]])/g, '$1');

  return JSON.parse(raw);
}

export function loadToolchainConfig(): ToolchainConfig {
  // Resolved from this module, not the working directory, so it is always the copy these scripts came with.
  const pinPath = fileURLToPath(new URL('../../toolchain.jsonc', import.meta.url));

  if (!existsSync(pinPath)) {
    throw new Error(`toolchain.jsonc not found at '${pinPath}'.`);
  }

  return validateToolchainConfig(readJsonc(pinPath), pinPath);
}

// ------------------------------------------------------------
// Console / process helpers
// ------------------------------------------------------------

export function log(msg: string): void {
  console.log(`\n=== ${msg} ===`);
}

export function run(cmd: string): void {
  console.log('> ' + cmd);
  execSync(cmd, { stdio: 'inherit', env: process.env });
}

export function getOutput(cmd: string): string {
  const raw = execSync(cmd, { encoding: 'utf8', env: process.env });
  // Proto shims (and moon itself) prepend NDJSON banner lines when they detect
  // an AI-agent environment; drop them so version parsing sees only the real
  // tool output.
  return raw
    .split(/\r?\n/)
    .filter((line) => !line.trimStart().startsWith('{"type":'))
    .join('\n')
    .trim();
}

export function prependPath(dir: string | null | undefined): void {
  if (!dir) return;
  process.env.PATH = `${dir}${delimiter}${process.env.PATH}`;
}

export function quoteArg(value: string): string {
  return `"${String(value).replace(/"/g, '\\"')}"`;
}

// Case-insensitive, separator-agnostic form for comparing paths across
// platforms (Windows PATH entries mix casing and slash direction).
export function normalizePathForComparison(path: string): string {
  return path.toLowerCase().replace(/\\/g, '/');
}

// Every PATH hit for a command, best match first ([] when not found).
export function resolveCommandPaths(cmd: string): string[] {
  const whichCmd = process.platform === 'win32' ? `where ${cmd}` : `which -a ${cmd}`;
  try {
    return getOutput(whichCmd)
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
  } catch {
    return [];
  }
}

export function getBootstrapEntrypointCommand(): string {
  const startup = fileURLToPath(new URL(process.platform === 'win32' ? '../../startup.ps1' : '../../startup.sh', import.meta.url));
  return process.platform === 'win32' ? `& "${startup}"` : `bash "${startup}"`;
}

// ------------------------------------------------------------
// PATH setup
// Proto shims, PNPM, Moon, cargo/rustup, and dotnet may have been
// installed earlier in the bootstrap flow, but their PATH additions don't
// persist into child processes or subsequent CI job steps. On macOS/Linux,
// rustup only reaches shells that source ~/.cargo/env from an rc file, while
// a Homebrew Rust arrives via path_helper in EVERY login shell — so any
// context that skips the rc files resolves the wrong (targetless) Rust
// unless we force the rustup dirs onto PATH here.
//
// The environment the verifier probes is therefore the one a build runs in.
// ------------------------------------------------------------

export function getRustupHome(): string {
  return process.env.RUSTUP_HOME || join(homedir(), '.rustup');
}

export function getCargoBinDir(): string {
  return join(process.env.CARGO_HOME || join(homedir(), '.cargo'), 'bin');
}

// Rust toolchain bin dirs, highest priority first: the rustup toolchain
// matching the pinned version (rustup manages targets like wasm32; Homebrew
// ships a self-contained cargo that cannot add targets), then the rustup
// shim dir. Directories that don't exist are still returned — dead PATH
// entries are harmless and keep this probe filesystem-cheap.
export function getRustToolchainBinDirs(pinnedRustVersion?: string): string[] {
  const dirs: string[] = [];
  try {
    const toolchainsDir = join(getRustupHome(), 'toolchains');
    const toolchains = readdirSync(toolchainsDir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name);
    // Prefer the toolchain matching the pin (names are '<version>-<triple>');
    // bootstrap enforces a single toolchain, so the first-entry fallback only
    // matters mid-drift.
    const pinnedName = pinnedRustVersion ? getPinnedRustToolchain(pinnedRustVersion) : undefined;
    const toolchainName = toolchains.find((name) => pinnedName && name === pinnedName) ??
      toolchains.find((name) => pinnedRustVersion && name.startsWith(pinnedRustVersion)) ??
      toolchains[0];
    if (toolchainName) {
      dirs.push(join(toolchainsDir, toolchainName, 'bin'));
    }
  } catch {
    // rustup not installed or toolchain discovery failed
  }
  dirs.push(getCargoBinDir());
  return dirs;
}

/**
 * Proto's home directory — `PROTO_HOME` when set, `~/.proto` otherwise, which is
 * proto's own resolution order. The unpacked tool store lives beneath it at
 * `<home>/tools/<tool>/<version>`.
 *
 * Declared once so the shim/bin PATH entries and the install fast-path in
 * `bootstrap-environment.ts` cannot disagree about where proto keeps its tools.
 */
export function getProtoHome(): string {
  const configured = process.env.PROTO_HOME?.trim();
  return configured ? configured : join(homedir(), '.proto');
}

/** Absolute path proto unpacks a specific tool version to. */
export function getProtoToolVersionDir(tool: string, version: string): string {
  return join(getProtoHome(), 'tools', tool, version);
}

/** Absolute path of the shim `proto install` writes for a tool, the name `~/.proto/shims` on PATH resolves. */
export function getProtoShimPath(tool: string, platform: NodeJS.Platform = process.platform): string {
  return join(getProtoHome(), 'shims', platform === 'win32' ? `${tool}.exe` : tool);
}

/**
 * The tools, of those whose install was skipped because the version is unpacked, that have no shim.
 *
 * `proto install` writes `~/.proto/shims` and `~/.proto/bin`; a store restored without them (a hosted runner's cache
 * of `~/.proto/tools`) holds every version and no way to run one, so the skip leaves "moon: not found" for a
 * later step. A non-empty answer is the bootstrap's cue for `proto regen --bin`.
 */
export function toolsMissingShims(skipped: readonly string[], shimExists: (tool: string) => boolean): string[] {
  return skipped.filter((tool) => !shimExists(tool));
}

/** The tool directories that lead PATH, highest priority first. Proto's shims win for Bun, Node, PNPM and Moon. */
export function getToolPathDirs(pinnedRustVersion?: string): string[] {
  const home = homedir();
  const protoHome = getProtoHome();
  const pnpmDir = process.platform === 'win32' ? (process.env.LOCALAPPDATA ? join(process.env.LOCALAPPDATA, 'pnpm') : '') : join(home, '.local', 'share', 'pnpm');
  return [
    join(protoHome, 'shims'),
    join(protoHome, 'bin'),
    pnpmDir,
    join(home, '.moon', 'bin'),
    join(home, '.dotnet'),
    join(home, '.dotnet', 'tools'),
    ...getRustToolchainBinDirs(pinnedRustVersion),
    ...getMingwBinDirs(),
    ...getJqBinDirs(),
  ].filter(Boolean);
}

export function ensureToolPathsOnPath(pinnedRustVersion?: string): void {
  // prependPath makes the last-prepended dir win, and getToolPathDirs is
  // ordered highest priority first — so walk it in reverse.
  for (const toolPath of [...getToolPathDirs(pinnedRustVersion)].reverse()) {
    prependPath(toolPath);
  }

  // A global .NET tool may target an older TFM (e.g. net9.0) than the
  // installed SDK/runtime. Roll forward so any such tool still runs.
  process.env.DOTNET_ROLL_FORWARD = 'LatestMajor';
}

// ------------------------------------------------------------
// Tool version probes
// ------------------------------------------------------------

export function getProtoVersion(): string | null {
  try {
    const raw = getOutput('proto --version');
    return raw.split(' ')[1] ?? null;
  } catch {
    return null;
  }
}

export function getRustVersion(): string | null {
  try {
    const raw = getOutput('rustc --version');
    return raw.split(' ')[1] ?? null;
  } catch {
    return null;
  }
}

// Sysroot of the rustc PATH resolves to. A rustup-managed rustc reports a
// directory under RUSTUP_HOME/toolchains/<name>; a self-contained install
// (Homebrew, distro package) reports its own prefix — which is how the two
// are told apart.
export function getRustcSysroot(): string | null {
  try {
    return getOutput('rustc --print sysroot');
  } catch {
    return null;
  }
}

// ------------------------------------------------------------
// Rust on Windows without Visual Studio
// The MSVC host toolchain links with Visual Studio's link.exe, and the cc crate compiles C with its cl.exe. Neither is installed. On Windows x64 the pin is the
// x86_64-pc-windows-gnu host's toolchain instead: it links with the MinGW-w64 gcc the bootstrap installs,
// which also compiles the C. Windows on Arm and every other platform keep rustup's own host.
// ------------------------------------------------------------

export const WINDOWS_GNU_HOST = 'x86_64-pc-windows-gnu';

/** The host triple the pinned Rust toolchain must have, or null where rustup's own host is right. */
export function getRustHostTriple(platform: string = process.platform, arch: string = process.arch): string | null {
  return platform === 'win32' && arch === 'x64' ? WINDOWS_GNU_HOST : null;
}

/** The pinned toolchain's rustup name: `1.100.1-x86_64-pc-windows-gnu` on Windows x64, `1.100.1` elsewhere. */
export function getPinnedRustToolchain(version: string, host: string | null = getRustHostTriple()): string {
  return host ? `${version}-${host}` : version;
}

/** Whether a toolchain name rustup reports (`<version>-<triple>`) is the pin. */
export function isPinnedRustToolchain(name: string, version: string, host: string | null = getRustHostTriple()): boolean {
  return host ? name === `${version}-${host}` : name.startsWith(`${version}-`) || name === version;
}

export function getManagedMingwRoot(version?: string): string {
  const root = join(homedir(), '.materia', 'tools', 'mingw');
  return version ? join(root, version) : root;
}

export function getMingwBinDir(version: string): string {
  return join(getManagedMingwRoot(version), 'mingw64', 'bin');
}

/** The gcc version a mingw-builds-binaries release tag carries: `16.2.0` of `16.2.0-rt_v14-rev1`. */
export function getMingwGccVersion(tag: string): string {
  return tag.split('-')[0]!;
}

/** The release's x86_64 POSIX-threads, SEH, MSVCRT archive: MSVCRT is the C runtime Rust's windows-gnu target links. */
export function getMingwArtifact(tag: string): { archiveName: string; downloadUrl: string } {
  const [gcc, ...rest] = tag.split('-');
  const archiveName = `x86_64-${gcc}-release-posix-seh-msvcrt-${rest.join('-')}.7z`;
  return { archiveName, downloadUrl: `https://github.com/niXman/mingw-builds-binaries/releases/download/${tag}/${archiveName}` };
}

/**
 * The managed gcc's bin directory on Windows x64, for the tool PATH. Read from disk rather than from the pin,
 * since most callers have no config: the bootstrap keeps one version, so there is at most one.
 */
export function getMingwBinDirs(): string[] {
  if (!getRustHostTriple()) return [];
  try {
    return readdirSync(getManagedMingwRoot(), { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => join(getManagedMingwRoot(entry.name), 'mingw64', 'bin'))
      .filter((dir) => existsSync(dir));
  } catch {
    return [];
  }
}

// ------------------------------------------------------------
// GitHub CLI helpers
// The pinned gh is installed into a managed user tool directory by
// bootstrap-environment.ts and validated (exact version) by
// verify-environment.ts.
// ------------------------------------------------------------

export interface GhArtifactInfo {
  extractedDirName: string;
  archiveName: string;
  binDirectory: string;
  binaryPath: string;
  downloadUrl: string;
}

export function extractGhVersion(raw: string): string {
  const match = /gh version\s+([0-9]+\.[0-9]+\.[0-9]+)/i.exec(raw) ?? /\b([0-9]+\.[0-9]+\.[0-9]+)\b/.exec(raw);
  if (!match) {
    throw new Error(`Unable to parse gh version from output: ${raw}`);
  }

  return match[1]!;
}

export function getGhArchitectureSuffix(): string {
  switch (process.arch) {
    case 'x64':
      return 'amd64';
    case 'arm64':
      return 'arm64';
    default:
      throw new Error(`Unsupported architecture for gh bootstrap: ${process.arch}`);
  }
}

export function getManagedGhVersionRoot(version: string): string {
  return join(homedir(), '.materia', 'tools', 'gh', version);
}

export function getGhArtifactInfo(version: string): GhArtifactInfo {
  const arch = getGhArchitectureSuffix();

  if (process.platform === 'win32') {
    const extractedDirName = `gh_${version}_windows_${arch}`;
    return {
      extractedDirName,
      archiveName: `${extractedDirName}.zip`,
      binDirectory: join(getManagedGhVersionRoot(version), 'bin'),
      binaryPath: join(getManagedGhVersionRoot(version), 'bin', 'gh.exe'),
      downloadUrl: `https://github.com/cli/cli/releases/download/v${version}/${extractedDirName}.zip`,
    };
  }

  if (process.platform === 'darwin') {
    const extractedDirName = `gh_${version}_macOS_${arch}`;
    return {
      extractedDirName,
      archiveName: `${extractedDirName}.zip`,
      binDirectory: join(getManagedGhVersionRoot(version), 'bin'),
      binaryPath: join(getManagedGhVersionRoot(version), 'bin', 'gh'),
      downloadUrl: `https://github.com/cli/cli/releases/download/v${version}/${extractedDirName}.zip`,
    };
  }

  if (process.platform === 'linux') {
    const extractedDirName = `gh_${version}_linux_${arch}`;
    return {
      extractedDirName,
      archiveName: `${extractedDirName}.tar.gz`,
      binDirectory: join(getManagedGhVersionRoot(version), 'bin'),
      binaryPath: join(getManagedGhVersionRoot(version), 'bin', 'gh'),
      downloadUrl: `https://github.com/cli/cli/releases/download/v${version}/${extractedDirName}.tar.gz`,
    };
  }

  throw new Error(`Automatic gh installation is not implemented for platform '${process.platform}'. Install GitHub CLI manually, then rerun the bootstrap.`);
}

export function getGhVersion(binaryPath = 'gh'): string | null {
  try {
    return extractGhVersion(getOutput(`${quoteArg(binaryPath)} --version`));
  } catch {
    return null;
  }
}

// ------------------------------------------------------------
// jq helpers
// The pinned jq is one binary from the jqlang/jq release, checked against the SHA-256 toolchain.jsonc pins for it,
// installed by bootstrap-environment.ts under ~/.materia/tools/jq/<version>/bin and validated by
// verify-environment.ts.
// ------------------------------------------------------------

/** The toolchain.jsonc key pinning each jq release binary's SHA-256, by the binary's operating system and CPU. */
export type JqSha256Key = 'jqSha256LinuxAmd64' | 'jqSha256LinuxArm64' | 'jqSha256MacosAmd64' | 'jqSha256MacosArm64' | 'jqSha256WindowsAmd64' | 'jqSha256WindowsArm64';

export interface JqArtifact {
  /** The release asset's name. */
  assetName: string;
  binDirectory: string;
  binaryPath: string;
  downloadUrl: string;
  /** The toolchain.jsonc key whose value is this binary's SHA-256. */
  sha256Key: JqSha256Key;
}

export function getManagedJqRoot(version?: string): string {
  const root = join(homedir(), '.materia', 'tools', 'jq');
  return version ? join(root, version) : root;
}

export function getJqArtifact(version: string, platform: string = process.platform, arch: string = process.arch): JqArtifact {
  const os = platform === 'win32' ? 'windows' : platform === 'darwin' ? 'macos' : platform === 'linux' ? 'linux' : null;
  const cpu = arch === 'x64' ? 'amd64' : arch === 'arm64' ? 'arm64' : null;
  if (!os || !cpu) {
    throw new Error(`Automatic jq installation is not implemented for ${platform}/${arch}. Install jq ${version} manually, then rerun the bootstrap.`);
  }
  const assetName = `jq-${os}-${cpu}${platform === 'win32' ? '.exe' : ''}`;
  const capital = (word: string) => word[0]!.toUpperCase() + word.slice(1);
  const sha256Key = `jqSha256${capital(os)}${capital(cpu)}` as JqSha256Key;
  const binDirectory = join(getManagedJqRoot(version), 'bin');
  const release = `https://github.com/jqlang/jq/releases/download/jq-${version}`;
  return {
    assetName,
    binDirectory,
    binaryPath: join(binDirectory, platform === 'win32' ? 'jq.exe' : 'jq'),
    downloadUrl: `${release}/${assetName}`,
    sha256Key,
  };
}

/** Blocks this thread for `ms` milliseconds: the bootstrap's commands are synchronous, so its pauses are too. */
export function sleepSync(ms: number): void {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

/**
 * Where Proto loads the plugin of each tool it manages. Proto's makers renamed themselves in December 2026, and Proto
 * 0.64.0 still asks their old address, which refuses downloads, for any plugin it has not cached. The versions are the
 * ones Proto 0.64.0 names itself (`proto debug config`): check them, or drop this, when the Proto pin moves.
 */
export const PROTO_PLUGINS: Readonly<Record<string, string>> = {
  bun: 'registry://ghcr.io/titon/bun_tool:0.17.0',
  node: 'registry://ghcr.io/titon/node_tool:0.18.0',
  pnpm: 'registry://ghcr.io/titon/node_depman_tool:0.21.0',
  moon: 'registry://ghcr.io/titon/moon_tool:0.5.0',
};

/** The pause after each failed `proto install` but the last: a growing delay, then the third and final try. */
export const PROTO_INSTALL_RETRY_DELAYS_MS: readonly number[] = [5_000, 15_000];

/** What `installProtoTool` did. */
export type ProtoInstallOutcome = 'installed' | 'failed-but-present' | 'missing';

/**
 * Installs one proto tool, trying `install` up to three times with a growing pause: a hosted runner's
 * store is empty, so every job downloads the tool from its release server, and one dropped download used to
 * pass unnoticed until a later step reported `moon: not found`. `failed-but-present` is every attempt
 * failing with the version already unpacked (a `--reinstall`), which the caller tolerates; `missing` is every
 * attempt failing without it, and the caller stops on it.
 */
export function installProtoTool(
  install: () => void,
  isInstalled: () => boolean,
  options: { delaysMs?: readonly number[]; sleep?: (ms: number) => void; onRetry?: (failedAttempt: number, delayMs: number) => void } = {},
): ProtoInstallOutcome {
  const delays = options.delaysMs ?? PROTO_INSTALL_RETRY_DELAYS_MS;
  const sleep = options.sleep ?? sleepSync;
  for (let attempt = 1; ; attempt++) {
    try {
      install();
      return 'installed';
    } catch {
      const delay = delays[attempt - 1];
      if (delay === undefined) break;
      options.onRetry?.(attempt, delay);
      sleep(delay);
    }
  }
  return isInstalled() ? 'failed-but-present' : 'missing';
}

/** A file's SHA-256 in lowercase hex, or null when it cannot be read. */
export function fileSha256(path: string): string | null {
  try {
    return createHash('sha256').update(readFileSync(path)).digest('hex');
  } catch {
    return null;
  }
}

/** The version `jq --version` reports: `1.8.2` of `jq-1.8.2`. */
export function extractJqVersion(raw: string): string {
  // Anchored: a build that says jq-1.8.2-dirty or jq-1.8.2rc1 is not the release.
  const match = /^jq-(\d+\.\d+(?:\.\d+)?)$/.exec(raw.trim());
  if (!match) {
    throw new Error(`Unable to parse jq version from output: ${raw}`);
  }
  return match[1]!;
}

/** The installed jq's bin directory, for the tool PATH. Read from disk, as the mingw one is: the bootstrap keeps one version. */
export function getJqBinDirs(): string[] {
  try {
    return readdirSync(getManagedJqRoot(), { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => join(getManagedJqRoot(entry.name), 'bin'))
      .filter((dir) => existsSync(dir));
  } catch {
    return [];
  }
}

// ------------------------------------------------------------
// .NET SDK helpers
// ------------------------------------------------------------

// The proto-managed pins in .prototools are DERIVED from toolchain.jsonc —
// bootstrap-environment.ts writes them with `proto pin --to local`. Reading them back lets
// verify-environment.ts catch the case where the two disagree: a hand-edited .prototools, a
// toolchain bump that was never followed by a bootstrap run, or a merge that
// updated one file and not the other. Only top-level `tool = "version"` entries
// are pins; everything from the first `[section]` header on is proto
// configuration, not a version.
export function readPrototoolsPins(path: string): Record<string, string> | null {
  if (!existsSync(path)) {
    return null;
  }

  try {
    const pins: Record<string, string> = {};
    for (const line of readFileSync(path, 'utf8').replace(/^﻿/, '').split(/\r?\n/)) {
      const trimmed = line.trim();
      if (trimmed.startsWith('[')) break;
      const match = /^([A-Za-z0-9_-]+)\s*=\s*"([^"]*)"$/.exec(trimmed);
      if (match) {
        pins[match[1]!] = match[2]!;
      }
    }
    return pins;
  } catch {
    return null;
  }
}

/** The exact .NET SDK versions toolchain.jsonc's comma-separated `dotnet` entry names. */
export function requiredDotnetSdks(dotnetEntry: string): string[] {
  const versions = dotnetEntry.split(',').map((version) => version.trim()).filter(Boolean);
  const invalid = versions.filter((version) => !/^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/.test(version));
  if (versions.length === 0 || invalid.length > 0) {
    throw new Error(`toolchain.jsonc's dotnet entry must be a list of exact SDK versions${invalid.length > 0 ? `; these are not: ${invalid.join(', ')}` : ''}.`);
  }
  return versions;
}

// Ensure common .NET install locations are on PATH, and set DOTNET_ROOT so
// the dotnet host and any apphost-shim global tools can find the runtime. If
// startup set DOTNET_ROOT to a valid location (has a dotnet binary), use it
// directly — do not re-probe and overwrite it with a system path.
export function setupDotnetEnvironment(): void {
  const inheritedDotnetBinary = process.env.DOTNET_ROOT ? (process.platform === 'win32' ? `${process.env.DOTNET_ROOT}\\dotnet.exe` : `${process.env.DOTNET_ROOT}/dotnet`) : null;

  if (inheritedDotnetBinary && existsSync(inheritedDotnetBinary)) {
    // The inherited root is valid — just ensure it is first on PATH.
    prependPath(process.env.DOTNET_ROOT);
    return;
  }

  // No valid DOTNET_ROOT inherited; probe known locations.
  if (process.env.DOTNET_ROOT) {
    delete process.env.DOTNET_ROOT;
  }
  const dotnetProbeDirs = process.platform === 'win32'
    ? [
      process.env.ProgramFiles ? `${process.env.ProgramFiles}\\dotnet` : null,
      process.env['ProgramFiles(x86)'] ? `${process.env['ProgramFiles(x86)']}\\dotnet` : null,
      process.env.USERPROFILE ? `${process.env.USERPROFILE}\\.dotnet` : null,
      process.env.LOCALAPPDATA ? `${process.env.LOCALAPPDATA}\\Microsoft\\dotnet` : null,
    ]
    : [
      process.env.HOME ? `${process.env.HOME}/.dotnet` : null,
      '/usr/local/share/dotnet',
      '/usr/share/dotnet',
    ];

  for (const dir of dotnetProbeDirs.filter(Boolean) as string[]) {
    const dotnetBinary = process.platform === 'win32' ? `${dir}\\dotnet.exe` : `${dir}/dotnet`;
    if (existsSync(dotnetBinary)) {
      prependPath(dir);
      process.env.DOTNET_ROOT = dir;
      break;
    }
  }
}

export function getInstalledDotnetSdks(): string[] {
  const versions = new Set<string>();
  const dotnetRoots = [
    process.env.DOTNET_ROOT,
    process.platform === 'win32' && process.env.ProgramFiles ? `${process.env.ProgramFiles}\\dotnet` : null,
    process.platform === 'win32' && process.env.USERPROFILE ? `${process.env.USERPROFILE}\\.dotnet` : null,
    process.platform === 'win32' && process.env.LOCALAPPDATA ? `${process.env.LOCALAPPDATA}\\Microsoft\\dotnet` : null,
    process.platform !== 'win32' ? '/usr/share/dotnet' : null,
    process.platform !== 'win32' && process.env.HOME ? `${process.env.HOME}/.dotnet` : null,
  ].filter(Boolean) as string[];

  for (const root of dotnetRoots) {
    try {
      const sdkDir = process.platform === 'win32' ? `${root}\\sdk` : `${root}/sdk`;
      if (!existsSync(sdkDir)) continue;
      for (const entry of readdirSync(sdkDir, { withFileTypes: true })) {
        if (entry.isDirectory()) {
          versions.add(entry.name);
        }
      }
    } catch {
      // Continue probing other known roots
    }
  }

  if (versions.size > 0) {
    return [...versions];
  }

  try {
    return getOutput('dotnet --list-sdks')
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => line.split(' ')[0]!);
  } catch {
    return [];
  }
}
