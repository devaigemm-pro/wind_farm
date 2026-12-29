import type { CSSProperties } from 'react';

export const C = {
  primary: '#5A8F5A',
  primaryLight: 'rgba(90, 143, 90, 0.1)',
  primaryDisabled: 'rgba(90, 143, 90, 0.6)',
  text: '#333B46',
  muted: '#8A9099',
  border: '#C4C4C4',
  borderLight: '#E0E0E0',
  bg: '#FFFFFF',
  bgGray: '#F5F5F5',
  selected: '#00E676',
  visited: '#E8E8E8',
};

// ─── Styles ──────────────────────────────────────────────────────────────────
export const containerStyle: CSSProperties = {
  display: 'flex',
  height: '100%',
  overflow: 'hidden',
  background: C.bgGray,
  position: 'relative',
  minWidth: 1100,
};

export const sidebarStyle: CSSProperties = {
  width: 260,
  minWidth: 260,
  display: 'flex',
  flexDirection: 'column',
  background: C.bg,
  borderRight: `1px solid ${C.border}`,
  overflow: 'hidden',
};

export const sidebarInner: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  height: '100%',
  overflow: 'hidden',
};

export const fastForwardRow: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  padding: '8px 16px',
  background: C.bg,
};

export const switchLabel: CSSProperties = { position: 'relative', display: 'inline-flex', cursor: 'pointer' };
export const switchInput: CSSProperties = { position: 'absolute', opacity: 0, width: 0, height: 0 };
export const switchTrack: CSSProperties = { width: 36, height: 20, borderRadius: 10, background: '#ccc', position: 'relative', transition: 'background 0.2s' };
export const switchTrackActive: CSSProperties = { ...switchTrack, background: C.primary };
export const switchThumb: CSSProperties = { position: 'absolute', top: 2, left: 2, width: 16, height: 16, borderRadius: '50%', background: C.bg, transition: 'left 0.2s', boxShadow: '0 1px 3px rgba(0,0,0,0.2)' };
export const switchThumbActive: CSSProperties = { ...switchThumb, left: 18 };

export const dividerStyle: CSSProperties = { border: 'none', borderTop: `1px solid ${C.borderLight}`, margin: 0 };

export const progressBarBg: CSSProperties = { width: '100%', height: 6, background: '#E0E0E0', borderRadius: 3, overflow: 'hidden' };
export const progressBarFill: CSSProperties = { height: '100%', background: C.primary, borderRadius: 3, transition: 'width 0.3s ease' };

export const buttonGroupStyle: CSSProperties = { display: 'flex' };
export const btnGroupItem: CSSProperties = {
  flex: 1,
  padding: '6px 10px',
  border: `1px solid ${C.primary}`,
  background: C.bg,
  color: C.primary,
  fontSize: 12,
  fontWeight: 600,
  cursor: 'pointer',
  outline: 'none',
  transition: 'all 0.15s',
};
export const btnGroupItemActive: CSSProperties = {
  background: C.primary,
  color: C.bg,
};

export const categoryBtnStyle: CSSProperties = {
  flex: 1,
  display: 'flex',
  flexDirection: 'row',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 8,
  padding: '8px 12px',
  border: `1px solid ${C.primary}`,
  borderRadius: 4,
  background: 'var(--color-neutral-0)',
  cursor: 'pointer',
  outline: 'none',
};
export const categoryAvatar: CSSProperties = {
  width: 26,
  height: 26,
  borderRadius: '50%',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  color: '#FFFFFF',
  fontSize: 12,
  fontWeight: 700,
};

export const thumbnailsContainer: CSSProperties = {
  flex: 1,
  overflowY: 'auto',
  padding: '8px 12px',
};
export const thumbnailGroupTitle: CSSProperties = {
  fontSize: 12,
  fontWeight: 600,
  color: C.text,
  margin: '4px 0 6px',
};
export const thumbnailGrid: CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'repeat(3, 1fr)',
  gap: 4,
};
export const thumbnailItem: CSSProperties = {
  position: 'relative',
  aspectRatio: '4/3',
  borderRadius: 3,
  overflow: 'hidden',
  cursor: 'pointer',
  background: '#ddd',
};

