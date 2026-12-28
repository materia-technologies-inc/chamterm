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

// The checks in a real window read the terminal's text here (tests/window/).
Object.assign(globalThis, { terminal: openTerminal(document.getElementById('terminal-view')!, window.chamterm) });
