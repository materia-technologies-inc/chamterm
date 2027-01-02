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

// The page's one way to its host: JSON messages over the web view's own channel. WebView2 (the Windows host) offers
// `chrome.webview` both ways. WKWebView (the macOS host) offers a script message handler named `chamterm`, and answers
// by calling `chamtermReceive` with a message object.

/** Page to host. */
export type ToHost =
  | { type: "start"; rows: number; cols: number }
  | { type: "write"; data: string }
  /** Mouse reports that are not UTF-8: one character per byte, written as Latin-1. */
  | { type: "writeBytes"; data: string }
  | { type: "resize"; rows: number; cols: number }
  | { type: "openLink"; url: string }
  | { type: "ready" }
  | { type: "checkResult"; line: string }
  | { type: "front" };

/** Host to page. */
export type ToPage =
  | { type: "started"; check: { bench: string } | null }
  | { type: "data"; data: string };

declare global {
  interface Window {
    chrome?: {
      webview?: {
        postMessage(message: unknown): void;
        addEventListener(type: "message", listener: (event: { data: ToPage }) => void): void;
      };
    };
    webkit?: { messageHandlers?: { chamterm?: { postMessage(message: unknown): void } } };
    chamtermReceive?: (message: ToPage) => void;
  }
}

export function send(message: ToHost): void {
  if (window.chrome?.webview) window.chrome.webview.postMessage(message);
  else if (window.webkit?.messageHandlers?.chamterm) window.webkit.messageHandlers.chamterm.postMessage(message);
  else throw new Error("ChamTerm's host is missing: this page runs only inside the native hosts");
}

export function receive(handler: (message: ToPage) => void): void {
  if (window.chrome?.webview) window.chrome.webview.addEventListener("message", (event) => handler(event.data));
  else window.chamtermReceive = handler;
}
