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
 * @fileoverview Installs the part of the toolchain that Bun can install: Node, PNPM and Moon through Proto, the one
 * pinned Rust toolchain with its WebAssembly targets, the GitHub CLI, jq, and on Windows x64 the MinGW-w64 gcc.
 *
 * startup.ps1 and startup.sh run first and are the only installers of Proto, Bun and (on Windows) .NET, because
 * Windows locks a running executable. verify-environment.ts runs after and checks everything.
 *
 * Run it through startup.ps1 or startup.sh, with the repository's root as the working directory.
 *
 *   --reinstall   install the Proto-managed tools again, for a damaged tool store
 *   --ci          install exactly what this copy pins, whatever the machine was set up with, and record nothing
 */

import { createHash } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import process from 'node:process';

import {
  ensureToolPathsOnPath,
  extractJqVersion,
  fileSha256,
  getBootstrapEntrypointCommand,
  getCargoBinDir,
  getGhArtifactInfo,
  getGhVersion,
  getJqArtifact,
  getManagedGhVersionRoot,
  getManagedJqRoot,
  getManagedMingwRoot,
  getMingwArtifact,
  getMingwBinDir,
  getOutput,
  getPinnedRustToolchain,
  getProtoShimPath,
  getProtoToolVersionDir,
  getProtoVersion,
  getRustHostTriple,
  installProtoTool,
  PROTO_INSTALL_RETRY_DELAYS_MS,
  PROTO_PLUGINS,
  getRustupHome,
  getRustVersion,
  isPinnedRustToolchain,
  loadToolchainConfig,
  type ToolchainConfig,
  log,
  normalizePathForComparison,
  prependPath,
  quoteArg,
  readPrototoolsPins,
  resolveCommandPaths,
  run,
  toolsMissingShims,
} from './environment-utilities.ts';
import { copiedRelease, currentScope, FOR_CI, recordMachineRelease } from './machine-release.ts';

// ------------------------------------------------------------
// Load toolchain.jsonc, then self-heal PATH with the pinned rust version so
// the rustup toolchain dirs resolve as they will for a build.
// ------------------------------------------------------------
log('Reading toolchain.jsonc');
const config = loadToolchainConfig();

// True when this copy of the baseline is older than the one the machine was set up with. The machine is then
// left as it is. Bun, Node, PNPM and Moon install side by side, so the versions this repository names are added and
// pinned for it alone; everything else on the machine stays newer.
const repositoryOnly = currentScope() === 'repository-only';

ensureToolPathsOnPath(config.rust);

// ------------------------------------------------------------
// Precondition: Proto must already be installed.
// This script never installs or updates Proto: pinning tools with the wrong
// Proto would defeat the pins, so stop here.
// ------------------------------------------------------------
log('Checking Proto prerequisite');

const actualProto = getProtoVersion();
if (actualProto === null) {
  console.error('❌ Proto is not installed or not on PATH.');
  console.error(`   Fix:      run ${getBootstrapEntrypointCommand()}`);
  process.exit(1);
}

if (!repositoryOnly && actualProto !== config.proto && !actualProto.startsWith(config.proto + '.')) {
  console.error('❌ Proto version mismatch');
  console.error(`   Expected: ${config.proto}`);
  console.error(`   Actual:  ${actualProto}`);
  console.error(`   Fix:      rerun ${getBootstrapEntrypointCommand()}`);
  process.exit(1);
}

console.log(`✔ Proto ${actualProto}`);

// ------------------------------------------------------------
// Ensure proto-managed tools are installed and pinned
// Proto reads .prototools and requires each pinned version to be
// installed before it will run commands using those tools.
// ------------------------------------------------------------
log('Installing proto-managed tools');

// The startup scripts set this too, but a repository may run this script by itself.
process.env.PROTO_BUILTIN_REGISTRY_NAMESPACE = 'titon';

// Each command is attempted separately, and its failure recorded against it, so that a pin that did not take is
// named here rather than found later as a version mismatch.
const pinFailures: string[] = [];

const attempt = (command: string): void => {
  try {
    run(command);
  } catch {
    pinFailures.push(command);
  }
};

const protoManagedPins: Array<[string, string]> = [
  ['bun', config.bun],
  ['node', config.node],
  ['pnpm', config.pnpm],
  ['moon', config.moon],
];

// `--reinstall` forces the install even when the version is already unpacked.
// The escape hatch for a suspected corrupt or partial tool store; without it
// the fast-path below would skip such a directory forever.
const forceReinstall = process.argv.includes('--reinstall');

