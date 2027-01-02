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

import { expect, test } from 'bun:test';
import { drawWithGpu, type GpuAddon } from './renderer.ts';

function setUp(load: () => void = () => {}) {
  const events: string[] = [];
  let lose = () => {};
  const addon: GpuAddon = {
    activate: () => {},
    dispose: () => void events.push('addon disposed'),
    onContextLoss: (listener) => {
      lose = () => listener();
      return { dispose: () => { lose = () => {}; } };
    },
  };
  const start = (create = () => addon) => drawWithGpu({ loadAddon: load }, create, (renderer, reason) => events.push(reason ? `${renderer}: ${reason}` : renderer));
  return { events, start, lose: () => lose() };
}

test('WebGL draws when it starts', () => {
  const { events, start } = setUp();
  start();
  expect(events).toEqual(['webgl']);
});

test('the DOM renderer takes over when WebGL is missing', () => {
  const { events, start } = setUp();
  start(() => { throw new Error('no WebGL2'); });
  expect(events).toEqual(['dom: WebGL did not start: Error: no WebGL2']);
});

test('the DOM renderer takes over when WebGL fails to load, and the addon is let go', () => {
  const { events, start } = setUp(() => { throw new Error('no context'); });
  start();
  expect(events).toEqual(['addon disposed', 'dom: WebGL did not start: Error: no context']);
});

test('the DOM renderer takes over, once, when the context is lost', () => {
  const { events, start, lose } = setUp();
  start();
  lose();
  lose();
  expect(events).toEqual(['webgl', 'addon disposed', 'dom: the WebGL context was lost']);
});
