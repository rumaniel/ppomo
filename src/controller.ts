import type { Device, ShareResult } from './device';
import { csvName, eventsCsv, sessionsCsv, type OffsetOf } from './domain/csv';
import { timerAt, type TimerView } from './domain/timer';
import { MIN, type Block, type BlockEvent, type Energy, type EventType, type Place, type Session, type TaskType } from './domain/types';
import { BlockInProgressError, DEFAULT_SETTINGS, type Settings, type Store } from './store';

type CsvKind = 'sessions' | 'events';

export type Screen = 'loading' | 'elsewhere' | 'start' | 'resume' | 'run' | 'end' | 'break' | 'records';

export interface AppState {
  screen: Screen;
  settings: Settings;
  /** The block that is running or waiting for its end answer. */
  block: Block | null;
  timer: TimerView | null;
  breakLeftMs: number | null;
  /** The block or the break has just run out on screen. Lasts until it is answered, for a minute at most. */
  alerting: boolean;
  /** The last tap, while it can still be taken back. */
  undo: { eventId: string; until: number } | null;
  awake: boolean;
  /** Something was pressed since the start screen appeared. */
  touched: boolean;
  /** Finished blocks, newest first. */
  blocks: Block[];
  error: { retry(): void } | null;
}

export interface Controller {
  state(): AppState;
  subscribe(cb: () => void): () => void;
  offsetOf: OffsetOf;
  now(): number;
  /** Resolves when nothing is being started or saved, or a save has stopped at an error. */
  idle(): Promise<void>;
  /** Loads everything and makes this the live window. */
  init(): Promise<void>;
  tick(): void;
  touch(): void;
  setTask(t: TaskType): void;
  setPlace(p: Place): void;
  changeLength(delta: 5 | -5): void;
  /** Turns down the current suggestion for this task. */
  keepLength(): void;
  start(energy: Energy): Promise<void>;
  resume(): void;
  interrupt(type: 'DRIFT' | 'DISTRACT'): void;
  undo(): void;
  pause(): void;
  unpause(): void;
  stop(): void;
  answer(energy: Energy, missedDrift: number): void;
  skipBreak(): void;
  openRecords(): void;
  closeRecords(): void;
  deleteBlock(id: string): void;
  toggleCharacter(): void;
  exportBoth(): Promise<ShareResult>;
  /** Counts as an export once both files have been taken since the records were opened. */
  download(kind: CsvKind): void;
}

export const TAP_MS = 40;
export const BREAK_MS = 300_000;
export const END_PATTERN = [500, 200, 500, 200, 500];
const REPEAT_MS = 2000;
const UNDO_MS = 5000;
const ALERT_MS = 60_000;
/** A double tap on the button that opened the run screen must not land on the buttons that replace it. */
const SETTLE_MS = 500;
const OBSERVED_MS = 2000;
const MIN_LENGTH = 5;
const MAX_LENGTH = 60;

const BACKUP_MS = 7 * 24 * 60 * MIN;

/** Records live only on this phone, so remind when a copy is overdue. */
export function needsBackup(s: Settings, blocks: Block[], now: number): boolean {
  if (blocks.length === 0) return false;
  return now - (s.lastExportAt ?? blocks.at(-1)!.session.startedAt) > BACKUP_MS;
}

function isAway(b: Block): boolean {
  return b.events.findLast((e) => e.type === 'LEAVE' || e.type === 'RETURN')?.type === 'LEAVE';
}