/**
 * Whether proto already has this exact version unpacked.
 *
 * `proto install` is a network call with no timeout, and proto serializes installs, so one stalled download can hold
 * up every build on the machine.
 *
 * Checking the store first takes the network off the common path entirely.
 *
 * This is a fast-path, not a replacement for verification. When the directory is
 * absent the install still runs, and the `.prototools` assertion below remains
 * the real gate for the PINS. A directory that exists but holds a corrupt or
 * half-extracted tool is caught by verify-environment.ts, which runs each tool and compares
 * the reported version — so the failure mode is a clear version mismatch at
 * `verify-environment`, not a silent wrong build. `--reinstall` is the manual
 * override for that case.
 */
const isToolInstalled = (tool: string, version: string): boolean => existsSync(getProtoToolVersionDir(tool, version));

// The tools whose install the fast-path skipped: `proto install` is what writes their shims and bins.
const skippedInstalls: string[] = [];

for (const [tool, version] of protoManagedPins) {
  // Proto's shims read this, so the tools run in a later terminal or CI step, which does not have the variable above.
  // `proto install`, `regen`, `clean` and `status` do not: they need the variable.
  if (!repositoryOnly) attempt(`proto plugin add --to global ${tool} ${PROTO_PLUGINS[tool]}`);

  // A failing install is retried, then tolerated only when the version is
  // already unpacked (a --reinstall); a tool still missing stops the phase here.
  if (!forceReinstall && isToolInstalled(tool, version)) {
    console.log(`✔ ${tool} ${version} already installed (skipping network install)`);
    skippedInstalls.push(tool);
  } else if (tool === 'bun' && process.platform === 'win32' && process.versions.bun !== undefined) {
    // This process is that Bun, and Windows locks a running executable: an install here fails, or replaces
    // part of it. startup.ps1 installs the pinned Bun before this script starts.
    console.log(`⚠ bun ${version}: not reinstalled from inside the running Bun on Windows; startup.ps1 installs it`);
  } else {
    const command = `proto install ${tool} ${version}`;
    const tries = PROTO_INSTALL_RETRY_DELAYS_MS.length + 1;
    const outcome = installProtoTool(() => run(command), () => isToolInstalled(tool, version), {
      onRetry: (failed, delayMs) => console.warn(`⚠ ${command} failed (attempt ${failed} of ${tries}); trying again in ${delayMs / 1000} s`),
    });
    if (outcome === 'failed-but-present') pinFailures.push(command);
    if (outcome === 'missing') {
      console.error(`❌ ${tool} ${version} is not installed: \`${command}\` failed ${tries} times.`);
      console.error(`   proto's output above names the URL it could not download. Rerun the bootstrap once the download works.`);
      process.exit(1);
    }
  }

  // The pins always run: they are local file writes with no network involved,
  // and .prototools is what proto actually resolves from — skipping them would
  // leave a correctly installed tool unpinned.
  if (!repositoryOnly) attempt(`proto pin --to global ${tool} ${version}`);
  // Writes ./.prototools in the working directory, which is the repository's root.
  attempt(`proto pin --to local ${tool} ${version}`);
}

// A store restored without its shims and bins (a hosted runner's cache of ~/.proto/tools) skipped every
// install above and left nothing to run: rebuild them from the global pins just written. A developer's machine,
// whose shims exist, never gets here.
const unlinked = toolsMissingShims(skippedInstalls, (tool) => existsSync(getProtoShimPath(tool)));
if (unlinked.length > 0) {
  console.log(`⚠ ${unlinked.join(', ')}: unpacked but without a shim; regenerating proto's shims and bins`);
  attempt('proto regen --bin');
  // As with a tool still missing after its install: stop here, naming it, not at a later step's "not found".
  const stillUnlinked = toolsMissingShims(unlinked, (tool) => existsSync(getProtoShimPath(tool)));
  if (stillUnlinked.length > 0) {
    console.error(`❌ ${stillUnlinked.join(', ')}: still without a shim after \`proto regen --bin\`; its output above says why.`);
    process.exit(1);
  }
}

