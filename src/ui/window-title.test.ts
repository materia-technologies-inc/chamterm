import { expect, test } from 'bun:test';
import { windowTitle } from './window-title.ts';

test('the title is ChamTerm and the directory', () => {
  expect(windowTitle('D:\\code\\api', 1)).toBe('ChamTerm - D:\\code\\api');
});

test('the second and later groups add their number', () => {
  expect(windowTitle('/code/api', 2)).toBe('ChamTerm - /code/api (2)');
});
