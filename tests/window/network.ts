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

// Checks that ChamTerm reaches no network: its processes have no connection, and a page that tries gets nowhere. Then the
// notice of a newer release, without asking GitHub. Exits non-zero at the first check that fails.
//
//   bun tests/window/network.ts                 the build in dist/
//   bun tests/window/network.ts <executable>    a packaged or installed app
import { strict as assert } from 'node:assert';
import { existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { latestRelease } from '../../src/host/update-check.ts';
import { App, configFile, newDirectory, temporary } from './app.ts';

const [executable] = process.argv.slice(2);
const windows = process.platform === 'win32';
const saw = (check: string, detail: string) => console.log(`${check.padEnd(9)} ${detail}`);
const run = (...command: string[]) => Bun.spawnSync(command).stdout.toString();
const NOTICE = `document.querySelector('#notice')`;

/** The processes of ChamTerm, without the shells in it: only these have its data folder on their command line. */
function processes(): number[] {
  const list = windows
    ? run('powershell.exe', '-NoProfile', '-Command', `Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -like '*--user-data-dir=*' } | ForEach-Object { "$($_.ProcessId) $($_.CommandLine)" }`)
    : run('ps', '-A', '-ww', '-o', 'pid=,args=');
  return list.split('\n').filter((line) => line.includes(temporary) && line.includes('--user-data-dir=')).map((line) => Number(/\d+/.exec(line)![0]));
}

/** The connections and open ports of the processes that are not on this machine alone. */
function connections(pids: number[]): string[] {
  const lines = windows
    ? run(join(process.env.SystemRoot!, 'System32', 'netstat.exe'), '-ano').split('\n').filter((line) => /^\s*(TCP|UDP)/.test(line) && pids.includes(Number(/(\d+)\s*$/.exec(line)?.[1])))
    : run('lsof', '-nP', '-a', '-i', '-p', pids.join()).split('\n').slice(1).filter(Boolean);
  // The debugger of the checks.
  return lines.filter((line) => !/(127\.0\.0\.1|\[::1\]):\d+/.test(line));
}

let hits = 0;
const server = Bun.serve({ port: 0, hostname: '127.0.0.1', fetch() {
  hits++;
  return new Response('reached', { headers: { 'Access-Control-Allow-Origin': '*' } });
} });

const app = await App.start(executable, [], newDirectory('network'));
try {
  await app.shellReady();
  const pids = processes();
  assert.ok(pids.includes(app.process.pid!) && pids.length > 1, `the processes of ChamTerm: ${pids.join()}`);
  // Chromium's own services ask in the first seconds, if at all.
  for (const end = Date.now() + 8000; Date.now() < end; await Bun.sleep(250)) assert.deepEqual(connections(pids), []);
  assert.ok(!existsSync(join(temporary, 'data', 'update-check.db')));
  saw('quiet', `${pids.length} processes have no connection`);

  // The content security policy would stop these already.
  await app.send('Page.setBypassCSP', { enabled: true });
  await app.send('Page.reload');
  await app.waitFor('the page again', 'globalThis.workspace?.active', 30);
  const tries = await app.evaluate<string[]>(`(async () => {
    const at = '127.0.0.1:${server.port}';
    const got = [];
    for (const host of [at, at.replace('127.0.0.1', 'localhost')]) got.push(await fetch('http://' + host).then(() => 'fetched', () => 'refused'));
    got.push(await new Promise((done) => { const socket = new WebSocket('ws://' + at); socket.onopen = () => done('open'); socket.onerror = () => done('refused'); }));
    got.push(await new Promise((done) => { const image = new Image(); image.onload = () => done('loaded'); image.onerror = () => done('refused'); image.src = 'http://' + at + '/a.png'; }));
    return got;
  })()`);
  assert.deepEqual(tries, Array(4).fill('refused'));
  assert.equal(hits, 0, 'the server was reached');
  saw('page', 'a page that tries without its content security policy reaches nothing');

  // As if GitHub had been asked a moment ago, so that nothing asks it now.
  await latestRelease(join(temporary, 'data', 'update-check.db'), Date.now(), async () => 'v99.1.0');
  writeFileSync(configFile, 'check-for-updates = true\n');
  await app.waitFor('the notice', `!${NOTICE}.hidden && ${NOTICE}.textContent.includes('ChamTerm 99.1.0 is available.')`);
  writeFileSync(configFile, 'check-for-updates = false\n');
  await app.waitFor('the notice to go', `${NOTICE}.hidden`);
  saw('update', 'a newer release is shown while the option is on');

  void app.evaluate('window.close()').catch(() => {});
  await app.exited;
} catch (error) {
  console.error(`FAILED: ${error instanceof Error ? error.message : error}`);
  app.process.kill();
  process.exit(1);
}
process.exit(0);
