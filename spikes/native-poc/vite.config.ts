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

import { defineConfig } from "vite";

// Both hosts serve the page from its own origin (https://chamterm.example on Windows, chamterm:// on macOS), so its
// paths are relative.
export default defineConfig({
  root: "page",
  base: "./",
  build: { outDir: "../dist", emptyOutDir: true },
});
