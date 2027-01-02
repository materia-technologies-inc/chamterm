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

import { expect, test } from 'bun:test';
import { parseReport, ProgramStatus } from './program-status.ts';

const base64 = (text: string) => Buffer.from(text).toString('base64');

test('a report gives the state, the id and the message', () => {
  expect(parseReport(`state=blocked:kind=permission:app=terraform:msg=${base64('Apply 3 é?')}`)).toEqual({ state: 'blocked', id: '', message: 'Apply 3 é?' });
  expect(parseReport(' state = working : id=build/test:progress=40')).toEqual({ state: 'working', id: 'build/test', message: '' });
});

test('unknown keys and malformed pairs are skipped, and the last of a repeated key counts', () => {
  expect(parseReport('state=idle:new=1:nonsense:=x:A=b:state=done')).toEqual({ state: 'done', id: '', message: '' });
  expect(parseReport(`state=done:msg=${base64('ab').replaceAll('=', '')}`)?.message).toBe('ab');
});

test('a report is ignored as a whole when a part of it breaks the protocol', () => {
  for (const bad of ['', 'state=busy', 'id=a', 'state=done:id=', 'state=done:id=a//b', `state=done:id=${'a'.repeat(33)}`, 'state=done:id=1/2/3/4/5/6/7/8/9',
    'state=done:msg=a', `state=done:msg=${base64('a\nb')}`, `state=done:title=${base64('a\u009bb')}`, 'state=done:msg=/w==', `state=done:msg=${'A'.repeat(2736)}`,
    `state=done:title=${'QUFB'.repeat(65)}`, `state=done:${'k'.repeat(17)}=1`, `state=done:${'x=1:'.repeat(1100)}`]) expect([bad.slice(0, 40), parseReport(bad)]).toEqual([bad.slice(0, 40), null]);
});

const status = (...reports: string[]) => {
  const programs = new ProgramStatus();
  for (const report of reports) programs.report(parseReport(report)!);
  return programs;
};

test('of several records, the one that needs the user counts first, then work that goes on', () => {
  expect(status().overall.state).toBe('idle');
  expect(status('state=done', 'state=error:id=a').overall.state).toBe('error');
  expect(status('state=working', 'state=error:id=a', 'state=done:id=b').overall.state).toBe('working');
  expect(status('state=blocked:id=a', 'state=working').overall.state).toBe('blocked');
  expect(status('state=blocked', 'state=idle').overall.state).toBe('idle');
});

test('clearing takes the records beneath with it, and without an id all of them', () => {
  expect(status('state=blocked:id=a/b', 'state=working:id=ab', 'state=clear:id=a').overall.state).toBe('working');
  expect(status('state=blocked:id=a/b', 'state=working', 'state=clear').overall.state).toBe('idle');
});

test('the prompt ends what was running, and keeps a result', () => {
  const programs = status('state=working', 'state=blocked:id=a', 'state=done:id=b');
  programs.prompt();
  expect(programs.overall.state).toBe('done');
});

test('no more than 256 records are kept, and the oldest goes first', () => {
  const programs = status('state=blocked:id=first', ...Array.from({ length: 255 }, (_, i) => `state=done:id=n${i}`));
  expect(programs.overall.state).toBe('blocked');
  // Reported again, it is the newest, and the one after it goes.
  programs.report(parseReport('state=blocked:id=first')!);
  programs.report(parseReport('state=done:id=last')!);
  expect(programs.overall.state).toBe('blocked');
  for (let i = 0; i < 255; i++) programs.report(parseReport(`state=done:id=m${i}`)!);
  expect(programs.overall.state).toBe('done');
});