export const mainViewerStyle: CSSProperties = {
  flex: '1 0 0',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  background: '#1a1a1a',
  overflow: 'hidden',
  minWidth: 600,
  minHeight: 400,
};

export const imageBarStyle: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  padding: '6px 12px',
  background: C.bg,
  borderBottom: `1px solid ${C.borderLight}`,
  minHeight: 40,
  gap: 8,
};

export const navBtnStyle: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: 32,
  height: 30,
  border: `1px solid ${C.primary}`,
  background: 'transparent',
  cursor: 'pointer',
  padding: 0,
};

export const flagBtnStyle: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: 32,
  height: 30,
  border: '1px solid #FFEB3B',
  borderRadius: 4,
  background: 'transparent',
  cursor: 'pointer',
  padding: 0,
};

export const metaTextStyle: CSSProperties = {
  fontSize: 12,
  color: C.text,
  userSelect: 'none',
};

export const metaSep: CSSProperties = {
  margin: '0 6px',
  color: C.muted,
};

export const editBtnStyle: CSSProperties = {
  padding: '3px 12px',
  border: `1px solid ${C.primary}`,
  borderRadius: 4,
  background: 'transparent',
  color: C.primary,
  fontSize: 12,
  fontWeight: 500,
  cursor: 'pointer',
};

export const actionBtnStyle: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: 32,
  height: 30,
  border: `1px solid ${C.primary}`,
  borderRadius: 4,
  background: 'transparent',
  cursor: 'pointer',
  padding: 0,
};

export const rightPanelStyle: CSSProperties = {
  width: 240,
  minWidth: 240,
  display: 'flex',
  flexDirection: 'column',
  background: C.bg,
  borderLeft: `1px solid ${C.border}`,
  overflow: 'hidden',
};
export const rightPanelInner: CSSProperties = {
  padding: 16,
  overflowY: 'auto',
  flex: 1,
};

export const selectStyle: CSSProperties = {
  width: '100%',
  padding: '8px 10px',
  border: `1px solid ${C.borderLight}`,
  borderRadius: 4,
  fontSize: 13,
  color: C.text,
  background: C.bg,
  cursor: 'pointer',
  outline: 'none',
  boxSizing: 'border-box',
};

export const hubDiagramContainer: CSSProperties = {
  background: C.bg,
  paddingTop: 16,
  borderTop: `1px solid ${C.border}`,
  display: 'flex',
  justifyContent: 'center',
  paddingBottom: 16,
};

export const accordionStyle: CSSProperties = {
  borderTop: `1px solid ${C.borderLight}`,
  background: C.bg,
};

export const accordionHeaderStyle: CSSProperties = {
  width: '100%',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  padding: '10px 16px',
  background: 'none',
  border: 'none',
  cursor: 'pointer',
  outline: 'none',
};

export const turbineInfoRow: CSSProperties = {
  fontSize: 13,
  color: C.text,
  margin: '4px 0',
};

export const changeBladeAccordionStyle: CSSProperties = {
  borderTop: `1px solid ${C.borderLight}`,
  background: C.bg,
};

export const changeBladeBtn: CSSProperties = {
  width: '100%',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  padding: '10px 16px',
  background: 'none',
  border: 'none',
  cursor: 'pointer',
  outline: 'none',
};

export const saveVerticalBtnStyle: CSSProperties = {
  padding: '8px 20px',
  background: C.primary,
  color: '#fff',
  border: 'none',
  borderRadius: 4,
  fontSize: 13,
  fontWeight: 600,
  cursor: 'pointer',
};

export const modalOverlay: CSSProperties = {
  position: 'absolute',
  top: 0,
  left: 0,
  right: 0,
  bottom: 0,
  background: 'rgba(0, 0, 0, 0.4)',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  zIndex: 100,
};

