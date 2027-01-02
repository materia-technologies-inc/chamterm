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

// The messages between the Bun process and the page: the only way the page reaches the shell.
import type { RPCSchema } from "electrobun/view";

export type ChamTermRPC = {
  bun: RPCSchema<{
    requests: {
      /** Starts the shell at the page's size; answers the check settings (null outside a check run). */
      start: { params: { rows: number; cols: number }; response: { check: { bench: string } | null } };
      openLink: { params: { url: string }; response: boolean };
    };
    messages: {
      /** Typed text as a string; mouse reports that are not UTF-8 as bytes. */
      write: { data: string } | { bytes: number[] };
      resize: { rows: number; cols: number };
      /** The page painted its first frame. */
      ready: {};
      /** One line of a check run's results (src/mainview/selfcheck.ts). */
      checkResult: { line: string };
      /** Brings the window to the front, for the benchmark: a covered window draws no frames. */
      front: {};
    };
  }>;
  webview: RPCSchema<{
    requests: {};
    messages: {
      /** The shell's output, batched. */
      data: { data: string };
    };
  }>;
};
