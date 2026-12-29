import { Fragment, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ChevronDown, ChevronRight, Download, ExternalLink, Loader2, RefreshCw } from 'lucide-react';
import { useToast } from '@/store/toastStore';
import { exportCampaignProgressPdf } from '@/services/campaignProgressPdf.service';
import './Dashboard.css';
import { FilterSelect } from '@/components/atoms/FilterSelect';
import { ChartCard } from '@/components/organisms/ChartCard';
import { useLanguage } from '@/components/design-system';
import { useCampaignProgress, useProgressWindFarms } from '@/hooks/useCampaignProgress';
import {
  dayKey,
  itemsOn,
  progressDays,
  progressAt,
  unitsCompletedBy,
  type ProgressCampaign,
  type ProgressKind,
  type ProgressRange,
} from '@/services/campaignProgress.service';

/** Matte palette (same family as the dashboard charts). */
const PALETTE = ['#2c3e6b', '#5a9e5a', '#d08a3c', '#6b8fb5', '#a45a52', '#8a8a8a', '#4b6f44', '#7a5c99'];
const TOTAL_COLOR = '#1a1a1a';

const KIND_KEYS: Record<ProgressKind, { title: string; unit: string; items: string }> = {
  repair: { title: 'progress.repairs', unit: 'progress.unitRepairs', items: 'progress.itemsRepairs' },
  cleaning: { title: 'progress.cleaning', unit: 'progress.unitTurbines', items: 'progress.itemsCleaning' },
  hoist: { title: 'progress.hoist', unit: 'progress.unitTurbines', items: 'progress.itemsHoist' },
};

type Range = ProgressRange;

const shortDay = (k: string) => {
  const [, m, d] = k.split('-');
  return `${d}/${m}`;
};

/**
 * "Avance de campañas": per wind farm, the real daily progress of its repair,
 * cleaning and hoist-certification campaigns — cumulative % per day, items done
 * per day and a table per campaign (expandable to its turbines / repairs).
 */
export default function CampaignProgress() {
  const { t } = useLanguage();
  const [params, setParams] = useSearchParams();
  const farms = useProgressWindFarms();
  const farmId = params.get('farm') || farms.data?.[0]?.id || '';
  const progress = useCampaignProgress(farmId || undefined);
  const [range, setRange] = useState<Range>('all');

  const farmOptions = (farms.data ?? []).map((f) => ({ label: f.name, value: f.id }));
  const rangeOptions = [
    { label: t('progress.rangeAll'), value: 'all' },
    { label: t('progress.range30'), value: '30' },
    { label: t('progress.range7'), value: '7' },
  ];

  const kinds: ProgressKind[] = ['repair', 'cleaning', 'hoist'];
  const data = progress.data;
  const hasAny = !!data && kinds.some((k) => data[k].length > 0);
  const toast = useToast();
  const [exporting, setExporting] = useState<string | null>(null);
  const farmName = farms.data?.find((f) => f.id === farmId)?.name ?? '';
  // Export one type (its own cover) or every type of the farm (one cover each).
  const exportPdf = async (which: ProgressKind | 'all') => {
    if (!data || exporting) return;
    setExporting(which);
    try {
      await exportCampaignProgressPdf({
        farmName,
        windFarmId: farmId || undefined,
        data,
        kinds: which === 'all' ? kinds : [which],
        range,
      });
    } catch (err) {
      toast.error((err as Error)?.message || t('progress.exportError'));
    } finally {
      setExporting(null);
    }
  };

  return (
    <div className="dashboard-page">
      <div className="dashboard-header" style={{ flexWrap: 'wrap', gap: 12 }}>
        <h1 className="dashboard-title">{t('progress.title')}</h1>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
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
            onChange={(v) => setRange(v as Range)}
          />
          <button
            type="button"
            style={refreshBtn}
            onClick={() => void progress.refetch()}
            disabled={progress.isFetching}
            title={t('progress.refresh')}
          >
            <RefreshCw size={14} style={progress.isFetching ? { animation: 'spin 1s linear infinite' } : undefined} />
            {t('progress.refresh')}
          </button>
          <button
            type="button"
            style={{ ...exportBtn, opacity: !hasAny || !!exporting ? 0.5 : 1 }}
            onClick={() => void exportPdf('all')}
            disabled={!hasAny || !!exporting}
            title={t('progress.exportAllHint')}
          >
            {exporting === 'all' ? <Loader2 size={14} style={{ animation: 'spin 1s linear infinite' }} /> : <Download size={14} />}
            {t('progress.exportAll')}
          </button>
        </div>
      </div>
      <p style={hint}>{t('progress.hint')}</p>

      {(farms.isLoading || progress.isLoading) && <p style={muted}>{t('general.loading')}</p>}
      {progress.isError && <p style={muted}>{t('chart.failed')}</p>}
      {!progress.isLoading && data && !hasAny && <p style={muted}>{t('progress.noCampaigns')}</p>}

      {data &&
        kinds
          .filter((k) => data[k].length > 0)
          .map((k) => (
            <KindSection
              key={k}
              kind={k}
              campaigns={data[k]}
              range={range}
              exporting={exporting === k}
              onExport={() => void exportPdf(k)}
            />
          ))}
    </div>
  );
}