// Assert the derived state rather than trusting the commands that produced it.
// .prototools is what proto actually resolves bun/node/moon/pnpm from, so a pin
// that silently did not land means every later build runs a different version
// than toolchain.jsonc declares. Failing here names the offending command;
// failing in verify-environment.ts only names the symptom.
{
  const writtenPins = readPrototoolsPins('./.prototools');
  const mismatched = protoManagedPins.filter(([tool, version]) => writtenPins?.[tool] !== version);

  if (writtenPins === null || mismatched.length > 0) {
    console.error('❌ .prototools does not reflect toolchain.jsonc after pinning');
    if (writtenPins === null) {
      console.error('   .prototools is missing or unreadable at the repository root');
    } else {
      for (const [tool, version] of protoManagedPins) {
        const found = writtenPins[tool] ?? '(missing)';
        console.error(`   ${(tool + ':').padEnd(7)} ${found === version ? '[OK]  ' : '[FAIL]'} found: ${found} expected: ${version}`);
      }
    }
    if (pinFailures.length > 0) {
      console.error('   Commands that failed:');
      for (const command of pinFailures) console.error(`     ${command}`);
    } else {
      console.error('   No proto command reported an error, so proto wrote a file that disagrees with its own arguments —');
      console.error('   check that the working directory is the repository root and that .prototools is writable.');
    }
    process.exit(1);
  }

  console.log(`✔ .prototools pins (${protoManagedPins.map(([tool]) => tool).join(', ')})`);
}

if (pinFailures.length > 0) {
  // Reached only when the pins are correct despite a failed command — an
  // already-installed tool, typically. Worth saying, not worth failing on.
  console.warn(`[WARN] ${pinFailures.length} proto command(s) failed but the resulting pins are correct:`);
  for (const command of pinFailures) console.warn(`         ${command}`);
}

if (repositoryOnly) {
  log('This repository\'s own versions are installed and pinned; the rest of the machine was left alone');
  process.exit(0);
}

// Recorded before the first shared tool moves, so that an older copy keeps off a half-finished setup too.
if (!FOR_CI) recordMachineRelease(copiedRelease());

// ------------------------------------------------------------
// Enforce single Rust toolchain
// The pinned version in toolchain.jsonc becomes the only installed version.
// Any other Rust toolchains are removed to prevent drift, MSRV mismatches,
// or "works on my machine" failures.
// ------------------------------------------------------------
log('Enforcing Rust toolchain');

const expectedRust = config.rust;
// The toolchain's rustup name: `1.100.1-x86_64-pc-windows-gnu` on Windows x64, so the MSVC toolchain of
// the same version, which needs Visual Studio to link, is not the pin; the version alone elsewhere.
const rustToolchain = getPinnedRustToolchain(expectedRust);
const rustHost = getRustHostTriple();
let actualRust = getRustVersion();

// The toolchain rustup uses by default, by name. A `stable` that happens to be the pinned version
// passes the version check, and is then removed below as an extra toolchain: rustup reinstalls the
// missing default on the next call, without the wasm32 targets, and cargo builds with it. `rustup default` ignores
// a RUSTUP_TOOLCHAIN or rust-toolchain.toml override, so this is the real default. Empty when rustup
// is absent or no default is set, which rustup reports as a sentence rather than a name.
function defaultToolchain(): string {
  try {
    const line = getOutput('rustup default');
    return /\(default\)\s*$/.test(line) ? line.split(' ')[0]!.trim() : '';
  } catch {
    return '';
  }
}

// If rustc is not the expected version, or the default is not the pinned toolchain, fix it
const initialDefault = defaultToolchain();
if (actualRust !== expectedRust || !isPinnedRustToolchain(initialDefault, expectedRust)) {
  if (actualRust === expectedRust) {
    console.warn(`⚠️ Rust ${expectedRust} found, but rustup's default toolchain is ${initialDefault || 'not set, or rustup is missing'}`);
    console.warn('   Fixing toolchain...');
  } else if (actualRust) {
    console.warn(`⚠️ Rust version mismatch: expected ${expectedRust}, found ${actualRust}`);
    console.warn('   Fixing toolchain...');
  } else {
    console.warn('⚠️ rustc not found — installing Rust toolchain...');
    // Install rustup if not present
    try {
      getOutput('rustup --version');
    } catch {
      if (process.platform === 'win32') {
        const host = rustHost ? ` --default-host ${rustHost}` : '';
        const directory = mkdtempSync(join(tmpdir(), 'materia-rustup-'));
        const installer = join(directory, 'rustup-init.exe');
        await downloadFile(`https://win.rustup.rs/${process.arch === 'arm64' ? 'aarch64' : 'x86_64'}`, installer);
        run(`${quoteArg(installer)} -y --default-toolchain none${host}`);
        rmSync(directory, { recursive: true, force: true });
      } else {
        run(`curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y --default-toolchain none`);
      }
    }
  }

  // A bare version, a rust-toolchain.toml channel or `stable` resolves to rustup's default host, so on
  // Windows x64 that host is the GNU one too.
  if (rustHost) run(`rustup set default-host ${rustHost}`);
  run(`rustup install ${rustToolchain}`);
  run(`rustup default ${rustToolchain}`);
}

