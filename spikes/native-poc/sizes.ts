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

// Prints the size of each file or directory given, and adds the table to the GitHub job summary when there is one.
//
//   bun sizes.ts <label>=<path> ...
import { appendFileSync, lstatSync, readdirSync } from "node:fs";
import { join } from "node:path";

function size(path: string): number {
  const stat = lstatSync(path); // a link counts as itself, so the frameworks in a macOS app are not counted twice
  if (!stat.isDirectory()) return stat.size;
  return readdirSync(path).reduce((sum, name) => sum + size(join(path, name)), 0);
}

const rows = process.argv.slice(2).map((arg) => {
  const at = arg.indexOf("=");
  const [label, path] = [arg.slice(0, at), arg.slice(at + 1)];
  return `| ${label} | ${(size(path) / 2 ** 20).toFixed(1)} MB |`;
});
const table = [`| ${process.platform} | Size |`, "| :-- | --: |", ...rows].join("\n");
console.log(table);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${table}\n\n`);
