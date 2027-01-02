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

// Fonts are bundled, never fetched: ChamTerm makes no network requests (requirements, section 5).
import '@fontsource/noto-sans/400.css';
import '@fontsource/noto-sans/500.css';
import '@fontsource/noto-sans/700.css';
// Registers every cw-* element; the stylesheet sizes them before they load.
import '@materia-technologies-inc/chameleon-components-web/chameleon.css';
import { generateThemeCssFromHex } from '@materia-technologies-inc/chameleon-components-web';
import './styles.css';
import { Workspace } from './workspace.ts';

// One theme from one seed color; `system` follows the operating system's light or dark setting.
const sheet = new CSSStyleSheet();
sheet.replaceSync(generateThemeCssFromHex('#6750a4').system);
document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];

const part = (id: string) => document.getElementById(id)!;
const workspace = new Workspace({ nav: part('nav-bar'), pane: part('side-pane'), tabs: part('tab-bar'), notice: part('notice'), view: part('terminals') }, window.chamterm);
const { xterm } = workspace.start();

// When the shell first waits at a prompt: the cursor stands behind text, where a greeting ends with a new line.
const parsed = xterm.onWriteParsed(() => {
  const { cursorX, cursorY, baseY } = xterm.buffer.active;
  if (cursorX === 0 || !xterm.buffer.active.getLine(baseY + cursorY)?.translateToString(true)) return;
  performance.mark('prompt');
  parsed.dispose();
});

// For the checks in a real window and the measurements (tests/): the selected terminal's
// text, and what is open.
Object.assign(globalThis, { workspace });
Object.defineProperty(globalThis, 'terminal', { get: () => workspace.active?.xterm });
