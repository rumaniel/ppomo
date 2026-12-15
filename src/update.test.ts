import { expect, test, vi } from 'vitest';
import { createController, type Screen } from './controller';
import { openStore, type Store } from './store';
import { T0, m } from './test/blocks';
import { fakeDevice } from './test/fakeDevice';
import { canApplyUpdate, updateWhenIdle } from './update';

test('an untouched start screen can reload', () => {
  expect(canApplyUpdate({ screen: 'start', touched: false, error: null })).toBe(true);
});

test.each<Screen>(['loading', 'resume', 'run', 'end', 'break', 'records'])('the %s screen cannot reload', (screen) => {
  expect(canApplyUpdate({ screen, touched: false, error: null })).toBe(false);
});

test('a touched screen or an unsaved change cannot reload', () => {
  expect(canApplyUpdate({ screen: 'start', touched: true, error: null })).toBe(false);
  expect(canApplyUpdate({ screen: 'start', touched: false, error: { retry() {} } })).toBe(false);
});

let n = 0;
async function setUp(open: (name: string) => Promise<Store> = openStore) {
  const name = `update-${++n}`;
  const device = fakeDevice(T0);
  const controller = createController(() => open(name), device);
  await controller.init();
  const apply = vi.fn();
  return { controller, device, apply, ready: updateWhenIdle(controller, apply) };
}

test('applies right away on an idle start screen, once', async () => {
  const { controller, apply, ready } = await setUp();
  controller.openRecords();
  controller.closeRecords();
  expect(apply).not.toHaveBeenCalled();
  ready();
  await vi.waitFor(() => expect(apply).toHaveBeenCalledTimes(1));
  controller.openRecords();
  controller.closeRecords();
  await controller.idle();
  expect(apply).toHaveBeenCalledTimes(1);
});

test('waits for the block and its answer to be saved', async () => {
  let answered = false;
  const { controller, device, apply, ready } = await setUp(async (name) => {
    const real = await openStore(name);
    return {
      ...real,
      async answerSession(...args) {
        await real.answerSession(...args);
        answered = true;
      },
    };
  });
  await controller.start(3);
  ready();
  device.set(m(10));
  controller.tick();
  await controller.idle();
  expect(apply).not.toHaveBeenCalled();
  apply.mockImplementation(() => expect(answered).toBe(true));
  controller.answer(3, 0);
  controller.skipBreak();
  expect(apply).not.toHaveBeenCalled();
  await vi.waitFor(() => expect(apply).toHaveBeenCalledTimes(1));
  expect(apply).toHaveReturned();
});

test('gives way when something is pressed in the meantime', async () => {
  const { controller, apply, ready } = await setUp();
  ready();
  controller.touch();
  await controller.idle();
  await new Promise((r) => setTimeout(r));
  expect(apply).not.toHaveBeenCalled();
  controller.openRecords();
  controller.closeRecords();
  await vi.waitFor(() => expect(apply).toHaveBeenCalledTimes(1));
});
