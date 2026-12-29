import { describe, expect, it, vi } from 'vitest';

const upload = vi.fn().mockResolvedValue({ error: null });
const single = vi.fn().mockResolvedValue({ data: null, error: { message: 'stop', code: 'X' } });
vi.mock('@/lib/supabase', () => ({
  supabase: {
    storage: { from: () => ({ upload }) },
    from: () => ({ insert: () => ({ select: () => ({ single }) }) }),
  },
}));

import { droneUploadService } from '../drone-upload.service';

describe('droneUploadService.uploadPhoto storage key', () => {
  it('sanitizes spaces and U+202F from macOS screenshot names', async () => {
    const file = new File(['x'], 'Screenshot 2026-12-28 at 2.02.07\u202fPM.png', { type: 'image/png' });
    await droneUploadService
      .uploadPhoto(file, {
        campaignId: 'c', bladeId: 'b', face: 'leading_edge', radialPosition: 0,
        flightPlanOrder: 21, filename: file.name, capturedAt: '2026-01-01T00:00:00Z', metadata: {},
      })
      .catch(() => undefined);
    const key = upload.mock.calls[0]![0] as string;
    expect(key).toBe('c/b/leading_edge/21_Screenshot_2026-12-28_at_2.02.07_PM.png');
    expect(/^[\w./-]+$/.test(key)).toBe(true);
  });
});
