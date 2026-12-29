import type { CSSProperties } from 'react';
import type { ProgressStatus } from './progressView';

export const INK = '#111827';
export const MUTED = '#64748b';
export const SOFT = '#94a3b8';
export const BORDER = '#e2e8f0';
export const BRAND = '#5A8F5A';
export const BRAND_DARK = '#3F6B3F';

export const hint: CSSProperties = { fontSize: 12, color: '#8A9099', margin: '0 0 20px', maxWidth: 900, lineHeight: 1.5 };
export const headerActions: CSSProperties = { display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' };

export const summaryGrid: CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 240px), 1fr))',
  gap: 12,
  marginBottom: 28,
};
export const summaryCard: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: 10,
  padding: '14px 16px',
  background: '#fff',
  border: `1px solid ${BORDER}`,
  borderRadius: 12,
  boxShadow: '0 1px 2px rgba(16, 24, 40, 0.05)',
  textAlign: 'left',
  font: 'inherit',
  color: 'inherit',
  cursor: 'pointer',
  width: '100%',
};
export const summaryHead: CSSProperties = { display: 'flex', alignItems: 'center', gap: 10 };
export const summaryIcon = (color: string): CSSProperties => ({
  width: 32,
  height: 32,
  borderRadius: 8,
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  background: `${color}1f`,
  color,
  flexShrink: 0,
});
export const summaryTitle: CSSProperties = { fontSize: 13, fontWeight: 700, color: INK, flex: 1, minWidth: 0 };
export const summaryBadge: CSSProperties = {
  fontSize: 11,
  color: MUTED,
  background: '#F1F5F9',
  borderRadius: 999,
  padding: '2px 8px',
  whiteSpace: 'nowrap',
};
export const summaryValue: CSSProperties = {
  fontSize: 28,
  fontWeight: 700,
  color: INK,
  lineHeight: 1,
  fontVariantNumeric: 'tabular-nums',
  letterSpacing: '-0.02em',
};
export const summaryValueLabel: CSSProperties = { fontSize: 12, color: MUTED, marginLeft: 6, fontWeight: 500, letterSpacing: 0 };
export const summaryMeta: CSSProperties = { display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, color: MUTED };
export const summaryMetaStrong: CSSProperties = { color: INK, fontWeight: 600, fontVariantNumeric: 'tabular-nums' };

export const section: CSSProperties = { marginBottom: 36, scrollMarginTop: 16 };
export const sectionHead: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 12,
  flexWrap: 'wrap',
  marginBottom: 12,
  paddingBottom: 10,
  borderBottom: `1px solid ${BORDER}`,
};
export const sectionTitle: CSSProperties = {
  fontSize: 17,
  fontWeight: 700,
  color: INK,
  margin: 0,
  display: 'flex',
  alignItems: 'center',
  gap: 8,
};
export const sectionStats: CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  gap: '6px 20px',
  fontSize: 12,
  color: MUTED,
  marginBottom: 14,
};
export const kindDot = (color: string): CSSProperties => ({
  width: 10,
  height: 10,
  borderRadius: 3,
  background: color,
  display: 'inline-block',
});

export const chartLegend: CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  gap: '6px 14px',
  fontSize: 12,
  color: '#374151',
  padding: '8px 4px 0',
};
export const legendItem: CSSProperties = { display: 'inline-flex', alignItems: 'center', gap: 6, maxWidth: '100%' };
export const legendSwatch = (color: string, dashed?: boolean): CSSProperties => ({
  width: 14,
  height: 0,
  borderTop: `2px ${dashed ? 'dashed' : 'solid'} ${color}`,
  display: 'inline-block',
  flexShrink: 0,
});

