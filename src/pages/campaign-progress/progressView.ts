import {
  dayKey,
  itemsOn,
  progressAt,
  unitsCompletedBy,
  type ProgressCampaign,
  type ProgressKind,
  type ProgressUnit,
} from '@/services/campaignProgress.service';

/**
 * Pure view helpers of the "Avance de campañas" screen. They only derive
 * display values from the data of campaignProgress.service (same rules as
 * the PDF export); no data access here.
 */

/** Matte palette (same family as the dashboard charts). */
export const PALETTE = ['#2c3e6b', '#5a9e5a', '#d08a3c', '#6b8fb5', '#a45a52', '#8a8a8a', '#4b6f44', '#7a5c99'];
export const TOTAL_COLOR = '#1a1a1a';
export const DONE_COLOR = '#5a9e5a';

export const colorAt = (i: number): string => PALETTE[i % PALETTE.length]!;

/** Accent color of each campaign type (taken from the same matte palette). */
export const KIND_COLOR: Record<ProgressKind, string> = {
  repair: PALETTE[0]!,
  cleaning: PALETTE[3]!,
  hoist: PALETTE[2]!,
};

export const KIND_KEYS: Record<ProgressKind, { title: string; unit: string; items: string; itemOne: string }> = {
  repair: { title: 'progress.repairs', unit: 'progress.unitRepairs', items: 'progress.itemsRepairs', itemOne: 'progress.itemOneRepairs' },
  cleaning: { title: 'progress.cleaning', unit: 'progress.unitTurbines', items: 'progress.itemsCleaning', itemOne: 'progress.itemOneCleaning' },
  hoist: { title: 'progress.hoist', unit: 'progress.unitTurbines', items: 'progress.itemsHoist', itemOne: 'progress.itemOneHoist' },
};
/** Translation key of the item label for a count (singular when exactly 1). */
export const itemsKey = (kind: ProgressKind, n: number) => (n === 1 ? KIND_KEYS[kind].itemOne : KIND_KEYS[kind].items);

export const KINDS: ProgressKind[] = ['repair', 'cleaning', 'hoist'];

/** YYYY-MM-DD → dd/mm. */
export function shortDay(k: string): string {
  const [, m, d] = k.split('-');
  return `${d}/${m}`;
}

/** ISO timestamp → local dd/mm/yyyy ('—' when missing). */
export function fullDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const [y, m, d] = dayKey(iso).split('-');
  return `${d}/${m}/${y}`;
}

/** YYYY-MM-DD shifted by `n` local days. */
export function shiftDay(k: string, n: number): string {
  const [y, m, d] = k.split('-').map(Number);
  return dayKey(new Date(y!, m! - 1, d! + n));
}

export const round1 = (n: number): number => Math.round(n * 10) / 10;

/** Percentage-point delta with sign: "+2.5 pp", "-1 pp", "0 pp". */
export function formatDelta(pp: number): string {
  const v = round1(pp);
  if (v === 0) return '0 pp';
  return `${v > 0 ? '+' : ''}${v} pp`;
}

/** Latest done timestamp of a set of units. */
export function lastActivity(units: ProgressUnit[]): string | undefined {
  let last: string | undefined;
  for (const u of units) for (const t of u.doneAt) if (!last || t > last) last = t;
  return last;
}

export interface LastDayProgress {
  /** YYYY-MM-DD of the last day with activity. */
  day: string;
  /** Items done that day. */
  items: number;
  /** Progress gained that day (percentage points). */
  delta: number;
}

/** Progress of the last day with activity, or null when nothing was done yet. */
export function lastDayProgress(units: ProgressUnit[]): LastDayProgress | null {
  const last = lastActivity(units);
  if (!last) return null;
  const day = dayKey(last);
  return {
    day,
    items: itemsOn(units, day),
    delta: round1(progressAt(units, day) - progressAt(units, shiftDay(day, -1))),
  };
}

export interface KindSummary {
  campaigns: number;
  /** Cumulative progress (0..100) of every unit of the type. */
  pct: number;
  completed: number;
  total: number;
  lastDay: LastDayProgress | null;
}

export function kindSummary(campaigns: ProgressCampaign[], today: string): KindSummary {
  const units = campaigns.flatMap((c) => c.units);
  return {
    campaigns: campaigns.length,
    pct: progressAt(units, today),
    completed: unitsCompletedBy(units, today),
    total: units.length,
    lastDay: lastDayProgress(units),
  };
}