export function createController(openStore: () => Promise<Store>, device: Device): Controller {
  let store: Store;
  let state: AppState = {
    screen: 'loading',
    settings: DEFAULT_SETTINGS,
    block: null,
    timer: null,
    breakLeftMs: null,
    alerting: false,
    undo: null,
    awake: true,
    touched: false,
    blocks: [],
    error: null,
  };
  const listeners = new Set<() => void>();

  function set(patch: Partial<AppState>) {
    state = { ...state, ...patch };
    listeners.forEach((cb) => cb());
  }

  // Saves run one at a time, in order. A failed save stays at the front and
  // holds the rest until the user retries.
  const queue: (() => Promise<void>)[] = [];
  let saving: Promise<void> | null = null;

  async function drain() {
    await null;
    while (queue.length > 0) {
      try {
        await queue[0]();
      } catch {
        saving = null;
        fail();
        return;
      }
      queue.shift();
    }
    saving = null;
  }

  function pump() {
    if (!saving && !state.error && queue.length > 0) saving = drain();
  }

  function save(op: () => Promise<void>) {
    queue.push(op);
    pump();
  }

  async function saved() {
    while (saving) await saving;
  }

  let starting: Promise<void> | null = null;
  let opening: Promise<void> | null = null;

  async function idle() {
    while (starting || opening || saving) await (starting ?? opening ?? saving);
  }

  function fail(again?: () => void) {
    set({
      error: {
        retry() {
          set({ error: null });
          pump();
          again?.();
        },
      },
    });
  }

  function goStart() {
    device.keepAwake(false);
    set({ screen: 'start', block: null, timer: null, breakLeftMs: null, alerting: false, touched: false });
  }

  let breakEndsAt = 0;

  function startBreak() {
    breakEndsAt = device.now() + BREAK_MS;
    device.keepAwake(true);
    set({ screen: 'break', block: null, timer: null, breakLeftMs: BREAK_MS, alerting: false });
  }

  function updateBreak(present: boolean) {
    if (state.alerting) {
      if (!present || !within(ALERT_MS, alertedAt)) goStart();
      return;
    }
    const breakLeftMs = Math.min(BREAK_MS, breakEndsAt - device.now());
    if (breakLeftMs > 0) {
      set({ breakLeftMs });
      return;
    }
    if (!present) {
      goStart();
      return;
    }
    device.vibrate(END_PATTERN);
    alertedAt = device.now();
    set({ breakLeftMs: 0, alerting: true });
  }

  function runningBlock(): Block | null {
    return state.block?.session.status === 'RUNNING' ? state.block : null;
  }

  function record(type: EventType): BlockEvent {
    const block = state.block!;
    const event: BlockEvent = {
      id: crypto.randomUUID(),
      sessionId: block.session.id,
      at: device.now(),
      type,
    };
    const next = { ...block, events: [...block.events, event] };
    set({ block: next, timer: timerAt(next, device.now()) });
    save(() => store.addEvent(event));
    return event;
  }

  let alertedAt = 0;

  function finish(end: Pick<Session, 'endedAt' | 'status' | 'endObserved'>, alerting = false) {
    const block = state.block!;
    const id = block.session.id;
    alertedAt = device.now();
    device.keepAwake(alerting);
    set({
      screen: 'end',
      timer: null,
      undo: null,
      alerting,
      block: { ...block, session: { ...block.session, ...end } },
    });
    save(async () => {
      const stored = await store.finishSession(id, end);
      if (stored.answeredAt !== null) {
        // Another tab has finished this block already.
        const blocks = await store.finishedBlocks();
        if (state.block?.session.id === id) {
          set({ blocks });
          goStart();
        }
      } else if (state.block?.session.id === id) {
        set({ block: { ...state.block, session: stored } });
      }
    });
  }

  /** Ends the block if its time is up. Every action and every tick goes through here first. */
  function endIfDue(): boolean {
    const block = runningBlock();
    if (!block) return false;
    const now = device.now();
    const { endsAt } = timerAt(block, now);
    if (endsAt === null || now < endsAt) return false;
    const present = device.visible() && !isAway(block);
    if (present) device.vibrate(END_PATTERN);
    finish(
      {
        endedAt: endsAt,
        status: 'COMPLETED',
        endObserved: present && state.screen === 'run' && now - endsAt <= OBSERVED_MS,
      },
      present,
    );
    return true;
  }

  /** Less than `ms` after `since`. False if the clock has moved back past it. */
  function within(ms: number, since: number): boolean {
    const gap = device.now() - since;
    return gap >= 0 && gap < ms;
  }

  /** The running block, if it can take an action right now. */
  function actionable(): { paused: boolean } | null {
    if (state.screen !== 'run' || endIfDue()) return null;
    const block = runningBlock();
    return block && { paused: timerAt(block, device.now()).paused };
  }

  function enter(block: Block | null) {
    if (!block) {
      goStart();
      return;
    }
    const now = device.now();
    if (block.session.status !== 'RUNNING') {
      set({ screen: 'end', block, timer: null });
      return;
    }
    const timer = timerAt(block, now);
    set({ block, timer });
    if (timer.endsAt !== null && now >= timer.endsAt) {
      finish({ endedAt: timer.endsAt, status: 'COMPLETED', endObserved: false });
      return;
    }
    set({ screen: 'resume' });
    device.keepAwake(true);
    if (device.visible()) record('RETURN');
  }

  // The installed app and a browser tab share one database, so only the window
  // in front is live. One that was left behind forgets its state and loads it
  // again when it comes back.
  let live = false;

  function claim() {
    if (live) return;
    live = true;
    device.claim(() => {
      live = false;
      device.keepAwake(false);
      set({ screen: 'elsewhere', block: null, timer: null, breakLeftMs: null, alerting: false, undo: null });
    });
  }

  function init() {
    opening ??= open().finally(() => {
      opening = null;
    });
    return opening;
  }

  async function open() {
    claim();
    try {
      store ??= await openStore();
      await saved();
      const [settings, block, blocks] = await Promise.all([
        store.loadSettings(),
        store.openBlock(),
        store.finishedBlocks(),
      ]);
      if (!live) return;
      set({ settings, blocks });
      device.requestPersist();
      enter(block);
    } catch {
      fail(() => void init());
    }
  }

  async function start(energy: Energy) {
    if (state.screen !== 'start') return;
    starting ??= begin(energy).finally(() => {
      starting = null;
    });
    await starting;
  }

  let runShownAt = 0;

  function showRun(patch: Partial<AppState> = {}) {
    runShownAt = device.now();
    set({ ...patch, screen: 'run' });
  }

  async function begin(energy: Energy) {
    try {
      // The previous answer has to be stored before a new block can open.
      await saved();
      if (state.error) return;
      const { lastTask, lastPlace, plannedMin } = state.settings;
      const session: Session = {
        id: crypto.randomUUID(),
        startedAt: device.now(),
        endedAt: null,
        plannedMin: plannedMin[lastTask],
        taskType: lastTask,
        place: lastPlace,
        status: 'RUNNING',
        energyBefore: energy,
        energyAfter: null,
        endObserved: false,
        answeredAt: null,
      };
      await store.startSession(session);
      if (!live) return;
      const block = { session, events: [] };
      showRun({ block, timer: timerAt(block, device.now()) });
      device.keepAwake(true);
    } catch (e) {
      if (e instanceof BlockInProgressError) await init();
      else fail(() => void start(energy));
    }
  }

  function change(patch: Partial<Settings>) {
    const settings = { ...state.settings, ...patch };
    set({ settings, touched: true });
    save(() => store.saveSettings(settings));
  }

  function csvFile(kind: CsvKind): File {
    const toCsv = kind === 'sessions' ? sessionsCsv : eventsCsv;
    return new File([toCsv(state.blocks, device.offsetMin)], csvName(kind, device.now(), device.offsetMin), {
      type: 'text/csv',
    });
  }

  const downloaded = new Set<CsvKind>();

  device.onAwake((awake) => set({ awake }));
  device.onVisibility((visible) => {
    if (visible && !live) {
      void init();
      return;
    }
    if (state.screen === 'break') updateBreak(false);
    if (!runningBlock() || endIfDue()) return;
    record(visible ? 'RETURN' : 'LEAVE');
  });

  return {
    state: () => state,
    offsetOf: device.offsetMin,
    now: device.now,
    subscribe(cb) {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    idle,
    init,

    tick() {
      if (state.screen === 'break') updateBreak(device.visible());
      if (state.screen === 'end' && state.alerting && !within(ALERT_MS, alertedAt)) {
        device.keepAwake(false);
        set({ alerting: false });
      }
      const block = runningBlock();
      if (!block || endIfDue()) return;
      const timer = timerAt(block, device.now());
      if (timer.remainingMs !== state.timer?.remainingMs) set({ timer });
      if (state.undo && device.now() >= state.undo.until) set({ undo: null });
    },

    touch() {
      if (!state.touched) set({ touched: true });
    },

    setTask: (lastTask) => change({ lastTask }),
    setPlace: (lastPlace) => change({ lastPlace }),

    changeLength(delta) {
      const { lastTask, plannedMin } = state.settings;
      const next = Math.min(MAX_LENGTH, Math.max(MIN_LENGTH, plannedMin[lastTask] + delta));
      change({ plannedMin: { ...plannedMin, [lastTask]: next } });
    },

    keepLength() {
      const { lastTask, keptAt } = state.settings;
      change({ keptAt: { ...keptAt, [lastTask]: device.now() } });
    },

    start,

    resume() {
      if (state.screen === 'resume' && !endIfDue()) showRun();
    },

    interrupt(type) {
      if (actionable()?.paused !== false) return;
      const last = state.block!.events.findLast((e) => e.type === type);
      if (within(SETTLE_MS, runShownAt) || within(REPEAT_MS, last?.at ?? -Infinity)) return;
      const { id } = record(type);
      set({ undo: { eventId: id, until: device.now() + UNDO_MS } });
      device.vibrate(TAP_MS);
    },

    undo() {
      if (!state.undo || !actionable()) return;
      const { eventId } = state.undo;
      const block = state.block!;
      set({ undo: null, block: { ...block, events: block.events.filter((e) => e.id !== eventId) } });
      save(() => store.removeEvent(eventId));
    },

    pause() {
      if (actionable()?.paused === false) record('PAUSE');
    },

    unpause() {
      if (actionable()?.paused) record('RESUME');
    },

    stop() {
      if (!actionable()) return;
      const endedAt = Math.max(device.now(), state.block!.session.startedAt);
      finish({ endedAt, status: 'STOPPED', endObserved: true });
    },

    answer(energyAfter, missedDrift) {
      if (state.screen !== 'end') return;
      const { session, events } = state.block!;
      const answer = { energyAfter, answeredAt: device.now() };
      const missed = Array.from({ length: missedDrift }, (): BlockEvent => ({
        id: crypto.randomUUID(),
        sessionId: session.id,
        at: null,
        type: 'DRIFT',
      }));
      const finished = { session: { ...session, ...answer }, events: [...events, ...missed] };
      // Queued first, because an update may reload as soon as the start screen appears.
      save(() => store.answerSession(session.id, answer, missed));
      set({ blocks: [finished, ...state.blocks] });
      startBreak();
    },

    skipBreak() {
      if (state.screen === 'break') goStart();
    },

    openRecords() {
      if (state.screen !== 'start') return;
      downloaded.clear();
      set({ screen: 'records' });
      // Another tab may have added blocks since this one was opened.
      save(async () => set({ blocks: await store.finishedBlocks() }));
    },

    closeRecords() {
      if (state.screen === 'records') goStart();
    },

    deleteBlock(id) {
      set({ blocks: state.blocks.filter((b) => b.session.id !== id) });
      save(async () => {
        await store.deleteSession(id);
        set({ blocks: await store.finishedBlocks() });
      });
    },

    toggleCharacter: () => change({ characterOn: !state.settings.characterOn }),

    async exportBoth() {
      const result = await device.share([csvFile('sessions'), csvFile('events')]);
      if (result === 'shared') change({ lastExportAt: device.now() });
      return result;
    },

    download(kind) {
      device.download(csvFile(kind));
      downloaded.add(kind);
      if (downloaded.size === 2) change({ lastExportAt: device.now() });
    },
  };
}
