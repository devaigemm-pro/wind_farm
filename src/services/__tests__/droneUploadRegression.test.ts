import { beforeEach, describe, expect, it, vi } from 'vitest';

// Regression tests for bugs found in /inspections/upload:
//  1. UNIQUE (campaign_id, blade_id, face, flight_plan_order): uploads must continue after the last order.
//  2. get_campaign_upload_progress takes `campaign_id_param` (not p_campaign_id).
const state: { lastRows: Array<{ flight_plan_order: number }>; rpcArgs: unknown; rpcName: string } = {
  lastRows: [],
  rpcArgs: null,
  rpcName: '',
};

vi.mock('@/lib/supabase', () => {
  const builder = {
    select: () => builder,
    eq: () => builder,
    order: () => builder,
    limit: () => Promise.resolve({ data: state.lastRows, error: null }),
  };
  return {
    supabase: {
      from: () => builder,
      rpc: (name: string, args: unknown) => {
        state.rpcName = name;
        state.rpcArgs = args;
        return Promise.resolve({ data: [], error: null });
      },
      storage: { from: () => ({ upload: vi.fn() }) },
    },
  };
});

import { droneUploadService } from '../drone-upload.service';

describe('droneUploadService regressions', () => {
  beforeEach(() => {
    state.lastRows = [];
    state.rpcArgs = null;
    state.rpcName = '';
  });

  it('getNextFlightPlanOrder continues after the highest stored order', async () => {
    state.lastRows = [{ flight_plan_order: 20 }];
    expect(await droneUploadService.getNextFlightPlanOrder('c', 'b', 'leading_edge')).toBe(21);
  });

  it('getNextFlightPlanOrder starts at 0 when the face has no photos', async () => {
    state.lastRows = [];
    expect(await droneUploadService.getNextFlightPlanOrder('c', 'b', 'leading_edge')).toBe(0);
  });

  it('getUploadProgress calls the RPC with campaign_id_param', async () => {
    await droneUploadService.getUploadProgress('camp-1');
    expect(state.rpcName).toBe('get_campaign_upload_progress');
    expect(state.rpcArgs).toEqual({ campaign_id_param: 'camp-1' });
  });
});
