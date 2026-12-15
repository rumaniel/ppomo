import { beforeEach, expect, test } from 'vitest';
import type { Session } from '../domain/types';
import { openStore } from '../store';
import { TestApp, button, text } from '../test/app';
import { T0, done, ev, m } from '../test/blocks';

let app: TestApp;

/** Puts ten finished blocks in storage and opens the app after them. */
async function seed(clean: number, patch: Partial<Session> = {}) {
  app = new TestApp();
  const store = await openStore(app.name);
  for (let i = 0; i < 10; i++) {
    const { session } = done([], { id: `b${i}`, startedAt: m(i * 60), ...patch });
    const { status, endedAt, endObserved, energyAfter, answeredAt, ...open } = session;
    await store.startSession({ ...open, status: 'RUNNING', endedAt: null, endObserved: false, energyAfter: null, answeredAt: null });
    if (i >= clean) await store.addEvent(ev('DISTRACT', m(i * 60 + 1), undefined, session.id));
    await store.finishSession(session.id, { status, endedAt, endObserved });
    await store.answerSession(session.id, { energyAfter: energyAfter!, answeredAt: answeredAt! }, []);
  }
  await app.reopen(m(700));
}

beforeEach(async () => {
  app = await TestApp.open();
});

test('shows the plain goal without a suggestion', () => {
  expect(app.device.now()).toBe(T0);
  expect(text('끊김 없이 마치기')).toBeTruthy();
  expect(button('유지')).toBeNull();
});

test('offers a longer block', async () => {
  await seed(8);
  expect(text('10번 중 8번 해냈어요. 15분으로 늘려 볼까요?')).toBeTruthy();
  expect(text('끊김 없이 마치기')).toBeNull();
  await app.tap('늘리기');
  expect(text('15분')).toBeTruthy();
  expect(text('끊김 없이 마치기')).toBeTruthy();
});

test('offers a shorter block without blame', async () => {
  await seed(4);
  expect(text('조금 짧게 해 볼까요? 5분')).toBeTruthy();
  await app.tap('줄이기');
  expect(text('5분')).toBeTruthy();
});

test('keeps quiet after keeping the length', async () => {
  await seed(8);
  await app.tap('유지');
  expect(text('10분')).toBeTruthy();
  expect(text('끊김 없이 마치기')).toBeTruthy();
  await app.reopen(m(800));
  expect(text('끊김 없이 마치기')).toBeTruthy();
});

test('only acknowledges at 25 minutes', async () => {
  await seed(9, { taskType: 'WRITE', plannedMin: 25 });
  expect(text('끊김 없이 마치기')).toBeTruthy();
  await app.tap('쓰기');
  expect(text('잘 이어가고 있어요')).toBeTruthy();
  expect(button('늘리기')).toBeNull();
  await app.tap('확인');
  expect(text('끊김 없이 마치기')).toBeTruthy();
});

test('does not appear while running or in the records', async () => {
  await seed(8);
  await app.tap('기록');
  expect(text(/해냈어요/)).toBeNull();
  await app.tap('닫기');
  await app.start();
  expect(text(/해냈어요/)).toBeNull();
});
