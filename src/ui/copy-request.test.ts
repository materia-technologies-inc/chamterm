/**
 * @license
 * Copyright 2027 Materia Technologies, Inc.
 *
 * SPDX-License-Identifier: MIT
 */

/*
 *  2027-01-02  Mark Stega & Claude
 *              Created
 */

import { expect, test } from 'bun:test';
import { Terminal } from '@xterm/xterm';
import { hearCopyRequests, textToCopy } from './copy-request.ts';

const base64 = (text: string) => Buffer.from(text).toString('base64');

test.each([
  ['the clipboard', `c;${base64('héllo €\nsecond line')}`, 'héllo €\nsecond line'],
  ['no target', `;${base64('a')}`, 'a'],
  ['several targets', `pc;${base64('a')}`, 'a'],
  ['a question what is on the clipboard', 'c;?', null],
  ['another target', `p;${base64('a')}`, null],
  ['an empty text', 'c;', null],
  ['no base64', 'c;%%%', null],
  ['no text', `c;${Buffer.from([0xff, 0xfe]).toString('base64')}`, null],
  ['nothing', '', null],
  ['the longest text', `c;${'A'.repeat(1_000_000)}`, '\0'.repeat(750_000)],
  ['a text that is too long', `c;${'A'.repeat(1_000_004)}`, null],
])('a request with %s', (_, data, text) => {
  expect(textToCopy(data)).toBe(text);
});

test('a program in the terminal copies, and gets no answer when it asks what is on the clipboard', async () => {
  const xterm = new Terminal({ allowProposedApi: true });
  const copied: string[] = [];
  const answers: string[] = [];
  hearCopyRequests(xterm, (text) => copied.push(text));
  xterm.onData((data) => answers.push(data));
  await new Promise<void>((done) => xterm.write(`\x1b]52;c;${base64('one')}\x07\x1b]52;c;?\x07\x1b]52;c;${base64('two')}\x1b\\`, done));
  expect(copied).toEqual(['one', 'two']);
  expect(answers).toEqual([]);
});
