import { expect, test } from 'bun:test';
import { parseEtcShells } from './etc-shells.ts';

test('lists each shell once, in order, without comments and blank lines', () => {
  const text = '# List of acceptable shells\n\n/bin/bash\n/bin/zsh # the default\n/bin/bash\n';
  expect(parseEtcShells(text)).toEqual(['/bin/bash', '/bin/zsh']);
});
