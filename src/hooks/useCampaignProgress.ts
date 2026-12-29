import { useQuery } from '@tanstack/react-query';
import { campaignProgressService } from '@/services/campaignProgress.service';

/** Wind farms with repair / cleaning / hoist campaigns (progress dashboard selector). */
export function useProgressWindFarms() {
  return useQuery({
    queryKey: ['campaign-progress', 'wind-farms'],
    queryFn: () => campaignProgressService.getWindFarms(),
    staleTime: 5 * 60 * 1000,
  });
}

/** Daily progress data of a wind farm's campaigns. Refreshes every 5 minutes. */
export function useCampaignProgress(windFarmId: string | undefined) {
  return useQuery({
    queryKey: ['campaign-progress', windFarmId],
    queryFn: () => campaignProgressService.getProgress(windFarmId!),
    enabled: !!windFarmId,
    // Revisiting / switching back to a farm shows cached data instantly.
    staleTime: 60 * 1000,
    refetchInterval: 5 * 60 * 1000,
  });
}