function KindSection({
  kind,
  campaigns,
  range,
  exporting,
  onExport,
}: {
  kind: ProgressKind;
  campaigns: ProgressCampaign[];
  range: Range;
  exporting: boolean;
  onExport: () => void;
}) {
  const { t } = useLanguage();
  const navigate = useNavigate();
  const [open, setOpen] = useState<Set<string>>(new Set());
  const keys = KIND_KEYS[kind];
  const today = dayKey(new Date());

  const days = useMemo(() => progressDays(campaigns, range), [campaigns, range]);

  const allUnits = campaigns.flatMap((c) => c.units);
  const multi = campaigns.length > 1;
  const series = useMemo(
    () =>
      days.map((d) => {
        const row: Record<string, number | string> = { day: shortDay(d) };
        campaigns.forEach((c, i) => {
          row[`c${i}`] = progressAt(c.units, d);
          row[`n${i}`] = itemsOn(c.units, d);
        });
        if (multi) row.total = progressAt(allUnits, d);
        return row;
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [days, campaigns],
  );

  const current = progressAt(allUnits, today);
  const weekAgo = (() => {
    const d = new Date();
    d.setDate(d.getDate() - 7);
    return progressAt(allUnits, dayKey(d));
  })();
  const completed = unitsCompletedBy(allUnits, today);
  const itemsToday = itemsOn(allUnits, today);

  const toggle = (id: string) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const nameOf = (i: number) => campaigns[i]?.name ?? '';

  return (
    <section style={section}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <h2 style={sectionTitle}>{t(keys.title)}</h2>
        <button type="button" style={{ ...exportBtn, opacity: exporting ? 0.5 : 1 }} onClick={onExport} disabled={exporting}>
          {exporting ? <Loader2 size={14} style={{ animation: 'spin 1s linear infinite' }} /> : <Download size={14} />}
          {t('progress.exportPdf')}
        </button>
      </div>
      <div style={kpiRow}>
        <Kpi label={t('progress.kpiCampaigns')} value={String(campaigns.length)} />
        <Kpi label={t(keys.unit)} value={`${completed}/${allUnits.length}`} sub={t('progress.kpiCompleted')} />
        <Kpi label={t('progress.kpiProgress')} value={`${current}%`} bar={current} />
        <Kpi
          label={t('progress.kpiLast7')}
          value={`${current - weekAgo >= 0 ? '+' : ''}${Math.round((current - weekAgo) * 10) / 10} pp`}
        />
        <Kpi label={t('progress.kpiToday')} value={String(itemsToday)} sub={t(keys.items)} />
      </div>

      <div className="dashboard-grid dashboard-grid--bottom">
        <ChartCard
          title={t('progress.chartCumulative')}
          isLoading={false}
          isError={false}
          isEmpty={series.length === 0}
          className="dashboard-card--wide"
        >
          <ResponsiveContainer width="100%" height={280}>
            <LineChart data={series} margin={{ top: 16, right: 16, left: 0, bottom: 8 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#64748b' }} tickLine={false} minTickGap={16} />
              <YAxis domain={[0, 100]} unit="%" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
              <Tooltip
                contentStyle={tooltipStyle}
                formatter={(v: number, key: string) => [`${v}%`, key === 'total' ? t('progress.total') : nameOf(Number(key.slice(1)))]}
              />
              <Legend
                iconType="circle"
                iconSize={8}
                wrapperStyle={{ fontSize: 11, paddingTop: 8 }}
                formatter={(key: string) => (key === 'total' ? t('progress.total') : nameOf(Number(key.slice(1))))}
              />
              <ReferenceLine x={shortDay(today)} stroke="#5a9e5a" label={{ value: t('chart.now'), position: 'top', fill: '#5a9e5a', fontSize: 11 }} />
              {campaigns.map((_, i) => (
                <Line
                  key={i}
                  type="stepAfter"
                  dataKey={`c${i}`}
                  stroke={PALETTE[i % PALETTE.length]}
                  strokeWidth={2}
                  dot={false}
                  isAnimationActive={false}
                />
              ))}
              {multi && (
                <Line type="stepAfter" dataKey="total" stroke={TOTAL_COLOR} strokeDasharray="5 4" strokeWidth={2} dot={false} isAnimationActive={false} />
              )}
            </LineChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard
          title={`${t('progress.chartDaily')} (${t(keys.items)})`}
          isLoading={false}
          isError={false}
          isEmpty={series.length === 0}
        >
          <ResponsiveContainer width="100%" height={280}>
            <BarChart data={series} margin={{ top: 16, right: 8, left: 0, bottom: 8 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#64748b' }} tickLine={false} minTickGap={16} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
              <Tooltip
                contentStyle={tooltipStyle}
                cursor={{ fill: 'rgba(0,0,0,0.03)' }}
                formatter={(v: number, key: string) => [v, nameOf(Number(key.slice(1)))]}
              />
              {campaigns.map((_, i) => (
                <Bar key={i} dataKey={`n${i}`} stackId="d" fill={PALETTE[i % PALETTE.length]} maxBarSize={28} isAnimationActive={false} />
              ))}
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      <div style={tableCard}>
        <table style={table}>
          <thead>
            <tr>
              <th style={th}>{t('progress.colCampaign')}</th>
              <th style={th}>{t(keys.unit)}</th>
              <th style={{ ...th, width: '34%' }}>{t('progress.colProgress')}</th>
              <th style={th}>{t('progress.kpiLast7')}</th>
              <th style={th}>{t('progress.colLastActivity')}</th>
              <th style={th} />
            </tr>
          </thead>
          <tbody>
            {campaigns.map((c, i) => {
              const pct = progressAt(c.units, today);
              const d7 = new Date();
              d7.setDate(d7.getDate() - 7);
              const delta = Math.round((pct - progressAt(c.units, dayKey(d7))) * 10) / 10;
              const last = c.units.flatMap((u) => u.doneAt).sort().pop();
              const isOpen = open.has(c.id);
              return (
                <Fragment key={c.id}>
                  <tr style={{ cursor: 'pointer' }} onClick={() => toggle(c.id)}>
                    <td style={td}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                        {isOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                        <span style={{ ...dot, background: PALETTE[i % PALETTE.length] }} />
                        <strong>{c.name}</strong>
                      </span>
                    </td>
                    <td style={td}>
                      {unitsCompletedBy(c.units, today)}/{c.units.length}
                    </td>
                    <td style={td}>
                      <ProgressBar pct={pct} color={PALETTE[i % PALETTE.length]!} />
                    </td>
                    <td style={td}>{`${delta >= 0 ? '+' : ''}${delta} pp`}</td>
                    <td style={td}>{last ? new Date(last).toLocaleDateString('es-CL') : '—'}</td>
                    <td style={{ ...td, textAlign: 'right' }}>
                      <button
                        type="button"
                        style={linkBtn}
                        title={t('progress.openCampaign')}
                        onClick={(e) => {
                          e.stopPropagation();
                          navigate(c.path);
                        }}
                      >
                        <ExternalLink size={14} />
                      </button>
                    </td>
                  </tr>
                  {isOpen &&
                    c.units.map((u) => {
                      const up = u.total ? Math.round((Math.min(u.doneAt.length, u.total) / u.total) * 1000) / 10 : 0;
                      const ul = [...u.doneAt].sort().pop();
                      return (
                        <tr key={u.id} style={{ background: '#F9FAFB' }}>
                          <td style={{ ...td, paddingLeft: 40 }}>{u.label}</td>
                          <td style={td}>
                            {Math.min(u.doneAt.length, u.total)}/{u.total} {t(keys.items)}
                          </td>
                          <td style={td}>
                            <ProgressBar pct={up} color={u.completed ? '#5a9e5a' : '#94a3b8'} />
                          </td>
                          <td style={td} />
                          <td style={td}>{ul ? new Date(ul).toLocaleDateString('es-CL') : '—'}</td>
                          <td style={td} />
                        </tr>
                      );
                    })}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function Kpi({ label, value, sub, bar }: { label: string; value: string; sub?: string; bar?: number }) {
  return (
    <div style={kpiCard}>
      <span style={kpiLabel}>{label}</span>
      <span style={kpiValue}>{value}</span>
      {sub && <span style={kpiSub}>{sub}</span>}
      {bar != null && <ProgressBar pct={bar} color="#5a9e5a" thin />}
    </div>
  );
}

function ProgressBar({ pct, color, thin }: { pct: number; color: string; thin?: boolean }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
      <div style={{ flex: 1, height: thin ? 4 : 8, background: '#E5E7EB', borderRadius: 999, overflow: 'hidden' }}>
        <div style={{ width: `${Math.max(0, Math.min(100, pct))}%`, height: '100%', background: color, borderRadius: 999 }} />
      </div>
      {!thin && <span style={{ fontSize: 12, color: '#374151', minWidth: 44, textAlign: 'right' }}>{pct}%</span>}
    </div>
  );
}

const hint: React.CSSProperties = { fontSize: 12, color: '#8A9099', margin: '0 0 16px' };
const muted: React.CSSProperties = { color: '#8A9099', padding: 16 };
const section: React.CSSProperties = { marginBottom: 32 };
const sectionTitle: React.CSSProperties = { fontSize: 18, fontWeight: 700, color: '#1a1a1a', margin: '0 0 12px' };
const kpiRow: React.CSSProperties = {
  display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 12, marginBottom: 16,
};
const kpiCard: React.CSSProperties = {
  background: '#fff', border: '1px solid #e2e8f0', borderRadius: 12, padding: '12px 14px',
  display: 'flex', flexDirection: 'column', gap: 4,
};
const kpiLabel: React.CSSProperties = { fontSize: 12, color: '#64748b' };
const kpiValue: React.CSSProperties = { fontSize: 22, fontWeight: 700, color: '#1a1a1a' };
const kpiSub: React.CSSProperties = { fontSize: 11, color: '#94a3b8' };
const tooltipStyle: React.CSSProperties = {
  borderRadius: 8, border: 'none', boxShadow: '0 4px 12px rgba(0,0,0,0.1)', fontSize: 13,
};
const tableCard: React.CSSProperties = {
  background: '#fff', border: '1px solid #e2e8f0', borderRadius: 16, overflow: 'auto', marginTop: 16,
};
const table: React.CSSProperties = { width: '100%', borderCollapse: 'collapse', fontSize: 13 };
const th: React.CSSProperties = {
  textAlign: 'left', padding: '10px 12px', fontSize: 12, color: '#64748b', fontWeight: 600,
  borderBottom: '1px solid #e2e8f0', whiteSpace: 'nowrap',
};
const td: React.CSSProperties = { padding: '10px 12px', borderBottom: '1px solid #f1f5f9', color: '#1f2937' };
const dot: React.CSSProperties = { width: 8, height: 8, borderRadius: 999, display: 'inline-block' };
const linkBtn: React.CSSProperties = {
  background: 'none', border: 'none', cursor: 'pointer', color: '#5A8F5A', padding: 4, display: 'inline-flex',
};
const exportBtn: React.CSSProperties = {
  display: 'inline-flex', alignItems: 'center', gap: 6, background: '#5A8F5A', color: '#fff',
  border: 'none', borderRadius: 8, padding: '7px 12px', fontSize: 12, fontWeight: 600, cursor: 'pointer',
};
const refreshBtn: React.CSSProperties = {
  display: 'inline-flex', alignItems: 'center', gap: 6, background: '#fff', color: '#5A8F5A',
  border: '1px solid #5A8F5A', borderRadius: 8, padding: '6px 12px', fontSize: 12, fontWeight: 600, cursor: 'pointer',
};
