import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, FileText, RefreshCw, TrendingUp, X } from 'lucide-react';
import './Dashboard.css';
import { Skeleton } from '@/components/atoms/Skeleton';
import { useLanguage } from '@/components/design-system';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { useAuth } from '@/hooks/useAuth';
import { useQuotes } from '@/hooks/useQuotes';
import type { QuoteStatus } from '@/types';
import * as s from './campaign-progress/CampaignProgress.styles';
import { filterNote } from './quotes/quotes.styles';
import { QuotesSummaryCards } from './quotes/QuotesSummaryCards';
import { QuotesTable } from './quotes/QuotesTable';
import { nextSort, sortQuotes, summarizeQuotes, type QuoteSort, type QuoteSortKey } from './quotes/quotesView';

/**
 * "Cotizaciones": KPI cards per status (click to filter) and a sortable table.
 * Same look as the campaign progress screen.
 */
export function QuotesPage() {
  const navigate = useNavigate();
  const { t } = useLanguage();
  const { role } = useAuth();
  const quotesQuery = useQuotes();
  const { data: quotes, isLoading, isError, error, isFetching, refetch } = quotesQuery;
  const [statusFilter, setStatusFilter] = useState<QuoteStatus | null>(null);
  const [sort, setSort] = useState<QuoteSort | null>(null);

  const isTeam = role === 'admin' || role === 'supervisor';
  const all = useMemo(() => quotes ?? [], [quotes]);
  const summary = useMemo(() => summarizeQuotes(all), [all]);
  const rows = useMemo(
    () => sortQuotes(statusFilter ? all.filter((q) => q.status === statusFilter) : all, sort),
    [all, statusFilter, sort],
  );
  const toggleStatus = (st: QuoteStatus) => setStatusFilter((cur) => (cur === st ? null : st));

  return (
    <div className="dashboard-page">
      <div className="dashboard-header">
        <h1 className="dashboard-title">{t('quotes.title')}</h1>
        <div style={s.headerActions}>
          <button type="button" style={s.refreshBtn} onClick={() => void refetch()} disabled={isFetching}>
            <RefreshCw size={14} style={isFetching ? s.spin : undefined} />
            {t('quotes.refresh')}
          </button>
          <button type="button" style={s.refreshBtn} onClick={() => navigate('/quotes/traceability')}>
            <TrendingUp size={14} />
            {t('quotes.traceabilityLink')}
          </button>
        </div>
      </div>
      <p style={s.hint}>{isTeam ? t('quotes.subtitleTeam') : t('quotes.subtitleClient')}</p>

      {isError && (
        <div role="alert" style={s.errorBox}>
          <AlertTriangle size={18} />
          <span style={{ flex: 1, minWidth: 200 }}>
            {t('quotes.loadError')}: {error.message}
          </span>
          <button type="button" style={s.refreshBtn} onClick={() => void refetch()}>
            <RefreshCw size={14} />
            {t('progress.retry')}
          </button>
        </div>
      )}

      {isLoading && <QuotesSkeleton label={t('quotes.loading')} />}

      {!isLoading && !isError && all.length === 0 && (
        <div style={s.stateBox}>
          <FileText size={18} />
          <span>{t('quotes.empty')}</span>
        </div>
      )}

      {!isLoading && all.length > 0 && (
        <ErrorBoundary resetKey={statusFilter ?? 'all'}>
          <QuotesSummaryCards summary={summary} active={statusFilter} onToggle={toggleStatus} />
          {statusFilter && (
            <div style={filterNote}>
              <span>
                {t('quotes.filteredBy')}: <strong>{t(`quote.status.${statusFilter}`)}</strong> ({rows.length})
              </span>
              <button type="button" style={s.refreshBtn} onClick={() => setStatusFilter(null)}>
                <X size={14} />
                {t('quotes.clearFilter')}
              </button>
            </div>
          )}
          <QuotesTable
            quotes={rows}
            isTeam={isTeam}
            sort={sort}
            onSort={(key: QuoteSortKey) => setSort((cur) => nextSort(cur, key))}
            onOpen={(id) => navigate(`/quotes/${id}`)}
          />
        </ErrorBoundary>
      )}
    </div>
  );
}

function QuotesSkeleton({ label }: { label: string }) {
  return (
    <div aria-busy="true" aria-label={label}>
      <div style={s.summaryGrid}>
        {[0, 1, 2].map((i) => (
          <div key={i} style={{ ...s.summaryCard, cursor: 'default' }}>
            <Skeleton variant="text" width="55%" height={14} />
            <Skeleton variant="text" width="35%" height={28} />
            <Skeleton variant="text" width="70%" height={12} />
          </div>
        ))}
      </div>
      <div style={{ ...s.tableCard, padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
        {[0, 1, 2, 3, 4].map((i) => (
          <Skeleton key={i} variant="text" height={16} />
        ))}
      </div>
    </div>
  );
}
