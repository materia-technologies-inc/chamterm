// Fonts are bundled, never fetched: ChamTerm makes no network requests (requirements, section 5).
import '@fontsource/noto-sans/400.css';
import '@fontsource/noto-sans/500.css';
import '@fontsource/noto-sans/700.css';
// Registers every cw-* element; the stylesheet sizes them before they load.
import '@materia-technologies-inc/chameleon-components-web/chameleon.css';
import { generateThemeCssFromHex } from '@materia-technologies-inc/chameleon-components-web';
import './styles.css';
import { openTerminal } from './terminal.ts';

// One theme from one seed color; `system` follows the operating system's light or dark setting.
const sheet = new CSSStyleSheet();
sheet.replaceSync(generateThemeCssFromHex('#6750a4').system);
document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];

const terminal = openTerminal(document.getElementById('terminal-view')!, window.chamterm);

// When the shell first waits at a prompt: the cursor stands behind text, where a greeting ends with a new line.
const parsed = terminal.onWriteParsed(() => {
  const { cursorX, cursorY, baseY } = terminal.buffer.active;
  if (cursorX === 0 || !terminal.buffer.active.getLine(baseY + cursorY)?.translateToString(true)) return;
  performance.mark('prompt');
  parsed.dispose();
});

// For the checks in a real window and the measurements (tests/): the terminal's text, and more terminals in the window,
// which the interface cannot open yet (step 1.7).
Object.assign(globalThis, { terminal, openTerminal: (element: HTMLElement) => openTerminal(element, window.chamterm) });
