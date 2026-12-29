import type { Quote, QuoteStatus } from '@/types';

export const QUOTE_STATUSES: QuoteStatus[] = ['requested', 'quoted', 'approved', 'rejected'];

export type QuoteSortKey = 'turbine' | 'windFarm' | 'requestedBy' | 'defects' | 'status' | 'total' | 'date';
export interface QuoteSort {
  key: QuoteSortKey;
  dir: 'asc' | 'desc';
}

export interface StatusSummary {
  count: number;
  defects: number;
  /** Sum of the shown totals per currency (only quoted / approved, amounts > 0). */
  amounts: { currency: string; total: number }[];
}

/** The total is only meaningful once the quote has been priced. */
export const showsTotal = (q: Pick<Quote, 'status'>): boolean => q.status === 'quoted' || q.status === 'approved';

export function formatMoney(amount: number, currency: string): string {
  return `${amount.toLocaleString('es-CL')} ${currency}`;
}

/** dd/mm/yyyy, same format as the campaign progress screen. */
export function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  return `${dd}/${mm}/${d.getFullYear()}`;
}

export function summarizeQuotes(quotes: Quote[]): Record<QuoteStatus, StatusSummary> {
  const out = Object.fromEntries(
    QUOTE_STATUSES.map((s) => [s, { count: 0, defects: 0, amounts: [] } as StatusSummary]),
  ) as Record<QuoteStatus, StatusSummary>;
  for (const q of quotes) {
    const sum = out[q.status];
    if (!sum) continue;
    sum.count += 1;
    sum.defects += q.itemsCount ?? 0;
    if (showsTotal(q) && q.total_amount > 0) {
      const slot = sum.amounts.find((a) => a.currency === q.currency);
      if (slot) slot.total += q.total_amount;
      else sum.amounts.push({ currency: q.currency, total: q.total_amount });
    }
  }
  return out;
}

const text = (a: string | undefined, b: string | undefined) => (a ?? '').localeCompare(b ?? '', 'es', { numeric: true });

export function sortQuotes(quotes: Quote[], sort: QuoteSort | null): Quote[] {
  if (!sort) return quotes;
  const sign = sort.dir === 'asc' ? 1 : -1;
  const cmp = (a: Quote, b: Quote): number => {
    switch (sort.key) {
      case 'turbine':
        return text(a.turbineName, b.turbineName);
      case 'windFarm':
        return text(a.windFarmName, b.windFarmName);
      case 'requestedBy':
        return text(a.requestedByName, b.requestedByName);
      case 'defects':
        return (a.itemsCount ?? 0) - (b.itemsCount ?? 0);
      case 'status':
        return QUOTE_STATUSES.indexOf(a.status) - QUOTE_STATUSES.indexOf(b.status);
      case 'total':
        return (showsTotal(a) ? a.total_amount : -1) - (showsTotal(b) ? b.total_amount : -1);
      case 'date':
        return Date.parse(a.created_at) - Date.parse(b.created_at);
    }
  };
  return [...quotes].sort((a, b) => sign * cmp(a, b));
}

/** Click cycle of a column header: asc, desc, back to the original order. */
export function nextSort(current: QuoteSort | null, key: QuoteSortKey): QuoteSort | null {
  if (current?.key !== key) return { key, dir: 'asc' };
  return current.dir === 'asc' ? { key, dir: 'desc' } : null;
}
