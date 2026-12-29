import type { ReactNode } from 'react';
import { Droplets, ShieldCheck, Wrench } from 'lucide-react';
import { useLanguage } from '@/components/design-system';
import type { ProgressCampaign, ProgressKind } from '@/services/campaignProgress.service';
import * as s from './CampaignProgress.styles';
import { ProgressBar } from './ProgressBits';
import { KIND_COLOR, KIND_KEYS, formatDelta, itemsKey, kindSummary, shortDay } from './progressView';

const KIND_ICON: Record<ProgressKind, ReactNode> = {
  repair: <Wrench size={16} />,
  cleaning: <Droplets size={16} />,
  hoist: <ShieldCheck size={16} />,
};

/**
 * One KPI card per campaign type of the wind farm: cumulative %, units
 * completed / total and the progress of the last day with activity.
 * Clicking a card scrolls to that type's section.
 */
export function ProgressSummaryCards({
  data,
  kinds,
  today,
}: {
  data: Record<ProgressKind, ProgressCampaign[]>;
  kinds: ProgressKind[];
  today: string;
}) {
  const { t } = useLanguage();
  return (
    <div style={s.summaryGrid}>
      {kinds.map((k) => {
        const sum = kindSummary(data[k], today);
        const keys = KIND_KEYS[k];
        const color = KIND_COLOR[k];
        return (
          <button
            key={k}
            type="button"
            className="kpi-card--link"
            style={s.summaryCard}
            onClick={() => document.getElementById(`progress-${k}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
            title={t('progress.goToSection')}
          >
            <div style={s.summaryHead}>
              <span style={s.summaryIcon(color)}>{KIND_ICON[k]}</span>
              <span style={s.summaryTitle}>{t(keys.title)}</span>
              <span style={s.summaryBadge}>
                {sum.campaigns} {t(sum.campaigns === 1 ? 'progress.campaignOne' : 'progress.campaignMany')}
              </span>
            </div>
            <div>
              <span style={s.summaryValue}>{sum.pct}%</span>
              <span style={s.summaryValueLabel}>{t('progress.kpiTotalProgress')}</span>
            </div>
            <ProgressBar pct={sum.pct} color={color} thin />
            <div style={s.summaryMeta}>
              <span>
                <span style={s.summaryMetaStrong}>
                  {sum.completed}/{sum.total}
                </span>{' '}
                {t(keys.unit).toLowerCase()} {t('progress.kpiCompleted')}
              </span>
              <span>
                {sum.lastDay ? (
                  <>
                    {t('progress.lastDay')} ({shortDay(sum.lastDay.day)}):{' '}
                    <span style={s.summaryMetaStrong}>{formatDelta(sum.lastDay.delta)}</span> · {sum.lastDay.items}{' '}
                    {t(itemsKey(k, sum.lastDay.items))}
                  </>
                ) : (
                  t('progress.noActivityYet')
                )}
              </span>
            </div>
          </button>
        );
      })}
    </div>
  );
}
