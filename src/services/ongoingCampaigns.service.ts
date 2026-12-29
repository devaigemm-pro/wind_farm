import { supabase } from '@/lib/supabase';

// Generated types don't cover every campaign column (hoist_*, parent_campaign_id).
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;

/** Campaign kinds shown in /inspections/ongoing besides the inspection board. */
export type OngoingCampaignKind = 'repair' | 'cleaning' | 'hoist';

/** Status columns of every campaign kind, in board order. */
export const CAMPAIGN_STATUS_COLUMNS: Record<OngoingCampaignKind, string[]> = {
  repair: ['repair_open', 'repair_in_progress', 'repair_done'],
  cleaning: ['cleaning_open', 'cleaning_in_progress', 'cleaning_done'],
  hoist: ['hoist_open', 'hoist_in_progress', 'hoist_done'],
};

export interface OngoingCampaignItem {
  id: string;
  kind: OngoingCampaignKind;
  name: string;
  status: string;
  turbineName: string | null;
  createdAt: string | null;
  /** Hoist groups: certified turbines / total turbines. */
  turbinesDone?: number;
  turbinesTotal?: number;
  link: string;
}

export interface OngoingCampaignFarmGroup {
  windFarmId: string;
  windFarmName: string;
  items: OngoingCampaignItem[];
}

/** kind → status → farm groups */
export type OngoingCampaignBoard = Record<
  OngoingCampaignKind,
  Record<string, OngoingCampaignFarmGroup[]>
>;

type Rec = Record<string, unknown>;

/** Same rule as HoistCampaignGroup: all done → done, any started → in progress. */
function hoistGroupStatus(children: string[], fallback: string): string {
  if (children.length === 0) return fallback;
  if (children.every((s) => s === 'hoist_done')) return 'hoist_done';
  if (children.some((s) => s !== 'hoist_open')) return 'hoist_in_progress';
  return 'hoist_open';
}

export const ongoingCampaignsService = {
  async getBoard(): Promise<OngoingCampaignBoard> {
    const { data, error } = await db
      .from('campaign')
      .select(
        'id, name, type, status, created_at, wind_farm_id, parent_campaign_id, turbine:turbine_id ( name ), wind_farm:wind_farm_id ( id, name )',
      )
      .in('type', ['repair', 'cleaning', 'hoist_certification', 'hoist_certification_group'])
      .order('created_at', { ascending: false });
    if (error) throw error;
    const rows = (data as Rec[]) ?? [];

    // Child turbine campaigns of each hoist group (status per turbine).
    const childStatuses = new Map<string, string[]>();
    for (const r of rows) {
      const parent = r.parent_campaign_id as string | null;
      if (r.type === 'hoist_certification' && parent) {
        const list = childStatuses.get(parent) ?? [];
        list.push((r.status as string) ?? 'hoist_open');
        childStatuses.set(parent, list);
      }
    }

    const board: OngoingCampaignBoard = { repair: {}, cleaning: {}, hoist: {} };
    for (const kind of Object.keys(CAMPAIGN_STATUS_COLUMNS) as OngoingCampaignKind[]) {
      for (const s of CAMPAIGN_STATUS_COLUMNS[kind]) board[kind][s] = [];
    }

    for (const r of rows) {
      const type = r.type as string;
      // Turbine campaigns inside a group are shown through their group card.
      if (type === 'hoist_certification' && r.parent_campaign_id) continue;

      const id = r.id as string;
      let item: OngoingCampaignItem;
      if (type === 'repair' || type === 'cleaning') {
        const kind = type as OngoingCampaignKind;
        item = {
          id,
          kind,
          name: (r.name as string) ?? '',
          status: (r.status as string) || CAMPAIGN_STATUS_COLUMNS[kind][0]!,
          turbineName: ((r.turbine as Rec | null)?.name as string) ?? null,
          createdAt: (r.created_at as string) ?? null,
          link: kind === 'repair' ? `/repairs/${id}` : `/cleaning/${id}`,
        };
      } else {
        const isGroup = type === 'hoist_certification_group';
        const children = isGroup ? childStatuses.get(id) ?? [] : [];
        item = {
          id,
          kind: 'hoist',
          name: (r.name as string) ?? '',
          status: isGroup
            ? hoistGroupStatus(children, (r.status as string) || 'hoist_open')
            : (r.status as string) || 'hoist_open',
          turbineName: ((r.turbine as Rec | null)?.name as string) ?? null,
          createdAt: (r.created_at as string) ?? null,
          turbinesDone: isGroup ? children.filter((s) => s === 'hoist_done').length : undefined,
          turbinesTotal: isGroup ? children.length : undefined,
          link: isGroup ? `/hoist-certification/campaign/${id}` : `/hoist-certification/${id}`,
        };
      }

      const columns = board[item.kind];
      const groups = columns[item.status];
      if (!groups) continue; // unknown status: never break the board
      const wf = (r.wind_farm as Rec | null) ?? null;
      const wfId = (wf?.id as string) ?? (r.wind_farm_id as string) ?? 'unknown';
      let group = groups.find((g) => g.windFarmId === wfId);
      if (!group) {
        group = { windFarmId: wfId, windFarmName: (wf?.name as string) ?? '—', items: [] };
        groups.push(group);
      }
      group.items.push(item);
    }

    for (const kind of Object.keys(board) as OngoingCampaignKind[]) {
      for (const groups of Object.values(board[kind])) {
        groups.sort((a, b) => a.windFarmName.localeCompare(b.windFarmName));
      }
    }
    return board;
  },
};