// Remove all other toolchains
const toolchains = getOutput('rustup toolchain list')
  .split('\n')
  .map((line) => line.split(' ')[0]!.trim())
  .filter((name) => name && !isPinnedRustToolchain(name, expectedRust));

for (const tc of toolchains) {
  console.log(`Removing extra toolchain: ${tc}`);
  run(`rustup toolchain uninstall ${tc}`);
}

// Confirm the enforcement took effect before continuing to install steps
// that depend on cargo/rustc (full toolchain validation happens later in
// verify-environment.ts).
// The PATH this process healed at start may name a toolchain just removed (the MSVC one, on Windows x64).
ensureToolPathsOnPath(expectedRust);
actualRust = getRustVersion();
if (actualRust !== expectedRust || !isPinnedRustToolchain(defaultToolchain(), expectedRust)) {
  console.error('❌ Rust toolchain enforcement failed.');
  process.exit(1);
}

console.log(`✔ Rust ${actualRust} (only toolchain installed: ${defaultToolchain()})`);

// ------------------------------------------------------------
// Detect non-rustup Rust installs coexisting with the enforced toolchain
// (e.g. Homebrew's). Version checks alone cannot see these — the versions
// can coincide — yet a self-contained rust that wins PATH resolution in some
// other shell has no rustup to add the wasm32 target and fails the build
// there. Flag only: uninstalling a developer's Homebrew package is not ours
// to do. verify-environment.ts checks where the effective rustc comes from.
// ------------------------------------------------------------
{
  const rustupDirNorms = [normalizePathForComparison(getCargoBinDir()), normalizePathForComparison(getRustupHome())];
  const foreignRustcs = resolveCommandPaths('rustc').filter((path) => {
    const norm = normalizePathForComparison(path);
    return !rustupDirNorms.some((dir) => norm.startsWith(dir));
  });

  if (foreignRustcs.length > 0) {
    for (const path of foreignRustcs) {
      console.warn(`⚠️ Non-rustup rustc also present on PATH: ${path}`);
    }
    console.warn('   Consider removing it (e.g. brew uninstall rust) so ad-hoc shells');
    console.warn('   cannot resolve a Rust that has no wasm32 target.');
  }
}

// ------------------------------------------------------------
// Install wasm target
// ------------------------------------------------------------
log('Ensuring the wasm32 targets are installed');
run(`rustup target add ${config.wasmTarget} ${config.wasiTarget} --toolchain ${rustToolchain}`);

// A toolchain installed with a minimal profile has no clippy. Idempotent, like the targets.
log('Ensuring clippy is installed');
run(`rustup component add clippy --toolchain ${rustToolchain}`);

// ------------------------------------------------------------
// MinGW-w64 gcc, Windows x64 only
// The windows-gnu toolchain links with gcc, and the cc crate compiles C with it, so a Windows build needs no Visual Studio. The pinned release is checked against its
// SHA-256 before it is unpacked, and a marker beside it records the hash it was installed from, so a pin
// that moves reinstalls. Other versions are removed, as other Rust toolchains are.
// ------------------------------------------------------------
async function ensurePinnedMingw(tag: string, sha256: string): Promise<void> {
  const root = getManagedMingwRoot(tag);
  const bin = getMingwBinDir(tag);
  const marker = join(root, '.installed-sha256');
  const installed = existsSync(marker) ? readFileSync(marker, 'utf8').trim() : '';

  if (installed === sha256 && existsSync(join(bin, 'gcc.exe'))) {
    console.log(`✔ MinGW-w64 gcc ${tag} (exact pinned version)`);
  } else {
    console.warn(`⚠️ MinGW-w64 gcc ${tag} not installed. Installing the pinned release...`);
    const artifact = getMingwArtifact(tag);
    const archivePath = join(root, artifact.archiveName);
    rmSync(root, { recursive: true, force: true });
    mkdirSync(root, { recursive: true });

    await downloadFile(artifact.downloadUrl, archivePath);
    const actual = createHash('sha256').update(readFileSync(archivePath)).digest('hex');
    if (actual !== sha256) {
      rmSync(root, { recursive: true, force: true });
      console.error('❌ MinGW-w64 archive checksum mismatch');
      console.error(`   URL:      ${artifact.downloadUrl}`);
      console.error(`   Expected: ${sha256} (toolchain.jsonc mingwSha256)`);
      console.error(`   Actual:   ${actual}`);
      process.exit(1);
    }

    run(`${quoteArg(windowsTar())} -xf ${quoteArg(archivePath)} -C ${quoteArg(root)}`);
    rmSync(archivePath, { force: true });

    if (!existsSync(join(bin, 'gcc.exe'))) {
      console.error(`❌ MinGW-w64 gcc not found at ${bin} after unpacking ${artifact.archiveName}`);
      process.exit(1);
    }
    writeFileSync(marker, `${sha256}\n`);
    console.log(`✔ MinGW-w64 gcc ${tag} installed (${bin})`);
  }

  removeOtherVersions(getManagedMingwRoot(), tag);
  prependPath(bin);
}

