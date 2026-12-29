import { describe, expect, it } from 'vitest';
import type { ProgressCampaign, ProgressUnit } from '@/services/campaignProgress.service';
import {
  buildSeries,
  campaignRows,
  formatDelta,
  fullDate,
  kindSummary,
  lastActivity,
  lastDayProgress,
  progressStatus,
  seriesHasActivity,
  seriesHasProgress,
  shiftDay,
  shortDay,
  sortRows,
  unitPct,
  unitStatus,
} from './progressView';

// Local-time timestamps (noon) so dayKey() is stable in any timezone.
const at = (day: string) => `${day}T12:00:00`;

const unit = (id: string, total: number, days: string[], completed = false): ProgressUnit => ({
  id,
  label: id,
  total,
  doneAt: days.map(at),
  completed,
});

const campaign = (id: string, name: string, units: ProgressUnit[]): ProgressCampaign => ({
  id,
  kind: 'cleaning',
  name,
  path: `/cleaning/${id}`,
  createdAt: at('2026-01-01'),
  units,
});

describe('date helpers', () => {
  it('formats short and full dates as dd/mm', () => {
    expect(shortDay('2026-03-07')).toBe('07/03');
    expect(fullDate(at('2026-03-07'))).toBe('07/03/2026');
    expect(fullDate(undefined)).toBe('—');
  });

  it('shifts days across month and year boundaries', () => {
    expect(shiftDay('2026-03-01', -1)).toBe('2026-02-28');
    expect(shiftDay('2025-12-31', 1)).toBe('2026-01-01');
    expect(shiftDay('2026-01-10', -7)).toBe('2026-01-03');
  });
});

describe('formatDelta', () => {
  it('adds the sign and rounds to one decimal', () => {
    expect(formatDelta(2.54)).toBe('+2.5 pp');
    expect(formatDelta(-1)).toBe('-1 pp');
    expect(formatDelta(0)).toBe('0 pp');
    expect(formatDelta(-0.01)).toBe('0 pp');
  });
});

describe('last day progress', () => {
  it('returns null without activity', () => {
    expect(lastActivity([unit('a', 10, [])])).toBeUndefined();
    expect(lastDayProgress([unit('a', 10, [])])).toBeNull();
  });

  it('measures items and pp gained on the last active day', () => {
    const units = [unit('a', 10, ['2026-01-02', '2026-01-05', '2026-01-05']), unit('b', 10, ['2026-01-03'])];
    const r = lastDayProgress(units)!;
    expect(r.day).toBe('2026-01-05');
    expect(r.items).toBe(2);
    // 2 of 10 items of one unit out of 2 units = +10 pp
    expect(r.delta).toBe(10);
  });
});

describe('kindSummary', () => {
  it('aggregates every unit of the type', () => {
    const c1 = campaign('c1', 'A', [unit('a', 2, ['2026-01-02', '2026-01-02'], true)]);
    const c2 = campaign('c2', 'B', [unit('b', 2, ['2026-01-03'])]);
    const s = kindSummary([c1, c2], '2026-01-10');
    expect(s).toMatchObject({ campaigns: 2, pct: 75, completed: 1, total: 2 });
    expect(s.lastDay?.day).toBe('2026-01-03');
  });
});

describe('status', () => {
  it('distinguishes not started, in progress and completed', () => {
    expect(progressStatus([unit('a', 2, [])], '2026-01-10')).toBe('notStarted');
    expect(progressStatus([unit('a', 2, ['2026-01-02'])], '2026-01-10')).toBe('inProgress');
    expect(progressStatus([unit('a', 1, ['2026-01-02'], true)], '2026-01-10')).toBe('completed');
    expect(progressStatus([], '2026-01-10')).toBe('notStarted');
  });

  it('computes the unit status and percentage', () => {
    expect(unitStatus(unit('a', 3, ['2026-01-02']))).toBe('inProgress');
    expect(unitPct(unit('a', 3, ['2026-01-02']))).toBe(33.3);
    expect(unitPct(unit('a', 2, ['2026-01-02', '2026-01-02', '2026-01-02']))).toBe(100);
    expect(unitPct(unit('a', 0, []))).toBe(0);
  });
});

describe('campaign rows and sorting', () => {
  const today = '2026-01-10';
  const camps = [
    campaign('c1', 'Campaña 10', [unit('a', 4, ['2026-01-01'])]),
    campaign('c2', 'Campaña 2', [unit('b', 4, ['2026-01-08', '2026-01-09', '2026-01-09'])]),
    campaign('c3', 'Campaña 3', [unit('c', 4, [])]),
  ];
  const rows = campaignRows(camps, today);

  it('derives progress, weekly delta and status per campaign', () => {
    expect(rows.map((r) => r.pct)).toEqual([25, 75, 0]);
    expect(rows.map((r) => r.delta7)).toEqual([0, 75, 0]);
    expect(rows.map((r) => r.status)).toEqual(['inProgress', 'inProgress', 'notStarted']);
    expect(rows[1]!.last).toBe(at('2026-01-09'));
  });

  it('sorts without losing the color index', () => {
    expect(sortRows(rows, 'progress', 'desc').map((r) => r.colorIndex)).toEqual([1, 0, 2]);
    expect(sortRows(rows, 'name', 'asc').map((r) => r.campaign.name)).toEqual(['Campaña 2', 'Campaña 3', 'Campaña 10']);
    expect(sortRows(rows, 'last', 'desc').map((r) => r.campaign.id)).toEqual(['c2', 'c1', 'c3']);
    // the input is not mutated
    expect(rows.map((r) => r.colorIndex)).toEqual([0, 1, 2]);
  });
});

describe('buildSeries', () => {
  const days = ['2026-01-01', '2026-01-02', '2026-01-03'];

  it('builds per-campaign keys and totals', () => {
    const camps = [
      campaign('c1', 'A', [unit('a', 2, ['2026-01-02', '2026-01-02'], true)]),
      campaign('c2', 'B', [unit('b', 2, ['2026-01-03'])]),
    ];
    const s = buildSeries(camps, days);
    expect(s[1]).toMatchObject({ day: '2026-01-02', c0: 100, u0: 1, n0: 2, c1: 0, n1: 0, total: 50, tu: 1, tn: 2 });
    expect(s[2]).toMatchObject({ c1: 50, n1: 1, total: 75, tn: 1 });
    expect(seriesHasActivity(s)).toBe(true);
    expect(seriesHasProgress(s, 2)).toBe(true);
  });

  it('has no total keys with a single campaign and reports emptiness', () => {
    const s = buildSeries([campaign('c1', 'A', [unit('a', 2, [])])], days);
    expect(s[0]).not.toHaveProperty('total');
    expect(seriesHasActivity(s)).toBe(false);
    expect(seriesHasProgress(s, 1)).toBe(false);
  });
});
