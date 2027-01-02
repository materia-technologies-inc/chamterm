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

// What a terminal's tab shows while it is not selected, and what is worth a desktop notification (requirements 3.2).
import { ProgramStatus, type Report } from './program-status.ts';

export type Mark = 'working' | 'blocked' | 'finished';
export type Finish = {
  /** `message` is a notification that the program wrote itself. */
  what: 'done' | 'blocked' | 'error' | 'command' | 'bell' | 'message' | 'exit';
  text: string;
  /** How long it took, in ms, since the user last pressed Enter there. */
  ran: number;
};

/** How long a tab shows output after the last of it. */
const PRINTING_MS = 1000;
const TEXTS = { done: 'Finished', blocked: 'Waiting for you', error: 'Failed', command: 'The command finished', bell: 'Finished', message: '', exit: 'The shell ended' };

/** The notification for a finish, which has to have run for `least` ms; null when it is not worth one. The window's focus is not looked at here. */
export function notificationFor({ what, text, ran }: Finish, least: number): string | null {
  if (what !== 'blocked' && what !== 'message' && ran < least) return null;
  // Without what can hide or turn around text: a program wrote it.
  return text.replace(/[\p{Cc}\p{Cf}]+/gu, ' ').trim().slice(0, 200) || TEXTS[what] || null;
}

export type Clock = { now(): number; after(ms: number, run: () => void): unknown };
const CLOCK: Clock = { now: () => performance.now(), after: (ms, run) => setTimeout(run, ms) };

export class Activity {
  private readonly status = new ProgramStatus();
  private unseen = false;
  private printed = -Infinity;
  private waiting = false;
  private entered: number;
  /** Whether a command may have started since the last one ended: a shell also says "finished" for an empty line. */
  private started = false;

  /** `changed` hears that the mark may differ, and `finished` each finish, seen or not. */
  constructor(private readonly visible: () => boolean, private readonly changed: () => void, private readonly finished: (finish: Finish) => void, private readonly clock: Clock = CLOCK) {
    this.entered = clock.now();
  }

  get mark(): Mark | null {
    if (this.visible()) return null;
    const { state } = this.status.overall;
    if (state === 'blocked') return 'blocked';
    if (this.unseen) return 'finished';
    return state === 'working' || this.clock.now() - this.printed < PRINTING_MS ? 'working' : null;
  }

  /** The user looks at the terminal. */
  seen(): void {
    this.unseen = false;
    this.printed = -Infinity;
  }

  /** The user sent a line to the program. */
  enter(): void {
    this.entered = this.clock.now();
    this.started = true;
  }

  output(): void {
    if (this.visible()) return;
    this.printed = this.clock.now();
    if (this.waiting) return;
    this.waiting = true;
    this.changed();
    this.wait(PRINTING_MS);
  }

  /** One timer, however much comes. */
  private wait(ms: number): void {
    this.clock.after(ms, () => {
      const left = this.printed + PRINTING_MS - this.clock.now();
      if (left > 0) return this.wait(left);
      this.waiting = false;
      this.changed();
    });
  }

  report(report: Report): void {
    const before = this.status.overall.state;
    this.status.report(report);
    const { state, message } = this.status.overall;
    if (state === before) return;
    if (state === 'working') this.unseen = false;
    if (state === 'done' || state === 'error' || state === 'blocked') this.finish(state, message);
    else this.changed();
  }

  /** The shell shows its prompt (OSC 133 A). */
  prompt(): void {
    this.status.prompt();
    this.changed();
  }

  commandStarted(): void {
    this.started = true;
  }

  commandFinished(): void {
    if (!this.started) return;
    this.started = false;
    this.finish('command');
  }

  reset(): void {
    this.status.reset();
    this.changed();
  }

  finish(what: Finish['what'], text = ''): void {
    // Of a program that waits, the mark is its own.
    if (what !== 'blocked') this.missed();
    this.finished({ what, text, ran: this.clock.now() - this.entered });
    this.changed();
  }

  /** Something ended here that the user has not seen, unless the terminal is in view. */
  missed(): void {
    if (!this.visible()) this.unseen = true;
  }
}
