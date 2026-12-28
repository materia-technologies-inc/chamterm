// The scroll benchmark's program: run in a terminal, it prints 300,000 lines of plain and colored text, or the file it
// is given, as fast as the terminal takes them, again and again for at least three seconds. It does so between two
// marks that tests/window/scroll.ts looks for.
import { readFileSync } from 'node:fs';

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

const content = process.argv[2] ? readFileSync(process.argv[2]) : generated();
await write('\x1b]7701;start\x07');
const started = performance.now();
do await write(content); while (performance.now() - started < 3000);
await write('\x1b]7701;end\x07');
