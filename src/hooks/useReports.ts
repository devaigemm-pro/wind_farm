import { useQuery } from '@tanstack/react-query';
import { reportsService } from '@/services/reports.service';

export function useReports() {
  return useQuery({
    queryKey: ['reports'],
    queryFn: () => reportsService.listReports(),
  });
}

/**
 * Every report of the registry (inspections + repair, cleaning, hoist, ...).
 * Refetched on every visit so a report generated on another screen shows up.
 */
export function useAllReports() {
  return useQuery({
    queryKey: ['reports-registry'],
    queryFn: () => reportsService.listAllReports(),
    staleTime: 0,
  });
}

export function useFinalizedInspections() {
  return useQuery({
    queryKey: ['finalized-inspections'],
    queryFn: () => reportsService.listFinalizedInspections(),
  });
}
