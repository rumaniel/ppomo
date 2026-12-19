import { beforeEach, expect, test } from 'vitest';
import { BREAK_MS, END_PATTERN, TAP_MS, createController, type Controller } from './controller';
import { openStore, type Store } from './store';
import { T0, m } from './test/blocks';
import { fakeDevice, type FakeDevice } from './test/fakeDevice';

let n = 0;
let name: string;
let d: FakeDevice;
let c: Controller;

const types = (x = c) => x.state().block!.events.map((e) => e.type);
const events = (x = c) => x.state().block!.events.map((e) => [e.type, e.at]);

/** Opens the app again on the same phone at the given minute. */
async function reopen(minute: number): Promise<Controller> {
  await c.idle();
  d = fakeDevice(m(minute));
  const next = createController(() => openStore(name), d);
  await next.init();
  await next.idle();
  return next;
}

beforeEach(async () => {
  name = `flow-${++n}`;
  d = fakeDevice(T0);
  c = createController(() => openStore(name), d);
  await c.init();
});

test('runs a block from start to answer', async () => {
  expect(c.state().screen).toBe('start');
  await c.start(3);
  expect(c.state().screen).toBe('run');
  expect(c.state().block!.session).toMatchObject({ startedAt: T0, plannedMin: 10, taskType: 'READ', energyBefore: 3 });
  expect(d.awakeOn).toBe(true);

  d.set(m(10));
  c.tick();
  await c.idle();
  expect(c.state().screen).toBe('end');
  expect(d.awakeOn).toBe(true);
  expect(c.state().block!.session).toMatchObject({ status: 'COMPLETED', endedAt: m(10), endObserved: true });
  expect(d.vibrations).toEqual([END_PATTERN]);

  c.answer(2, 1);
  await c.idle();
  expect(c.state().screen).toBe('break');
  expect(c.state().blocks[0].session).toMatchObject({ energyAfter: 2, answeredAt: m(10) });
  expect(c.state().blocks[0].events).toMatchObject([{ type: 'DRIFT', at: null }]);

  const again = await reopen(11);
  expect(again.state().screen).toBe('start');
  expect(again.state().blocks).toEqual(c.state().blocks);
});

test('the timer follows the clock', async () => {
  await c.start(3);
  d.set(m(3));
  c.tick();
  expect(c.state().timer).toMatchObject({ remainingMs: 7 * 60_000, paused: false });
});

test('ignores the same button within two seconds', async () => {
  await c.start(3);
  d.set(m(1));
  c.interrupt('DRIFT');
  d.set(m(1) + 1999);
  c.interrupt('DRIFT');
  c.interrupt('DISTRACT');
  d.set(m(1) + 2000);
  c.interrupt('DRIFT');
  expect(types()).toEqual(['DRIFT', 'DISTRACT', 'DRIFT']);
  expect(d.vibrations).toEqual([TAP_MS, TAP_MS, TAP_MS]);
});

test('still records when the clock moves back', async () => {
  await c.start(3);
  d.set(m(5));
  c.interrupt('DRIFT');
  d.set(m(4));
  c.interrupt('DRIFT');
  expect(types()).toEqual(['DRIFT', 'DRIFT']);
});

test('quick double taps start and answer once', async () => {
  await Promise.all([c.start(3), c.start(3)]);
  d.set(m(10));
  c.tick();
  c.answer(2, 1);
  c.answer(2, 1);
  await c.idle();
  const again = await reopen(11);
  expect(again.state().blocks).toHaveLength(1);
  expect(again.state().blocks[0].events).toHaveLength(1);
});

test('can start again right after answering', async () => {
  await c.start(3);
  c.stop();
  c.answer(3, 0);
  c.skipBreak();
  await c.start(4);
  expect(c.state().screen).toBe('run');
  expect(c.state().block!.session.energyBefore).toBe(4);
});

