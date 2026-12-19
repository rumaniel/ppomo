import { act, fireEvent, screen } from '@testing-library/preact';
import { beforeEach, expect, test } from 'vitest';
import { openStore, type Store } from '../store';
import { TestApp, button, text } from '../test/app';
import { m } from '../test/blocks';

let app: TestApp;
beforeEach(async () => {
  app = await TestApp.open();
});

test('starts in two taps', async () => {
  expect(button('시작')!.disabled).toBe(true);
  await app.start();
  expect(text('10:00')).toBeTruthy();
});

test('marks the chosen task and place', async () => {
  await app.tap('쓰기');
  await app.tap('카페');
  expect(button('쓰기')!.getAttribute('aria-pressed')).toBe('true');
  expect(button('읽기')!.getAttribute('aria-pressed')).toBe('false');
  expect(button('카페')!.getAttribute('aria-pressed')).toBe('true');
});

test('remembers length per task', async () => {
  await app.tap('5분 늘리기');
  expect(text('15분')).toBeTruthy();
  await app.tap('쓰기');
  expect(text('25분')).toBeTruthy();
  await app.tap('읽기');
  expect(text('15분')).toBeTruthy();
});

test('choosing energy counts as touching the start screen', async () => {
  await app.tap('4');
  expect(app.controller.state().touched).toBe(true);
});

test('asks for energy again for every block', async () => {
  await app.start();
  await app.tap('종료');
  await app.tap('종료');
  await app.tap('2');
  await app.tap('저장');
  expect(text('05:00')).toBeTruthy();
  await app.at(1);
  // The break began half a second into the first minute.
  expect(text('04:01')).toBeTruthy();
  await app.tap('건너뛰기');
  expect(app.controller.state().screen).toBe('start');
  expect(button('시작')!.disabled).toBe(true);
});

test('counts interruptions together', async () => {
  await app.start();
  await app.tap('멍해짐');
  await app.tap('딴짓함');
  expect(text('읽기 · 끊김 2')).toBeTruthy();
});

test('the time line shrinks', async () => {
  const width = () => screen.getByTestId('time-line').style.width;
  await app.start();
  expect(width()).toBe('100%');
  await app.at(3);
  expect(width()).toBe('70%');
  await app.tap('일시정지');
  await app.at(5);
  expect(width()).toBe('70%');
});

test('pause swaps the big buttons', async () => {
  await app.start();
  await app.tap('일시정지');
  expect(button('이어하기')).toBeTruthy();
  expect(button('멍해짐')).toBeNull();
  await app.tap('이어하기');
  expect(button('멍해짐')).toBeTruthy();
});

test('stop needs a second tap', async () => {
  await app.start();
  await app.tap('종료');
  expect(text('정말 종료할까요?')).toBeTruthy();
  expect(app.controller.state().screen).toBe('run');
  await app.tap('계속');
  expect(text('정말 종료할까요?')).toBeNull();
  await app.tap('종료');
  await app.tap('종료');
  expect(app.controller.state().block!.session.status).toBe('STOPPED');
  expect(button('저장')).toBeTruthy();
});

test('time runs out during the stop question', async () => {
  await app.start();
  await app.tap('종료');
  await app.at(10);
  expect(text('정말 종료할까요?')).toBeNull();
  expect(button('저장')).toBeTruthy();
  expect(app.controller.state().block!.session.status).toBe('COMPLETED');
});

test('the end screen saves energy and missed drifts', async () => {
  await app.start();
  await app.at(10);
  expect(button('저장')!.disabled).toBe(true);
  await app.tap('하나 빼기');
  expect(screen.getByTestId('missed').textContent).toBe('0');
  await app.tap('하나 더하기');
  await app.tap('하나 더하기');
  await app.tap('하나 빼기');
  expect(screen.getByTestId('missed').textContent).toBe('1');
  await app.tap('2');
  await app.tap('저장');
  const [saved] = app.controller.state().blocks;
  expect(saved.session.energyAfter).toBe(2);
  expect(saved.events).toMatchObject([{ type: 'DRIFT', at: null }]);
});

test('shows the awake warning only while it applies', async () => {
  await app.start();
  expect(text('화면이 꺼질 수 있어요')).toBeNull();
  await act(async () => app.device.setAwake(false));
  expect(text('화면이 꺼질 수 있어요')).toBeTruthy();
  await act(async () => app.device.setAwake(true));
  expect(text('화면이 꺼질 수 있어요')).toBeNull();
});

test('resumes with one tap', async () => {
  await app.start();
  await app.reopen(m(4));
  expect(button('멍해짐')).toBeNull();
  await app.tap('이어서 보기');
  expect(text('06:00')).toBeTruthy();
});

test('shows a save error on any screen and retries', async () => {
  let fail = true;
  app = await TestApp.open(async (name) => {
    const real = await openStore(name);
    return {
      ...real,
      addEvent: async (e) => {
        if (fail) throw new Error('disk');
        return real.addEvent(e);
      },
    } satisfies Store;
  });
  await app.start();
  await app.tap('딴짓함');
  expect(text('저장하지 못했어요')).toBeTruthy();
  await app.at(10);
  expect(button('저장')).toBeTruthy();
  expect(text('저장하지 못했어요')).toBeTruthy();
  fail = false;
  await app.tap('다시 시도');
  expect(text('저장하지 못했어요')).toBeNull();
});

test('undo appears after a tap without moving the other buttons', async () => {
  await app.start();
  const slots = () => [...document.querySelectorAll('.small > *')].length;
  const before = slots();
  expect(button('취소')).toBeNull();
  await app.tap('멍해짐');
  expect(button('취소')).toBeTruthy();
  expect(slots()).toBe(before);
  await app.tap('취소');
  expect(text('읽기 · 끊김 0')).toBeTruthy();
  expect(button('취소')).toBeNull();
  expect(slots()).toBe(before);
});

test('explains when another window is in use', async () => {
  await app.start();
  await act(async () => app.device.takeOver());
  expect(text('다른 창에서 열려 있어요')).toBeTruthy();
  await app.tap('여기서 열기');
  expect(button('이어서 보기')).toBeTruthy();
});

const flash = () => screen.queryByTestId('flash');

test('the screen flashes when the time is up, until it is touched', async () => {
  await app.start();
  expect(flash()).toBeNull();
  await app.at(10);
  expect(flash()).toBeTruthy();
  await act(async () => void fireEvent.pointerDown(button('3')!));
  expect(flash()).toBeNull();
  await app.tap('3');
  await app.tap('저장');
  expect(app.controller.state().screen).toBe('break');
});

test('the screen does not flash for a block stopped by hand', async () => {
  await app.start();
  await app.tap('종료');
  await app.tap('종료');
  expect(button('저장')).toBeTruthy();
  expect(flash()).toBeNull();
});
