import { expect, test } from 'vitest';
import { HOP, LOOK, SEQ, SHEET, cellPosition } from './character';

test('maps a cell to its place in the sheet', () => {
  expect(cellPosition(0)).toEqual({ x: 0, y: 0 });
  expect(cellPosition(14).x).toBeCloseTo(600 / 7);
  expect(cellPosition(14).y).toBe(50);
  expect(cellPosition(23)).toEqual({ x: 100, y: 100 });
});

test('every frame exists and lasts', () => {
  const frames = [...Object.values(SEQ), HOP, ...Object.values(LOOK)].flat();
  for (const [cell, ms] of frames) {
    expect(cell).toBeGreaterThanOrEqual(0);
    expect(cell).toBeLessThan(SHEET.cols * SHEET.rows);
    expect(ms).toBeGreaterThan(0);
  }
});
