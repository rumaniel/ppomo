import { expect, test } from 'vitest';
import { needsBackup } from './controller';
import { DEFAULT_SETTINGS } from './store';
import { TestApp, text } from './test/app';
import { T0, done, m } from './test/blocks';

const DAY = 86_400_000;
const exportedAt = (lastExportAt: number | null) => ({ ...DEFAULT_SETTINGS, lastExportAt });
const NOTICE = '7일 넘게 내보내지 않은 기록이 있어요';

test('never asks without records', () => {
  expect(needsBackup(exportedAt(null), [], T0)).toBe(false);
});

test('asks when the last export is more than seven days old', () => {
  expect(needsBackup(exportedAt(T0), [done()], T0 + 7 * DAY)).toBe(false);
  expect(needsBackup(exportedAt(T0), [done()], T0 + 7 * DAY + 1)).toBe(true);
});

test('counts from the first block when nothing was exported', () => {
  const blocks = [done([], { id: 'new', startedAt: T0 + 7 * DAY }), done()];
  expect(needsBackup(exportedAt(null), blocks, T0 + 7 * DAY)).toBe(false);
  expect(needsBackup(exportedAt(null), blocks, T0 + 8 * DAY)).toBe(true);
});

test('shows on the start screen until the export', async () => {
  const app = await TestApp.open();
  await app.start();
  await app.at(10);
  await app.tap('3');
  await app.tap('저장');
  await app.tap('건너뛰기');
  expect(text(NOTICE)).toBeNull();
  await app.reopen(m(10) + 8 * DAY);
  expect(text(NOTICE)).toBeTruthy();
  await app.tap('기록');
  await app.tap('CSV 내보내기');
  await app.tap('닫기');
  expect(text(NOTICE)).toBeNull();
});
