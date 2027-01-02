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

// Starts a program from an administrator's process without the administrator's rights, on Windows: with the integrity
// level Medium, as a program has that nobody ran as administrator. `runas /trustlevel` leaves High on a machine without
// User Account Control, as GitHub's runners are.
import { dlopen, type Pointer, ptr, read } from 'bun:ffi';
import { strict as assert } from 'node:assert';

const TOKEN_ALL_ACCESS = 0xf01ff;
const LUA_TOKEN = 4;
const TOKEN_USER = 1, TOKEN_OWNER = 4, TOKEN_DEFAULT_DACL = 6, TOKEN_INTEGRITY_LEVEL = 25;
const SE_GROUP_INTEGRITY = 0x20;
const CREATE_UNICODE_ENVIRONMENT = 0x400;
const STILL_ACTIVE = 259;

const wide = (text: string) => Buffer.from(`${text}\0`, 'utf16le');
/** Holds one pointer, or two numbers of 32 bits. */
const cell = (...values: (number | bigint)[]) => BigUint64Array.from(values.length ? values.map(BigInt) : [0n]);

/** Gives the process id, and what tells whether it runs or how it ended. The program has no console, and `env` is its whole environment. */
export function startOrdinary(command: string[], env: Record<string, string | undefined>): { pid: number; state(): string } {
  const { symbols: kernel32 } = dlopen('kernel32.dll', {
    GetCurrentProcess: { args: [], returns: 'ptr' },
    GetLastError: { args: [], returns: 'u32' },
    CloseHandle: { args: ['u64'], returns: 'bool' },
    GetExitCodeProcess: { args: ['u64', 'ptr'], returns: 'bool' },
  });
  const { symbols: advapi32 } = dlopen('advapi32.dll', {
    OpenProcessToken: { args: ['ptr', 'u32', 'ptr'], returns: 'bool' },
    CreateRestrictedToken: { args: ['u64', 'u32', 'u32', 'ptr', 'u32', 'ptr', 'u32', 'ptr', 'ptr'], returns: 'bool' },
    GetTokenInformation: { args: ['u64', 'i32', 'ptr', 'u32', 'ptr'], returns: 'bool' },
    SetTokenInformation: { args: ['u64', 'i32', 'ptr', 'u32'], returns: 'bool' },
    ConvertStringSidToSidW: { args: ['ptr', 'ptr'], returns: 'bool' },
    ConvertSidToStringSidW: { args: ['u64', 'ptr'], returns: 'bool' },
    ConvertStringSecurityDescriptorToSecurityDescriptorW: { args: ['ptr', 'u32', 'ptr', 'ptr'], returns: 'bool' },
    GetSecurityDescriptorDacl: { args: ['u64', 'ptr', 'ptr', 'ptr'], returns: 'bool' },
    CreateProcessAsUserW: { args: ['u64', 'ptr', 'ptr', 'ptr', 'ptr', 'bool', 'u32', 'ptr', 'ptr', 'ptr', 'ptr'], returns: 'bool' },
  });
  const done = (worked: boolean, what: string) => assert.ok(worked, `${what}: error ${kernel32.GetLastError()}`);

  const own = cell();
  done(advapi32.OpenProcessToken(kernel32.GetCurrentProcess(), TOKEN_ALL_ACCESS, own), 'OpenProcessToken');
  const token = cell();
  done(advapi32.CreateRestrictedToken(own[0]!, LUA_TOKEN, 0, null, 0, null, 0, null, token), 'CreateRestrictedToken');

  // What an administrator's process makes belongs to the administrators, which this one is not anymore.
  const user = new BigUint64Array(16);
  done(advapi32.GetTokenInformation(token[0]!, TOKEN_USER, user, user.byteLength, cell()), 'GetTokenInformation');
  done(advapi32.SetTokenInformation(token[0]!, TOKEN_OWNER, cell(user[0]!), 8), 'the owner');
  const text = cell();
  done(advapi32.ConvertSidToStringSidW(user[0]!, text), 'ConvertSidToStringSid');
  let sid = '';
  for (let at = 0, code; (code = read.u16(Number(text[0]) as Pointer, at)); at += 2) sid += String.fromCharCode(code);
  const descriptor = cell(), dacl = cell();
  done(advapi32.ConvertStringSecurityDescriptorToSecurityDescriptorW(wide(`D:(A;;GA;;;SY)(A;;GA;;;${sid})`), 1, descriptor, null), 'the descriptor');
  done(advapi32.GetSecurityDescriptorDacl(descriptor[0]!, cell(), dacl, cell()), 'GetSecurityDescriptorDacl');
  done(advapi32.SetTokenInformation(token[0]!, TOKEN_DEFAULT_DACL, dacl, 8), 'the default access');

  const medium = cell();
  done(advapi32.ConvertStringSidToSidW(wide('S-1-16-8192'), medium), 'ConvertStringSidToSid');
  done(advapi32.SetTokenInformation(token[0]!, TOKEN_INTEGRITY_LEVEL, cell(medium[0]!, SE_GROUP_INTEGRITY), 16), 'the integrity level');

  const startup = new BigUint64Array(13);
  startup[0] = BigInt(startup.byteLength);
  const started = new BigUint64Array(3);
  const line = wide(command.map((part) => `"${part}"`).join(' '));
  const block = wide(Object.entries(env).flatMap(([name, value]) => value === undefined ? [] : [`${name}=${value}\0`]).join(''));
  done(advapi32.CreateProcessAsUserW(token[0]!, null, ptr(line), null, null, false, CREATE_UNICODE_ENVIRONMENT, block, null, startup, started), 'CreateProcessAsUser');
  for (const handle of [started[1]!, token[0]!, own[0]!]) kernel32.CloseHandle(handle);
  const state = () => {
    const code = new Uint32Array(1);
    kernel32.GetExitCodeProcess(started[0]!, code);
    return code[0] === STILL_ACTIVE ? 'runs' : `ended with code 0x${code[0]!.toString(16)}`;
  };
  return { pid: Number(started[2]! & 0xffffffffn), state };
}
