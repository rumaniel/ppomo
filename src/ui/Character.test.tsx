import { act, cleanup, fireEvent, render, screen } from '@testing-library/preact';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { SEQ } from '../domain/character';
import { Character } from './Character';

const element = () => screen.getByTestId('character');
const cell = () => Number(element().dataset.cell);
const pass = (ms: number) => act(() => void vi.advanceTimersByTime(ms));
const tap = () => act(() => void fireEvent.click(element()));
const total = (mode: keyof typeof SEQ) => SEQ[mode].reduce((sum, [, ms]) => sum + ms, 0);

beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

test('plays and repeats', async () => {
  render(<Character mode="idle" />);
  expect(cell()).toBe(0);
  await pass(2600);
  expect(cell()).toBe(8);
  await pass(150);
  expect(cell()).toBe(0);
  await pass(total('idle') - 2750 + 2600);
  expect(cell()).toBe(8);
});

test.each(['idle', 'break'] as const)('hops when tapped during %s', async (mode) => {
  render(<Character mode={mode} />);
  await tap();
  expect(cell()).toBe(9);
  await pass(110);
  expect(cell()).toBe(10);
  await pass(240 + 110 + 420);
  expect(cell()).toBe(SEQ[mode][0][0]);
});

test('does not react to taps while running', async () => {
  render(<Character mode="run" />);
  await tap();
  expect(cell()).toBe(14);
});

test('looks at the pressed button', async () => {
  const { rerender } = render(<Character mode="run" taps={{ count: 0, last: null }} />);
  rerender(<Character mode="run" taps={{ count: 1, last: 'DRIFT' }} />);
  await pass(0);
  expect(cell()).toBe(17);
  await pass(1100);
  expect(cell()).toBe(14);
  rerender(<Character mode="run" taps={{ count: 2, last: 'DISTRACT' }} />);
  await pass(0);
  expect(cell()).toBe(16);
  await pass(1100);
  rerender(<Character mode="run" taps={{ count: 1, last: 'DRIFT' }} />);
  await pass(0);
  expect(cell()).toBe(14);
});

test('holds still when motion is reduced', async () => {
  vi.spyOn(window, 'matchMedia').mockReturnValue({ matches: true } as MediaQueryList);
  render(<Character mode="idle" />);
  expect(vi.getTimerCount()).toBe(0);
  await tap();
  expect(cell()).toBe(0);
});

test('leaves no timer behind', () => {
  const { unmount } = render(<Character mode="idle" />);
  expect(vi.getTimerCount()).toBeGreaterThan(0);
  unmount();
  // The renderer may leave one-off timers; a running animation would start a new one each time.
  for (let i = 0; i < 3; i++) vi.runOnlyPendingTimers();
  expect(vi.getTimerCount()).toBe(0);
});

test('rises while it calls for attention and settles when that ends', async () => {
  const { rerender } = render(<Character mode="notice" />);
  const lifts = new Set<string>();
  for (let i = 0; i < 80; i++) {
    lifts.add(element().style.transform);
    await pass(60);
  }
  expect([...lifts].some((t) => t.includes('translateY(-'))).toBe(true);
  rerender(<Character mode="idle" />);
  await pass(0);
  expect(cell()).toBe(0);
  expect(element().style.transform).toBe('');
});
