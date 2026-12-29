import type { CSSProperties } from 'react';

export const C = {
  cat5: '#FF0000',
  cat4: '#FF5500',
  cat3: '#F29D00',
  cat2: '#006C7A',
  cat1: '#008F98',
  amber: '#F29D00',
  orange: '#FF5500',
  blue: '#5A8F5A',
  ring: '#EDEFF1',
  text: '#1f2937',
  muted: '#64748b',
  border: '#e2e8f0',
};

// ─── Styles (forced light theme) ─────────────────────────────────────────────
export const page: CSSProperties = { minHeight: '100%', background: '#f8fafc', color: C.text, fontFamily: 'var(--font-family-sans)' };
export const toolbarRow: CSSProperties = { display: 'flex', alignItems: 'center', padding: '10px 20px', borderBottom: `1px solid ${C.border}`, background: 'var(--color-neutral-0)', gap: 12, minHeight: 48 };
export const toolbarLeftSt: CSSProperties = { flex: '0 0 25%', minWidth: 0 };
export const toolbarCenterSt: CSSProperties = { flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 4 };
export const toolbarRightSt: CSSProperties = { flex: '0 0 25%', display: 'flex', justifyContent: 'flex-end', alignItems: 'center' };
export const breadcrumbSt: CSSProperties = { fontSize: 13, color: '#555', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' };
export const bcLinkSt: CSSProperties = { color: '#5A8F5A', textDecoration: 'none', fontWeight: 500 };
export const bcSepSt: CSSProperties = { margin: '0 6px', color: '#999' };
export const phaseBtnNormal: CSSProperties = { padding: '6px 16px', border: 'none', background: 'transparent', cursor: 'pointer', fontFamily: 'var(--font-family-sans)', fontSize: 13, fontWeight: 500, color: '#666', borderRadius: 4, transition: 'all 0.2s ease' };
export const phaseBtnActive: CSSProperties = { padding: '6px 16px', border: '2px solid #5A8F5A', background: 'transparent', cursor: 'pointer', fontFamily: 'var(--font-family-sans)', fontSize: 13, fontWeight: 700, color: '#5A8F5A', borderRadius: 20, transition: 'all 0.2s ease' };
export const phaseLabelNormal: CSSProperties = {};
export const phaseLabelActive: CSSProperties = { fontWeight: 700 };
export const topBar: CSSProperties = { display: 'flex', alignItems: 'center', padding: '14px 20px', borderBottom: `1px solid ${C.border}`, gap: 20 };
export const infoDot: CSSProperties = { width: 28, height: 28, borderRadius: '50%', background: C.blue, display: 'flex', alignItems: 'center', justifyContent: 'center' };
export const tabRow: CSSProperties = { display: 'flex', gap: 24, borderBottom: 'none' };
export const tabBtn: CSSProperties = { display: 'flex', alignItems: 'center', gap: 6, background: 'none', border: 'none', cursor: 'pointer', fontSize: 14, fontWeight: 600, color: C.muted, padding: '4px 2px' };
export const tabActive: CSSProperties = { color: C.blue, borderBottom: `2px solid ${C.blue}` };
export const body: CSSProperties = { display: 'flex', gap: 12, padding: '8px 16px', alignItems: 'stretch', flex: 1, minHeight: 0 };
export const col1: CSSProperties = { flex: '0 0 33%', maxWidth: '33%', display: 'flex', flexDirection: 'column', gap: 8, overflowY: 'auto' };
export const col2: CSSProperties = { width: 220, flexShrink: 0, background: 'var(--color-neutral-0)', border: `1px solid ${C.border}`, borderRadius: 12, boxShadow: '0 1px 2px rgba(16, 24, 40, 0.05)', padding: 16, outline: 'none', overflow: 'hidden', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' };
export const col3: CSSProperties = { flex: 1, display: 'flex', flexDirection: 'column', gap: 12, minWidth: 0, justifyContent: 'space-between' };
export const card: CSSProperties = { background: 'var(--color-neutral-0)', border: `1px solid ${C.border}`, borderRadius: 12, boxShadow: '0 1px 2px rgba(16, 24, 40, 0.05)', padding: 16 };
export const cardTitle: CSSProperties = { fontSize: 15, fontWeight: 700, color: '#111827', margin: '0 0 14px' };
export const conclText: CSSProperties = { fontSize: 12.5, color: '#555', margin: '0 0 8px', lineHeight: 1.45 };
export const planBtn: CSSProperties = { width: '100%', padding: '12px', background: '#5A8F5A', color: 'var(--color-neutral-0)', border: 'none', borderRadius: 'var(--radius-md)', fontSize: 'var(--text-sm)', fontWeight: 500, textAlign: 'center', cursor: 'pointer', fontFamily: 'var(--font-family-sans)' };
export const requestQuoteBtn: CSSProperties = { width: '100%', padding: '12px', marginTop: 8, background: 'var(--color-neutral-0)', color: '#5A8F5A', border: '1px solid #5A8F5A', borderRadius: 'var(--radius-md)', fontSize: 'var(--text-sm)', fontWeight: 600, textAlign: 'center', cursor: 'pointer', fontFamily: 'var(--font-family-sans)' };
export const counterCard: CSSProperties = { display: 'flex', alignItems: 'center', gap: 8, padding: '10px 12px', borderRadius: 12, background: 'var(--color-neutral-0)', border: `1px solid ${C.border}`, boxShadow: '0 1px 2px rgba(16, 24, 40, 0.05)' };
export const counterCardText: CSSProperties = { margin: 0, fontSize: 14, fontFamily: 'var(--font-family-sans)', color: C.text };
export const conclusionCard: CSSProperties = { padding: 12, borderRadius: 12, background: 'var(--color-neutral-0)', border: `1px solid ${C.border}`, boxShadow: '0 1px 2px rgba(16, 24, 40, 0.05)' };

export const filterSelect: CSSProperties = { padding: '4px 8px', fontSize: 11, border: `1px solid ${C.border}`, borderRadius: 8, fontFamily: 'inherit', backgroundColor: 'var(--color-neutral-0)', color: C.text, cursor: 'pointer' };
export const catRow: CSSProperties = { display: 'flex', gap: 12, justifyContent: 'space-between' };
export const catCell: CSSProperties = { flex: 1, textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center' };
export const table: CSSProperties = { width: '100%', borderCollapse: 'collapse', fontSize: 11.5 };
export const th: CSSProperties = { padding: '7px 8px', fontWeight: 700, textAlign: 'left', fontSize: 10.5, whiteSpace: 'nowrap' };
export const td: CSSProperties = { padding: '7px 8px', borderBottom: `1px solid #F0F1F3`, color: C.text };
export const badge: CSSProperties = { display: 'inline-block', color: '#fff', fontWeight: 700, fontSize: 10.5, padding: '2px 7px', borderRadius: 4, minWidth: 18, textAlign: 'center' };
export const editBtnStyle: CSSProperties = { background: 'none', border: 'none', cursor: 'pointer', padding: 4, display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: 4 };

