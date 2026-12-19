import { act, fireEvent, screen } from '@testing-library/preact';
import { beforeEach, expect, test } from 'vitest';
import { DEFAULT_SETTINGS, openStore } from '../store';
import { TestApp, button } from '../test/app';
import { m } from '../test/blocks';

let app: TestApp;
beforeEach(async () => {
  app = await TestApp.open();
});

const shown = () => screen.queryByTestId('character') !== null;

async function walkThrough(at: number): Promise<boolean[]> {
  const seen = [shown()];
  await app.start();
  seen.push(shown());
  await app.at(at + 10);
  seen.push(shown());
  await app.tap('3');
  await app.tap('저장');
  seen.push(shown());
  await app.tap('건너뛰기');
  return seen;
}

test('is on the start, running, end and break screens', async () => {
  expect(await walkThrough(0)).toEqual([true, true, true, true]);
});

test('can be hidden everywhere and shown again', async () => {
  await app.tap('기록');
  await app.tap('캐릭터 숨기기');
  expect(button('캐릭터 보이기')).toBeTruthy();
  await app.reopen(m(1));
  expect(await walkThrough(1)).toEqual([false, false, false, false]);
  await app.tap('기록');
  await app.tap('캐릭터 보이기');
  await app.tap('닫기');
  expect(shown()).toBe(true);
});

test('is on for settings saved before it existed', async () => {
  const { characterOn: _, ...old } = DEFAULT_SETTINGS;
  await (await openStore(app.name)).saveSettings(old as typeof DEFAULT_SETTINGS);
  await app.reopen(m(1));
  expect(shown()).toBe(true);
});

test('tapping it changes nothing else', async () => {
  const before = app.controller.state();
  await act(async () => void fireEvent.click(screen.getByTestId('character')));
  expect(app.controller.state()).toBe(before);
});
