import { expect, test } from 'bun:test';
import { answerAt, type Answer, awaitAnswer, question, refusal, respond } from './elevation.ts';

test('an instance asks about a launch only when one of the two runs as administrator and the other does not', () => {
  for (const elevated of [true, false]) {
    expect(respond({ elevated }, { elevated, ending: false })).toBe('show');
    expect(respond({ elevated }, { elevated, ending: true })).toBe('succeed');
    expect(respond({ elevated }, { elevated: !elevated, ending: false })).toBe('ask');
    expect(respond({ elevated }, { elevated: !elevated, ending: true })).toBe('close');
  }
});

test('the question names the directory, the rights and the programs that end', () => {
  const { message, detail } = question('D:\\code', true, ['claude', 'node (2)'], true);
  expect(message).toBe('Close ChamTerm and reopen it as administrator?');
  expect(detail).toContain('D:\\code');
  expect(detail).toContain('claude and node (2).');
  expect(detail).toContain('layout comes back');
  expect(question('D:\\code', false, [], false)).toEqual({
    message: 'Close ChamTerm and reopen it without administrator rights?',
    detail: 'It is open in D:\\code, and was started there again without administrator rights.',
  });
});

test('a refusal says why, and speaks of an administrator only to one', () => {
  expect(refusal('D:\\code', true, 'no answer')).toMatch(/D:\\code\. It does not answer, so .* as administrator\./);
  expect(refusal('D:\\code', false, 'does not close')).toMatch(/It did not close, so this one cannot open there\. Close its window/);
});

// The pipes of Windows.
if (process.platform === 'win32') {
  const LONG = { answer: 60_000, end: 60_000 };
  /** What a launch does after the answers of an instance, which then ends when it is told to. */
  async function after(answers: Answer[], ends: boolean, limits = LONG) {
    const { pipe, outcome } = awaitAnswer(limits);
    // A process of its own, so that its end closes the pipe as that of an instance does.
    const instance = Bun.spawn([process.execPath, '-e', `
      const { answerAt } = await import(${JSON.stringify(`${import.meta.dir}/elevation.ts`)});
      const answer = answerAt(${JSON.stringify(pipe)});
      for (const each of ${JSON.stringify(answers)}) answer(each);
      process.stdin.on('data', () => process.exit()); console.log('said');`], { stdin: 'pipe', stdout: 'pipe' });
    await instance.stdout.getReader().read();
    if (ends) {
      instance.stdin.write('end\n');
      instance.stdin.flush();
    }
    const what = await outcome;
    instance.kill();
    await instance.exited;
    return what;
  }

  test('a launch ends when the instance stays, at once or after it asked', async () => {
    expect(await after(['stays'], false)).toBe('end');
    expect(await after(['asks', 'stays'], false)).toBe('end');
  });

  test('a launch opens once the instance that closes has ended', async () => {
    expect(await after(['asks', 'closes'], true)).toBe('open');
  });

  test('a launch opens when the instance ends while it asks', async () => {
    expect(await after(['asks'], true)).toBe('open');
  });

  test('a launch does not open when the instance says that it closes and stays', async () => {
    expect(await after(['closes'], false, { answer: 60_000, end: 50 })).toBe('does not close');
  });

  test('a launch does not open when no instance answers, and waits for as long as one asks', async () => {
    expect(await awaitAnswer({ answer: 50, end: 60_000 }).outcome).toBe('no answer');
    const { pipe, outcome } = awaitAnswer({ answer: 400, end: 60_000 });
    const answer = answerAt(pipe);
    answer('asks');
    // Until the time to answer is over, and more.
    await awaitAnswer({ answer: 500, end: 60_000 }).outcome;
    answer('stays');
    expect(await outcome).toBe('end');
  });

  test('an instance connects to no pipe but a launch\'s', () => {
    expect(() => answerAt('\\\\server\\pipe\\chamterm-0')('asks')).not.toThrow();
  });
}
