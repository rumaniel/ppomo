import { expect, test } from 'vitest';
import { done, ev, m } from '../test/blocks';
import { suggest } from './suggest';
import type { Block } from './types';

/** Newest first: n blocks of one length, the given number of them clean. */
function run(n: number, plannedMin: number, clean: number, newest = 1000): Block[] {
  return Array.from({ length: n }, (_, i) => {
    const startedAt = m(newest - i * 60);
    return done(i < clean ? [] : [ev('DISTRACT', startedAt)], { id: `b${newest}-${i}`, plannedMin, startedAt });
  });
}
const drift = (at: number, plannedMin = 10) => done([ev('DRIFT', null)], { id: `d${at}`, plannedMin, startedAt: m(at) });

test.each([
  [10, 8, { kind: 'UP', to: 15, clean: 8 }],
  [10, 10, { kind: 'UP', to: 15, clean: 10 }],
  [10, 7, null],
  [10, 5, null],
  [10, 4, { kind: 'DOWN', to: 5, clean: 4 }],
  [5, 0, null],
  [20, 8, { kind: 'UP', to: 25, clean: 8 }],
  [25, 8, { kind: 'STEADY', clean: 8 }],
  [25, 4, { kind: 'DOWN', to: 20, clean: 4 }],
  [40, 9, { kind: 'STEADY', clean: 9 }],
])('%i minutes with %i clean of ten', (min, clean, expected) => {
  expect(suggest(run(10, min, clean), min, null)).toEqual(expected);
});

test('says nothing before ten blocks', () => {
  expect(suggest(run(9, 10, 9), 10, null)).toBeNull();
  expect(suggest([], 10, null)).toBeNull();
});

test('blocks with drift are left out', () => {
  const ten = run(10, 10, 8);
  const mixed = [drift(1001), ...ten.slice(0, 4), drift(800), ...ten.slice(4), drift(1)];
  expect(suggest(mixed, 10, null)).toEqual({ kind: 'UP', to: 15, clean: 8 });
  expect(suggest([drift(1003), drift(1002), drift(1001), ...run(9, 10, 9)], 10, null)).toBeNull();
});

test('a stopped block counts as a miss', () => {
  const stopped = Array.from({ length: 3 }, (_, i) =>
    done([], { id: `s${i}`, startedAt: m(2000 - i), status: 'STOPPED' }),
  );
  expect(suggest([...stopped, ...run(7, 10, 7)], 10, null)).toBeNull();
});

test('uses the latest ten', () => {
  expect(suggest([...run(10, 10, 8, 2000), ...run(10, 10, 0)], 10, null)).toMatchObject({ kind: 'UP', clean: 8 });
});

test('a length change restarts the count', () => {
  const blocks = [...run(9, 25, 9, 3000), ...run(1, 20, 1, 2000), ...run(10, 25, 10)];
  expect(suggest(blocks, 25, null)).toBeNull();
});

test('keeping silences it until ten more blocks', () => {
  const before = run(10, 10, 10);
  const keptAt = m(1001);
  expect(suggest(before, 10, keptAt)).toBeNull();
  expect(suggest([...run(9, 10, 9, 2000), ...before], 10, keptAt)).toBeNull();
  expect(suggest([...run(10, 10, 9, 2000), ...before], 10, keptAt)).toMatchObject({ kind: 'UP', clean: 9 });
});
