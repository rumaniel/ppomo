import { MIN, type Block, type BlockEvent, type EventType, type Session } from '../domain/types';

/** 2026-12-15 14:00 in Seoul. */
export const T0 = Date.UTC(2026, 11, 15, 5, 0);
export const m = (n: number) => T0 + n * MIN;

let seq = 0;
export function ev(type: EventType, at: number | null, id = `e-${++seq}`, sessionId = 's1'): BlockEvent {
  return { id, sessionId, at, type };
}

/** A running 10-minute block that started at T0. */
export function block(events: BlockEvent[] = [], patch: Partial<Session> = {}): Block {
  return {
    session: {
      id: 's1',
      startedAt: T0,
      endedAt: null,
      plannedMin: 10,
      taskType: 'READ',
      place: 'LIBRARY',
      status: 'RUNNING',
      energyBefore: 3,
      energyAfter: null,
      endObserved: false,
      answeredAt: null,
      ...patch,
    },
    events,
  };
}

/** The same block, finished on screen at minute 10 and answered. */
export function done(events: BlockEvent[] = [], patch: Partial<Session> = {}): Block {
  return block(events, {
    status: 'COMPLETED',
    endedAt: m(10),
    endObserved: true,
    energyAfter: 3,
    answeredAt: m(10.5),
    ...patch,
  });
}
