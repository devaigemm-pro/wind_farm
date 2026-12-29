import { describe, expect, it } from 'vitest';
import type { Quote } from '@/types';
import { formatDate, formatMoney, nextSort, showsTotal, sortQuotes, summarizeQuotes } from './quotesView';

const q = (over: Partial<Quote>): Quote => ({
  id: 'x',
  turbine_id: null,
  wind_farm_id: null,
  requested_by: null,
  status: 'requested',
  currency: 'CLP',
  quoted_by: null,
  quoted_at: null,
  approved_by: null,
  approved_at: null,
  total_amount: 0,
  created_at: '2026-09-24T12:00:00Z',
  updated_at: '2026-09-24T12:00:00Z',
  ...over,
});

describe('quotesView', () => {
  it('formats dates as dd/mm/yyyy and keeps invalid input', () => {
    expect(formatDate('2026-09-24T12:00:00Z')).toBe('24/09/2026');
    expect(formatDate('nope')).toBe('nope');
  });

  it('formats money with currency', () => {
    expect(formatMoney(1500, 'CLP')).toContain('CLP');
  });

  it('shows total only for quoted / approved', () => {
    expect(showsTotal(q({ status: 'requested' }))).toBe(false);
    expect(showsTotal(q({ status: 'quoted' }))).toBe(true);
    expect(showsTotal(q({ status: 'approved' }))).toBe(true);
  });

  it('summarizes counts, defects and amounts per currency', () => {
    const s = summarizeQuotes([
      q({ status: 'approved', total_amount: 100, currency: 'USD', itemsCount: 2 }),
      q({ status: 'approved', total_amount: 50, currency: 'USD', itemsCount: 1 }),
      q({ status: 'approved', total_amount: 0, currency: 'CLP', itemsCount: 3 }),
      q({ status: 'quoted', total_amount: 10, currency: 'CLP' }),
    ]);
    expect(s.approved.count).toBe(3);
    expect(s.approved.defects).toBe(6);
    expect(s.approved.amounts).toEqual([{ currency: 'USD', total: 150 }]);
    expect(s.quoted.amounts).toEqual([{ currency: 'CLP', total: 10 }]);
    expect(s.rejected.count).toBe(0);
  });

  it('sorts by total with unpriced quotes last when descending is reversed', () => {
    const a = q({ id: 'a', status: 'requested' });
    const b = q({ id: 'b', status: 'quoted', total_amount: 5 });
    const c = q({ id: 'c', status: 'approved', total_amount: 9 });
    expect(sortQuotes([a, b, c], { key: 'total', dir: 'desc' }).map((x) => x.id)).toEqual(['c', 'b', 'a']);
    expect(sortQuotes([a, b, c], null).map((x) => x.id)).toEqual(['a', 'b', 'c']);
  });

  it('sorts text naturally and by date', () => {
    const a = q({ id: 'a', turbineName: 'WTG10', created_at: '2026-01-01T00:00:00Z' });
    const b = q({ id: 'b', turbineName: 'WTG2', created_at: '2026-02-01T00:00:00Z' });
    expect(sortQuotes([a, b], { key: 'turbine', dir: 'asc' }).map((x) => x.id)).toEqual(['b', 'a']);
    expect(sortQuotes([a, b], { key: 'date', dir: 'desc' }).map((x) => x.id)).toEqual(['b', 'a']);
  });

  it('cycles sort asc, desc, none', () => {
    const s1 = nextSort(null, 'date');
    expect(s1).toEqual({ key: 'date', dir: 'asc' });
    const s2 = nextSort(s1, 'date');
    expect(s2).toEqual({ key: 'date', dir: 'desc' });
    expect(nextSort(s2, 'date')).toBeNull();
    expect(nextSort(s2, 'total')).toEqual({ key: 'total', dir: 'asc' });
  });
});
