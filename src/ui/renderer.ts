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

import type { IEvent, ITerminalAddon } from '@xterm/xterm';

export type Renderer = 'webgl' | 'dom';

/** The part of xterm.js's WebglAddon used here, so that a test can stand in for it. */
export type GpuAddon = ITerminalAddon & { readonly onContextLoss: IEvent<void> };

/**
 * Draws the terminal with WebGL, or with xterm.js's own DOM renderer when WebGL does not start or its context is lost.
 * `log` hears which one draws, each time it changes, with the reason for a fallback.
 */
export function drawWithGpu(terminal: { loadAddon(addon: ITerminalAddon): void }, createAddon: () => GpuAddon, log: (renderer: Renderer, reason?: string) => void): void {
  let addon: GpuAddon | undefined;
  try {
    addon = createAddon();
    terminal.loadAddon(addon);
  } catch (error) {
    addon?.dispose();
    log('dom', `WebGL did not start: ${error}`);
    return;
  }
  const loaded = addon;
  const listener = loaded.onContextLoss(() => {
    listener.dispose();
    // The terminal goes back to its DOM renderer.
    loaded.dispose();
    log('dom', 'the WebGL context was lost');
  });
  log('webgl');
}