test('a tap at the moment of the end is dropped', async () => {
  await c.start(3);
  d.set(m(10));
  c.interrupt('DISTRACT');
  await c.idle();
  expect(c.state()).toMatchObject({ screen: 'end', block: { events: [], session: { status: 'COMPLETED' } } });
  d.set(m(10) + 500);
  c.stop();
  c.pause();
  expect(c.state().block!.session.status).toBe('COMPLETED');
  expect(types()).toEqual([]);
});

test('a pause moves the end', async () => {
  await c.start(3);
  d.set(m(3));
  c.pause();
  d.set(m(4));
  c.interrupt('DRIFT');
  c.pause();
  d.set(m(5));
  c.unpause();
  c.unpause();
  expect(types()).toEqual(['PAUSE', 'RESUME']);
  d.set(m(10));
  c.tick();
  expect(c.state().screen).toBe('run');
  d.set(m(12));
  c.tick();
  expect(c.state().block!.session).toMatchObject({ status: 'COMPLETED', endedAt: m(12) });
});

test('stopping ends the block without the end vibration', async () => {
  await c.start(3);
  d.set(m(4));
  c.stop();
  await c.idle();
  expect(c.state().screen).toBe('end');
  expect(c.state().block!.session).toMatchObject({ status: 'STOPPED', endedAt: m(4), endObserved: true });
  expect(d.vibrations).toEqual([]);
});

test('records leaving and returning', async () => {
  await c.start(3);
  d.set(m(2));
  d.setVisible(false);
  d.set(m(3));
  d.setVisible(true);
  expect(events()).toEqual([['LEAVE', m(2)], ['RETURN', m(3)]]);
  expect(c.state().screen).toBe('run');
});

test('a block that ended while away keeps its real end time', async () => {
  await c.start(3);
  d.set(m(8));
  d.setVisible(false);
  d.set(m(30));
  d.setVisible(true);
  await c.idle();
  expect(c.state().screen).toBe('end');
  expect(c.state().block!.session).toMatchObject({ status: 'COMPLETED', endedAt: m(10), endObserved: false });
  expect(events()).toEqual([['LEAVE', m(8)]]);
  expect(d.vibrations).toEqual([]);
});

test('returning a second after the end is still an unseen end', async () => {
  await c.start(3);
  d.set(m(8));
  d.setVisible(false);
  d.set(m(10) + 1000);
  d.setVisible(true);
  expect(c.state().block!.session.endObserved).toBe(false);
});

test.each([
  [2000, true],
  [2001, false],
])('an end handled %i ms late is observed: %s', async (late, observed) => {
  await c.start(3);
  d.set(m(10) + late);
  c.tick();
  expect(c.state().block!.session).toMatchObject({ endedAt: m(10), endObserved: observed });
  expect(d.vibrations).toEqual([END_PATTERN]);
});

test('asks for a tap when reopened during a block', async () => {
  await c.start(3);
  const again = await reopen(4);
  expect(again.state().screen).toBe('resume');
  expect(d.awakeOn).toBe(true);
  expect(events(again)).toEqual([['RETURN', m(4)]]);
  again.resume();
  expect(again.state().screen).toBe('run');
  expect(again.state().timer!.remainingMs).toBe(6 * 60_000);
});

test('an end before that tap is not observed', async () => {
  await c.start(3);
  const again = await reopen(4);
  d.set(m(10));
  again.tick();
  expect(again.state().screen).toBe('end');
  expect(again.state().block!.session).toMatchObject({ endedAt: m(10), endObserved: false });
});

test('reopened after the end', async () => {
  await c.start(3);
  const again = await reopen(30);
  expect(again.state().screen).toBe('end');
  expect(again.state().block!.session).toMatchObject({ status: 'COMPLETED', endedAt: m(10), endObserved: false });
  expect(types(again)).toEqual([]);
});

