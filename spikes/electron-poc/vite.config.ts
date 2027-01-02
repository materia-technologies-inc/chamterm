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

import { defineConfig } from "vite";

// The page is loaded from disk (file://), so its paths are relative.
export default defineConfig({
  root: "renderer",
  base: "./",
  build: { outDir: "../dist", emptyOutDir: true },
});
