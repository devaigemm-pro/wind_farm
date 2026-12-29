import type { CSSProperties } from 'react';


export const pageStyle: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  height: '100%',
  fontFamily: 'var(--font-family-sans)',
  backgroundColor: 'var(--color-neutral-50)',
};

export const headerStyle: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: 'var(--space-1)',
  padding: 'var(--space-4) var(--space-5) var(--space-2)',
  backgroundColor: 'var(--color-neutral-0)',
  flexShrink: 0,
};

export const headerTitleStyle: CSSProperties = {
  margin: 0,
  fontSize: 'var(--text-xl)',
  fontWeight: 700,
  color: '#111827',
  borderLeft: '4px solid #5A8F5A',
  paddingLeft: '12px',
};

export const tabBarWrapperStyle: CSSProperties = {
  padding: '0 var(--space-5)',
  backgroundColor: 'var(--color-neutral-0)',
  borderBottom: '1px solid var(--color-neutral-200)',
  flexShrink: 0,
};

/** Scrollable tab body. */
export const tableContainerStyle: CSSProperties = {
  flex: 1,
  overflow: 'auto',
  padding: 'var(--space-5)',
};

/** Action panel on the left, results on the right; stacks on narrow screens. */
export const twoColStyle: CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'flex-start',
  gap: 'var(--space-4)',
};

export const sideColStyle: CSSProperties = {
  flex: '0 1 360px',
  minWidth: '300px',
  display: 'flex',
  flexDirection: 'column',
  gap: 'var(--space-4)',
};

export const mainColStyle: CSSProperties = {
  flex: '1 1 560px',
  minWidth: 0,
  display: 'flex',
  flexDirection: 'column',
  gap: 'var(--space-4)',
};

export const cardStyle: CSSProperties = {
  backgroundColor: 'var(--color-neutral-0)',
  border: '1px solid var(--color-neutral-200)',
  borderRadius: 'var(--radius-lg)',
  boxShadow: '0 1px 2px rgba(16, 24, 40, 0.05)',
  overflow: 'hidden',
};

export const cardBodyStyle: CSSProperties = {
  padding: 'var(--space-4)',
  display: 'flex',
  flexDirection: 'column',
  gap: 'var(--space-4)',
};

export const tableStyle: CSSProperties = {
  width: '100%',
  borderCollapse: 'collapse',
  fontSize: 'var(--text-sm)',
};

export const thStyle: CSSProperties = {
  textAlign: 'left',
  padding: 'var(--space-3) var(--space-4)',
  fontSize: '11px',
  fontWeight: 600,
  color: 'var(--color-neutral-500)',
  textTransform: 'uppercase',
  letterSpacing: '0.04em',
  backgroundColor: 'var(--color-neutral-50)',
  borderBottom: '1px solid var(--color-neutral-200)',
  userSelect: 'none',
  whiteSpace: 'nowrap',
};

export const tdStyle: CSSProperties = {
  padding: 'var(--space-3) var(--space-4)',
  color: 'var(--color-neutral-700)',
  borderBottom: '1px solid var(--color-neutral-100)',
};

export const rowStyle: CSSProperties = {
  cursor: 'pointer',
  transition: `background-color var(--duration-fast) var(--easing-default)`,
};

export const rowHover = {
  onMouseEnter: (e: React.MouseEvent<HTMLElement>) => {
    e.currentTarget.style.backgroundColor = 'rgba(90, 143, 90, 0.04)';
  },
  onMouseLeave: (e: React.MouseEvent<HTMLElement>) => {
    e.currentTarget.style.backgroundColor = '';
  },
};

export const paginationStyle: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'flex-end',
  gap: 'var(--space-3)',
  padding: 'var(--space-3) var(--space-4)',
  borderTop: '1px solid var(--color-neutral-100)',
  flexShrink: 0,
};

export const pageIndicatorStyle: CSSProperties = {
  fontSize: 'var(--text-sm)',
  color: 'var(--color-neutral-600)',
};

export const selectStyle: CSSProperties = {
  width: '100%',
  padding: 'var(--space-2) var(--space-3)',
  fontSize: 'var(--text-sm)',
  fontFamily: 'var(--font-family-sans)',
  border: '1px solid var(--color-neutral-200)',
  borderRadius: 'var(--radius-md)',
  backgroundColor: 'var(--color-neutral-0, #fff)',
  color: 'var(--color-neutral-800)',
};

export const dropZoneStyle: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  textAlign: 'center',
  gap: 'var(--space-2)',
  padding: 'var(--space-6) var(--space-4)',
  border: '2px dashed var(--color-neutral-200)',
  borderRadius: 'var(--radius-lg)',
  backgroundColor: 'var(--color-neutral-50)',
  transition: 'all var(--duration-normal) var(--easing-default)',
};

export const dropZoneActiveStyle: CSSProperties = {
  borderColor: '#5A8F5A',
  backgroundColor: 'rgba(90, 143, 90, 0.06)',
};

export const dropIconStyle: CSSProperties = {
  width: '48px',
  height: '48px',
  borderRadius: '50%',
  backgroundColor: 'rgba(90, 143, 90, 0.12)',
  color: '#3F6B3F',
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
};

export const hintStyle: CSSProperties = {
  margin: 0,
  fontSize: 'var(--text-xs)',
  color: 'var(--color-neutral-500)',
  lineHeight: 1.5,
};

export const optionChip: CSSProperties = {
  padding: '6px 12px',
  borderRadius: '20px',
  border: '1px solid var(--color-neutral-200)',
  backgroundColor: 'var(--color-neutral-0)',
  color: 'var(--color-neutral-600)',
  fontSize: 'var(--text-xs)',
  fontWeight: 500,
  fontFamily: 'var(--font-family-sans)',
  cursor: 'pointer',
  whiteSpace: 'nowrap',
};

export const optionChipActive: CSSProperties = {
  ...optionChip,
  border: '1px solid #5A8F5A',
  backgroundColor: 'rgba(90, 143, 90, 0.08)',
  color: '#3F6B3F',
  fontWeight: 600,
};

export const countBadgeStyle: CSSProperties = {
  fontSize: 'var(--text-xs)',
  fontWeight: 600,
  color: '#3F6B3F',
  backgroundColor: 'rgba(90, 143, 90, 0.10)',
  borderRadius: '12px',
  padding: '2px 10px',
};

export const pillStyle: CSSProperties = {
  display: 'inline-block',
  minWidth: '28px',
  textAlign: 'center',
  padding: '2px 8px',
  borderRadius: '12px',
  fontSize: 'var(--text-xs)',
  fontWeight: 600,
  backgroundColor: 'var(--color-neutral-100)',
  color: 'var(--color-neutral-600)',
  fontVariantNumeric: 'tabular-nums',
};

export const primaryBtnStyle: CSSProperties = {
  backgroundColor: '#5A8F5A',
  color: '#ffffff',
  border: 'none',
};

// ─── Small layout helpers ───────────────────────────────────────────────────
