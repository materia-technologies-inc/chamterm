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

// What a running ChamTerm uses: its processes, their memory, and on macOS the power of the whole machine.
import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync, readlinkSync } from 'node:fs';
import { dirname } from 'node:path';

export type Process = { pid: number; parent: number; file: string; bytes: number };

export function run(file: string, args: string[]): string {
  const { status, stdout, stderr, error } = spawnSync(file, args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (error) throw error;
  if (status !== 0) throw new Error(`${file} ended with code ${status}: ${stderr}`);
  return stdout;
}

/** The directory an app is installed in: on macOS its .app, elsewhere the one its executable is in. */
export const appDirectory = (executable: string) => /^.*?\.app(?=\/)/.exec(executable)?.[0] ?? dirname(executable);

/** A process and all the processes below it. */
export function tree(all: Process[], root: number): Process[] {
  const found = all.filter(({ pid }) => pid === root);
  // The list grows while it is walked.
  for (const { pid } of found) found.push(...all.filter((process) => process.parent === pid && !found.includes(process)));
  return found;
}

/** The memory of ChamTerm's own processes, ConPTY's among them, and of the shells and what runs in them. */
export function split(processes: Process[], directory: string): { app: number; shells: number; count: number } {
  const inside = (file: string) => file.toLowerCase().startsWith(directory.toLowerCase());
  const sum = (some: Process[]) => some.reduce((total, { bytes }) => total + bytes, 0);
  const own = processes.filter(({ file }) => inside(file));
  return { app: sum(own), shells: sum(processes.filter(({ file }) => !inside(file))), count: own.length };
}

/** Reads `ps -axo pid=,ppid=,comm=` with the memory from `top -l 1 -stats pid,mem`, whose sizes look like 85M or 5632K+. */
export function parseMac(ps: string, top: string): Process[] {
  const units = { B: 1, K: 2 ** 10, M: 2 ** 20, G: 2 ** 30 } as Record<string, number>;
  const memory = new Map([...top.matchAll(/^(\d+)\*?\s+([\d.]+)([BKMG])/gm)].map(([, pid, size, unit]) => [Number(pid), Number(size) * units[unit!]!]));
  return [...ps.matchAll(/^\s*(\d+)\s+(\d+)\s+(.*)$/gm)].map(([, pid, parent, file]) =>
    ({ pid: Number(pid), parent: Number(parent), file: file!.trim(), bytes: memory.get(Number(pid)) ?? 0 }));
}

/**
 * Reads a process on Linux: its parent from `stat`, whose second field can hold anything, and its memory from
 * `smaps_rollup`: what only it uses and has written. What it has not is its program's files, which every instance shares.
 */
export function parseLinux(pid: number, file: string, stat: string, smaps: string): Process {
  const written = Number(/^Private_Dirty:\s+(\d+) kB$/m.exec(smaps)?.[1] ?? 0);
  return { pid, parent: Number(stat.slice(stat.lastIndexOf(')') + 2).split(' ')[1]), file, bytes: written * 1024 };
}

function linuxProcesses(): Process[] {
  return readdirSync('/proc').filter((name) => /^\d+$/.test(name)).flatMap((pid) => {
    const read = (name: string) => readFileSync(`/proc/${pid}/${name}`, 'utf8');
    try {
      return [parseLinux(Number(pid), readlinkSync(`/proc/${pid}/exe`), read('stat'), read('smaps_rollup'))];
    } catch {
      // It has ended, or is another user's.
      return [];
    }
  });
}

/**
 * Every process, with the memory only it uses: what Task Manager shows on Windows (the private working set), what Activity
 * Monitor shows on macOS (the footprint), and the private memory it has written on Linux.
 */
export function processes(): Process[] {
  if (process.platform === 'darwin') return parseMac(run('ps', ['-axo', 'pid=,ppid=,comm=']), run('top', ['-l', '1', '-stats', 'pid,mem']));
  if (process.platform === 'linux') return linuxProcesses();
  const script = `$memory = @{}
Get-CimInstance Win32_PerfRawData_PerfProc_Process -Property IDProcess,WorkingSetPrivate | ForEach-Object { $memory[[int]$_.IDProcess] = $_.WorkingSetPrivate }
ConvertTo-Json -Compress @(Get-CimInstance Win32_Process -Property ProcessId,ParentProcessId,ExecutablePath,Name | ForEach-Object {
  @{ pid = $_.ProcessId; parent = $_.ParentProcessId; file = if ($_.ExecutablePath) { $_.ExecutablePath } else { $_.Name }; bytes = [long]$memory[[int]$_.ProcessId] } })`;
  return JSON.parse(run('powershell.exe', ['-NoProfile', '-Command', script])) as Process[];
}

/** The power of the CPU, GPU and Neural Engine together, in mW, one figure per sample of `powermetrics`. */
export const parsePower = (output: string) =>
  [...output.matchAll(/^Combined Power \(CPU \+ GPU \+ ANE\): (\d+) mW/gm)].map(([, power]) => Number(power));

export function median(values: number[]): number {
  if (values.length === 0) throw new Error('no values');
  const sorted = values.toSorted((a, b) => a - b);
  const middle = sorted.length >> 1;
  return sorted.length % 2 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2;
}
