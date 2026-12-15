import { act, fireEvent, screen, within } from '@testing-library/preact';
import { beforeEach, expect, test, vi } from 'vitest';
import { createController } from '../controller';
import { openStore } from '../store';
import { TestApp, button, text } from '../test/app';
import { m } from '../test/blocks';
import { fakeDevice } from '../test/fakeDevice';

let app: TestApp;

async function finishBlock(startMinute: number, stopAfter?: number) {
  await app.at(startMinute);
  await app.start();
  await app.tap('딴짓함');
  await app.at(startMinute + (stopAfter ?? 10));
  if (stopAfter !== undefined) {
    await app.tap('종료');
    await app.tap('종료');
  }
  await app.tap('하나 더하기');
  await app.tap('2');
  await app.tap('저장');
  await app.tap('건너뛰기');
}

const rows = () => screen.queryAllByRole('listitem').map((li) => li.textContent);
const lastExport = () => app.controller.state().settings.lastExportAt;

beforeEach(async () => {
  app = await TestApp.open();
});

test('lists blocks newest first', async () => {
  await finishBlock(0);
  await finishBlock(60, 4);
  await app.tap('기록');
  const [newest, oldest] = rows();
  for (const part of ['12/15 15:00', '읽기', '도서관', '10분', '중단', '멍해짐 1', '딴짓함 1']) {
    expect(newest).toContain(part);
  }
  expect(oldest).toContain('12/15 14:00');
  expect(oldest).toContain('완료');
});

test('shares both files', async () => {
  await finishBlock(0);
  await app.tap('기록');
  await app.tap('CSV 내보내기');
  const [files] = app.device.shared;
  expect(files.map((f) => f.name)).toEqual(['ppomo-sessions-20261215.csv', 'ppomo-events-20261215.csv']);
  expect(files.map((f) => f.type)).toEqual(['text/csv', 'text/csv']);
  expect((await files[0].text()).split('\n')).toHaveLength(3);
  expect((await files[1].text()).split('\n')).toHaveLength(4);
  expect(lastExport()).toBe(m(10));
});

test('a cancelled share is not an export', async () => {
  await finishBlock(0);
  await app.tap('기록');
  app.device.shareResult = 'cancelled';
  await app.tap('CSV 내보내기');
  expect(lastExport()).toBeNull();
  expect(text(/공유하지 못했어요/)).toBeNull();
});

test('a failed share points to the downloads', async () => {
  await finishBlock(0);
  await app.tap('기록');
  app.device.shareResult = 'failed';
  await app.tap('CSV 내보내기');
  expect(text('공유하지 못했어요. 아래에서 하나씩 내려받아 주세요.')).toBeTruthy();
  expect(lastExport()).toBeNull();
});

test('downloads count as an export once both are taken', async () => {
  await finishBlock(0);
  await app.tap('기록');
  await app.tap('블록 파일 받기');
  await app.tap('블록 파일 받기');
  expect(lastExport()).toBeNull();
  await app.tap('닫기');
  await app.tap('기록');
  await app.tap('끊김 파일 받기');
  expect(lastExport()).toBeNull();
  await app.tap('블록 파일 받기');
  expect(lastExport()).toBe(m(10));
  expect(app.device.downloaded.map((f) => f.name.split('-')[1])).toEqual(['sessions', 'sessions', 'events', 'sessions']);
});

test('has nothing to export without records', async () => {
  await app.tap('기록');
  expect(text('아직 기록이 없어요')).toBeTruthy();
  for (const name of ['CSV 내보내기', '블록 파일 받기', '끊김 파일 받기']) {
    expect(button(name)!.disabled).toBe(true);
  }
});

test('shows blocks finished in another tab', async () => {
  const other = createController(() => openStore(app.name), fakeDevice(m(1)));
  await other.init();
  await other.start(3);
  other.stop();
  other.answer(3, 0);
  await other.idle();
  expect(app.controller.state().blocks).toHaveLength(0);
  await app.tap('기록');
  expect(rows()).toHaveLength(1);
});

test('the back button returns to the start screen', async () => {
  const before = history.length;
  await app.tap('기록');
  expect(history.length).toBe(before + 1);
  await act(async () => {
    window.dispatchEvent(new PopStateEvent('popstate'));
  });
  expect(app.controller.state().screen).toBe('start');
});

test('closing uses the back button, so no entry is left behind', async () => {
  const back = vi.spyOn(history, 'back');
  await app.tap('기록');
  await app.tap('닫기');
  expect(back).toHaveBeenCalledTimes(1);
  expect(app.controller.state().screen).toBe('start');
});

test('deletes one block after asking', async () => {
  await finishBlock(0);
  await finishBlock(60);
  await app.tap('기록');
  const first = () => within(screen.getAllByRole('listitem')[0]);
  const press = async (name: string) => {
    await act(async () => {
      fireEvent.click(first().getByRole('button', { name }));
    });
    await app.settle();
  };
  await press('삭제');
  expect(first().getByText('지울까요? 되돌릴 수 없어요')).toBeTruthy();
  await press('취소');
  expect(rows()).toHaveLength(2);
  await press('삭제');
  await press('지우기');
  expect(rows()).toHaveLength(1);
  expect(rows()[0]).toContain('12/15 14:00');

  await app.reopen(m(100));
  const [left, ...rest] = app.controller.state().blocks;
  expect(rest).toEqual([]);
  expect(left.events.map((e) => e.type)).toEqual(['DISTRACT', 'DRIFT']);
});
