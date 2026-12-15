import { isClean } from './clean';
import { awayOf, focusedMsAt, pausedMs } from './timer';
import { MIN, type Block } from './types';

/** Minutes ahead of UTC at a given moment: 540 in Korea. */
export type OffsetOf = (ms: number) => number;

const pad = (n: number) => String(n).padStart(2, '0');
const sec = (ms: number) => Math.round(ms / 1000);

export function formatLocal(ms: number, offsetMin: number): string {
  const local = new Date(ms + offsetMin * MIN).toISOString().slice(0, 19);
  const abs = Math.abs(offsetMin);
  return `${local}${offsetMin < 0 ? '-' : '+'}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`;
}

/** Every value is an enum, a number, an id or a time, so nothing needs quoting. */
function toCsv(header: string[], rows: (string | number | boolean | null)[][]): string {
  return [header, ...rows].map((row) => row.map((v) => v ?? '').join(',') + '\n').join('');
}

function finishedOldestFirst(blocks: Block[]): Block[] {
  return blocks
    .filter((b) => b.session.status !== 'RUNNING')
    .sort((a, b) => a.session.startedAt - b.session.startedAt);
}

export function sessionsCsv(blocks: Block[], offsetOf: OffsetOf): string {
  const time = (ms: number | null) => (ms === null ? null : formatLocal(ms, offsetOf(ms)));
  return toCsv(
    [
      'id', 'started_at', 'ended_at', 'planned_min', 'task_type', 'place', 'status',
      'energy_before', 'energy_after', 'end_observed', 'answered_at',
      'drift_count', 'drift_unknown_time_count', 'distract_count', 'interrupt_free',
      'paused_sec', 'away_count', 'away_sec',
    ],
    finishedOldestFirst(blocks).map((b) => {
      const s = b.session;
      const drifts = b.events.filter((e) => e.type === 'DRIFT');
      const away = awayOf(b);
      return [
        s.id, time(s.startedAt), time(s.endedAt), s.plannedMin, s.taskType, s.place, s.status,
        s.energyBefore, s.energyAfter, s.endObserved, time(s.answeredAt),
        drifts.length,
        drifts.filter((e) => e.at === null).length,
        b.events.filter((e) => e.type === 'DISTRACT').length,
        isClean(b),
        sec(pausedMs(b, s.endedAt ?? s.startedAt)),
        away.count,
        away.unknown ? null : sec(away.ms),
      ];
    }),
  );
}

export function eventsCsv(blocks: Block[], offsetOf: OffsetOf): string {
  return toCsv(
    ['id', 'session_id', 'at', 'type', 'focused_sec'],
    finishedOldestFirst(blocks).flatMap((b) =>
      b.events.map((e) => [
        e.id,
        e.sessionId,
        e.at === null ? null : formatLocal(e.at, offsetOf(e.at)),
        e.type,
        e.at === null ? null : sec(focusedMsAt(b, e.at)),
      ]),
    ),
  );
}

export function csvName(kind: 'sessions' | 'events', now: number, offsetOf: OffsetOf): string {
  const date = formatLocal(now, offsetOf(now)).slice(0, 10).replaceAll('-', '');
  return `ppomo-${kind}-${date}.csv`;
}
