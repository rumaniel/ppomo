import { MIN, type Block } from './types';

export interface TimerView {
  focusedMs: number;
  remainingMs: number;
  paused: boolean;
  /** Null while paused. */
  endsAt: number | null;
}

/**
 * Events are read in recorded order, not sorted by time, so a clock that moves
 * back cannot pair a pause with the wrong resume.
 */
function pauses(b: Block, until: number): { ms: number; open: boolean } {
  let ms = 0;
  let since: number | null = null;
  for (const e of b.events) {
    if (e.at === null) continue;
    if (e.type === 'PAUSE' && since === null) {
      since = e.at;
    } else if (e.type === 'RESUME' && since !== null) {
      ms += Math.max(0, Math.min(e.at, until) - since);
      since = null;
    }
  }
  if (since !== null) ms += Math.max(0, until - since);
  return { ms, open: since !== null };
}

export function pausedMs(b: Block, until: number): number {
  return pauses(b, until).ms;
}

export function focusedMsAt(b: Block, at: number): number {
  return Math.max(0, at - b.session.startedAt - pausedMs(b, at));
}

export function timerAt(b: Block, now: number): TimerView {
  const plannedMs = b.session.plannedMin * MIN;
  const { ms, open } = pauses(b, now);
  const focusedMs = Math.min(plannedMs, focusedMsAt(b, now));
  return {
    focusedMs,
    remainingMs: plannedMs - focusedMs,
    paused: open,
    endsAt: open ? null : b.session.startedAt + plannedMs + ms,
  };
}

/** For finished blocks: how often and how long the app was off screen. */
export function awayOf(b: Block): { count: number; ms: number; unknown: boolean } {
  let count = 0;
  let ms = 0;
  let unknown = false;
  let since: number | null = null;
  for (const e of b.events) {
    if (e.at === null) continue;
    if (e.type === 'LEAVE' && since === null) {
      since = e.at;
      count++;
    } else if (e.type === 'RETURN') {
      if (since === null) {
        count++;
        unknown = true;
      } else {
        ms += Math.max(0, e.at - since);
        since = null;
      }
    }
  }
  if (since !== null && b.session.endedAt !== null) ms += Math.max(0, b.session.endedAt - since);
  return { count, ms, unknown };
}
