import { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ChartCard } from '@/components/organisms/ChartCard';
import { useLanguage } from '@/components/design-system';
import type { ProgressCampaign, ProgressKind } from '@/services/campaignProgress.service';
import * as s from './CampaignProgress.styles';
import {
  DONE_COLOR,
  KIND_KEYS,
  TOTAL_COLOR,
  colorAt,
  seriesHasActivity,
  seriesHasProgress,
  shortDay,
  type SeriesRow,
} from './progressView';

const AXIS_TICK = { fontSize: 11, fill: s.MUTED };
const CHART_HEIGHT = 260;

interface ChartsProps {
  kind: ProgressKind;
  campaigns: ProgressCampaign[];
  series: SeriesRow[];
  today: string;
}

/** Cumulative-progress curves + items-per-day bars of one campaign type. */
export function ProgressCharts({ kind, campaigns, series, today }: ChartsProps) {
  const { t } = useLanguage();
  const keys = KIND_KEYS[kind];
  const multi = campaigns.length > 1;
  const byDay = useMemo(() => new Map(series.map((r) => [r.day, r])), [series]);
  const hasToday = byDay.has(today);
  const unitLabel = t(keys.unit).toLowerCase();
  const itemsLabel = t(keys.items);

  const legend = (
    <div style={s.chartLegend}>
      {campaigns.map((c, i) => (
        <span key={c.id} style={s.legendItem} title={c.name}>
          <span style={s.legendSwatch(colorAt(i))} />
          <span style={s.tooltipName}>{c.name}</span>
        </span>
      ))}
      {multi && (
        <span style={s.legendItem}>
          <span style={s.legendSwatch(TOTAL_COLOR, true)} />
          {t('progress.total')}
        </span>
      )}
    </div>
  );

  return (
    <div className="dashboard-grid dashboard-grid--bottom">
      <ChartCard
        title={t('progress.chartCumulative')}
        subtitle={t('progress.chartCumulativeSub')}
        isLoading={false}
        isError={false}
        isEmpty={!seriesHasProgress(series, campaigns.length)}
        emptyText={t('progress.noActivityPeriod')}
        className="dashboard-card--wide"
      >
        <ResponsiveContainer width="100%" height={CHART_HEIGHT}>
          <LineChart data={series} margin={{ top: 20, right: 16, left: -8, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke={s.BORDER} vertical={false} />
            <XAxis dataKey="day" tickFormatter={shortDay} tick={AXIS_TICK} tickLine={false} axisLine={{ stroke: s.BORDER }} minTickGap={24} />
            <YAxis domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} unit="%" tick={AXIS_TICK} axisLine={false} tickLine={false} width={44} />
            <Tooltip
              cursor={{ stroke: s.SOFT, strokeDasharray: '3 3' }}
              content={(p) => (
                <CumulativeTooltip
                  active={p.active}
                  row={byDay.get(String(p.label))}
                  campaigns={campaigns}
                  multi={multi}
                  unitLabel={unitLabel}
                  totalLabel={t('progress.total')}
                />
              )}
            />
            {hasToday && (
              <ReferenceLine
                x={today}
                stroke={DONE_COLOR}
                strokeDasharray="2 3"
                label={{ value: t('chart.now'), position: 'top', fill: DONE_COLOR, fontSize: 11 }}
              />
            )}
            {campaigns.map((c, i) => (
              <Line
                key={c.id}
                type="stepAfter"
                dataKey={`c${i}`}
                name={c.name}
                stroke={colorAt(i)}
                strokeWidth={2}
                dot={false}
                activeDot={{ r: 3 }}
                isAnimationActive={false}
              />
            ))}
            {multi && (
              <Line
                type="stepAfter"
                dataKey="total"
                name={t('progress.total')}
                stroke={TOTAL_COLOR}
                strokeDasharray="5 4"
                strokeWidth={2}
                dot={false}
                activeDot={{ r: 3 }}
                isAnimationActive={false}
              />
            )}
          </LineChart>
        </ResponsiveContainer>
        {legend}
      </ChartCard>

      <ChartCard
        title={t('progress.chartDaily')}
        subtitle={`${t('progress.chartDailySub')} (${itemsLabel})`}
        isLoading={false}
        isError={false}
        isEmpty={!seriesHasActivity(series)}
        emptyText={t('progress.noActivityPeriod')}
      >
        <ResponsiveContainer width="100%" height={CHART_HEIGHT}>
          <BarChart data={series} margin={{ top: 20, right: 8, left: -8, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke={s.BORDER} vertical={false} />
            <XAxis dataKey="day" tickFormatter={shortDay} tick={AXIS_TICK} tickLine={false} axisLine={{ stroke: s.BORDER }} minTickGap={24} />
            <YAxis allowDecimals={false} tick={AXIS_TICK} axisLine={false} tickLine={false} width={36} />
            <Tooltip
              cursor={{ fill: 'rgba(0,0,0,0.04)' }}
              content={(p) => (
                <DailyTooltip
                  active={p.active}
                  row={byDay.get(String(p.label))}
                  campaigns={campaigns}
                  itemsLabel={itemsLabel}
                  totalLabel={t('progress.total')}
                  noneLabel={t('progress.noActivityDay')}
                />
              )}
            />
            {campaigns.map((c, i) => (
              <Bar key={c.id} dataKey={`n${i}`} name={c.name} stackId="d" fill={colorAt(i)} maxBarSize={28} isAnimationActive={false} />
            ))}
          </BarChart>
        </ResponsiveContainer>
        {legend}
      </ChartCard>
    </div>
  );
}

function CumulativeTooltip({
  active,
  row,
  campaigns,
  multi,
  unitLabel,
  totalLabel,
}: {
  active?: boolean;
  row: SeriesRow | undefined;
  campaigns: ProgressCampaign[];
  multi: boolean;
  unitLabel: string;
  totalLabel: string;
}) {
  if (!active || !row) return null;
  const totalUnits = campaigns.reduce((n, c) => n + c.units.length, 0);
  return (
    <div style={s.tooltipBox}>
      <div style={s.tooltipTitle}>{shortDay(row.day)}</div>
      {campaigns.map((c, i) => (
        <div key={c.id} style={s.tooltipRow}>
          <span style={{ ...s.dot, background: colorAt(i) }} />
          <span style={s.tooltipName}>{c.name}</span>
          <span style={s.tooltipValue}>{row[`c${i}`]}%</span>
          <span style={s.tooltipSub}>
            {row[`u${i}`]}/{c.units.length} {unitLabel}
          </span>
        </div>
      ))}
      {multi && (
        <div style={{ ...s.tooltipRow, borderTop: `1px solid ${s.BORDER}`, marginTop: 4, paddingTop: 6 }}>
          <span style={{ ...s.dot, background: TOTAL_COLOR }} />
          <span style={{ ...s.tooltipName, fontWeight: 600 }}>{totalLabel}</span>
          <span style={s.tooltipValue}>{row.total}%</span>
          <span style={s.tooltipSub}>
            {row.tu}/{totalUnits} {unitLabel}
          </span>
        </div>
      )}
    </div>
  );
}

function DailyTooltip({
  active,
  row,
  campaigns,
  itemsLabel,
  totalLabel,
  noneLabel,
}: {
  active?: boolean;
  row: SeriesRow | undefined;
  campaigns: ProgressCampaign[];
  itemsLabel: string;
  totalLabel: string;
  noneLabel: string;
}) {
  if (!active || !row) return null;
  const withItems = campaigns.map((c, i) => ({ c, i, n: Number(row[`n${i}`]) })).filter((x) => x.n > 0);
  return (
    <div style={s.tooltipBox}>
      <div style={s.tooltipTitle}>{shortDay(row.day)}</div>
      {withItems.length === 0 && <div style={s.tooltipSub}>{noneLabel}</div>}
      {withItems.map(({ c, i, n }) => (
        <div key={c.id} style={s.tooltipRow}>
          <span style={{ ...s.dot, background: colorAt(i) }} />
          <span style={s.tooltipName}>{c.name}</span>
          <span style={s.tooltipValue}>
            {n} {itemsLabel}
          </span>
        </div>
      ))}
      {withItems.length > 1 && (
        <div style={{ ...s.tooltipRow, borderTop: `1px solid ${s.BORDER}`, marginTop: 4, paddingTop: 6 }}>
          <span style={{ ...s.tooltipName, fontWeight: 600 }}>{totalLabel}</span>
          <span style={s.tooltipValue}>
            {row.tn} {itemsLabel}
          </span>
        </div>
      )}
    </div>
  );
}
