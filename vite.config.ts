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

import { chameleonGrant } from '@materia-technologies-inc/chameleon-grant/rollup';
import { defineConfig } from 'vite';

export default defineConfig({
  root: 'src/ui',
  // The page is loaded from disk (file://), so its paths are relative.
  base: './',
  // The Rollup entry point puts the license grant in the bundle. The Vite one puts it in an inline script, which the
  // page's content security policy blocks.
  plugins: [chameleonGrant({ target: 'application' })],
  build: { outDir: '../../dist/ui', emptyOutDir: true, target: 'es2024', chunkSizeWarningLimit: 4000 },
});
