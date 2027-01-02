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

// Starts the proof of concept in check mode and prints what each check saw.
//
//   pnpm build && electrobun build --env=dev && bun check.ts
//   bun check.ts <app executable>   (an installed or packaged app instead of the dev build)
//
// The checks run inside the page (src/mainview/selfcheck.ts), because WKWebView offers no remote debugging. The app
// writes one line per result to the file named by CHAMTERM_CHECK; this follows that file. Exits non-zero if a check
// fails or the app does not end after its shell exits.
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const BENCH = path.join(here, "bench-scroll.ts").replaceAll("\\", "/");
const arch = process.arch === "arm64" ? "arm64" : "x64";
const DEV_APP =
  process.platform === "win32"
    ? path.join(here, `build/dev-win-${arch}/ChamTermPoC-dev/bin/launcher.exe`)
    : path.join(here, `build/dev-macos-${arch}/ChamTerm PoC-dev.app/Contents/MacOS/launcher`);

const app = process.argv[2] ?? DEV_APP;
if (!existsSync(app)) throw new Error(`no app at ${app}; build it first`);
const results = path.join(mkdtempSync(path.join(tmpdir(), "chamterm-check-")), "results.txt");
writeFileSync(results, "");

const launched = Date.now();
const child = spawn(app, [], {
  stdio: "ignore",
  env: { ...process.env, CHAMTERM_CHECK: results, CHAMTERM_BENCH: BENCH },
});
let ended: number | null | undefined;
child.on("exit", (code) => (ended = code));

/** Ends the app and every process it started: the launcher runs the app's Bun process as its child. */
function stopApp(): void {
  if (ended !== undefined || !child.pid) return;
  if (process.platform === "win32") spawnSync("taskkill", ["/T", "/F", "/PID", String(child.pid)]);
  else child.kill();
}

let printed = 0;
const deadline = launched + 420_000;
let exitSeen: number | undefined;
let passed = false;
for (;;) {
  const lines = readFileSync(results, "utf8").split("\n").filter(Boolean);
  for (const [at, line] of lines.slice(printed).entries()) {
    if (line.startsWith("FAILED")) {
      // A failure ends with the screen's last lines, written with it.
      console.log(lines.slice(printed + at).join("\n"));
      stopApp();
      process.exit(1);
    }
    console.log(line);
    if (line.startsWith("checks ")) passed = true;
    if (line.startsWith("exit ")) exitSeen = Date.now();
  }
  printed = lines.length;
  if (exitSeen !== undefined && !passed) {
    console.log("FAILED: the shell exited before the checks finished");
    stopApp();
    process.exit(1);
  }
  if (exitSeen !== undefined && ended !== undefined) break;
  if (exitSeen !== undefined && Date.now() - exitSeen > 15_000) {
    console.log("FAILED: the app was still running 15 s after the shell exited");
    stopApp();
    process.exit(1);
  }
  if (ended !== undefined && exitSeen === undefined) {
    console.log(`FAILED: the app ended (code ${ended}) before the checks finished`);
    process.exit(1);
  }
  if (Date.now() > deadline) {
    console.log("FAILED: the checks did not finish within 7 minutes");
    stopApp();
    process.exit(1);
  }
  await Bun.sleep(200);
}
console.log(`ended      the app ended (code ${ended}) ${Date.now() - launched} ms after launch`);
process.exit(0);