export type ProgressStatus = 'notStarted' | 'inProgress' | 'completed';

/** Status of a set of units at the end of `today`. */
export function progressStatus(units: ProgressUnit[], today: string): ProgressStatus {
  if (units.length > 0 && unitsCompletedBy(units, today) === units.length) return 'completed';
  if (units.some((u) => u.doneAt.length > 0)) return 'inProgress';
  return 'notStarted';
}

/** Status of one unit (repair / turbine). */
export function unitStatus(u: ProgressUnit): ProgressStatus {
  if (u.completed) return 'completed';
  return u.doneAt.length > 0 ? 'inProgress' : 'notStarted';
}

/** Percentage (0..100, one decimal) of one unit. */
export function unitPct(u: ProgressUnit): number {
  if (u.total <= 0) return 0;
  return round1((Math.min(u.doneAt.length, u.total) / u.total) * 100);
}

export interface CampaignRow {
  campaign: ProgressCampaign;
  /** Index in the original order: keeps the campaign color stable when sorting. */
  colorIndex: number;
  pct: number;
  completed: number;
  total: number;
  delta7: number;
  last: string | undefined;
  status: ProgressStatus;
}

export function campaignRows(campaigns: ProgressCampaign[], today: string): CampaignRow[] {
  const weekAgo = shiftDay(today, -7);
  return campaigns.map((c, i) => {
    const pct = progressAt(c.units, today);
    return {
      campaign: c,
      colorIndex: i,
      pct,
      completed: unitsCompletedBy(c.units, today),
      total: c.units.length,
      delta7: round1(pct - progressAt(c.units, weekAgo)),
      last: lastActivity(c.units),
      status: progressStatus(c.units, today),
    };
  });
}

export type SortKey = 'name' | 'units' | 'progress' | 'delta' | 'last';
export type SortDir = 'asc' | 'desc';

/** Returns a new array sorted by `key`; ties keep the original order. */
export function sortRows(rows: CampaignRow[], key: SortKey, dir: SortDir): CampaignRow[] {
  const sign = dir === 'asc' ? 1 : -1;
  const cmp = (a: CampaignRow, b: CampaignRow): number => {
    switch (key) {
      case 'name':
        return a.campaign.name.localeCompare(b.campaign.name, 'es', { numeric: true });
      case 'units':
        return a.completed - b.completed || a.total - b.total;
      case 'progress':
        return a.pct - b.pct;
      case 'delta':
        return a.delta7 - b.delta7;
      case 'last':
        return (a.last ?? '').localeCompare(b.last ?? '');
    }
  };
  return rows
    .map((r, i) => ({ r, i }))
    .sort((x, y) => sign * cmp(x.r, y.r) || x.i - y.i)
    .map((x) => x.r);
}

/**
 * One chart row per day. Keys per campaign i:
 *   c{i} = cumulative %, u{i} = units completed, n{i} = items done that day.
 * With several campaigns also `total` (%), `tu` (units completed) and `tn` (items).
 */
export type SeriesRow = { day: string } & Record<string, number | string>;

export function buildSeries(campaigns: ProgressCampaign[], days: string[]): SeriesRow[] {
  const allUnits = campaigns.flatMap((c) => c.units);
  const multi = campaigns.length > 1;
  return days.map((d) => {
    const row: SeriesRow = { day: d };
    let tn = 0;
    campaigns.forEach((c, i) => {
      const n = itemsOn(c.units, d);
      row[`c${i}`] = progressAt(c.units, d);
      row[`u${i}`] = unitsCompletedBy(c.units, d);
      row[`n${i}`] = n;
      tn += n;
    });
    if (multi) {
      row.total = progressAt(allUnits, d);
      row.tu = unitsCompletedBy(allUnits, d);
    }
    row.tn = tn;
    return row;
  });
}

/** Whether any item was done on the days of the series. */
export function seriesHasActivity(series: SeriesRow[]): boolean {
  return series.some((r) => Number(r.tn) > 0);
}

/** Whether the cumulative curve shows anything (progress > 0 on some day). */
export function seriesHasProgress(series: SeriesRow[], campaignCount: number): boolean {
  return series.some((r) => {
    for (let i = 0; i < campaignCount; i++) if (Number(r[`c${i}`]) > 0) return true;
    return false;
  });
}
