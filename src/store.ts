import { openDB, type DBSchema } from 'idb';
import type { Block, BlockEvent, Energy, Place, Session, TaskType } from './domain/types';

export interface Settings {
  lastTask: TaskType;
  lastPlace: Place;
  plannedMin: Record<TaskType, number>;
  /** When the user last chose to keep the length. */
  keptAt: Record<TaskType, number | null>;
  lastExportAt: number | null;
  characterOn: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  lastTask: 'READ',
  lastPlace: 'LIBRARY',
  plannedMin: { READ: 10, WRITE: 25, CALC: 25, ENGLISH: 25, CAMERA: 25, CODE: 25 },
  keptAt: { READ: null, WRITE: null, CALC: null, ENGLISH: null, CAMERA: null, CODE: null },
  lastExportAt: null,
  characterOn: true,
};

export class BlockInProgressError extends Error {}

export interface Store {
  loadSettings(): Promise<Settings>;
  saveSettings(s: Settings): Promise<void>;
  /** The block that is running or still waiting for its end answer. */
  openBlock(): Promise<Block | null>;
  startSession(s: Session): Promise<void>;
  /** Does nothing once the block has ended. */
  addEvent(e: BlockEvent): Promise<void>;
  removeEvent(id: string): Promise<void>;
  /** Returns what is stored, which is the earlier end if there was one. */
  finishSession(id: string, end: Pick<Session, 'endedAt' | 'status' | 'endObserved'>): Promise<Session>;
  answerSession(
    id: string,
    answer: { energyAfter: Energy; answeredAt: number },
    missed: BlockEvent[],
  ): Promise<void>;
  /** Answered blocks, newest first. */
  finishedBlocks(): Promise<Block[]>;
  deleteSession(id: string): Promise<void>;
}

interface Schema extends DBSchema {
  sessions: { key: string; value: Session };
  // The key only keeps the recorded order.
  events: { key: number; value: BlockEvent; indexes: { sessionId: string; id: string } };
  settings: { key: string; value: Settings };
}

export async function openStore(name = 'ppomo'): Promise<Store> {
  const db = await openDB<Schema>(name, 1, {
    upgrade(d) {
      d.createObjectStore('sessions', { keyPath: 'id' });
      const events = d.createObjectStore('events', { autoIncrement: true });
      events.createIndex('sessionId', 'sessionId');
      events.createIndex('id', 'id', { unique: true });
      d.createObjectStore('settings');
    },
  });

  const withEvents = async (session: Session): Promise<Block> => ({
    session,
    events: await db.getAllFromIndex('events', 'sessionId', session.id),
  });

  return {
    async loadSettings() {
      return { ...DEFAULT_SETTINGS, ...(await db.get('settings', 'settings')) };
    },

    async saveSettings(s) {
      await db.put('settings', s, 'settings');
    },

    async openBlock() {
      const open = (await db.getAll('sessions')).find((s) => s.answeredAt === null);
      return open ? withEvents(open) : null;
    },

    async startSession(s) {
      const tx = db.transaction('sessions', 'readwrite');
      const busy = (await tx.store.getAll()).some((x) => x.answeredAt === null);
      if (!busy) await tx.store.add(s);
      await tx.done;
      if (busy) throw new BlockInProgressError();
    },

    async addEvent(e) {
      const tx = db.transaction(['sessions', 'events'], 'readwrite');
      const session = await tx.objectStore('sessions').get(e.sessionId);
      if (session?.status === 'RUNNING') await tx.objectStore('events').add(e);
      await tx.done;
    },

    async removeEvent(id) {
      const tx = db.transaction('events', 'readwrite');
      const key = await tx.store.index('id').getKey(id);
      if (key !== undefined) await tx.store.delete(key);
      await tx.done;
    },

    async finishSession(id, end) {
      const tx = db.transaction('sessions', 'readwrite');
      let session = (await tx.store.get(id))!;
      if (session.status === 'RUNNING') {
        session = { ...session, ...end };
        await tx.store.put(session);
      }
      await tx.done;
      return session;
    },

    async answerSession(id, answer, missed) {
      const tx = db.transaction(['sessions', 'events'], 'readwrite');
      const session = await tx.objectStore('sessions').get(id);
      if (session && session.answeredAt === null) {
        await tx.objectStore('sessions').put({ ...session, ...answer });
        for (const e of missed) await tx.objectStore('events').add(e);
      }
      await tx.done;
    },

    async finishedBlocks() {
      const answered = (await db.getAll('sessions')).filter((s) => s.answeredAt !== null);
      answered.sort((x, y) => y.startedAt - x.startedAt);
      return Promise.all(answered.map(withEvents));
    },

    async deleteSession(id) {
      const tx = db.transaction(['sessions', 'events'], 'readwrite');
      await tx.objectStore('sessions').delete(id);
      for (const key of await tx.objectStore('events').index('sessionId').getAllKeys(id)) {
        await tx.objectStore('events').delete(key);
      }
      await tx.done;
    },
  };
}
