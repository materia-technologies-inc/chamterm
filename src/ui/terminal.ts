import { FitAddon } from '@xterm/addon-fit';
import { WebglAddon } from '@xterm/addon-webgl';
import { Terminal } from '@xterm/xterm';
import '@xterm/xterm/css/xterm.css';
import { DARK, LIGHT } from './colors.ts';
import type { Host } from './host.ts';
import { drawWithGpu } from './renderer.ts';

const FONT_FAMILY = '"Cascadia Mono", "SF Mono", Menlo, Consolas, "DejaVu Sans Mono", "Liberation Mono", monospace';

let opened = 0;

/** Shows a new terminal in `element`, and starts its shell. */
export function openTerminal(element: HTMLElement, host: Host): Terminal {
  const id = ++opened;
  const dark = matchMedia('(prefers-color-scheme: dark)');
  const theme = () => (dark.matches ? DARK : LIGHT);
  const terminal = new Terminal({
    fontFamily: FONT_FAMILY,
    fontSize: 14,
    cursorBlink: true,
    theme: theme(),
    // For the colors a program picks itself, and for text on a colored background.
    minimumContrastRatio: 4.5,
    linkHandler: {
      // A plain click belongs to the program.
      activate: (event, url) => {
        if (host.platform === 'darwin' ? event.metaKey : event.ctrlKey) host.openLink(url).catch(report);
      },
    },
  });
  const report = (error: unknown) => terminal.write(`\r\n\x1b[31mChamTerm: ${error instanceof Error ? error.message : error}\x1b[0m\r\n`);
  dark.addEventListener('change', () => { terminal.options.theme = theme(); });

  const fit = new FitAddon();
  terminal.loadAddon(fit);
  terminal.open(element);
  drawWithGpu(terminal, () => new WebglAddon(), (renderer, reason) => console.info(`ChamTerm draws with ${renderer}${reason ? `: ${reason}` : ''}`));
  fit.fit();

  host.onTerminalOutput(id, (bytes) => terminal.write(bytes, () => host.terminalOutputTaken(id, bytes.length)));
  terminal.onData((data) => host.writeTerminal(id, data));
  // Mouse reports that are not UTF-8.
  terminal.onBinary((data) => host.writeTerminal(id, Uint8Array.from(data, (character) => character.charCodeAt(0))));
  terminal.onResize(({ cols, rows }) => host.resizeTerminal(id, cols, rows));
  new ResizeObserver(() => fit.fit()).observe(element);
  host.startTerminal(id, terminal.cols, terminal.rows).catch(report);
  terminal.focus();
  return terminal;
}
