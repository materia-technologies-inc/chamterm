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
import { desktopName } from '../../package.json';
import { APP_ID } from './identity.ts';

test('the app ID is the one CLAUDE.md names, since changing it orphans installed copies', () => {
  expect(APP_ID).toBe('tech.materia.chamterm');
});

test('windows on Linux have it too, from package.json', () => {
  expect(desktopName).toBe(`${APP_ID}.desktop`);
});
