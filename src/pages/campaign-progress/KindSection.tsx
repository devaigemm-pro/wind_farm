import { useMemo } from 'react';
import { Download, Loader2 } from 'lucide-react';
import { useLanguage } from '@/components/design-system';
import {
  itemsOn,
  progressAt,
  progressDays,
  type ProgressCampaign,
  type ProgressKind,
  type ProgressRange,
} from '@/services/campaignProgress.service';
import * as s from './CampaignProgress.styles';
import { CampaignTable } from './CampaignTable';
import { ProgressCharts } from './ProgressCharts';
import { KIND_COLOR, KIND_KEYS, buildSeries, formatDelta, itemsKey, shiftDay } from './progressView';

/** One campaign type: header + export, quick stats, charts and campaign table. */
export function KindSection({
  kind,
  campaigns,
  range,
  today,
  exporting,
  exportDisabled,
  onExport,
}: {
  kind: ProgressKind;
  campaigns: ProgressCampaign[];
  range: ProgressRange;
  today: string;
  exporting: boolean;
  exportDisabled: boolean;
  onExport: () => void;
}) {
  const { t } = useLanguage();
  const keys = KIND_KEYS[kind];

  const series = useMemo(() => buildSeries(campaigns, progressDays(campaigns, range)), [campaigns, range]);
  const stats = useMemo(() => {
    const units = campaigns.flatMap((c) => c.units);
    const current = progressAt(units, today);
    return {
      last7: current - progressAt(units, shiftDay(today, -7)),
      today: itemsOn(units, today),
    };
  }, [campaigns, today]);

  return (
    <section id={`progress-${kind}`} style={s.section}>
      <div style={s.sectionHead}>
        <h2 style={s.sectionTitle}>
          <span style={s.kindDot(KIND_COLOR[kind])} />
          {t(keys.title)}
        </h2>
        <button
          type="button"
          style={{ ...s.exportBtn, opacity: exportDisabled ? 0.5 : 1 }}
          onClick={onExport}
          disabled={exportDisabled}
        >
          {exporting ? <Loader2 size={14} style={s.spin} /> : <Download size={14} />}
          {t('progress.exportPdf')}
        </button>
      </div>
      <div style={s.sectionStats}>
        <span>
          {t('progress.kpiCampaigns')}: <strong style={s.summaryMetaStrong}>{campaigns.length}</strong>
        </span>
        <span>
          {t('progress.kpiLast7')}: <strong style={s.summaryMetaStrong}>{formatDelta(stats.last7)}</strong>
        </span>
        <span>
          {t('progress.kpiToday')}:{' '}
          <strong style={s.summaryMetaStrong}>
            {stats.today} {t(itemsKey(kind, stats.today))}
          </strong>
        </span>
      </div>

      <ProgressCharts kind={kind} campaigns={campaigns} series={series} today={today} />
      <CampaignTable kind={kind} campaigns={campaigns} today={today} />
    </section>
  );
}
