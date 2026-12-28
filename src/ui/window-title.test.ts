import { expect, test } from 'bun:test';
import { windowTitle } from './window-title.ts';

test('the title is the active tab\'s label, then ChamTerm', () => {
  expect(windowTitle('API fix')).toBe('API fix — ChamTerm');
});