test('reopened while paused', async () => {
  await c.start(3);
  d.set(m(3));
  c.pause();
  const again = await reopen(60);
  again.resume();
  expect(again.state()).toMatchObject({ screen: 'run', timer: { paused: true, remainingMs: 7 * 60_000 } });
});

test('reopened before answering', async () => {
  await c.start(3);
  d.set(m(10));
  c.tick();
  const again = await reopen(11);
  expect(again.state().screen).toBe('end');
  expect(again.state().block!.session.endObserved).toBe(true);
});

test('starting while another tab has a block opens that block', async () => {
  const tab = createController(() => openStore(name), d);
  await tab.init();
  await c.start(3);
  d.set(m(1));
  await tab.start(5);
  expect(tab.state().screen).toBe('resume');
  expect(tab.state().block!.session).toMatchObject({ startedAt: T0, energyBefore: 3 });
});

test('adopts the end another tab recorded', async () => {
  await c.start(3);
  const tab = createController(() => openStore(name), d);
  d.set(m(4));
  await tab.init();
  tab.resume();
  tab.stop();
  await tab.idle();
  d.set(m(10));
  c.tick();
  await c.idle();
  expect(c.state().block!.session).toMatchObject({ status: 'STOPPED', endedAt: m(4) });
});

test('goes back to the start when another tab already answered', async () => {
  await c.start(3);
  const tab = createController(() => openStore(name), d);
  d.set(m(4));
  await tab.init();
  tab.resume();
  tab.stop();
  tab.answer(2, 0);
  await tab.idle();
  d.set(m(10));
  c.tick();
  await c.idle();
  expect(c.state().screen).toBe('start');
  expect(c.state().blocks).toHaveLength(1);
});

test('remembers the length of each task', async () => {
  c.changeLength(-5);
  c.changeLength(-5);
  expect(c.state().settings.plannedMin.READ).toBe(5);
  c.setTask('WRITE');
  expect(c.state().settings.plannedMin.WRITE).toBe(25);
  for (let i = 0; i < 9; i++) c.changeLength(5);
  expect(c.state().settings.plannedMin).toMatchObject({ READ: 5, WRITE: 60 });
  c.setPlace('CAFE');
  const again = await reopen(1);
  expect(again.state().settings).toMatchObject({ lastTask: 'WRITE', lastPlace: 'CAFE' });
  expect(again.state().settings.plannedMin).toMatchObject({ READ: 5, WRITE: 60 });
});

test('knows whether the start screen was touched', async () => {
  expect(c.state().touched).toBe(false);
  c.touch();
  expect(c.state().touched).toBe(true);
  c.openRecords();
  c.closeRecords();
  expect(c.state()).toMatchObject({ screen: 'start', touched: false });
  c.setTask('CODE');
  expect(c.state().touched).toBe(true);
});

test('records open only from the start screen', async () => {
  await c.start(3);
  c.openRecords();
  expect(c.state().screen).toBe('run');
});

test('reports whether the screen stays on', () => {
  d.setAwake(false);
  expect(c.state().awake).toBe(false);
  d.setAwake(true);
  expect(c.state().awake).toBe(true);
});

/** A store that fails the next call of one method. */
function failing(method: keyof Store) {
  const left = { count: 1 };
  const open = async () => {
    const real = await openStore(name);
    const wrapped = { ...real, [method]: async (...args: never[]) => {
      if (left.count-- > 0) throw new Error('disk');
      return (real[method] as (...a: never[]) => unknown)(...args);
    } };
    return wrapped as Store;
  };
  return open;
}

test('keeps a tap that could not be saved and saves it in order on retry', async () => {
  c = createController(failing('addEvent'), d);
  await c.init();
  await c.start(3);
  d.set(m(1));
  c.interrupt('DRIFT');
  await c.idle();
  expect(c.state().error).not.toBeNull();
  expect(types()).toEqual(['DRIFT']);
  c.interrupt('DISTRACT');
  await c.idle();
  c.state().error!.retry();
  await c.idle();
  expect(c.state().error).toBeNull();
  const again = await reopen(2);
  expect(types(again)).toEqual(['DRIFT', 'DISTRACT', 'RETURN']);
});

