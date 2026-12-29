import { ArrowDown, ArrowUp } from 'lucide-react';
import { useLanguage } from '@/components/design-system';
import type { Quote } from '@/types';
import * as s from '../campaign-progress/CampaignProgress.styles';
import { actionBtn, quoteChip } from './quotes.styles';
import { formatDate, formatMoney, showsTotal, type QuoteSort, type QuoteSortKey } from './quotesView';

export function QuotesTable({
  quotes,
  isTeam,
  sort,
  onSort,
  onOpen,
}: {
  quotes: Quote[];
  isTeam: boolean;
  sort: QuoteSort | null;
  onSort: (key: QuoteSortKey) => void;
  onOpen: (id: string) => void;
}) {
  const { t } = useLanguage();
  const header = (key: QuoteSortKey, label: string, align: 'left' | 'right' | 'center' = 'left') => {
    const dir = sort?.key === key ? sort.dir : null;
    return (
      <th
        style={{ ...s.th, textAlign: align }}
        aria-sort={dir ? (dir === 'asc' ? 'ascending' : 'descending') : 'none'}
      >
        <button type="button" style={{ ...s.sortBtn, color: dir ? s.INK : undefined }} onClick={() => onSort(key)}>
          {label}
          {dir && (dir === 'asc' ? <ArrowUp size={12} /> : <ArrowDown size={12} />)}
        </button>
      </th>
    );
  };
  return (
    <div style={s.tableCard}>
      <table style={s.table}>
        <thead>
          <tr>
            {header('turbine', t('quotes.colTurbine'))}
            {header('windFarm', t('quotes.colWindFarm'))}
            {isTeam && header('requestedBy', t('quotes.colRequestedBy'))}
            {header('defects', t('quotes.colDefects'), 'center')}
            {header('status', t('quotes.colStatus'), 'center')}
            {header('total', t('quotes.colTotal'), 'right')}
            {header('date', t('quotes.colDate'))}
            <th style={{ ...s.th, textAlign: 'right' }}>{t('quotes.colActions')}</th>
          </tr>
        </thead>
        <tbody>
          {quotes.map((q) => (
            <tr key={q.id}>
              <td style={{ ...s.td, fontWeight: 600, whiteSpace: 'nowrap' }}>{q.turbineName || '—'}</td>
              <td style={s.td}>{q.windFarmName || '—'}</td>
              {isTeam && <td style={s.td}>{q.requestedByName || '—'}</td>}
              <td style={{ ...s.tdNum, textAlign: 'center' }}>{q.itemsCount ?? 0}</td>
              <td style={{ ...s.td, textAlign: 'center' }}>
                <span style={quoteChip(q.status)}>{t(`quote.status.${q.status}`)}</span>
              </td>
              <td style={{ ...s.tdNum, textAlign: 'right' }}>
                {showsTotal(q) ? formatMoney(q.total_amount, q.currency) : '—'}
              </td>
              <td style={s.tdNum}>{formatDate(q.created_at)}</td>
              <td style={{ ...s.td, textAlign: 'right' }}>
                <button type="button" style={actionBtn} onClick={() => onOpen(q.id)}>
                  {isTeam && q.status === 'requested' ? t('quotes.quoteNow') : t('quotes.view')}
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