export const popoverStyle: CSSProperties = {
  background: C.bg,
  borderRadius: 8,
  padding: 24,
  maxWidth: 420,
  width: '90%',
  boxShadow: '0 4px 20px rgba(0,0,0,0.2)',
};

export const popoverTitle: CSSProperties = {
  fontSize: 18,
  fontWeight: 700,
  color: C.text,
  marginBottom: 16,
};

export const popoverQuestion: CSSProperties = {
  fontSize: 14,
  color: C.text,
  lineHeight: 1.5,
  marginBottom: 20,
};

export const popoverBtnGroup: CSSProperties = {
  display: 'flex',
  justifyContent: 'flex-end',
  gap: 12,
};

export const cancelBtnStyle: CSSProperties = {
  padding: '8px 20px',
  background: '#E0E0E0',
  color: '#333B46',
  border: 'none',
  borderRadius: 4,
  fontSize: 14,
  fontWeight: 600,
  cursor: 'pointer',
};

export const confirmBtnStyle: CSSProperties = {
  padding: '8px 20px',
  background: '#F15959',
  color: '#fff',
  border: 'none',
  borderRadius: 4,
  fontSize: 14,
  fontWeight: 600,
  cursor: 'pointer',
};

export const editPopoverStyle: CSSProperties = {
  position: 'absolute',
  top: 'calc(100% + 8px)',
  left: '50%',
  transform: 'translateX(-50%)',
  zIndex: 50,
  background: 'var(--color-neutral-0)',
  borderRadius: 8,
  padding: 24,
  minWidth: 300,
  boxShadow: '0px 5px 5px -3px rgba(0,0,0,0.2), 0px 8px 10px 1px rgba(0,0,0,0.14), 0px 3px 14px 2px rgba(0,0,0,0.12)',
};

export const editFieldLabel: CSSProperties = {
  display: 'block',
  fontSize: 14,
  fontWeight: 600,
  color: C.text,
  marginBottom: 8,
};

export const editGroupBtn: CSSProperties = {
  padding: '6px 16px',
  border: `1px solid ${C.primary}`,
  background: C.bg,
  color: C.primary,
  fontSize: 14,
  fontWeight: 600,
  cursor: 'pointer',
  outline: 'none',
  marginLeft: -1,
};

export const editGroupBtnActive: CSSProperties = {
  background: C.primary,
  color: C.bg,
};

export const editNumberInput: CSSProperties = {
  width: 70,
  padding: '6px 8px',
  border: `1px solid ${C.borderLight}`,
  borderRadius: 4,
  fontSize: 14,
  color: C.text,
  outline: 'none',
  textAlign: 'center',
  background: 'var(--color-neutral-0)',
};

export const annotationPopoverStyle: CSSProperties = {
  position: 'absolute',
  top: '50%',
  left: '50%',
  transform: 'translate(-50%, -50%)',
  zIndex: 60,
  background: 'var(--color-neutral-0)',
  borderRadius: 8,
  padding: 24,
  minWidth: 360,
  maxWidth: 500,
  boxShadow: '0px 5px 5px -3px rgba(0,0,0,0.2), 0px 8px 10px 1px rgba(0,0,0,0.14), 0px 3px 14px 2px rgba(0,0,0,0.12)',
};

export const annotBadgeStyle: CSSProperties = {
  position: 'absolute',
  bottom: 4,
  right: 4,
  width: 20,
  height: 20,
  borderRadius: '50%',
  background: '#F44336',
  color: '#fff',
  fontSize: 11,
  fontWeight: 700,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
};

export const tagBadgeStyle: CSSProperties = {
  position: 'absolute',
  top: 4,
  left: 4,
  width: 12,
  height: 12,
  borderRadius: '50%',
  background: '#FFEB3B',
  border: '2px solid #fff',
  boxShadow: '0 1px 3px rgba(0,0,0,0.3)',
};