test('a start that could not be saved begins at the retry', async () => {
  c = createController(failing('startSession'), d);
  await c.init();
  await c.start(3);
  expect(c.state().screen).toBe('start');
  d.set(m(2));
  c.state().error!.retry();
  await expect.poll(() => c.state().screen).toBe('run');
  expect(c.state().error).toBeNull();
  expect(c.state().block!.session.startedAt).toBe(m(2));
});

test('storage that does not open can be retried', async () => {
  let fail = true;
  c = createController(async () => {
    if (fail) throw new Error('blocked');
    return openStore(name);
  }, d);
  await c.init();
  expect(c.state()).toMatchObject({ screen: 'loading' });
  fail = false;
  c.state().error!.retry();
  await expect.poll(() => c.state().screen).toBe('start');
  expect(c.state().error).toBeNull();
});

test('tells subscribers about changes', async () => {
  let calls = 0;
  const stop = c.subscribe(() => calls++);
  c.touch();
  expect(calls).toBe(1);
  stop();
  c.setPlace('HOME');
  expect(calls).toBe(1);
});

test('saves what changed while a failed start was waiting', async () => {
  c = createController(failing('startSession'), d);
  await c.init();
  await c.start(3);
  c.setPlace('CAFE');
  c.state().error!.retry();
  await expect.poll(() => c.state().screen).toBe('run');
  expect(c.state().block!.session.place).toBe('CAFE');
  await c.idle();
  expect((await (await openStore(name)).loadSettings()).lastPlace).toBe('CAFE');
});

test('idle waits for a block that is being started', async () => {
  void c.start(3);
  await c.idle();
  expect(c.state().screen).toBe('run');
});

async function toBreak() {
  await c.start(3);
  d.set(m(10));
  c.tick();
  c.answer(3, 0);
  await c.idle();
  d.vibrations.length = 0;
}

test('the break keeps the screen on and ends with a vibration', async () => {
  await toBreak();
  expect(c.state()).toMatchObject({ screen: 'break', block: null, breakLeftMs: BREAK_MS });
  expect(d.awakeOn).toBe(true);
  d.set(m(11));
  c.tick();
  expect(c.state().breakLeftMs).toBe(4 * 60_000);
  d.set(m(15) - 1);
  c.tick();
  expect(c.state().screen).toBe('break');
  d.set(m(15));
  c.tick();
  expect(c.state()).toMatchObject({ screen: 'break', breakLeftMs: 0, alerting: true });
  expect(d.vibrations).toEqual([END_PATTERN]);
  expect(d.awakeOn).toBe(true);
});

test('the end of the break waits a minute for a tap', async () => {
  await toBreak();
  d.set(m(15));
  c.tick();
  d.set(m(16) - 1);
  c.tick();
  expect(c.state()).toMatchObject({ screen: 'break', breakLeftMs: 0, alerting: true });
  d.set(m(16));
  c.tick();
  expect(c.state()).toMatchObject({ screen: 'start', breakLeftMs: null, alerting: false });
  expect(d.vibrations).toEqual([END_PATTERN]);
  expect(d.awakeOn).toBe(false);
});

test('a tap after the break goes to the start screen', async () => {
  await toBreak();
  d.set(m(15));
  c.tick();
  c.skipBreak();
  expect(c.state()).toMatchObject({ screen: 'start', alerting: false });
  expect(d.awakeOn).toBe(false);
});

test('a finished break does not start over when the clock moves back', async () => {
  await toBreak();
  d.set(m(15));
  c.tick();
  d.set(m(12));
  c.tick();
  expect(c.state()).toMatchObject({ screen: 'start', alerting: false });
});

