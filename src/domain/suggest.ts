import { hasDrift, isClean } from './clean';
import type { Block } from './types';

export type Suggestion =
  | { kind: 'UP' | 'DOWN'; to: number; clean: number }
  | { kind: 'STEADY'; clean: number };

const WINDOW = 10;
const ENOUGH = 8;
const TOO_FEW = 4;
const STEP = 5;
const SHORTEST = 5;
/** The standard length. Nothing longer is suggested. */
const STANDARD = 25;

/**
 * Looks at the last ten blocks since the length last changed. Blocks with drift
 * count neither way, so that pressing the button honestly never costs anything.
 */
export function suggest(sameTask: Block[], plannedMin: number, keptAt: number | null): Suggestion | null {
  const changed = sameTask.findIndex((b) => b.session.plannedMin !== plannedMin);
  const counted = sameTask.slice(0, changed === -1 ? undefined : changed).filter((b) => !hasDrift(b));
  if (counted.filter((b) => keptAt === null || b.session.startedAt > keptAt).length < WINDOW) return null;

  const clean = counted.slice(0, WINDOW).filter(isClean).length;
  if (clean >= ENOUGH) {
    return plannedMin < STANDARD ? { kind: 'UP', to: plannedMin + STEP, clean } : { kind: 'STEADY', clean };
  }
  if (clean <= TOO_FEW && plannedMin > SHORTEST) return { kind: 'DOWN', to: plannedMin - STEP, clean };
  return null;
}
