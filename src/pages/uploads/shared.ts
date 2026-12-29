import type { CampaignStatus } from '@/types';
import type { BadgeVariant } from '@/components/atoms';

/**
 * Upload sync status derived from campaign.status:
 *  - 'awaiting_photos'          → sync still in progress (photos still arriving)
 *  - any other status           → upload finished
 */
export type SyncState = 'in_progress' | 'uploaded';

export function syncStateFor(status: CampaignStatus): SyncState {
  return status === 'awaiting_photos' ? 'in_progress' : 'uploaded';
}

export const SYNC_STATE_BADGE_MAP: Record<SyncState, BadgeVariant> = {
  in_progress: 'warning',
  uploaded: 'success',
};

export type TabId = 'photos' | 'defects' | 'turbines';

// ─── Shared styles ──────────────────────────────────────────────────────────
