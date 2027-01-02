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

import { expect, test } from 'bun:test';
import { Terminal } from '@xterm/xterm';
import { Activity, type Finish, notificationFor } from './activity.ts';
import { hearSignals } from './signals.ts';

/** An activity with a clock that stands still, in a terminal out of view. */
function hidden() {
  let now = 0;
  let timers: { at: number; run: () => void }[] = [];
  const finishes: Finish[] = [];
  const answers: string[] = [];
  const view = { visible: false };
  const clock = { now: () => now, after: (ms: number, run: () => void) => timers.push({ at: now + ms, run }) };
  let changes = 0;
  const activity = new Activity(() => view.visible, () => changes++, (finish) => finishes.push(finish), clock);
  const xterm = new Terminal({ allowProposedApi: true });
  hearSignals(xterm, activity, (answer) => answers.push(answer));
  return {
    activity, finishes, answers, view,
    changes: () => changes,
    pass(ms: number) {
      now += ms;
      const due = timers.filter(({ at }) => at <= now);
      timers = timers.filter(({ at }) => at > now);
      for (const { run } of due) run();
    },
    xterm,
    write: (data: string | Uint8Array) => new Promise<void>((done) => xterm.write(data, done)),
  };
}

const SIGNALS: [string, string, Finish['what'], string][] = [
  ['a bell', '\x07', 'bell', ''],
  ['OSC 9', '\x1b]9;Claude wartet é\x07', 'message', 'Claude wartet é'],
  ['OSC 777', '\x1b]777;notify;Claude;waits; now\x1b\\', 'message', 'Claude: waits; now'],
  ['OSC 133', '\x1b]133;C\x07\x1b]133;D;0\x1b\\', 'command', ''],
  ['OSC 7501, done', '\x1b]7501;state=done:msg=b2s=\x1b\\', 'done', 'ok'],
  ['OSC 7501, blocked', '\x1b]7501;state=blocked:kind=permission\x07', 'blocked', ''],
];

for (const [name, signal, what, text] of SIGNALS) {
  test(`${name} is heard once, wherever it is split between two reads`, async () => {
    const bytes = new TextEncoder().encode(signal);
    for (let at = 0; at <= bytes.length; at++) {
      const { finishes, write, activity } = hidden();
      await write(bytes.slice(0, at));
      await write(bytes.slice(at));
      expect([at, finishes]).toEqual([at, [{ what, text, ran: 0 }]]);
      expect(activity.mark).toBe(what === 'blocked' ? 'blocked' : 'finished');
    }
  });
}

test('progress, the directory, and a title that ends with a bell are no finish', async () => {
  const { finishes, write } = hidden();
  await write('\x1b]9;4;1;50\x07\x1b]9;9;C:\\\x07\x1b]0;title\x07\x1b]777;other;a\x07\x1b]133;B\x07');
  expect(finishes).toEqual([]);
});

test('a program that asks for the status protocol gets its answer, and nothing else does', async () => {
  const { answers, write } = hidden();
  await write('\x1b]7501;state=working\x07\x1b]7501;?\x1b\\');
  expect(answers).toEqual(['\x1b]7501;?\x1b\\']);
});

test('output shows until a second after the last of it, with one timer', () => {
  const { activity, pass, changes } = hidden();
  expect(activity.mark).toBeNull();
  activity.output();
  pass(900);
  activity.output();
  pass(900);
  expect([activity.mark, changes()]).toEqual(['working', 1]);
  pass(100);
  expect([activity.mark, changes()]).toEqual([null, 2]);
});

test('a finish shows until the terminal is seen, and more output does not hide it', () => {
  const { activity, view } = hidden();
  activity.finish('bell');
  activity.output();
  expect(activity.mark).toBe('finished');
  view.visible = true;
  activity.seen();
  expect(activity.mark).toBeNull();
  activity.finish('bell');
  activity.output();
  view.visible = false;
  expect(activity.mark).toBeNull();
});

test('a program that works on takes the mark of its last finish away; one that waits keeps its mark when seen', async () => {
  const { activity, write } = hidden();
  await write('\x1b]7501;state=done\x07\x1b]7501;state=working\x07');
  expect(activity.mark).toBe('working');
  await write('\x1b]7501;state=blocked\x07');
  activity.seen();
  expect(activity.mark).toBe('blocked');
  await write('\x1b]133;A\x07');
  expect(activity.mark).toBeNull();
  await write('\x1b]7501;state=blocked\x07\x1bc');
  expect(activity.mark).toBeNull();
});

test('the mouse is the user\'s again at the prompt, after a program that kept it, and a later program can have it', async () => {
  const { write, xterm } = hidden();
  for (const mode of ['1000', '1002', '1003;1006']) {
    await write(`\x1b[?${mode}h`);
    expect(xterm.modes.mouseTrackingMode).not.toBe('none');
    await write('\x1b]133;D\x07\x1b]133;A\x07');
    await write('PS> ');
    expect(xterm.modes.mouseTrackingMode).toBe('none');
  }
});

test('a state that is reported again is no second finish', async () => {
  const { finishes, write } = hidden();
  await write('\x1b]7501;state=done\x07\x1b]7501;state=done\x07\x1b]7501;state=blocked\x07\x1b]7501;state=blocked\x07');
  expect(finishes.map(({ what }) => what)).toEqual(['done', 'blocked']);
});

test('the shell\'s prompt is no finish when no command ran', async () => {
  const { activity, finishes, write } = hidden();
  await write('\x1b]133;D\x07');
  expect(finishes).toEqual([]);
  activity.enter();
  await write('\x1b]133;D\x07\x1b]133;D\x07');
  expect(finishes.length).toBe(1);
});

test('the time counts from the last line that the user sent', () => {
  const { activity, finishes, pass } = hidden();
  pass(5000);
  activity.enter();
  pass(3000);
  activity.finish('done');
  expect(finishes[0]!.ran).toBe(3000);
});

test('a notification is for what took long, and at once for a program that waits or writes one itself', () => {
  expect(notificationFor({ what: 'done', text: 'ok', ran: 9999 }, 10_000)).toBeNull();
  expect(notificationFor({ what: 'done', text: 'ok', ran: 10_000 }, 10_000)).toBe('ok');
  expect(notificationFor({ what: 'command', text: '', ran: 10_000 }, 10_000)).toBe('The command finished');
  expect(notificationFor({ what: 'blocked', text: '', ran: 0 }, 10_000)).toBe('Waiting for you');
  expect(notificationFor({ what: 'message', text: 'a\u202eb\x07', ran: 0 }, 10_000)).toBe('a b');
  expect(notificationFor({ what: 'message', text: '', ran: 0 }, 10_000)).toBeNull();
  expect(notificationFor({ what: 'message', text: 'x'.repeat(300), ran: 0 }, 10_000)!.length).toBe(200);
});
