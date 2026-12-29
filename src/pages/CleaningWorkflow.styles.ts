import type { CSSProperties } from 'react';

export const C = {
  brand: '#5A8F5A',
  text: '#535353',
  muted: '#8A9099',
  border: '#E5E7EB',
};

// ─── Styles ────────────────────────────────────────────────────────────────────

export const page: CSSProperties = { padding: 24, fontFamily: 'var(--font-family-sans)' };
export const header: CSSProperties = { marginBottom: 12 };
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
export const reportBtn: CSSProperties = {
  display: 'inline-flex', alignItems: 'center', gap: 6, background: C.brand, color: '#fff',
  borderRadius: 8, padding: '8px 14px', fontSize: 12, fontWeight: 600, userSelect: 'none',
  flexShrink: 0,
};
export const zonesWrap: CSSProperties = { display: 'flex', flexDirection: 'column', gap: 24 };
export const zoneGroup: CSSProperties = {
  border: `1px solid ${C.border}`, borderRadius: 12, background: '#fff', overflow: 'hidden',
};
export const zoneGroupHeader: CSSProperties = {
  display: 'flex', alignItems: 'center', gap: 10, width: '100%', padding: '14px 16px',
  background: '#EFF5EF', border: 'none', borderLeft: '4px solid #5A8F5A', cursor: 'pointer',
  color: '#111827',
};
export const zoneGroupTitle: CSSProperties = {
  fontSize: 16, fontWeight: 700, color: '#111827', flex: 1, textAlign: 'left',
};
export const zoneGroupCount: CSSProperties = { fontSize: 12, color: C.muted, flexShrink: 0 };
export const zoneGroupBody: CSSProperties = {
  display: 'flex', flexDirection: 'column', gap: 12, padding: 16,
};
export const zoneCard: CSSProperties = {
  border: `1px solid ${C.border}`, borderRadius: 10, padding: 14, background: '#fff',
  transition: 'border-color 0.15s, background 0.15s',
};
// Zone-level drop highlight when a photo from ANOTHER zone is dragged over this
// zone card (mirrors colDropActive used by the intra-zone selection).
export const zoneDropActiveStyle: CSSProperties = {
  borderColor: C.brand, background: 'rgba(90,143,90,0.06)', boxShadow: `0 0 0 2px ${C.brand} inset`,
};
export const zoneRowHeader: CSSProperties = { display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 };
export const zoneRowTitle: CSSProperties = { fontSize: 14, fontWeight: 600, color: '#1a1a1a', margin: 0, flex: 1 };
export const zoneRowCount: CSSProperties = { fontSize: 12, color: C.muted };
export const emptyZone: CSSProperties = { fontSize: 13, color: C.muted, padding: '4px 0' };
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
// "Add photo" button in the zone header (upload alternative to drag&drop).
export const zoneAddBtn: CSSProperties = {
  display: 'inline-flex', alignItems: 'center', gap: 6, background: C.brand, color: '#fff',
  border: 'none', borderRadius: 8, padding: '6px 10px', fontSize: 12, fontWeight: 600,
  cursor: 'pointer', flexShrink: 0,
};
// Dashed hint shown when a file drag hovers the zone or the zone is empty.
export const zoneDropHint: CSSProperties = {
  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
  border: `2px dashed ${C.border}`, borderRadius: 10, padding: '14px 10px',
  color: C.muted, fontSize: 12, fontWeight: 600, marginBottom: 10,
  transition: 'border-color 0.15s, background 0.15s, color 0.15s',
};
export const zoneDropHintActive: CSSProperties = {
  borderColor: C.brand, background: 'rgba(90,143,90,0.08)', color: C.brand,
};

