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

import { expect, test } from 'bun:test';
import { batch } from './batch.ts';

function setUp() {
  const sent: Uint8Array[] = [];
  const turns: (() => void)[] = [];
  const output = batch((bytes) => sent.push(bytes), (run) => turns.push(run));
  return { output, sent, endTurn: () => turns.splice(0).forEach((run) => run()) };
}
const bytes = (text: string) => new TextEncoder().encode(text);
const text = (messages: Uint8Array[]) => messages.map((message) => new TextDecoder().decode(message));

test('output of one turn becomes one message, in order', () => {
  const { output, sent, endTurn } = setUp();
  for (const part of ['one ', 'two ', 'three']) output.add(bytes(part));
  expect(sent).toEqual([]);
  endTurn();
  output.add(bytes('four'));
  endTurn();
  expect(text(sent)).toEqual(['one two three', 'four']);
});

test('a character and an escape sequence split at any byte come through whole', () => {
  const whole = bytes('é€😀\x1b[38;5;200mx\x1b[0m');
  for (let at = 1; at < whole.length; at++) {
    const { output, sent, endTurn } = setUp();
    output.add(whole.slice(0, at));
    if (at % 2) endTurn();
    output.add(whole.slice(at));
    endTurn();
    expect(sent.flatMap((message) => [...message])).toEqual([...whole]);
  }
});

test('a flood is sent before the turn ends, in order, and nothing twice', () => {
  const { output, sent, endTurn } = setUp();
  const blocks = [1, 2, 3, 4, 5].map((value) => new Uint8Array(20_000).fill(value));
  for (const block of blocks) output.add(block);
  expect(sent.length).toBe(1);
  endTurn();
  expect(sent.flatMap((message) => [...message])).toEqual(blocks.flatMap((block) => [...block]));
});

test('flush sends what is waiting at once, and an empty batch sends nothing', () => {
  const { output, sent, endTurn } = setUp();
  output.flush();
  output.add(bytes('last'));
  output.flush();
  expect(text(sent)).toEqual(['last']);
  endTurn();
  expect(sent.length).toBe(1);
});
