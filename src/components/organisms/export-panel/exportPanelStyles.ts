import type { CSSProperties } from 'react';

/* ---------- Styles ---------- */

export const panelStyle: CSSProperties = {
  position: 'fixed',
  top: '50px',
  right: '20px',
  width: '420px',
  maxHeight: '80vh',
  overflowY: 'auto',
  background: 'white',
  borderRadius: '8px',
  boxShadow: '0px 5px 15px rgba(0,0,0,0.2)',
  padding: '20px',
  zIndex: 1000,
  display: 'flex',
  flexDirection: 'column',
  gap: '12px',
};

export const panelTitleStyle: CSSProperties = {
  fontSize: '14px',
  fontWeight: 600,
  color: '#1F2937',
  margin: 0,
};

export const fieldRowStyle: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: '12px',
};

export const fieldLabelStyle: CSSProperties = {
  fontSize: '12px',
  fontWeight: 500,
  color: '#374151',
  minWidth: '70px',
};

export const selectStyle: CSSProperties = {
  padding: '6px 10px',
  borderRadius: '6px',
  border: '1px solid #D1D5DB',
  fontSize: '12px',
  color: '#374151',
  background: 'white',
  cursor: 'pointer',
  outline: 'none',
};

export const switchRowStyle: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: '10px',
  cursor: 'pointer',
  userSelect: 'none',
};

export const switchTrackStyle: CSSProperties = {
  position: 'relative',
  width: '36px',
  height: '20px',
  borderRadius: '10px',
  transition: 'background-color 200ms ease',
  flexShrink: 0,
};

export const switchThumbStyle: CSSProperties = {
  position: 'absolute',
  top: '2px',
  width: '16px',
  height: '16px',
  borderRadius: '50%',
  backgroundColor: 'var(--color-neutral-0)',
  boxShadow: '0 1px 3px rgba(0,0,0,0.2)',
  transition: 'left 200ms ease',
};

export const switchLabelStyle: CSSProperties = {
  fontSize: '12px',
  color: '#374151',
};

export const accordionStyle: CSSProperties = {
  border: '1px solid #E5E7EB',
  borderRadius: '6px',
  overflow: 'hidden',
};

export const accordionHeaderStyle: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  padding: '8px 12px',
  cursor: 'pointer',
  backgroundColor: 'var(--color-neutral-50)',
  userSelect: 'none',
};

export const accordionTitleStyle: CSSProperties = {
  fontSize: '12px',
  fontWeight: 600,
  color: '#374151',
};

export const accordionContentStyle: CSSProperties = {
  padding: '10px 12px',
};

export const buttonGroupStyle: CSSProperties = {
  display: 'flex',
  gap: '4px',
};

export const groupBtnStyle: CSSProperties = {
  padding: '5px 10px',
  borderRadius: '4px',
  fontSize: '11px',
  fontWeight: 500,
  border: '1px solid #D1D5DB',
  background: 'white',
  color: '#374151',
  cursor: 'pointer',
  transition: 'all 150ms',
};

export const groupBtnActiveStyle: CSSProperties = {
  backgroundColor: '#5A8F5A',
  color: 'white',
  borderColor: '#5A8F5A',
};

export const categoryRowStyle: CSSProperties = {
  display: 'flex',
  gap: '12px',
  flexWrap: 'wrap',
};

export const categoryLabelStyle: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: '4px',
  fontSize: '12px',
  color: '#374151',
};

export const categoryCountStyle: CSSProperties = {
  fontSize: '10px',
  color: '#6B7280',
};

export const checkboxStyle: CSSProperties = {
  width: '14px',
  height: '14px',
  cursor: 'pointer',
  accentColor: '#5A8F5A',
};

export const typeGridStyle: CSSProperties = {
  display: 'grid',
  gridTemplateColumns: '1fr 1fr',
  gap: '6px',
};

export const typeLabelStyle: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: '6px',
  fontSize: '11px',
  color: '#374151',
  cursor: 'pointer',
};

export const typeTextStyle: CSSProperties = {
  whiteSpace: 'nowrap',
  overflow: 'hidden',
  textOverflow: 'ellipsis',
};

export const sectionDividerStyle: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: '8px',
  marginTop: '4px',
};

export const sectionDividerTextStyle: CSSProperties = {
  fontSize: '11px',
  fontWeight: 700,
  color: '#6B7280',
  textTransform: 'uppercase',
  letterSpacing: '0.5px',
  borderBottom: '1px solid #E5E7EB',
  width: '100%',
  paddingBottom: '4px',
};

export const actionRowStyle: CSSProperties = {
  display: 'flex',
  gap: '8px',
  alignItems: 'center',
};

export const generatePdfBtnStyle: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: '6px',
  padding: '7px 14px',
  borderRadius: '6px',
  border: '1.5px solid #5A8F5A',
  background: 'transparent',
  color: '#5A8F5A',
  fontSize: '12px',
  fontWeight: 600,
  cursor: 'pointer',
  whiteSpace: 'nowrap',
};

export const downloadPdfBtnStyle: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: '6px',
  padding: '7px 14px',
  borderRadius: '6px',
  border: 'none',
  background: '#5A8F5A',
  color: 'white',
  fontSize: '12px',
  fontWeight: 600,
  cursor: 'pointer',
  whiteSpace: 'nowrap',
};

export const downloadCsvBtnStyle: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: '6px',
  padding: '7px 14px',
  borderRadius: '6px',
  border: 'none',
  background: '#5A8F5A',
  color: 'white',
  fontSize: '12px',
  fontWeight: 600,
  cursor: 'pointer',
  whiteSpace: 'nowrap',
};

export const reportInfoStyle: CSSProperties = {
  fontSize: '11px',
  color: '#6B7280',
  margin: 0,
};

export const csvNoteStyle: CSSProperties = {
  fontSize: '11px',
  color: '#6B7280',
  margin: 0,
  fontStyle: 'italic',
};

export const errorStyle: CSSProperties = {
  padding: '6px 10px',
  borderRadius: '4px',
  background: '#FEE2E2',
  color: '#DC2626',
  fontSize: '11px',
};

