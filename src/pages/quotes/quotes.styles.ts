import type { CSSProperties } from 'react';
import type { QuoteStatus } from '@/types';
import { BRAND_DARK, MUTED } from '../campaign-progress/CampaignProgress.styles';

/** Matte status colors, same family as the progress screen. */
export const STATUS_COLOR: Record<QuoteStatus, string> = {
  requested: '#d08a3c',
  quoted: '#6b8fb5',
  approved: '#5a9e5a',
  rejected: '#a45a52',
};
const CHIP: Record<QuoteStatus, { bg: string; fg: string }> = {
  requested: { bg: 'rgba(208, 138, 60, 0.14)', fg: '#8a5a24' },
  quoted: { bg: 'rgba(107, 143, 181, 0.16)', fg: '#3d5f82' },
  approved: { bg: 'rgba(90, 158, 90, 0.14)', fg: BRAND_DARK },
  rejected: { bg: 'rgba(164, 90, 82, 0.12)', fg: '#7a3f39' },
};
export const quoteChip = (status: QuoteStatus): CSSProperties => ({
  display: 'inline-block',
  fontSize: 11,
  fontWeight: 600,
  padding: '2px 8px',
  borderRadius: 999,
  background: CHIP[status].bg,
  color: CHIP[status].fg,
  whiteSpace: 'nowrap',
});
export const activeCard = (color: string): CSSProperties => ({ borderColor: color, boxShadow: `0 0 0 1px ${color}` });
export const filterNote: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: 8,
  flexWrap: 'wrap',
  fontSize: 12,
  color: MUTED,
  marginBottom: 12,
};
export const actionBtn: CSSProperties = {
  padding: '5px 14px',
  background: '#5A8F5A',
  color: '#fff',
  border: 'none',
  borderRadius: 8,
  fontSize: 12,
  fontWeight: 600,
  cursor: 'pointer',
  whiteSpace: 'nowrap',
};
