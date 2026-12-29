import { ChevronUp, ChevronDown, ChevronRight, Wind } from 'lucide-react';
import { Skeleton } from '@/components/atoms';
import { useLanguage } from '@/components/design-system';
import type { WindFarmDashboardRow } from '@/types';

export type WindFarmSortField =
  | 'name'
  | 'subAssetsCount'
  | 'inspectionsCount'
  | 'totalPower'
  | 'poweringDate'
  | 'oldestInspection';

export interface WindFarmsTableProps {
  data: WindFarmDashboardRow[];
  isLoading: boolean;
  sortField: WindFarmSortField;
  sortDirection: 'asc' | 'desc';
  onSort: (field: WindFarmSortField) => void;
  onRowClick?: (id: string) => void;
  skeletonRows?: number;
}

function formatDate(dateStr: string | null): string {
  if (!dateStr) return '—';
  const date = new Date(dateStr);
  return date.toLocaleDateString('en-US', {
    month: 'numeric',
    day: 'numeric',
    year: 'numeric',
  });
}

function formatPower(power: number): string {
  return power.toLocaleString('en-US');
}

export function WindFarmsTable({
  data,
  isLoading,
  sortField,
  sortDirection,
  onSort,
  onRowClick,
  skeletonRows = 5,
}: WindFarmsTableProps) {
  const { t } = useLanguage();
  
  const COLS: { field: WindFarmSortField; label: string }[] = [
    { field: 'name', label: t('windFarmsTable.assetName') },
    { field: 'subAssetsCount', label: t('windFarmsTable.subAssetsCount') },
    { field: 'inspectionsCount', label: t('windFarmsTable.inspections') },
    { field: 'totalPower', label: t('windFarmsTable.totalPower') },
    { field: 'poweringDate', label: t('windFarmsTable.poweringDate') },
    { field: 'oldestInspection', label: t('windFarmsTable.oldestInspection') },
  ];
  const tableStyle: React.CSSProperties = {
    width: '100%',
    borderCollapse: 'collapse',
    fontFamily: 'var(--font-family-sans)',
    fontSize: 'var(--text-sm)',
  };

  const thStyle: React.CSSProperties = {
    textAlign: 'center',
    padding: 'var(--space-3) var(--space-4)',
    fontWeight: 600,
    fontSize: '11px',
    color: 'var(--color-neutral-500)',
    textTransform: 'uppercase',
    letterSpacing: '0.04em',
    backgroundColor: 'var(--color-neutral-50)',
    borderBottom: '1px solid var(--color-neutral-200)',
    cursor: 'pointer',
    userSelect: 'none',
    whiteSpace: 'nowrap',
  };

  const thStyleLeft: React.CSSProperties = { ...thStyle, textAlign: 'left' };

  const tdStyle: React.CSSProperties = {
    padding: 'var(--space-3) var(--space-4)',
    color: 'var(--color-neutral-700)',
    borderBottom: '1px solid var(--color-neutral-100)',
    textAlign: 'center',
    fontVariantNumeric: 'tabular-nums',
    whiteSpace: 'nowrap',
  };
  const mutedDash = <span style={{ color: 'var(--color-neutral-400)' }}>—</span>;
  const dateCell = (d: string | null) => (d ? formatDate(d) : mutedDash);

  const tdStyleLeft: React.CSSProperties = { ...tdStyle, textAlign: 'left' };

  const rowStyle: React.CSSProperties = {
    transition: 'background-color var(--duration-fast) var(--easing-default)',
  };

  const sortIndicator = (field: WindFarmSortField) => {
    if (sortField !== field) return null;
    return sortDirection === 'asc' ? (
      <ChevronUp size={12} style={{ marginLeft: 4, color: '#5A8F5A' }} />
    ) : (
      <ChevronDown size={12} style={{ marginLeft: 4, color: '#5A8F5A' }} />
    );
  };

  // Loading skeleton
  if (isLoading) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)', padding: 'var(--space-4)' }}>
        {Array.from({ length: skeletonRows }).map((_, i) => (
          <Skeleton key={i} variant="rect" height="48px" />
        ))}
      </div>
    );
  }

  return (
    <div style={{ overflowX: 'auto' }} className="responsive-table-wrapper">
      <table style={tableStyle}>
        <thead>
          <tr>
            {COLS.map((col) => (
              <th
                key={col.field}
                style={col.field === 'name' ? thStyleLeft : thStyle}
                onClick={() => onSort(col.field)}
                aria-sort={
                  sortField === col.field
                    ? sortDirection === 'asc'
                      ? 'ascending'
                      : 'descending'
                    : 'none'
                }
              >
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    color: sortField === col.field ? 'var(--color-neutral-800)' : undefined,
                  }}
                >
                  {col.label}
                  {sortIndicator(col.field)}
                </span>
              </th>
            ))}
            {onRowClick && <th style={{ ...thStyle, width: '40px', cursor: 'default' }} aria-hidden />}
          </tr>
        </thead>
        <tbody>
          {data.map((row) => (
            <tr
              key={row.id}
              style={{ ...rowStyle, cursor: onRowClick ? 'pointer' : 'default' }}
              onClick={() => onRowClick?.(row.id)}
              onMouseEnter={(e) => {
                (e.currentTarget as HTMLElement).style.backgroundColor = 'rgba(90, 143, 90, 0.04)';
              }}
              onMouseLeave={(e) => {
                (e.currentTarget as HTMLElement).style.backgroundColor = '';
              }}
            >
              <td style={tdStyleLeft}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)' }}>
                  <span style={farmIconStyle}>
                    <Wind size={16} />
                  </span>
                  <span style={{ fontWeight: 600, color: '#111827' }}>{row.name}</span>
                </div>
              </td>
              <td style={tdStyle}>{row.subAssetsCount}</td>
              <td style={tdStyle}>
                <span style={row.inspectionsCount > 0 ? countPillActive : countPill}>
                  {row.inspectionsCount}
                </span>
              </td>
              <td style={tdStyle}>
                {row.totalPower > 0 ? (
                  <>
                    {formatPower(row.totalPower)}
                    <span style={{ marginLeft: 4, fontSize: 'var(--text-xs)', color: 'var(--color-neutral-400)' }}>kW</span>
                  </>
                ) : (
                  mutedDash
                )}
              </td>
              <td style={tdStyle}>{dateCell(row.poweringDate)}</td>
              <td style={tdStyle}>{dateCell(row.oldestInspection)}</td>
              {onRowClick && (
                <td style={{ ...tdStyle, width: '40px', color: 'var(--color-neutral-300)' }}>
                  <ChevronRight size={16} />
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const farmIconStyle: React.CSSProperties = {
  width: '32px',
  height: '32px',
  borderRadius: '8px',
  backgroundColor: 'rgba(90, 143, 90, 0.12)',
  color: '#3F6B3F',
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  flexShrink: 0,
};

const countPill: React.CSSProperties = {
  display: 'inline-block',
  minWidth: '28px',
  padding: '2px 8px',
  borderRadius: '12px',
  fontSize: 'var(--text-xs)',
  fontWeight: 600,
  backgroundColor: 'var(--color-neutral-100)',
  color: 'var(--color-neutral-500)',
};

const countPillActive: React.CSSProperties = {
  ...countPill,
  backgroundColor: 'rgba(90, 143, 90, 0.10)',
  color: '#3F6B3F',
};
