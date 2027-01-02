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

import { afterAll, expect, test } from 'bun:test';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { type Answer, askInstance, listen, question, readNotice, refusal } from './elevation.ts';

const folder = mkdtempSync(join(tmpdir(), 'chamterm-elevation-'));
afterAll(() => rmSync(folder, { recursive: true, force: true }));

test('a notice that names anything but a pipe of ChamTerm on this machine is none', () => {
  const file = join(folder, 'notice.json');
  const read = (text: string) => {
    writeFileSync(file, text);
    return readNotice(file);
  };
  const pipe = '\\\\.\\pipe\\chamterm-0b0b0b0b-0000-4000-8000-000000000000';
  expect(read(JSON.stringify({ pipe, elevated: true }))).toEqual({ pipe, elevated: true });
  expect(read(JSON.stringify({ pipe: pipe.replace('.', 'server'), elevated: true }))).toBeNull();
  expect(read(JSON.stringify({ pipe }))).toBeNull();
  expect(read('{')).toBeNull();
  expect(readNotice(join(folder, 'none.json'))).toBeNull();
});

test('the question names the directory, the rights and the programs that end', () => {
  const { message, detail } = question('D:\\code', true, ['claude', 'node (2)'], true);
  expect(message).toBe('ChamTerm is already open here as an ordinary user');
  expect(detail).toContain('again in D:\\code as administrator. Close this window and reopen it as administrator?');
  expect(detail).toContain('claude and node (2).');
  expect(detail).toContain('layout comes back');
  expect(question('D:\\code', false, [], false)).toEqual({
    message: 'ChamTerm is already open here as administrator',
    detail: 'You started it again in D:\\code as an ordinary user. Close this window and reopen it as an ordinary user?',
  });
});

test('a refusal says why, and speaks of an administrator only to one', () => {
  expect(refusal('D:\\code', true, 'no answer')).toMatch(/D:\\code\. It does not answer, so .* as administrator\./);
  expect(refusal('D:\\code', false, 'does not close')).toMatch(/It did not close, so this one cannot open there\. Close its window/);
});

// The pipes of Windows.
if (process.platform === 'win32') {
  const LONG = { answer: 60_000, end: 60_000 };
  let count = 0;
  const newFile = () => join(folder, `instance ${++count}.json`);

  /** A process that answers as an administrator's instance, so that its end closes the pipe. It ends after the last one if told. */
  function instance(file: string, answers: Answer[], ends: boolean) {
    return Bun.spawn([process.execPath, '-e', `
      const { listen } = await import(${JSON.stringify(`${import.meta.dir}/elevation.ts`)});
      listen(${JSON.stringify(file)}, true, (_, answer) => { for (const each of ${JSON.stringify(answers)}) answer(each); if (${ends}) setImmediate(() => process.exit()); });`]);
  }
  async function after(answers: Answer[], ends: boolean, limits = LONG) {
    const file = newFile();
    const process = instance(file, answers, ends);
    const what = await askInstance(file, false, false, limits);
    process.kill();
    await process.exited;
    return what;
  }

  test('a launch ends when the instance stays, at once or after it asked', async () => {
    expect(await after(['stays'], false)).toBe('end');
    expect(await after(['asks', 'stays'], false)).toBe('end');
  });

  test('a launch opens once the instance has ended, after it said so or while it asked', async () => {
    expect(await after(['asks', 'closes'], true)).toBe('open');
    expect(await after(['asks'], true)).toBe('open');
  });

  test('a launch does not open when the instance says that it closes and stays', async () => {
    expect(await after(['closes'], false, { answer: 60_000, end: 50 })).toBe('does not close');
  });

  test('a launch with the same rights asks nothing', async () => {
    const file = newFile();
    let asked = false;
    const server = listen(file, true, () => { asked = true; });
    expect(await askInstance(file, true, false, LONG)).toBe('end');
    expect(asked).toBe(false);
    server.close();
  });

  test('a launch waits for as long as the instance asks, and says whether the layout is to be forgotten', async () => {
    const file = newFile();
    const { promise, resolve } = Promise.withResolvers<[boolean, (answer: Answer) => void]>();
    const server = listen(file, false, (...request) => resolve(request));
    const outcome = askInstance(file, true, true, { answer: 400, end: 60_000 });
    const [forgetLayout, answer] = await promise;
    expect(forgetLayout).toBe(true);
    answer('asks');
    // Until the time to answer is over, and more.
    expect(await askInstance(newFile(), true, false, { answer: 500, end: 60_000 })).toBe('no answer');
    answer('stays');
    expect(await outcome).toBe('end');
    server.close();
  });

  test('a launch finds an instance that starts a moment after it, behind the notice of one that is gone', async () => {
    const file = newFile();
    writeFileSync(file, JSON.stringify({ pipe: '\\\\.\\pipe\\chamterm-0b0b0b0b-0000-4000-8000-000000000000', elevated: true }));
    const outcome = askInstance(file, false, false, LONG);
    const process = instance(file, ['asks'], true);
    expect(await outcome).toBe('open');
    await process.exited;
  });
}