test('leaving the app after the break ended goes to the start screen', async () => {
  await toBreak();
  d.set(m(15));
  c.tick();
  d.setVisible(false);
  expect(c.state()).toMatchObject({ screen: 'start', alerting: false });
  expect(d.awakeOn).toBe(false);
});

test('a skipped break ends quietly', async () => {
  await toBreak();
  c.skipBreak();
  expect(c.state().screen).toBe('start');
  expect(d.vibrations).toEqual([]);
  expect(d.awakeOn).toBe(false);
});

test('a break that ended while away ends quietly', async () => {
  await toBreak();
  d.set(m(11));
  d.setVisible(false);
  d.set(m(20));
  d.setVisible(true);
  expect(c.state().screen).toBe('start');
  expect(d.vibrations).toEqual([]);
});

test('coming back during the break keeps it going', async () => {
  await toBreak();
  d.setVisible(false);
  d.set(m(12));
  d.setVisible(true);
  expect(c.state()).toMatchObject({ screen: 'break', breakLeftMs: 3 * 60_000 });
});

test('a clock moved back does not stretch the break', async () => {
  await toBreak();
  d.set(m(2));
  c.tick();
  expect(c.state().breakLeftMs).toBe(BREAK_MS);
});

test('a reopened app does not resume the break', async () => {
  await toBreak();
  expect((await reopen(11)).state().screen).toBe('start');
});

test('undo takes back the last tap, in storage too', async () => {
  await c.start(3);
  d.set(m(1));
  c.interrupt('DRIFT');
  c.interrupt('DISTRACT');
  c.undo();
  c.undo();
  expect(types()).toEqual(['DRIFT']);
  expect(c.state().undo).toBeNull();
  const again = await reopen(2);
  expect(types(again)).toEqual(['DRIFT', 'RETURN']);
});

test('a tap taken back can be pressed again at once', async () => {
  await c.start(3);
  d.set(m(1));
  c.interrupt('DRIFT');
  c.undo();
  d.set(m(1) + 500);
  c.interrupt('DRIFT');
  expect(events()).toEqual([['DRIFT', m(1) + 500]]);
});

test('undo is offered for five seconds', async () => {
  await c.start(3);
  d.set(m(1));
  c.interrupt('DRIFT');
  d.set(m(1) + 4999);
  c.tick();
  expect(c.state().undo).not.toBeNull();
  d.set(m(1) + 5000);
  c.tick();
  expect(c.state().undo).toBeNull();
  c.undo();
  expect(types()).toEqual(['DRIFT']);
});

test('nothing can be taken back after the end', async () => {
  await c.start(3);
  d.set(m(10) - 1000);
  c.interrupt('DRIFT');
  d.set(m(10));
  c.undo();
  expect(c.state()).toMatchObject({ screen: 'end', undo: null });
  expect(types()).toEqual(['DRIFT']);
});

test('the second half of a double tap is not an interruption', async () => {
  await c.start(3);
  d.set(T0 + 499);
  c.interrupt('DISTRACT');
  expect(types()).toEqual([]);
  d.set(T0 + 500);
  c.interrupt('DISTRACT');
  expect(types()).toEqual(['DISTRACT']);

  const again = await reopen(4);
  again.resume();
  d.set(m(4) + 499);
  again.interrupt('DRIFT');
  expect(types(again)).toEqual(['DISTRACT', 'RETURN']);
});

/** A second window on the same phone. */
async function openWindow(minute: number) {
  const device = fakeDevice(m(minute));
  const window = createController(() => openStore(name), device);
  await window.init();
  return { device, window };
}

