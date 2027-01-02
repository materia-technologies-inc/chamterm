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

// ChamTerm on Electrobun, proof of concept. The system web view on both platforms: WebView2 on Windows, WKWebView on
// macOS. Nothing here reaches the network: no updater, no patches against an earlier release, no Insights, and RPC
// over native IPC rather than a localhost socket.
import type { ElectrobunConfig } from "electrobun";

export default {
  app: {
    name: "ChamTerm PoC",
    identifier: "tech.materia.chamterm.poc",
    version: "0.0.1",
  },
  runtime: {
    exitOnLastWindowClosed: true,
    rpcTransport: "native",
  },
  build: {
    mainProcess: "bun",
    bun: { entrypoint: "src/bun/index.ts" },
    copy: {
      "dist/index.html": "views/mainview/index.html",
      "dist/assets": "views/mainview/assets",
    },
    watchIgnore: ["dist/**"],
    mac: { bundleCEF: false, defaultRenderer: "native" },
    win: { bundleCEF: false, defaultRenderer: "native" },
    linux: { bundleCEF: false, defaultRenderer: "native" },
  },
  release: {
    updateAuthority: "none",
    generatePatch: false,
  },
} satisfies ElectrobunConfig;
