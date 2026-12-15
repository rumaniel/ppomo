import { expect, test } from 'vitest';
import { block, done, ev, m } from '../test/blocks';
import { awayOf, focusedMsAt, pausedMs, timerAt } from './timer';
import { MIN } from './types';

test('counts down from the start time', () => {
  expect(timerAt(block(), m(3))).toEqual({
    focusedMs: 3 * MIN,
    remainingMs: 7 * MIN,
    paused: false,
    endsAt: m(10),
  });
});

test('a finished pause moves the end', () => {
  const b = block([ev('PAUSE', m(3)), ev('RESUME', m(5))]);
  expect(timerAt(b, m(6))).toEqual({
    focusedMs: 4 * MIN,
    remainingMs: 6 * MIN,
    paused: false,
    endsAt: m(12),
  });
});

test('an open pause freezes the remaining time', () => {
  expect(timerAt(block([ev('PAUSE', m(3))]), m(60))).toEqual({
    focusedMs: 3 * MIN,
    remainingMs: 7 * MIN,
    paused: true,
    endsAt: null,
  });
});

test('never goes below zero', () => {
  expect(timerAt(block(), m(99)).remainingMs).toBe(0);
});

test('a clock moved back never adds time', () => {
  expect(timerAt(block(), m(-5))).toMatchObject({ focusedMs: 0, remainingMs: 10 * MIN });
  expect(pausedMs(block([ev('PAUSE', m(3)), ev('RESUME', m(2))]), m(6))).toBe(0);
});

test('repeated pauses count once', () => {
  const b = block([ev('PAUSE', m(1)), ev('PAUSE', m(2)), ev('RESUME', m(4)), ev('RESUME', m(5))]);
  expect(pausedMs(b, m(6))).toBe(3 * MIN);
});

test('focused time at a moment leaves out only earlier pauses', () => {
  const b = block([ev('PAUSE', m(3)), ev('RESUME', m(5))]);
  expect(focusedMsAt(b, m(2))).toBe(2 * MIN);
  expect(focusedMsAt(b, m(4))).toBe(3 * MIN);
  expect(focusedMsAt(b, m(6))).toBe(4 * MIN);
});

test('adds up the time away from the app', () => {
  expect(awayOf(done([ev('LEAVE', m(2)), ev('RETURN', m(2.5))]))).toEqual({ count: 1, ms: 30_000, unknown: false });
});

test('away at the end counts until the end', () => {
  expect(awayOf(done([ev('LEAVE', m(8))]))).toEqual({ count: 1, ms: 2 * MIN, unknown: false });
});

test('a return without a leave has an unknown length', () => {
  expect(awayOf(done([ev('RETURN', m(4))]))).toEqual({ count: 1, ms: 0, unknown: true });
});

test('repeated leaves count once', () => {
  const b = done([ev('LEAVE', m(2)), ev('LEAVE', m(3)), ev('RETURN', m(4))]);
  expect(awayOf(b)).toEqual({ count: 1, ms: 2 * MIN, unknown: false });
});

test('a paused block stays paused when the clock moves back', () => {
  expect(timerAt(block([ev('PAUSE', m(3))]), m(2))).toMatchObject({ paused: true, endsAt: null });
});
