/**
 * @license
 * Copyright 2026 - 2027 Materia Technologies, Inc.
 *
 * SPDX-License-Identifier: MIT
 */

/*
 *  2026-12-09  Mark Stega & Claude
 *              Created
 */

// The scroll benchmark (step 1.4 of documentation/planning/build-test-deploy-plan/build-test-deploy-plan.md).
//
//   bun bench-scroll.ts [file]
//
// Run it inside the proof of concept (`pnpm start`), with the window visible: a hidden window draws no
// frames. It prints `file`, or 300,000 generated lines of plain and colored text, as fast as the terminal takes them,
// between two private escape sequences. The terminal (renderer/bench.ts) then writes the renderer and frame rate on the
// screen, on a line that starts `bench-scroll: renderer=`; a terminal without the meter ignores the sequences and
// shows only the script's own line.
import { readFileSync } from "node:fs";
import { platform, release } from "node:os";

const OSC = 7701;

function generated(lines: number): Buffer {
  const words = "lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor".split(" ");
  const out: string[] = [];
  for (let i = 0; i < lines; i++) {
    let line = `${String(i).padStart(6, "0")} `;
    for (let w = 0; w < 10; w++) line += `${words[(i * 7 + w * 3) % words.length]} `;
    // Every third line is colored, as compiler and test output is.
    out.push(i % 3 === 0 ? `\x1b[3${1 + (i % 6)}m${line}\x1b[0m` : line);
  }
  return Buffer.from(out.join("\r\n") + "\r\n");
}

function write(data: string | Buffer): Promise<void> {
  return new Promise((resolve, reject) =>
    process.stdout.write(data, (error) => (error ? reject(error) : resolve())),
  );
}

const path = process.argv[2];
const content = path ? readFileSync(path) : generated(300_000);
const started = performance.now();
await write(`\x1b]${OSC};start\x07`);
await write(content);
const seconds = (performance.now() - started) / 1000;
await write(
  `\r\nbench-scroll: ${platform()} ${release()}, ${(content.length / 1e6).toFixed(1)} MB written in ${seconds.toFixed(2)} s\r\n`,
);
await write(`\x1b]${OSC};end\x07`);
