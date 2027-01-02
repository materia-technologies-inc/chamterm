/**
 * @license
 * Copyright 2026 - 2027 Materia Technologies, Inc.
 *
 * SPDX-License-Identifier: MIT
 */

/*
 *  2026-12-28  Mark Stega & Claude
 *              Created
 *
 *  2027-01-02  Mark Stega & Claude
 *              Leaves a click on a link to a program that has the mouse, since Claude Code opened the link as well
 */

import { FitAddon } from '@xterm/addon-fit';
import { WebglAddon } from '@xterm/addon-webgl';
import { Terminal as Xterm } from '@xterm/xterm';
import '@xterm/xterm/css/xterm.css';
import { Activity, type Finish } from './activity.ts';
import { FONT_FAMILY } from './fonts.ts';
import type { Host, Origin, SavedTerminal, Shell, Start } from './host.ts';
import type { Options } from './options.ts';
import { lineBreak } from './keys.ts';
import { opensLink } from './link-click.ts';
import { drawWithGpu } from './renderer.ts';
import { resizeWithCursor } from './cursor-reflow.ts';
import { whatToPaste } from './paste.ts';
import { hearCopyRequests } from './copy-request.ts';
import { hearSignals } from './signals.ts';
import { terminalName } from './terminal-name.ts';

export type TerminalEvents = {
  /** Its name may differ. */
  renamed(): void;
  /** Its directory may differ. */
  moved(): void;
  /** Its mark may differ. */
  marked(): void;
  finished(finish: Finish): void;
};


const fontFamily = ({ fontFamily: own }: Options) => own ? `${JSON.stringify(own)}, ${FONT_FAMILY}` : FONT_FAMILY;

/** How long the view keeps its size before the terminal takes it. */
const SETTLED_MS = 100;

/** One terminal in the page, which fills `element` while it is shown. */
export class Terminal {
  readonly xterm: Xterm;
  readonly activity: Activity;
  /** Whether the user has it in view, which it starts with. */
  private inView = true;
  private readonly fit = new FitAddon();
  private readonly dark = matchMedia('(prefers-color-scheme: dark)');
  private settling: ReturnType<typeof setTimeout> | undefined;
  /**
   * The size changes once, when the view has settled. After several changes in a row, as when the side pane opens and
   * closes, Windows' ConPTY and the shell no longer agree on the row of the prompt, and draw over it.
   */
  private readonly resized = new ResizeObserver(() => {
    clearTimeout(this.settling);
    this.settling = setTimeout(() => this.fill(), SETTLED_MS);
  });
  private readonly follow = () => { this.xterm.options.theme = this.theme; };
  /** The name that the user gave it; empty for the title of its program. */
  givenName = '';
  private title = '';
  private shell: Shell;
  private reported: string | undefined;
  private drawsWithGpu = false;

  /**
   * Shows the terminal in `element`, which must be visible, and starts its shell.
   */
  constructor(readonly id: number, readonly element: HTMLElement, private readonly host: Host, { renamed, moved, marked, finished }: TerminalEvents, private look: Options, from?: Start, shell = look.shell) {
    this.shell = { id: shell, name: '' };
    this.activity = new Activity(() => this.inView, marked, finished);
    this.xterm = new Xterm({
      fontFamily: fontFamily(look),
      fontSize: look.fontSize,
      cursorBlink: true,
      theme: this.theme,
      // For the colors a program picks itself, and for text on a colored background.
      minimumContrastRatio: 4.5,
      // ConPTY wraps the prompt anew when the width changes; elsewhere the shell draws it again.
      reflowCursorLine: host.platform === 'win32',
      linkHandler: {
        activate: (event, url) => {
          if (opensLink(event, host.platform, this.xterm.modes.mouseTrackingMode !== 'none')) host.openLink(url).catch(this.report);
        },
      },
    });
    this.dark.addEventListener('change', this.follow);
    this.xterm.loadAddon(this.fit);
    this.xterm.open(element);
    this.shown();

    host.onTerminalOutput(id, (bytes) => {
      this.activity.output();
      this.xterm.write(bytes, () => host.terminalOutputTaken(id, bytes.length));
    });
    this.xterm.attachCustomKeyEventHandler((event) => {
      const sent = lineBreak(event, host.platform, this.xterm.modes.bracketedPasteMode);
      if (sent === null) return true;
      // Else the browser types an Enter as well.
      event.preventDefault();
      if (event.type === 'keydown') this.xterm.input(sent);
      return false;
    });
    this.xterm.onData((data) => {
      if (data.includes('\r')) this.activity.enter();
      host.writeTerminal(id, data);
    });
    // Mouse reports that are not UTF-8.
    this.xterm.onBinary((data) => host.writeTerminal(id, Uint8Array.from(data, (character) => character.charCodeAt(0))));
    this.xterm.onResize(({ cols, rows }) => host.resizeTerminal(id, cols, rows));
    this.xterm.onTitleChange((title) => {
      this.title = title;
      renamed();
    });
    // The shell's directory: OSC 7 has it as a URL, and OSC 9;9 as a path.
    this.xterm.parser.registerOscHandler(7, (url) => {
      this.reported = url;
      moved();
      return true;
    });
    this.xterm.parser.registerOscHandler(9, (data) => {
      if (!data.startsWith('9;')) return false;
      this.reported = data.slice(2);
      moved();
      return true;
    });
    hearSignals(this.xterm, this.activity, (answer) => host.writeTerminal(id, answer));
    hearCopyRequests(this.xterm, (text) => void host.copyText(text).catch(this.report));
    this.resized.observe(element);
    host.startTerminal(id, this.xterm.cols, this.xterm.rows, from, shell).then((started) => {
      this.shell = started;
      renamed();
    }, this.report);
  }