// ------------------------------------------------------------
// Install/upgrade GitHub CLI if needed
// ------------------------------------------------------------

/** Keeps one version of a managed tool, so that PATH can find it without naming a version. */
function removeOtherVersions(toolRoot: string, version: string): void {
  for (const entry of readdirSync(toolRoot, { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.name === version) continue;
    console.log(`Removing superseded ${basename(toolRoot)} ${entry.name}`);
    // Windows refuses to remove a program that is running. The pinned one is in place, so this only warns.
    try {
      rmSync(join(toolRoot, entry.name), { recursive: true, force: true });
    } catch (error) {
      console.warn(`⚠️ Could not remove it: ${error instanceof Error ? error.message : error}`);
    }
  }
}

async function downloadFile(url: string, targetPath: string): Promise<void> {
  mkdirSync(dirname(targetPath), { recursive: true });
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to download ${url}: HTTP ${response.status}`);
  }

  const bytes = new Uint8Array(await response.arrayBuffer());
  writeFileSync(targetPath, bytes);
}

/**
 * Windows' own tar, which reads zip and 7z; a Git Bash tar earlier on PATH does not. Never Windows PowerShell's
 * Expand-Archive: started from PowerShell 7, it loads that version's module and fails.
 */
function windowsTar(): string {
  return join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe');
}

function extractGhArchive(version: string, archivePath: string): void {
  const installRoot = getManagedGhVersionRoot(version);
  mkdirSync(installRoot, { recursive: true });

  if (process.platform === 'win32') {
    run(`${quoteArg(windowsTar())} -xf ${quoteArg(archivePath)} -C ${quoteArg(installRoot)}`);
    return;
  }

  if (process.platform === 'darwin') {
    run(`ditto -x -k ${quoteArg(archivePath)} ${quoteArg(installRoot)}`);
    return;
  }

  run(`tar -xzf ${quoteArg(archivePath)} -C ${quoteArg(installRoot)}`);
}

function normalizeGhInstallLayout(version: string, artifact: ReturnType<typeof getGhArtifactInfo>): void {
  const installRoot = getManagedGhVersionRoot(version);
  const nestedRoot = join(installRoot, artifact.extractedDirName);

  if (!existsSync(nestedRoot) || existsSync(artifact.binDirectory)) {
    return;
  }

  for (const entry of readdirSync(nestedRoot)) {
    renameSync(join(nestedRoot, entry), join(installRoot, entry));
  }

  rmSync(nestedRoot, { recursive: true, force: true });
}

async function ensureExactGhCli(expectedVersion: string): Promise<void> {
  const artifact = getGhArtifactInfo(expectedVersion);
  prependPath(artifact.binDirectory);

  const managedVersion = existsSync(artifact.binaryPath) ? getGhVersion(artifact.binaryPath) : null;
  if (managedVersion === expectedVersion) {
    console.log(`✔ gh ${managedVersion} (exact pinned version)`);
    return;
  }

  if (managedVersion) {
    console.warn(`⚠️ Managed GitHub CLI version mismatch. Expected ${expectedVersion}, found ${managedVersion}. Reinstalling exact pinned version...`);
  } else {
    console.warn(`⚠️ Managed GitHub CLI ${expectedVersion} not found. Installing exact pinned version...`);
  }

  const installRoot = getManagedGhVersionRoot(expectedVersion);
  const archivePath = join(installRoot, artifact.archiveName);
  rmSync(installRoot, { recursive: true, force: true });
  mkdirSync(installRoot, { recursive: true });

  await downloadFile(artifact.downloadUrl, archivePath);
  extractGhArchive(expectedVersion, archivePath);
  normalizeGhInstallLayout(expectedVersion, artifact);
  rmSync(archivePath, { force: true });

  const updated = existsSync(artifact.binaryPath) ? getGhVersion(artifact.binaryPath) : null;
  if (updated !== expectedVersion) {
    const actualText = updated ?? '(not found after install)';
    console.error('❌ GitHub CLI version mismatch');
    console.error(`   Expected: ${expectedVersion}`);
    console.error(`   Actual:  ${actualText}`);
    console.error(`   Fix:      rerun ${getBootstrapEntrypointCommand()}`);
    process.exit(1);
  }

  console.log(`✔ gh ${updated} (exact pinned version)`);
}

log('Checking GitHub CLI');
await ensureExactGhCli(config.gh);
removeOtherVersions(dirname(getManagedGhVersionRoot(config.gh)), config.gh);

// ------------------------------------------------------------
// jq
// The release binary is kept only when its SHA-256 is the one toolchain.jsonc pins for the platform
// (jqSha256<Os><Cpu>), and an installed one with another hash is replaced.
// ------------------------------------------------------------
function installedJqVersion(binaryPath: string): string | null {
  try {
    return extractJqVersion(getOutput(`${quoteArg(binaryPath)} --version`));
  } catch {
    return null;
  }
}

async function ensureExactJq(version: string, pins: ToolchainConfig): Promise<void> {
  const artifact = getJqArtifact(version);
  const root = getManagedJqRoot(version);
  const expected = pins[artifact.sha256Key];

  if (existsSync(artifact.binaryPath) && fileSha256(artifact.binaryPath) === expected && installedJqVersion(artifact.binaryPath) === version) {
    console.log(`✔ jq ${version} (exact pinned version)`);
  } else {
    console.warn(`⚠️ jq ${version} not installed. Installing the pinned release...`);
    rmSync(root, { recursive: true, force: true });
    const downloaded = join(root, artifact.assetName);
    await downloadFile(artifact.downloadUrl, downloaded);

    const actual = fileSha256(downloaded);
    if (expected !== actual) {
      rmSync(root, { recursive: true, force: true });
      console.error('❌ jq checksum mismatch');
      console.error(`   URL:      ${artifact.downloadUrl}`);
      console.error(`   Expected: ${expected} (toolchain.jsonc ${artifact.sha256Key})`);
      console.error(`   Actual:   ${actual}`);
      process.exit(1);
    }

    mkdirSync(artifact.binDirectory, { recursive: true });
    renameSync(downloaded, artifact.binaryPath);
    if (process.platform !== 'win32') chmodSync(artifact.binaryPath, 0o755);

    const installed = installedJqVersion(artifact.binaryPath);
    if (installed !== version) {
      console.error('❌ jq version mismatch');
      console.error(`   Expected: ${version}`);
      console.error(`   Actual:   ${installed ?? '(does not run)'}`);
      process.exit(1);
    }
    console.log(`✔ jq ${version} installed (${artifact.binDirectory})`);
  }

  removeOtherVersions(getManagedJqRoot(), version);
  prependPath(artifact.binDirectory);
}

log('Checking jq');
await ensureExactJq(config.jq, config);

if (rustHost) {
  log('Checking the MinGW-w64 gcc');
  await ensurePinnedMingw(config.mingw, config.mingwSha256);
}

// ------------------------------------------------------------
// Clean up old Proto-managed tool versions
// ------------------------------------------------------------
// Not in a CI job, which has nothing to prune: proto 0.64 removes a version whose .last-used is in the future, even by
// half a second, so a clock stepped back just after a tool ran deletes that tool while it is in use.
// A kept runner sets itself up with --ci before it takes a job, and cleans here, or its old versions would pile up.
if (process.env.CI || process.env.GITHUB_ACTIONS) {
  log('Proto tool versions are not cleaned in a CI job');
} else {
  log('Cleaning old Proto tool versions');
  try {
    run('proto clean --days 30 --yes');
  } catch (e) {
    console.warn('[WARN] Proto clean failed: ' + (e instanceof Error ? e.message : String(e)));
    console.warn('[WARN] This is usually due to a locked file (e.g. Node still running). You may need to close all related processes and try again, but this does not affect the rest of the bootstrap.');
  }
}

log('The tools are installed');
