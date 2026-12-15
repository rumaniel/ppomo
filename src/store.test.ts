import { beforeEach, expect, test } from 'vitest';
import { block, ev, m } from './test/blocks';
import { BlockInProgressError, DEFAULT_SETTINGS, openStore, type Store } from './store';

let n = 0;
let name: string;
let a: Store;
let b: Store;

// Two connections to one database, like the installed app and a browser tab.
beforeEach(async () => {
  name = `test-${++n}`;
  a = await openStore(name);
  b = await openStore(name);
});

const s1 = block().session;
const s2 = { ...s1, id: 's2', startedAt: m(60) };
const ended = { endedAt: m(10), status: 'COMPLETED', endObserved: true } as const;
const answer = { energyAfter: 2, answeredAt: m(11) } as const;

test('starts with the default settings', async () => {
  const settings = await a.loadSettings();
  expect(settings.plannedMin).toEqual({ READ: 10, WRITE: 25, CALC: 25, ENGLISH: 25, CAMERA: 25, CODE: 25 });
  expect(settings).toMatchObject({ lastTask: 'READ', lastPlace: 'LIBRARY', lastExportAt: null });
});

test('keeps saved settings', async () => {
  await a.saveSettings({ ...DEFAULT_SETTINGS, lastPlace: 'CAFE' });
  expect((await b.loadSettings()).lastPlace).toBe('CAFE');
});

test('fills settings missing from an older version', async () => {
  const { lastPlace: _, ...old } = DEFAULT_SETTINGS;
  await a.saveSettings(old as typeof DEFAULT_SETTINGS);
  expect((await a.loadSettings()).lastPlace).toBe('LIBRARY');
});

test('returns events in the order they were added', async () => {
  await a.startSession(s1);
  await a.addEvent(ev('PAUSE', m(3)));
  await a.addEvent(ev('RESUME', m(2)));
  expect((await a.openBlock())!.events.map((e) => e.type)).toEqual(['PAUSE', 'RESUME']);
});

test('events come back exactly as they were added', async () => {
  const e = ev('DRIFT', m(3));
  await a.startSession(s1);
  await a.addEvent(e);
  expect((await a.openBlock())!.events).toEqual([e]);
});

test('only one block can be open', async () => {
  await a.startSession(s1);
  await expect(b.startSession(s2)).rejects.toBeInstanceOf(BlockInProgressError);
  await a.finishSession('s1', ended);
  await expect(b.startSession(s2)).rejects.toBeInstanceOf(BlockInProgressError);
  await a.answerSession('s1', answer, []);
  await b.startSession(s2);
  expect((await a.openBlock())!.session.id).toBe('s2');
});

test('the first end wins', async () => {
  await a.startSession(s1);
  await a.finishSession('s1', ended);
  const second = await b.finishSession('s1', { endedAt: m(11), status: 'STOPPED', endObserved: false });
  expect(second).toMatchObject(ended);
  expect((await a.openBlock())!.session).toMatchObject(ended);
});

test('ignores events after the end', async () => {
  await a.startSession(s1);
  await a.finishSession('s1', ended);
  await b.addEvent(ev('DISTRACT', m(11)));
  expect((await a.openBlock())!.events).toHaveLength(0);
});

test('the first answer wins', async () => {
  const missed1 = ev('DRIFT', null);
  await a.startSession(s1);
  await a.finishSession('s1', ended);
  await a.answerSession('s1', answer, [missed1]);
  await b.answerSession('s1', { energyAfter: 5, answeredAt: m(12) }, [ev('DRIFT', null)]);
  const [saved] = await a.finishedBlocks();
  expect(saved.events).toEqual([missed1]);
  expect(saved.session).toMatchObject(answer);
  expect(await a.openBlock()).toBeNull();
});

test('lists finished blocks newest first', async () => {
  for (const s of [s1, s2]) {
    await a.startSession(s);
    await a.finishSession(s.id, ended);
    await a.answerSession(s.id, answer, []);
  }
  expect((await a.finishedBlocks()).map((x) => x.session.id)).toEqual(['s2', 's1']);
});

test('removes one event', async () => {
  const keep = ev('DRIFT', m(1));
  const drop = ev('DRIFT', m(2));
  await a.startSession(s1);
  await a.addEvent(keep);
  await a.addEvent(drop);
  await a.removeEvent(drop.id);
  expect((await a.openBlock())!.events).toEqual([keep]);
});

test('deletes a block with its events and nothing else', async () => {
  for (const s of [s1, s2]) {
    await a.startSession(s);
    await a.addEvent(ev('DISTRACT', m(1), undefined, s.id));
    await a.finishSession(s.id, ended);
    await a.answerSession(s.id, answer, []);
  }
  await a.deleteSession('s1');
  const left = await a.finishedBlocks();
  expect(left.map((x) => x.session.id)).toEqual(['s2']);
  expect(left[0].events).toHaveLength(1);
  await a.startSession(s1);
  expect((await a.openBlock())!.events).toHaveLength(0);
});
