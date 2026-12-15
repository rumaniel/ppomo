import { expect, test } from 'vitest';
import { clock } from './labels';

test.each([
  [600_000, '10:00'],
  [599_001, '10:00'],
  [599_000, '09:59'],
  [1, '00:01'],
  [0, '00:00'],
  [3_600_000, '60:00'],
])('%i ms is shown as %s', (ms, shown) => {
  expect(clock(ms)).toBe(shown);
});
