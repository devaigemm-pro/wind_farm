import { describe, expect, it } from 'vitest';
import { windFarmDeleteErrorMessage } from '../windFarmDeleteError';
import { AssetServiceError } from '@/services/assets.service';

const t = (k: string) => k;

describe('windFarmDeleteErrorMessage', () => {
  it('uses the translated key for RPC_MISSING', () => {
    expect(windFarmDeleteErrorMessage(new AssetServiceError('x', 'RPC_MISSING'), t)).toBe('deleteFarm.rpcMissing');
  });
  it('maps 42501 to adminOnly', () => {
    expect(windFarmDeleteErrorMessage(new AssetServiceError('x', '42501'), t)).toBe('deleteFarm.adminOnly');
  });
  it('falls back to Error.message or the generic key', () => {
    expect(windFarmDeleteErrorMessage(new Error('boom'), t)).toBe('boom');
    expect(windFarmDeleteErrorMessage('??', t)).toBe('assetsAdmin.deleteFailed');
  });
});
