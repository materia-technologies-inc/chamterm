import { expect, test } from 'bun:test';

test('fails on purpose, to see CI go red (step 0.1)', () => {
  expect(1).toBe(2);
});