export const tooltipBox: CSSProperties = {
  background: '#fff',
  borderRadius: 8,
  boxShadow: '0 4px 12px rgba(0,0,0,0.12)',
  border: `1px solid ${BORDER}`,
  padding: '8px 10px',
  fontSize: 12,
  minWidth: 180,
  maxWidth: 300,
};
export const tooltipTitle: CSSProperties = { fontWeight: 700, color: INK, marginBottom: 6 };
export const tooltipRow: CSSProperties = { display: 'flex', alignItems: 'center', gap: 6, padding: '2px 0', color: '#374151' };
export const tooltipName: CSSProperties = { flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' };
export const tooltipValue: CSSProperties = { fontWeight: 600, color: INK, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' };
export const tooltipSub: CSSProperties = { color: SOFT, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' };

export const tableCard: CSSProperties = {
  background: '#fff',
  border: `1px solid ${BORDER}`,
  borderRadius: 12,
  overflowX: 'auto',
  boxShadow: '0 1px 2px rgba(16, 24, 40, 0.05)',
};
export const table: CSSProperties = { width: '100%', minWidth: 720, borderCollapse: 'collapse', fontSize: 13 };
export const th: CSSProperties = {
  textAlign: 'left',
  padding: '10px 12px',
  fontSize: 12,
  color: MUTED,
  fontWeight: 600,
  borderBottom: `1px solid ${BORDER}`,
  background: '#F8FAFC',
  whiteSpace: 'nowrap',
};
export const sortBtn: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: 4,
  background: 'none',
  border: 'none',
  padding: 0,
  font: 'inherit',
  color: 'inherit',
  cursor: 'pointer',
};
export const td: CSSProperties = { padding: '10px 12px', borderBottom: '1px solid #f1f5f9', color: '#1f2937', verticalAlign: 'middle' };
export const tdNum: CSSProperties = { ...td, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' };
export const subRow: CSSProperties = { background: '#F9FAFB' };
export const expandBtn: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: 8,
  background: 'none',
  border: 'none',
  padding: 0,
  font: 'inherit',
  color: 'inherit',
  cursor: 'pointer',
  textAlign: 'left',
};
export const dot: CSSProperties = { width: 8, height: 8, borderRadius: 999, display: 'inline-block', flexShrink: 0 };
export const linkBtn: CSSProperties = {
  background: 'none',
  border: 'none',
  cursor: 'pointer',
  color: BRAND,
  padding: 4,
  display: 'inline-flex',
  borderRadius: 6,
};

const STATUS_COLORS: Record<ProgressStatus, { bg: string; fg: string }> = {
  completed: { bg: 'rgba(90, 158, 90, 0.14)', fg: BRAND_DARK },
  inProgress: { bg: 'rgba(208, 138, 60, 0.14)', fg: '#8a5a24' },
  notStarted: { bg: '#F1F5F9', fg: MUTED },
};
export const statusChip = (s: ProgressStatus): CSSProperties => ({
  display: 'inline-block',
  fontSize: 11,
  fontWeight: 600,
  padding: '2px 8px',
  borderRadius: 999,
  background: STATUS_COLORS[s].bg,
  color: STATUS_COLORS[s].fg,
  whiteSpace: 'nowrap',
});

export const exportBtn: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: 6,
  background: BRAND,
  color: '#fff',
  border: 'none',
  borderRadius: 8,
  padding: '7px 12px',
  fontSize: 12,
  fontWeight: 600,
  cursor: 'pointer',
};
export const refreshBtn: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: 6,
  background: '#fff',
  color: BRAND,
  border: `1px solid ${BRAND}`,
  borderRadius: 8,
  padding: '6px 12px',
  fontSize: 12,
  fontWeight: 600,
  cursor: 'pointer',
};

export const stateBox: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: 12,
  flexWrap: 'wrap',
  padding: '16px 18px',
  background: '#fff',
  border: `1px solid ${BORDER}`,
  borderRadius: 12,
  color: MUTED,
  fontSize: 13,
  marginBottom: 16,
};
export const errorBox: CSSProperties = {
  ...stateBox,
  borderColor: 'rgba(164, 90, 82, 0.35)',
  background: 'rgba(164, 90, 82, 0.06)',
  color: '#7a3f39',
};
export const spin: CSSProperties = { animation: 'spin 1s linear infinite' };
