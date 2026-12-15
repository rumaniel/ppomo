import { expect, test } from 'vitest';
import { done, ev, m } from '../test/blocks';
import { hasDrift, isClean } from './clean';

const leave = (n: number) => ev('LEAVE', m(n));
const back = (n: number) => ev('RETURN', m(n));

test('a block finished on screen without interruptions is clean', () => {
  expect(isClean(done())).toBe(true);
});

test('a short trip away is allowed, a full minute is not', () => {
  expect(isClean(done([leave(2), back(2.5)]))).toBe(true);
  expect(isClean(done([leave(2), back(3)]))).toBe(false);
});

test('two short trips add up', () => {
  expect(isClean(done([leave(2), back(2.5), leave(4), back(4.5)]))).toBe(false);
});

test.each([
  ['a distraction', [ev('DISTRACT', m(2))]],
  ['a pause', [ev('PAUSE', m(2)), ev('RESUME', m(3))]],
  ['a drift added afterwards', [ev('DRIFT', null)]],
  ['an unknown time away', [back(4)]],
])('%s makes a block not clean', (_, events) => {
  expect(isClean(done(events))).toBe(false);
});

test('an unseen end or an early stop is not clean', () => {
  expect(isClean(done([], { endObserved: false }))).toBe(false);
  expect(isClean(done([], { status: 'STOPPED' }))).toBe(false);
});

test('finds drift with or without a time', () => {
  expect(hasDrift(done([ev('DRIFT', null)]))).toBe(true);
  expect(hasDrift(done([ev('DRIFT', m(2))]))).toBe(true);
  expect(hasDrift(done([ev('DISTRACT', m(2))]))).toBe(false);
});
