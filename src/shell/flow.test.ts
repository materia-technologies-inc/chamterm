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
import { flowControl } from './flow.ts';

test('the shell waits while the page is far behind, and goes on when it has nearly caught up', () => {
  const calls: string[] = [];
  const flow = flowControl({ pause: () => calls.push('pause'), resume: () => calls.push('resume') });
  const MB = 1024 * 1024;
  flow.sent(2 * MB);
  expect(calls).toEqual([]);
  flow.sent(1);
  flow.sent(MB);
  expect(calls).toEqual(['pause']);
  flow.taken(2 * MB);
  expect(calls).toEqual(['pause']);
  flow.taken(MB);
  flow.taken(1);
  expect(calls).toEqual(['pause', 'resume']);
  flow.sent(3 * MB);
  expect(calls).toEqual(['pause', 'resume', 'pause']);
});
