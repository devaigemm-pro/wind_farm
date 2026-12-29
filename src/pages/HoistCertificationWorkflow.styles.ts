import type { CSSProperties } from 'react';

export const C = {
  brand: '#5A8F5A', // shared campaign green (same as cleaning/repair)
  text: '#535353',
  muted: '#8A9099',
  border: '#E5E7EB',
  pass: '#03543F',
  passBg: '#DEF7EC',
  fail: '#991B1B',
  failBg: '#FEE2E2',
  na: '#6B7280',
  naBg: '#F3F4F6',
};

// ─── Styles ────────────────────────────────────────────────────────────────────

export const page: CSSProperties = { padding: 24, fontFamily: 'var(--font-family-sans)' };
export const header: CSSProperties = { marginBottom: 12 };
export const embeddedPage: CSSProperties = { padding: '12px 16px 16px', fontFamily: 'var(--font-family-sans)' };
export const embeddedHeader: CSSProperties = { marginBottom: 8 };
export const headerRow: CSSProperties = {
  display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap',
};
export const backBtn: CSSProperties = {
  display: 'inline-flex', alignItems: 'center', gap: 6, background: 'none', border: 'none',
  cursor: 'pointer', color: C.muted, fontSize: 13, marginBottom: 12, padding: 0,
};
export const title: CSSProperties = { fontSize: 22, fontWeight: 700, color: '#1a1a1a', margin: 0 };
export const subtitle: CSSProperties = { fontSize: 13, color: C.muted, margin: '4px 0 0' };
export const hint: CSSProperties = { fontSize: 13, color: C.muted, marginBottom: 12 };
export const totalsLine: CSSProperties = { fontSize: 12, color: C.muted, marginBottom: 16 };
export const detailsPanel: CSSProperties = {
  border: `1px solid ${C.border}`, borderRadius: 12, background: '#fff', padding: 16, marginBottom: 16,
};
export const detailsHeader: CSSProperties = {
  display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 12,
};
export const detailsGrid: CSSProperties = {
  display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12,
};
export const detailInput: CSSProperties = {
  width: '100%', boxSizing: 'border-box', padding: '6px 10px', fontSize: 13, fontWeight: 400,
  fontFamily: 'inherit', borderRadius: 8, border: `1px solid ${C.border}`, background: '#fff', color: '#1a1a1a',
};
export const reportTextsWrap: CSSProperties = {
  display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 16,
  marginBottom: 20,
};
export const reportTextLabel: CSSProperties = {
  display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13, fontWeight: 600, color: '#1a1a1a',
};
export const reportTextArea: CSSProperties = {
  width: '100%', boxSizing: 'border-box', minHeight: 80, padding: '8px 10px', fontSize: 13,
  fontFamily: 'inherit', fontWeight: 400, borderRadius: 8, border: `1px solid ${C.border}`,
  background: '#fff', color: '#1a1a1a', resize: 'vertical',
};
export const valueInput: CSSProperties = {
  width: 180, padding: '4px 8px', fontSize: 12, borderRadius: 6,
  border: `1px solid ${C.border}`, background: '#fff', color: '#1a1a1a',
};
export const headerActions: CSSProperties = {
  display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', flexShrink: 0,
};
export const reopenBtn: CSSProperties = {
  display: 'inline-flex', alignItems: 'center', gap: 6, background: '#fff', color: C.brand,
  border: `1px solid ${C.brand}`, borderRadius: 8, padding: '7px 14px', fontSize: 12,
  fontWeight: 600, userSelect: 'none',
};
export const statusChip: CSSProperties = {
  marginLeft: 10, padding: '2px 8px', borderRadius: 4, fontSize: 11, fontWeight: 600,
  verticalAlign: 'middle',
};
// Same colors as the campaign list badges (CampaignAccordion.getHoistStatusBadge).
export const STATUS_CHIP: Record<string, CSSProperties> = {
  hoist_open: { background: '#FEF9C3', color: '#854D0E' },
  hoist_in_progress: { background: '#DBEAFE', color: '#1E40AF' },
  hoist_done: { background: '#DEF7EC', color: '#03543F' },
};
export const STATUS_KEY: Record<string, string> = {
  hoist_open: 'hoist.statusOpen',
  hoist_in_progress: 'hoist.statusInProgress',
  hoist_done: 'hoist.statusDone',
};
export const reportBtn: CSSProperties = {
  display: 'inline-flex', alignItems: 'center', gap: 6, background: C.brand, color: '#fff',
  borderRadius: 8, padding: '8px 14px', fontSize: 12, fontWeight: 600, userSelect: 'none',
  flexShrink: 0,
};
export const stepsWrap: CSSProperties = { display: 'flex', flexDirection: 'column', gap: 24 };
export const stepGroup: CSSProperties = {
  border: `1px solid ${C.border}`, borderRadius: 12, background: '#fff', overflow: 'hidden',
};
export const stepGroupHeader: CSSProperties = {
  display: 'flex', alignItems: 'center', gap: 10, width: '100%', padding: '14px 16px',
  background: '#EFF5EF', border: 'none', borderLeft: `4px solid ${C.brand}`, cursor: 'pointer',
  color: '#111827',
};
export const stepGroupTitle: CSSProperties = {
  fontSize: 16, fontWeight: 700, color: '#111827', flex: 1, textAlign: 'left',
};
export const stepGroupCount: CSSProperties = { fontSize: 12, color: C.muted, flexShrink: 0 };
export const stepGroupBody: CSSProperties = {
  display: 'flex', flexDirection: 'column', gap: 16, padding: 16,
};
export const subGroupBlock: CSSProperties = {
  display: 'flex', flexDirection: 'column', gap: 10,
};
export const subGroupTitle: CSSProperties = {
  fontSize: 13, fontWeight: 700, color: C.brand, textTransform: 'uppercase', letterSpacing: 0.3,
  borderBottom: `1px solid ${C.border}`, paddingBottom: 4,
};
export const subGroupItems: CSSProperties = {
  display: 'flex', flexDirection: 'column', gap: 12,
};
export const itemCard: CSSProperties = {
  border: `1px solid ${C.border}`, borderRadius: 10, padding: 14, background: '#fff',
  transition: 'border-color 0.15s, background 0.15s',
};
export const itemDropActiveStyle: CSSProperties = {
  borderColor: C.brand, background: 'rgba(90,143,90,0.06)', boxShadow: `0 0 0 2px ${C.brand} inset`,
};
export const itemRowHeader: CSSProperties = {
  display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10, flexWrap: 'wrap',
};
export const itemTypeChip: CSSProperties = {
  display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 10, fontWeight: 700,
  color: C.brand, background: '#EFF5EF', borderRadius: 6, padding: '2px 7px',
  textTransform: 'uppercase', letterSpacing: 0.3, flexShrink: 0,
};
export const itemRowTitle: CSSProperties = { fontSize: 14, fontWeight: 600, color: '#1a1a1a', margin: 0, flex: 1 };
export const itemRowCount: CSSProperties = { fontSize: 12, color: C.muted, flexShrink: 0 };
export const stateBadge: CSSProperties = {
  display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 12, fontWeight: 700,
  borderRadius: 6, padding: '3px 9px', flexShrink: 0,
};
export const emptyItem: CSSProperties = { fontSize: 13, color: C.muted, padding: '4px 0' };
export const columns: CSSProperties = { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 };
export const col: CSSProperties = {
  border: `1px dashed ${C.border}`, borderRadius: 10, padding: 10, minHeight: 120, transition: 'border-color 0.15s',
};
export const colDropActive: CSSProperties = { borderColor: C.brand, background: 'rgba(90,143,90,0.05)' };
export const colTitle: CSSProperties = {
  display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 600, color: C.text, marginBottom: 8,
};
export const grid: CSSProperties = {
  display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(96px, 1fr))', gap: 8,
};
export const colEmpty: CSSProperties = { fontSize: 12, color: C.muted, gridColumn: '1 / -1' };
export const dropPlaceholder: CSSProperties = {
  fontSize: 12, color: C.muted, textAlign: 'center', padding: '16px 0', gridColumn: '1 / -1',
};
export const photoCardWrap: CSSProperties = {
  display: 'flex', flexDirection: 'column', gap: 3, minWidth: 0,
};
export const photoCard: CSSProperties = {
  position: 'relative', border: `2px solid ${C.border}`, borderRadius: 8, overflow: 'hidden',
  cursor: 'grab', aspectRatio: '4 / 3', background: '#f3f4f6',
};
export const photoUploader: CSSProperties = {
  fontSize: 11, color: C.muted, lineHeight: 1.3,
  whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
};
export const photoImg: CSSProperties = { width: '100%', height: '100%', objectFit: 'cover', display: 'block' };
export const photoBroken: CSSProperties = {
  width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: C.muted,
};
export const photoActionBtn: CSSProperties = {
  position: 'absolute', top: 4, right: 4, width: 22, height: 22, borderRadius: '50%', border: 'none',
  color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer',
};
export const photoPendingOverlay: CSSProperties = {
  position: 'absolute', inset: 0, background: 'rgba(255,255,255,0.6)',
  display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 2,
};
export const lightboxOverlay: CSSProperties = {
  position: 'fixed', inset: 0, zIndex: 1000, background: 'rgba(0,0,0,0.85)',
  display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
  padding: 32, cursor: 'zoom-out',
};
export const lightboxImg: CSSProperties = {
  maxWidth: '92vw', maxHeight: '85vh', objectFit: 'contain', borderRadius: 8,
  boxShadow: '0 8px 40px rgba(0,0,0,0.5)', cursor: 'default',
};
export const lightboxClose: CSSProperties = {
  position: 'fixed', top: 20, right: 24, width: 40, height: 40, borderRadius: '50%',
  background: 'rgba(255,255,255,0.15)', border: 'none', color: '#fff', cursor: 'pointer',
  display: 'flex', alignItems: 'center', justifyContent: 'center',
};
export const lightboxCaption: CSSProperties = {
  marginTop: 12, color: '#fff', fontSize: 13, opacity: 0.85, cursor: 'default',
};
export const lightboxStar: CSSProperties = {
  position: 'fixed', top: 20, right: 72, width: 40, height: 40, borderRadius: '50%',
  border: 'none', color: '#fff', cursor: 'pointer',
  display: 'flex', alignItems: 'center', justifyContent: 'center',
};
export const lightboxNav: CSSProperties = {
  position: 'fixed', top: '50%', transform: 'translateY(-50%)',
  width: 48, height: 48, borderRadius: '50%',
  background: 'rgba(255,255,255,0.15)', border: 'none', color: '#fff', cursor: 'pointer',
  display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1001,
};
// "Add photo" button in the item header (upload alternative to drag&drop).
export const itemAddBtn: CSSProperties = {
  display: 'inline-flex', alignItems: 'center', gap: 6, background: C.brand, color: '#fff',
  border: 'none', borderRadius: 8, padding: '6px 10px', fontSize: 12, fontWeight: 600,
  cursor: 'pointer', flexShrink: 0,
};
// Dashed hint shown when a file drag hovers the item or the item is empty.
export const itemDropHint: CSSProperties = {
  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
  border: `2px dashed ${C.border}`, borderRadius: 10, padding: '14px 10px',
  color: C.muted, fontSize: 12, fontWeight: 600, marginBottom: 10,
  transition: 'border-color 0.15s, background 0.15s, color 0.15s',
};
export const itemDropHintActive: CSSProperties = {
  borderColor: C.brand, background: 'rgba(90,143,90,0.08)', color: C.brand,
};

