import { expect, test } from 'vitest';
import { T0, block, done, ev, m } from '../test/blocks';
import { csvName, eventsCsv, formatLocal, sessionsCsv } from './csv';

const seoul = () => 540;

const s1 = done(
  [
    ev('DRIFT', m(2), 'e1'),
    ev('PAUSE', m(3), 'e2'),
    ev('RESUME', m(5), 'e3'),
    ev('DISTRACT', m(6), 'e4'),
    ev('DRIFT', null, 'e5'),
  ],
  { endedAt: m(12), energyAfter: 2, answeredAt: m(12.5) },
);

test('writes one line per block', () => {
  expect(sessionsCsv([s1], seoul)).toBe(
    'id,started_at,ended_at,planned_min,task_type,place,status,energy_before,energy_after,end_observed,answered_at,' +
      'drift_count,drift_unknown_time_count,distract_count,interrupt_free,paused_sec,away_count,away_sec\n' +
      's1,2026-12-15T14:00:00+09:00,2026-12-15T14:12:00+09:00,10,READ,LIBRARY,COMPLETED,3,2,true,2026-12-15T14:12:30+09:00,' +
      '2,1,1,false,120,0,0\n',
  );
});

test('writes one line per event with the focused time', () => {
  const lines = eventsCsv([s1], seoul).split('\n');
  expect(lines[0]).toBe('id,session_id,at,type,focused_sec');
  expect(lines[4]).toBe('e4,s1,2026-12-15T14:06:00+09:00,DISTRACT,240');
  expect(lines[5]).toBe('e5,s1,,DRIFT,');
});

test('leaves out a running block', () => {
  const running = block([ev('DRIFT', m(1))]);
  expect(sessionsCsv([running], seoul).split('\n')).toHaveLength(2);
  expect(eventsCsv([running], seoul).split('\n')).toHaveLength(2);
});

test('leaves an unknown time away empty', () => {
  expect(sessionsCsv([done([ev('RETURN', m(4))])], seoul).trimEnd().endsWith(',1,')).toBe(true);
});

test('puts the oldest block first', () => {
  const later = done([], { id: 's2', startedAt: m(60), endedAt: m(70) });
  expect(sessionsCsv([later, s1], seoul).split('\n')[1].startsWith('s1,')).toBe(true);
  expect(sessionsCsv([later, s1], seoul).split('\n')[2].startsWith('s2,')).toBe(true);
});

test('formats the local time for any offset', () => {
  expect(formatLocal(T0, 0)).toBe('2026-12-15T05:00:00+00:00');
  expect(formatLocal(T0, 540)).toBe('2026-12-15T14:00:00+09:00');
  expect(formatLocal(T0, -210)).toBe('2026-12-15T01:30:00-03:30');
});

test('names files by the local date', () => {
  expect(csvName('events', Date.UTC(2026, 11, 15, 16), seoul)).toBe('ppomo-events-20261216.csv');
  expect(csvName('sessions', T0, seoul)).toBe('ppomo-sessions-20261215.csv');
});
