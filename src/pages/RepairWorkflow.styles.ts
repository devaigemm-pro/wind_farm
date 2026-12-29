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
export const hint: CSSProperties = { fontSize: 13, color: C.muted, marginBottom: 20 };
export const defectsWrap: CSSProperties = { display: 'flex', flexDirection: 'column', gap: 24 };
export const bladeGroup: CSSProperties = {
  border: `1px solid ${C.border}`, borderRadius: 12, background: '#fff', overflow: 'hidden',
};
export const bladeGroupHeader: CSSProperties = {
  display: 'flex', alignItems: 'center', gap: 10, width: '100%', padding: '14px 16px',
  background: '#EFF5EF', border: 'none', borderLeft: '4px solid #5A8F5A', cursor: 'pointer',
  color: '#111827',
};
export const bladeGroupTitle: CSSProperties = {
  fontSize: 16, fontWeight: 700, color: '#111827', flex: 1, textAlign: 'left',
};
export const bladeGroupCount: CSSProperties = { fontSize: 12, color: C.muted, flexShrink: 0 };
export const bladeGroupBody: CSSProperties = {
  display: 'flex', flexDirection: 'column', gap: 12, padding: 16,
};
export const defectCard: CSSProperties = {
  border: `1px solid ${C.border}`, borderRadius: 12, background: '#fff', overflow: 'hidden',
};
// flexWrap: on narrow screens (phone in desktop mode) the action buttons and
// the lock wrap to a second line instead of being pushed off-screen.
export const defectHeader: CSSProperties = {
  display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 10, width: '100%', padding: '14px 16px',
  background: '#F7FAF7', border: 'none', borderBottom: `1px solid ${C.border}`, cursor: 'pointer',
  color: C.text,
};
export const defectIndex: CSSProperties = {
  display: 'inline-flex', alignItems: 'center', justifyContent: 'center', minWidth: 30, height: 26,
  padding: '0 8px', borderRadius: 13, background: C.brand, color: '#fff', fontSize: 13, fontWeight: 700,
  flexShrink: 0,
};
export const defectTitle: CSSProperties = { fontSize: 15, fontWeight: 700, color: '#1a1a1a' };
export const defectRadius: CSSProperties = { fontSize: 11, color: '#9CA3AF', marginTop: 1 };
export const defectMeta: CSSProperties = { fontSize: 12, color: C.muted, marginTop: 2 };
export const defectCount: CSSProperties = { fontSize: 12, color: C.muted, flexShrink: 0 };
export const defectPdfBtn: CSSProperties = {
  display: 'inline-flex', alignItems: 'center', gap: 6, background: C.brand, color: '#fff',
  borderRadius: 8, padding: '7px 12px', fontSize: 12, fontWeight: 600, cursor: 'pointer',
  flexShrink: 0, userSelect: 'none',
};
// Compact icon-only variant of defectPdfBtn: square, no text, brand green (#5A8F5A).
export const defectPdfIconBtn: CSSProperties = {
  ...defectPdfBtn, gap: 0, padding: 7, width: 32, height: 32, justifyContent: 'center',
  background: '#5A8F5A',
};
export const defectDeleteBtn: CSSProperties = {
  ...defectPdfBtn, background: '#EF4444',
};
export const defectEditBtn: CSSProperties = {
  ...defectPdfBtn, background: '#6B7280',
};
// Lock toggle (header, right): open lock = in progress, closed lock = finished.
export const defectLockBtn: CSSProperties = {
  display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 34, height: 34,
  borderRadius: 8, border: `1px solid ${C.border}`, background: '#fff', color: '#6B7280',
  flexShrink: 0, userSelect: 'none',
};
export const defectLockBtnLocked: CSSProperties = {
  background: '#E5E7EB', color: '#374151', border: '1px solid #9CA3AF',
};
// Red lock = defect reported as NOT repaired.
export const defectLockBtnNotRepairedOpen: CSSProperties = {
  color: '#DC2626', border: '1px solid #FCA5A5', background: '#fff',
};
export const defectLockBtnNotRepaired: CSSProperties = {
  background: '#DC2626', color: '#fff', border: '1px solid #B91C1C',
};
export const defectCardNotRepaired: CSSProperties = { background: '#FEF2F2', borderColor: '#FCA5A5' };
export const defectHeaderNotRepaired: CSSProperties = { background: '#FEF2F2', borderBottom: 'none' };
export const defectCardLocked: CSSProperties = { background: '#F3F4F6', borderColor: '#D1D5DB' };
export const defectHeaderLocked: CSSProperties = { background: '#F3F4F6', borderBottom: 'none' };
export const editForm: CSSProperties = {
  display: 'flex', flexDirection: 'column', gap: 12, padding: 16,
  background: '#F7FAF7', borderBottom: `1px solid ${C.border}`,
};
export const editFieldsRow: CSSProperties = {
  display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12,
};
export const editField: CSSProperties = { display: 'flex', flexDirection: 'column', gap: 4 };
export const editLabel: CSSProperties = { fontSize: 12, fontWeight: 600, color: C.text };
export const editInput: CSSProperties = {
  width: '100%', padding: '8px 10px', border: `1px solid ${C.border}`, borderRadius: 8,
  fontSize: 13, color: '#1a1a1a', background: '#fff', boxSizing: 'border-box',
};
export const editSelect: CSSProperties = { ...editInput };
export const editActions: CSSProperties = {
  display: 'flex', justifyContent: 'flex-end', gap: 8,
};
// Always-visible per-defect progress controls (start/final category, assigned
// technician, progress %), shown just below the defect header and before the
// stages. Mirrors the edit form look but is NOT gated by the pencil edit mode.
export const progressBlock: CSSProperties = {
  display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 12,
  padding: 16, background: '#F7FAF7', borderBottom: `1px solid ${C.border}`,
};
export const editSaveBtn: CSSProperties = {
  display: 'inline-flex', alignItems: 'center', gap: 6, background: C.brand, color: '#fff',
  border: 'none', borderRadius: 8, padding: '8px 14px', fontSize: 12, fontWeight: 600,
  cursor: 'pointer',
};
export const editCancelBtn: CSSProperties = {
  display: 'inline-flex', alignItems: 'center', gap: 6, background: '#fff', color: C.text,
  border: `1px solid ${C.border}`, borderRadius: 8, padding: '8px 14px', fontSize: 12,
  fontWeight: 600, cursor: 'pointer',
};
export const stagesWrap: CSSProperties = { display: 'flex', flexDirection: 'column', gap: 12, padding: 16 };
export const stageCard: CSSProperties = {
  border: `1px solid ${C.border}`, borderRadius: 10, padding: 14, background: '#fff',
  transition: 'border-color 0.15s, background 0.15s',
};
// Stage-level drop highlight when a photo from ANOTHER stage is dragged over
// this stage card (mirrors colDropActive used by the intra-stage selection).
export const stageDropActiveStyle: CSSProperties = {
  borderColor: C.brand, background: 'rgba(90,143,90,0.06)', boxShadow: `0 0 0 2px ${C.brand} inset`,
};
export const stageHeader: CSSProperties = { display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 };
// "Add photo" button in the stage header (upload alternative to drag&drop).
export const stageAddBtn: CSSProperties = {
  display: 'inline-flex', alignItems: 'center', gap: 6, background: C.brand, color: '#fff',
  border: 'none', borderRadius: 8, padding: '6px 10px', fontSize: 12, fontWeight: 600,
  cursor: 'pointer', flexShrink: 0,
};
// Dashed hint shown when a file drag hovers the stage or the stage is empty.
export const stageDropHint: CSSProperties = {
  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
  border: `2px dashed ${C.border}`, borderRadius: 10, padding: '14px 10px',
  color: C.muted, fontSize: 12, fontWeight: 600, marginBottom: 10,
  transition: 'border-color 0.15s, background 0.15s, color 0.15s',
};
export const stageDropHintActive: CSSProperties = {
  borderColor: C.brand, background: 'rgba(90,143,90,0.08)', color: C.brand,
};
export const stageOrder: CSSProperties = {
  display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 22, height: 22,
  borderRadius: '50%', background: 'rgba(90,143,90,0.15)', color: C.brand, fontSize: 11, fontWeight: 700, flexShrink: 0,
};
export const lockedChip: CSSProperties = {
  display: 'inline-flex', alignItems: 'center', gap: 4, padding: '2px 8px', borderRadius: 4,
  fontSize: 11, fontWeight: 600, background: '#F3F4F6', color: '#6B7280', flexShrink: 0,
};
export const stageTitle: CSSProperties = { fontSize: 14, fontWeight: 600, color: '#1a1a1a', margin: 0, flex: 1 };
export const stageCount: CSSProperties = { fontSize: 12, color: C.muted };
export const emptyStage: CSSProperties = { fontSize: 13, color: C.muted, padding: '4px 0' };
export const stageNote: CSSProperties = {
  fontSize: 12, color: C.text, background: '#F7FAF7', border: `1px solid ${C.border}`,
  borderRadius: 8, padding: '6px 10px', margin: '0 0 10px', lineHeight: 1.4,
};
export const stageNoteLabel: CSSProperties = { fontWeight: 600, color: C.brand };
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

