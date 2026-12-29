import { Fragment, useMemo, useState, type CSSProperties } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowDown, ArrowUp, ChevronDown, ChevronRight, ExternalLink } from 'lucide-react';
import { useLanguage } from '@/components/design-system';
import type { ProgressCampaign, ProgressKind } from '@/services/campaignProgress.service';
import * as s from './CampaignProgress.styles';
import { ProgressBar, StatusChip } from './ProgressBits';
import {
  DONE_COLOR,
  KIND_KEYS,
  itemsKey,
  campaignRows,
  colorAt,
  formatDelta,
  fullDate,
  lastActivity,
  sortRows,
  unitPct,
  unitStatus,
  type SortDir,
  type SortKey,
} from './progressView';

const UNIT_BAR = { completed: DONE_COLOR, inProgress: '#94a3b8', notStarted: '#cbd5e1' } as const;

/** Campaign table of one type: sortable columns, rows expandable to their units. */
export function CampaignTable({ kind, campaigns, today }: { kind: ProgressKind; campaigns: ProgressCampaign[]; today: string }) {
  const { t } = useLanguage();
  const navigate = useNavigate();
  const keys = KIND_KEYS[kind];
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [sort, setSort] = useState<{ key: SortKey; dir: SortDir } | null>(null);

  const rows = useMemo(() => {
    const base = campaignRows(campaigns, today);
    return sort ? sortRows(base, sort.key, sort.dir) : base;
  }, [campaigns, today, sort]);

  const toggle = (id: string) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  // First click: text ascending, numbers descending; second click flips; third resets.
  const onSort = (key: SortKey) =>
    setSort((prev) => {
      const first: SortDir = key === 'name' ? 'asc' : 'desc';
      if (!prev || prev.key !== key) return { key, dir: first };
      if (prev.dir === first) return { key, dir: first === 'asc' ? 'desc' : 'asc' };
      return null;
    });

  const header = (key: SortKey, label: string, extra?: CSSProperties) => {
    const dir = sort?.key === key ? sort.dir : null;
    return (
      <th style={{ ...s.th, ...extra }} aria-sort={dir ? (dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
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
            {header('name', t('progress.colCampaign'))}
            <th style={s.th}>{t('progress.colStatus')}</th>
            {header('units', t(keys.unit))}
            {header('progress', t('progress.colProgress'), { width: '30%' })}
            {header('delta', t('progress.kpiLast7'))}
            {header('last', t('progress.colLastActivity'))}
            <th style={s.th} aria-label={t('progress.openCampaign')} />
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const c = r.campaign;
            const isOpen = open.has(c.id);
            const color = colorAt(r.colorIndex);
            return (
              <Fragment key={c.id}>
                <tr style={{ cursor: 'pointer', background: isOpen ? '#FBFCFD' : undefined }} onClick={() => toggle(c.id)}>
                  <td style={{ ...s.td, minWidth: 230 }}>
                    <button
                      type="button"
                      style={s.expandBtn}
                      aria-expanded={isOpen}
                      title={t(isOpen ? 'progress.collapse' : 'progress.expand')}
                      onClick={(e) => {
                        e.stopPropagation();
                        toggle(c.id);
                      }}
                    >
                      {isOpen ? <ChevronDown size={14} color={s.MUTED} /> : <ChevronRight size={14} color={s.MUTED} />}
                      <span style={{ ...s.dot, background: color }} />
                      <strong style={{ fontWeight: 600 }}>{c.name}</strong>
                    </button>
                  </td>
                  <td style={s.td}>
                    <StatusChip status={r.status} />
                  </td>
                  <td style={s.tdNum}>
                    {r.completed}/{r.total}
                  </td>
                  <td style={s.td}>
                    <ProgressBar pct={r.pct} color={color} />
                  </td>
                  <td style={{ ...s.tdNum, color: r.delta7 > 0 ? s.BRAND_DARK : s.MUTED }}>{formatDelta(r.delta7)}</td>
                  <td style={s.tdNum}>{fullDate(r.last)}</td>
                  <td style={{ ...s.td, textAlign: 'right' }}>
                    <button
                      type="button"
                      style={s.linkBtn}
                      title={t('progress.openCampaign')}
                      aria-label={t('progress.openCampaign')}
                      onClick={(e) => {
                        e.stopPropagation();
                        navigate(c.path);
                      }}
                    >
                      <ExternalLink size={14} />
                    </button>
                  </td>
                </tr>
                {isOpen && c.units.length === 0 && (
                  <tr style={s.subRow}>
                    <td style={{ ...s.td, paddingLeft: 44, color: s.MUTED }} colSpan={7}>
                      {t('progress.noUnits')}
                    </td>
                  </tr>
                )}
                {isOpen &&
                  c.units.map((u) => {
                    const st = unitStatus(u);
                    return (
                      <tr key={u.id} style={s.subRow}>
                        <td style={{ ...s.td, paddingLeft: 44 }}>{u.label}</td>
                        <td style={s.td}>
                          <StatusChip status={st} />
                        </td>
                        <td style={s.tdNum}>
                          {Math.min(u.doneAt.length, u.total)}/{u.total} {t(itemsKey(kind, u.total))}
                        </td>
                        <td style={s.td}>
                          <ProgressBar pct={unitPct(u)} color={UNIT_BAR[st]} />
                        </td>
                        <td style={s.td} />
                        <td style={s.tdNum}>{fullDate(lastActivity([u]))}</td>
                        <td style={s.td} />
                      </tr>
                    );
                  })}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
