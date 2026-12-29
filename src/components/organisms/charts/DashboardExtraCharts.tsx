import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Label,
  LabelList,
} from 'recharts';
import { useLanguage } from '@/components/design-system';

const TOOLTIP_STYLE = {
  borderRadius: '8px',
  border: 'none',
  boxShadow: '0 4px 12px rgba(0,0,0,0.1)',
  fontSize: '12px',
};

/** Same matte palette as DefectsSpreadChart. */
const SEVERITY_COLORS = ['#b8b8b8', '#8a8a8a', '#5a9e5a', '#2c3e6b', '#b84a4a'];

/** Matte status colors (open / in progress / done) — same family as the status badges. */
const STATUS_COLORS = { open: '#d4b25a', inProgress: '#5b7fb8', done: '#5a9e5a' };

// ─── Campaigns by status ────────────────────────────────────────────────────

export interface CampaignStatusRow {
  kind: string;
  open: number;
  inProgress: number;
  done: number;
}

export function CampaignStatusChart({ data }: { data: CampaignStatusRow[] }) {
  const { t } = useLanguage();
  return (
    <ResponsiveContainer width="100%" height={240}>
      <BarChart data={data} layout="vertical" margin={{ top: 8, right: 16, left: 8, bottom: 0 }} barSize={18}>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--color-neutral-200, #e2e8f0)" horizontal={false} />
        <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
        <YAxis type="category" dataKey="kind" width={110} tick={{ fontSize: 11, fill: '#334155' }} axisLine={false} tickLine={false} />
        <Tooltip contentStyle={TOOLTIP_STYLE} cursor={{ fill: 'rgba(90, 143, 90, 0.06)' }} />
        <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: '11px' }} />
        <Bar dataKey="open" stackId="s" name={t('repair.statusOpen')} fill={STATUS_COLORS.open} isAnimationActive={false} />
        <Bar dataKey="inProgress" stackId="s" name={t('repair.statusInProgress')} fill={STATUS_COLORS.inProgress} isAnimationActive={false} />
        <Bar dataKey="done" stackId="s" name={t('repair.statusDone')} fill={STATUS_COLORS.done} radius={[0, 4, 4, 0]} isAnimationActive={false} />
      </BarChart>
    </ResponsiveContainer>
  );
}

// ─── Open defects by severity ───────────────────────────────────────────────

export function OpenDefectsSeverityChart({ data }: { data: { severity: number; count: number }[] }) {
  const { t } = useLanguage();
  const rows = data.map((d) => ({ ...d, label: `${t('chart.severity')} ${d.severity}` }));
  return (
    <ResponsiveContainer width="100%" height={240}>
      <BarChart data={rows} margin={{ top: 20, right: 8, left: -16, bottom: 0 }} barSize={28}>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--color-neutral-200, #e2e8f0)" vertical={false} />
        <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
        <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
        <Tooltip contentStyle={TOOLTIP_STYLE} cursor={{ fill: 'rgba(90, 143, 90, 0.06)' }} />
        <Bar dataKey="count" name={t('dashboard.openDefects')} radius={[4, 4, 0, 0]} isAnimationActive={false}>
          {rows.map((r) => (
            <Cell key={r.severity} fill={SEVERITY_COLORS[r.severity - 1]} />
          ))}
          <LabelList dataKey="count" position="top" style={{ fontSize: 11, fill: '#334155', fontWeight: 600 }} />
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

// ─── Repairs by status ──────────────────────────────────────────────────────

const REPAIR_STATUS_COLOR: Record<string, string> = {
  completed: STATUS_COLORS.done,
  in_progress: STATUS_COLORS.inProgress,
  pending: STATUS_COLORS.open,
  not_repaired: '#b84a4a',
};

export function RepairStatusChart({ data }: { data: { status: string; count: number }[] }) {
  const { t } = useLanguage();
  const total = data.reduce((s, d) => s + d.count, 0);
  const label = (status: string) => {
    const key = `dashboard.repairStatus.${status}`;
    const v = t(key);
    return v === key ? status : v;
  };
  const rows = data.map((d) => ({ ...d, name: label(d.status) }));
  return (
    <ResponsiveContainer width="100%" height={240}>
      <PieChart>
        <Pie data={rows} dataKey="count" nameKey="name" cx="50%" cy="45%" innerRadius={55} outerRadius={85} paddingAngle={3} strokeWidth={0} isAnimationActive={false}>
          {rows.map((r) => (
            <Cell key={r.status} fill={REPAIR_STATUS_COLOR[r.status] ?? '#8a8a8a'} style={{ outline: 'none' }} />
          ))}
          <Label value={String(total)} position="centerBottom" dy={-4} style={{ fontSize: '22px', fontWeight: 700, fill: '#1e293b' }} />
          <Label value={t('dashboard.repairsTotal')} position="centerTop" dy={10} style={{ fontSize: '11px', fill: '#64748b' }} />
        </Pie>
        <Tooltip contentStyle={TOOLTIP_STYLE} />
        <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: '11px' }} />
      </PieChart>
    </ResponsiveContainer>
  );
}
