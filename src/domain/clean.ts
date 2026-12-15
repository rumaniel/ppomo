import { awayOf } from './timer';
import type { Block } from './types';

export const AWAY_LIMIT_MS = 60_000;

export function hasDrift(b: Block): boolean {
  return b.events.some((e) => e.type === 'DRIFT');
}

/** Finished on screen, with nothing pressed, no pause, and under a minute away. */
export function isClean(b: Block): boolean {
  if (b.session.status !== 'COMPLETED' || !b.session.endObserved) return false;
  if (b.events.some((e) => e.type === 'DRIFT' || e.type === 'DISTRACT' || e.type === 'PAUSE')) return false;
  const away = awayOf(b);
  return !away.unknown && away.ms < AWAY_LIMIT_MS;
}
