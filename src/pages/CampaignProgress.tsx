import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AlertTriangle, Download, Inbox, Loader2, RefreshCw } from 'lucide-react';
import { useToast } from '@/store/toastStore';
import { exportCampaignProgressPdf } from '@/services/campaignProgressPdf.service';
import './Dashboard.css';
import { FilterSelect } from '@/components/atoms/FilterSelect';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { useLanguage } from '@/components/design-system';
import { useCampaignProgress, useProgressWindFarms } from '@/hooks/useCampaignProgress';
import { dayKey, type ProgressKind, type ProgressRange } from '@/services/campaignProgress.service';
import * as s from './campaign-progress/CampaignProgress.styles';
import { KindSection } from './campaign-progress/KindSection';
import { ProgressSkeleton } from './campaign-progress/ProgressSkeleton';
import { ProgressSummaryCards } from './campaign-progress/ProgressSummaryCards';
import { KINDS } from './campaign-progress/progressView';

/**
 * "Avance de campañas": per wind farm, the real daily progress of its repair,
 * cleaning and hoist-certification campaigns — KPI cards per type, cumulative
 * % per day, items done per day and a table per campaign (expandable to its
 * turbines / repairs).
 */
export default function CampaignProgress() {
  const { t } = useLanguage();
  const [params, setParams] = useSearchParams();
  const farms = useProgressWindFarms();
  const farmId = params.get('farm') || farms.data?.[0]?.id || '';
  const progress = useCampaignProgress(farmId || undefined);
  const [range, setRange] = useState<ProgressRange>('all');
  const toast = useToast();
  const [exporting, setExporting] = useState<string | null>(null);

  const farmOptions = (farms.data ?? []).map((f) => ({ label: f.name, value: f.id }));
  const rangeOptions = [
    { label: t('progress.rangeAll'), value: 'all' },
    { label: t('progress.range30'), value: '30' },
    { label: t('progress.range7'), value: '7' },
  ];

  const data = progress.data;
  const present = data ? KINDS.filter((k) => data[k].length > 0) : [];
  const hasAny = present.length > 0;
  const today = dayKey(new Date());
  const farmName = farms.data?.find((f) => f.id === farmId)?.name ?? '';
  const loading = farms.isLoading || progress.isLoading;
  const noFarms = farms.isSuccess && (farms.data?.length ?? 0) === 0;

  // Export one type (its own cover) or every type of the farm (one cover each).
  const exportPdf = async (which: ProgressKind | 'all') => {
    if (!data || exporting) return;
    setExporting(which);
    try {
      await exportCampaignProgressPdf({
        farmName,
        windFarmId: farmId || undefined,
        data,
        kinds: which === 'all' ? KINDS : [which],
        range,
      });
    } catch (err) {
      console.error('[CampaignProgress] PDF export failed', err);
      toast.error((err as Error)?.message || t('progress.exportError'));
    } finally {
      setExporting(null);
    }
  };

  return (
    <div className="dashboard-page">
      <div className="dashboard-header">
        <h1 className="dashboard-title">{t('progress.title')}</h1>
        <div style={s.headerActions}>
          <FilterSelect
            label={t('progress.windFarm')}
            value={farmId}
            options={farmOptions.length ? farmOptions : [{ label: '—', value: '' }]}
            onChange={(v) => setParams(v ? { farm: v } : {})}
          />
          <FilterSelect
            label={t('progress.range')}
            value={range}
            options={rangeOptions}
            onChange={(v) => setRange(v as ProgressRange)}
          />
          <button
            type="button"
            style={{ ...s.refreshBtn, opacity: !farmId ? 0.5 : 1 }}
            onClick={() => void progress.refetch()}
            disabled={!farmId || progress.isFetching}
            title={t('progress.refresh')}
          >
            <RefreshCw size={14} style={progress.isFetching ? s.spin : undefined} />
            {t('progress.refresh')}
          </button>
          <button
            type="button"
            style={{ ...s.exportBtn, opacity: !hasAny || !!exporting ? 0.5 : 1 }}
            onClick={() => void exportPdf('all')}
            disabled={!hasAny || !!exporting}
            title={t('progress.exportAllHint')}
          >
            {exporting === 'all' ? <Loader2 size={14} style={s.spin} /> : <Download size={14} />}
            {t('progress.exportAll')}
          </button>
        </div>
      </div>
      <p style={s.hint}>{t('progress.hint')}</p>

      {farms.isError && (
        <ErrorState
          message={`${t('progress.farmsError')}: ${farms.error.message}`}
          onRetry={() => void farms.refetch()}
        />
      )}
      {progress.isError && (
        <ErrorState
          message={`${t('progress.loadError')}: ${progress.error.message}`}
          onRetry={() => void progress.refetch()}
        />
      )}

      {loading && <ProgressSkeleton />}

      {!loading && noFarms && <EmptyState text={t('progress.noFarms')} />}
      {!loading && data && !hasAny && <EmptyState text={t('progress.noCampaigns')} />}

      {!loading && data && hasAny && (
        <>
          <ProgressSummaryCards data={data} kinds={present} today={today} />
          {present.map((k) => (
            <ErrorBoundary key={k} resetKey={farmId}>
              <KindSection
                kind={k}
                campaigns={data[k]}
                range={range}
                today={today}
                exporting={exporting === k}
                exportDisabled={!!exporting}
                onExport={() => void exportPdf(k)}
              />
            </ErrorBoundary>
          ))}
        </>
      )}
    </div>
  );
}

function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  const { t } = useLanguage();
  return (
    <div role="alert" style={s.errorBox}>
      <AlertTriangle size={18} />
      <span style={{ flex: 1, minWidth: 200 }}>{message}</span>
      <button type="button" style={s.refreshBtn} onClick={onRetry}>
        <RefreshCw size={14} />
        {t('progress.retry')}
      </button>
    </div>
  );
}

function EmptyState({ text }: { text: string }) {
  return (
    <div style={s.stateBox}>
      <Inbox size={18} />
      <span>{text}</span>
    </div>
  );
}
