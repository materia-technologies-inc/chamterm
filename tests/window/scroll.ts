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

import { join } from 'node:path';
import { type App, within } from './app.ts';

/** Runs the scroll benchmark in the app's terminal for at least the seconds given: the frames the window draws while text scrolls past. */
export async function scroll(app: App, least = 3): Promise<{ fps: number; frames: number; seconds: number; renderer: string }> {
  // A covered window draws no frames.
  await app.send('Page.bringToFront');
  await app.evaluate(`void (globalThis.scrolled = new Promise((resolve) => {
    let started = 0, frames = 0;
    const frame = () => { frames++; requestAnimationFrame(frame); };
    terminal.parser.registerOscHandler(7701, (mark) => {
      if (mark === 'start') { started = performance.now(); requestAnimationFrame(frame); }
      else {
        const seconds = (performance.now() - started) / 1000;
        resolve({ fps: frames / seconds, frames, seconds, renderer: document.querySelector('.xterm-screen canvas') ? 'webgl' : 'dom' });
      }
      return true;
    });
  }))`);
  await app.type(`bun "${join(import.meta.dir, 'bench-scroll.ts')}" ${least}`);
  return within(180, 'the scroll benchmark', app.evaluate('scrolled'));
}
