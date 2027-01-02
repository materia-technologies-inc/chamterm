/**
 * @license
 * Copyright 2026 - 2027 Materia Technologies, Inc.
 *
 * SPDX-License-Identifier: MIT
 */

// After install: make node-pty's macOS helper executable. node-pty 1.1.0 starts every shell through `spawn-helper`,
// and its prebuilt copy can arrive without the execute bit, which fails each start with "posix_spawnp failed".
import { chmodSync, existsSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

if (process.platform !== "win32") {
  const root = path.dirname(createRequire(import.meta.url).resolve("node-pty/package.json"));
  for (const dir of ["prebuilds/darwin-arm64", "prebuilds/darwin-x64", "build/Release"]) {
    const helper = path.join(root, dir, "spawn-helper");
    if (existsSync(helper)) {
      chmodSync(helper, 0o755);
      console.log(`made ${path.relative(root, helper)} executable`);
    }
  }
}