  private get theme() {
    return this.look.colors[this.dark.matches ? 'dark' : 'light'];
  }

  /** Takes the font and the colors of other options. */
  set options(options: Options) {
    this.look = options;
    this.xterm.options.fontFamily = fontFamily(options);
    this.xterm.options.fontSize = options.fontSize;
    this.follow();
    this.fill();
  }

  get name(): string {
    return terminalName(this.givenName, this.title, this.shell.name);
  }

  /** The name it has when the user gives it none. */
  get ownName(): string {
    return terminalName('', this.title, this.shell.name);
  }

  /** What a terminal opened from this one needs to start in the same directory. */
  get origin(): Origin {
    return { id: this.id, ...(this.reported === undefined ? {} : { reported: this.reported }) };
  }

  /** What a saved layout has of it. */
  get described(): Pick<SavedTerminal, 'name' | 'shell'> & { origin: Origin } {
    return { name: this.givenName.trim(), shell: this.shell.id, origin: this.origin };
  }

  /** Call when the element has become visible. A page has 16 WebGL contexts at most, so only a visible terminal has one. */
  shown(): void {
    if (!this.drawsWithGpu) {
      drawWithGpu(this.xterm, () => new WebglAddon(), (renderer, reason) => {
        this.drawsWithGpu = renderer === 'webgl';
        console.info(`ChamTerm draws with ${renderer}${reason ? `: ${reason}` : ''}`);
      });
    }
    this.fill();
  }

  /** Call when it has come into view, or gone out of it. */
  set visible(visible: boolean) {
    this.inView = visible;
    if (visible) this.activity.seen();
  }

  /** Copies the selected text, if there is any. */
  async copy(): Promise<void> {
    const text = this.xterm.getSelection();
    if (text) await this.host.copyText(text).catch(this.report);
  }

  /** Gives the program what is on the clipboard: text as one paste, or the key for an image. */
  async paste(): Promise<void> {
    try {
      const paste = whatToPaste(await this.host.readClipboard(), this.host.platform);
      if (!paste) return;
      if ('text' in paste) this.xterm.paste(paste.text);
      else this.xterm.input(paste.keys);
    } catch (error) {
      this.report(error);
    }
  }

  dispose(): void {
    this.resized.disconnect();
    clearTimeout(this.settling);
    this.dark.removeEventListener('change', this.follow);
    this.xterm.dispose();
    this.element.remove();
  }

  /** Gives the terminal the rows and columns that fit. A hidden one keeps those it has. */
  private fill(): void {
    if (this.element.offsetParent === null) return;
    if (this.xterm.options.reflowCursorLine) resizeWithCursor(this.xterm, () => this.fit.fit());
    else this.fit.fit();
  }

  private readonly report = (error: unknown) => {
    this.xterm.write(`\r\n\x1b[31mChamTerm: ${error instanceof Error ? error.message : error}\x1b[0m\r\n`);
  };
}
