import type { ReactNode } from 'react';
import { CheckCircle2, Clock, FileText, XCircle } from 'lucide-react';
import { useLanguage } from '@/components/design-system';
import type { QuoteStatus } from '@/types';
import * as s from '../campaign-progress/CampaignProgress.styles';
import { STATUS_COLOR, activeCard } from './quotes.styles';
import { QUOTE_STATUSES, formatMoney, type StatusSummary } from './quotesView';

const ICON: Record<QuoteStatus, ReactNode> = {
  requested: <Clock size={16} />,
  quoted: <FileText size={16} />,
  approved: <CheckCircle2 size={16} />,
  rejected: <XCircle size={16} />,
};

/**
 * One KPI card per quote status: count, defects covered and priced amounts.
 * Clicking a card filters the table to that status (click again to clear).
 * Rejected only shows up when there is at least one.
 */
export function QuotesSummaryCards({
  summary,
  active,
  onToggle,
}: {
  summary: Record<QuoteStatus, StatusSummary>;
  active: QuoteStatus | null;
  onToggle: (status: QuoteStatus) => void;
}) {
  const { t } = useLanguage();
  const statuses = QUOTE_STATUSES.filter((st) => st !== 'rejected' || summary.rejected.count > 0);
  return (
    <div style={s.summaryGrid}>
      {statuses.map((st) => {
        const sum = summary[st];
        const color = STATUS_COLOR[st];
        return (
          <button
            key={st}
            type="button"
            aria-pressed={active === st}
            style={{ ...s.summaryCard, ...(active === st ? activeCard(color) : null) }}
            onClick={() => onToggle(st)}
          >
            <div style={s.summaryHead}>
              <span style={s.summaryIcon(color)}>{ICON[st]}</span>
              <span style={s.summaryTitle}>{t(`quote.status.${st}`)}</span>
            </div>
            <div>
              <span style={s.summaryValue}>{sum.count}</span>
              <span style={s.summaryValueLabel}>{t('quotes.kpiQuotes')}</span>
            </div>
            <div style={s.summaryMeta}>
              <span>
                {t('quotes.colDefects')}: <span style={s.summaryMetaStrong}>{sum.defects}</span>
              </span>
              {sum.amounts.length > 0 && (
                <span>
                  {t('quotes.colTotal')}:{' '}
                  <span style={s.summaryMetaStrong}>
                    {sum.amounts.map((a) => formatMoney(a.total, a.currency)).join(' · ')}
                  </span>
                </span>
              )}
            </div>
          </button>
        );
      })}
    </div>
  );
}
