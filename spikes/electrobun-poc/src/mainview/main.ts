/**
 * @license
 * Copyright 2026 - 2027 Materia Technologies, Inc.
 *
 * SPDX-License-Identifier: MIT
 */

/*
 *  2026-12-09  Mark Stega & Claude
 *              Created
 */

// ChamTerm on Electrobun, proof of concept: the page. xterm.js, talking to the Bun process through Electrobun's RPC.
// The renderer fallback (renderer.ts) and the benchmark meter (bench.ts) are the Electron spike's, unchanged.
import { Electroview } from "electrobun/view";
import { Terminal, type ITheme } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import { WebglAddon } from "@xterm/addon-webgl";
import "@xterm/xterm/css/xterm.css";
import { useGpuRenderer, type Renderer } from "./renderer.ts";
import { installBenchMeter } from "./bench.ts";
import { runChecks } from "./selfcheck.ts";
import type { ChamTermRPC } from "../shared/rpc.ts";

const FONT_FAMILY =
  '"Cascadia Mono", "SF Mono", Menlo, Consolas, "DejaVu Sans Mono", "Liberation Mono", monospace';

// The colors of the Tauri trial; the Chameleon theme's surfaces are written out, since the spike has no Chameleon.
const LIGHT: ITheme = {
  background: "#fff7ff", foreground: "#1e1a20", cursor: "#1e1a20", cursorAccent: "#fff7ff",
  black: "#1f1f1f", red: "#b3261e", green: "#116b00", yellow: "#7a5a00",
  blue: "#1a5fb4", magenta: "#8e2c99", cyan: "#00707a", white: "#d6d6d6",
  brightBlack: "#5e5e5e", brightRed: "#c01c28", brightGreen: "#1a7a00", brightYellow: "#8a6500",
  brightBlue: "#2457c5", brightMagenta: "#a13aae", brightCyan: "#007a85", brightWhite: "#f0f0f0",
};
const DARK: ITheme = {
  background: "#120b1a", foreground: "#e9e0eb", cursor: "#e9e0eb", cursorAccent: "#120b1a",
  black: "#3a3a3a", red: "#f2777a", green: "#8fd06a", yellow: "#e5c76b",
  blue: "#6cb6ff", magenta: "#d68cf0", cyan: "#5fd7d7", white: "#d0d0d0",
  brightBlack: "#8a8a8a", brightRed: "#ff9a9c", brightGreen: "#a8e890", brightYellow: "#ffe08a",
  brightBlue: "#9ccfff", brightMagenta: "#e8b0ff", brightCyan: "#8ff0f0", brightWhite: "#ffffff",
};
const scheme = matchMedia("(prefers-color-scheme: dark)");
const theme = () => (scheme.matches ? DARK : LIGHT);

const element = document.getElementById("terminal") as HTMLElement;
const term = new Terminal({
  // Ctrl+click (Cmd+click) opens a link in the browser; a plain click stays with the program.
  linkHandler: {
    activate: (event, uri) => {
      if (event.ctrlKey || event.metaKey) rpc.request.openLink({ url: uri }).catch(report);
    },
  },
  fontFamily: FONT_FAMILY,
  fontSize: 14,
  cursorBlink: true,
  theme: theme(),
});

const rpc = Electroview.defineRPC<ChamTermRPC>({
  maxRequestTime: 30_000,
  handlers: { messages: { data: ({ data }) => term.write(data) } },
});
new Electroview({ rpc });

const fit = new FitAddon();
term.loadAddon(fit);
term.open(element);

let renderer: Renderer = "dom";
useGpuRenderer(term, () => new WebglAddon(), (now, reason) => {
  renderer = now;
  console.info(`ChamTerm renders with ${now}${reason ? `: ${reason}` : ""}`);
});
installBenchMeter(term, () => renderer);
fit.fit();
requestAnimationFrame(() => rpc.send.ready({}));

let lastReported = "";
function report(error: unknown): void {
  const text = String(error);
  if (text === lastReported) return;
  lastReported = text;
  term.write(`\r\n\x1b[31mChamTerm: ${text}\x1b[0m\r\n`);
}

scheme.addEventListener("change", () => (term.options.theme = theme()));

term.onData((data) => rpc.send.write({ data }));
term.onBinary((data) => rpc.send.write({ bytes: Array.from(data, (c) => c.charCodeAt(0)) }));

rpc.request.start({ rows: term.rows, cols: term.cols }).then(
  ({ check }) => {
    term.onResize(({ rows, cols }) => rpc.send.resize({ rows, cols }));
    new ResizeObserver(() => fit.fit()).observe(element);
    term.focus();
    if (check) {
      runChecks(term, check.bench, {
        result: (line) => rpc.send.checkResult({ line }),
        front: () => rpc.send.front({}),
      });
    }
  },
  report,
);
