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

// The scroll benchmark's program: run in a terminal, it prints 300,000 lines of plain and colored text as fast as
// the terminal takes them, again and again for at least the seconds it is given. It does so between two marks that
// tests/window/scroll.ts looks for.
export {};

const WORDS = 'lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor'.split(' ');
const write = (data: string | Uint8Array) => new Promise<void>((resolve, reject) => process.stdout.write(data, (error) => error ? reject(error) : resolve()));

function generated(): string {
  let text = '';
  for (let i = 0; i < 300_000; i++) {
    const line = `${String(i).padStart(6, '0')} ${Array.from({ length: 10 }, (_, word) => WORDS[(i * 7 + word * 3) % WORDS.length]).join(' ')}`;
    // Every third line is colored, as compiler and test output is.
    text += i % 3 === 0 ? `\x1b[3${1 + (i % 6)}m${line}\x1b[0m\r\n` : `${line}\r\n`;
  }
  return text;
}

const least = Number(process.argv[2] ?? 3) * 1000;
const content = generated();
await write('\x1b]7701;start\x07');
const started = performance.now();
do await write(content); while (performance.now() - started < least);
await write('\x1b]7701;end\x07');
