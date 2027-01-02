/**
 * @license
 * Copyright 2026 - 2027 Materia Technologies, Inc.
 *
 * SPDX-License-Identifier: MIT
 */

/*
 *  2026-12-29  Mark Stega & Claude
 *              Created
 */

import type { Terminal } from '@xterm/xterm';
import type { Activity } from './activity.ts';
import { ANSWER, parseReport, QUERY } from './program-status.ts';

/** What a program sends when it no longer wants the mouse. */
const MOUSE_OFF = '\x1b[?1000;1002;1003;1006l';

/** Tells `activity` what the program in `xterm` signals. xterm.js puts together a signal that is split between two reads. */
export function hearSignals(xterm: Terminal, activity: Activity, answer: (reply: string) => void): void {
  const { parser } = xterm;
  xterm.onBell(() => activity.finish('bell'));
  parser.registerOscHandler(9, (data) => {
    // A number first is one of ConEmu's commands, such as progress (9;4) or the directory (9;9), and no notification.
    if (/^\d+(;|$)/.test(data)) return false;
    activity.finish('message', data);
    return true;
  });
  parser.registerOscHandler(777, (data) => {
    const [command, title = '', ...body] = data.split(';');
    if (command !== 'notify') return false;
    activity.finish('message', [title, body.join(';')].filter(Boolean).join(': '));
    return true;
  });
  parser.registerOscHandler(133, (data) => {
    const mark = data.split(';')[0];
    if (mark === 'A') {
      activity.prompt();
      // A program that ended without this, as one that was killed does, would keep the user from selecting text.
      if (xterm.modes.mouseTrackingMode !== 'none') xterm.write(MOUSE_OFF);
    } else if (mark === 'C') activity.commandStarted();
    else if (mark === 'D') activity.commandFinished();
    return true;
  });
  parser.registerOscHandler(7501, (data) => {
    if (data === QUERY) {
      answer(ANSWER);
      return true;
    }
    const report = parseReport(data);
    if (report) activity.report(report);
    return true;
  });
  // A full reset (RIS); xterm.js does its own part too.
  parser.registerEscHandler({ final: 'c' }, () => {
    activity.reset();
    return false;
  });
}