test('a window that was left behind does not touch the block', async () => {
  await c.start(3);
  d.set(m(1));
  d.setVisible(false);
  await c.idle();
  const front = await openWindow(1);
  d.takeOver();
  front.window.resume();
  front.device.set(m(2));
  front.window.pause();
  await front.window.idle();

  d.set(m(11));
  c.tick();
  await c.idle();
  const stored = (await (await openStore(name)).openBlock())!;
  expect(stored.session.status).toBe('RUNNING');
  front.device.set(m(12));
  front.window.unpause();
  await front.window.idle();
  expect(types(front.window)).toEqual(['LEAVE', 'RETURN', 'PAUSE', 'RESUME']);
});

test('coming back to a window that was left behind loads what happened', async () => {
  await c.start(3);
  d.set(m(1));
  d.setVisible(false);
  await c.idle();
  const front = await openWindow(1);
  d.takeOver();
  front.window.resume();
  front.device.set(m(2));
  front.window.pause();
  front.device.setVisible(false);
  await front.window.idle();

  d.set(m(30));
  d.setVisible(true);
  await c.idle();
  expect(c.state()).toMatchObject({ screen: 'resume', timer: { paused: true, remainingMs: 8 * 60_000 } });
  expect(types()).toEqual(['LEAVE', 'RETURN', 'PAUSE', 'LEAVE', 'RETURN']);
});

test('a visible window that loses its place says so and can take it back', async () => {
  await c.start(3);
  d.set(m(1));
  d.takeOver();
  expect(c.state()).toMatchObject({ screen: 'elsewhere', block: null, timer: null });
  expect(d.awakeOn).toBe(false);
  d.set(m(2));
  await c.init();
  expect(c.state().screen).toBe('resume');
  expect(d.awakeOn).toBe(true);
});

test('settings changed in another window are loaded on return', async () => {
  d.setVisible(false);
  const front = await openWindow(1);
  d.takeOver();
  front.window.changeLength(5);
  await front.window.idle();
  d.setVisible(true);
  await c.idle();
  expect(c.state().settings.plannedMin.READ).toBe(15);
});

test('the end alert keeps the screen on for a minute at most', async () => {
  await c.start(3);
  d.set(m(10));
  c.tick();
  expect(c.state()).toMatchObject({ screen: 'end', alerting: true });
  expect(d.awakeOn).toBe(true);
  d.set(m(11) - 1);
  c.tick();
  expect(c.state().alerting).toBe(true);
  d.set(m(11));
  c.tick();
  expect(c.state()).toMatchObject({ screen: 'end', alerting: false });
  expect(d.awakeOn).toBe(false);
});

test('the end alert stops when the clock moves back', async () => {
  await c.start(3);
  d.set(m(10));
  c.tick();
  d.set(m(5));
  c.tick();
  expect(c.state().alerting).toBe(false);
  expect(d.awakeOn).toBe(false);
});

test('answering ends the alert and the break stays on', async () => {
  await c.start(3);
  d.set(m(10));
  c.tick();
  c.answer(3, 0);
  expect(c.state()).toMatchObject({ screen: 'break', alerting: false });
  d.set(m(12));
  c.tick();
  expect(d.awakeOn).toBe(true);
});

test('a block stopped by hand does not alert', async () => {
  await c.start(3);
  d.set(m(4));
  c.stop();
  expect(c.state()).toMatchObject({ screen: 'end', alerting: false });
  expect(d.awakeOn).toBe(false);
});

test('a block that ended out of sight does not alert later', async () => {
  await c.start(3);
  d.set(m(8));
  d.setVisible(false);
  d.set(m(30));
  d.setVisible(true);
  expect(c.state()).toMatchObject({ screen: 'end', alerting: false });
  const again = await reopen(31);
  expect(again.state()).toMatchObject({ screen: 'end', alerting: false });
  expect(d.awakeOn).toBe(false);
});

test('another window taking over ends the alert', async () => {
  await c.start(3);
  d.set(m(10));
  c.tick();
  d.takeOver();
  expect(c.state()).toMatchObject({ screen: 'elsewhere', alerting: false });
  expect(d.awakeOn).toBe(false);
});
