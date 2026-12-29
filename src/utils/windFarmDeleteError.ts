import { AssetServiceError } from '@/services/assets.service';

/** Readable message for an error thrown by the wind farm delete/preview calls. */
export function windFarmDeleteErrorMessage(err: unknown, t: (key: string) => string): string {
  if (err instanceof AssetServiceError) {
    if (err.code === 'RPC_MISSING') return t('deleteFarm.rpcMissing');
    if (err.code === '42501') return t('deleteFarm.adminOnly');
    return err.message;
  }
  return err instanceof Error ? err.message : t('assetsAdmin.deleteFailed');
}
