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
import { mayOpen } from './links.ts';

test.each(['https://example.com/a?b=c#d', 'http://localhost:3000'])('%s opens', (url) => expect(mayOpen(url)).toBe(true));

test.each(['file://server/share/app.exe', 'vscode://file/C:/a.txt', 'file:///C:/Windows/System32/calc.exe', 'ms-settings:privacy', 'javascript:alert(1)', 'https://', 'example.com', 'https://example.com/\nx', ''])(
  '%j does not', (url) => expect(mayOpen(url)).toBe(false));
