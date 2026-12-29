import { supabase } from '@/lib/supabase';
const db = supabase;
import type { WindFarm, Turbine, Blade, WindFarmDashboardRow } from '@/types';
import { DOCUMENT_MANAGER_ROLE } from '@/constants/document-managers';

// ─── Custom Error ───────────────────────────────────────────────────────────

export class AssetServiceError extends Error {
  constructor(
    message: string,
    public code?: string,
  ) {
    super(message);
    this.name = 'AssetServiceError';
  }
}

/** What delete_wind_farm_cascade removed (or would remove, on a dry run). */
export interface WindFarmDeletionSummary {
  name: string;
  dryRun: boolean;
  /** Rows per table, e.g. { turbine: 2, blade: 6, wind_farm: 1 }. */
  counts: Record<string, number>;
}

// ─── Error Handling Helpers ─────────────────────────────────────────────────

function handleMutationError(error: { code?: string; message?: string }): never {
  if (error.code === '23505') {
    throw new AssetServiceError('A wind farm with this name already exists', '23505');
  }
  if (error.code === '23503') {
    throw new AssetServiceError(
      'Cannot delete: this asset has linked inspections',
      '23503',
    );
  }
  throw error;
}

// ─── Wind Farm CRUD ─────────────────────────────────────────────────────────

async function callDeleteWindFarm(
  id: string,
  dryRun: boolean,
): Promise<WindFarmDeletionSummary> {
  const { data, error } = await db.rpc('delete_wind_farm_cascade', {
    p_wind_farm_id: id,
    p_dry_run: dryRun,
  });
  if (error) {
    // PGRST202 / 42883: the function isn't in the database yet (migration not applied).
    if (error.code === 'PGRST202' || error.code === '42883') {
      throw new AssetServiceError('Delete function is not installed in the database', 'RPC_MISSING');
    }
    if (error.code === '42501') {
      throw new AssetServiceError('Only administrators can delete wind farms', '42501');
    }
    throw new AssetServiceError(error.message ?? 'Delete failed', error.code);
  }
  const r = (data ?? {}) as { name?: string; dry_run?: boolean; counts?: Record<string, number> };
  return { name: r.name ?? '', dryRun: !!r.dry_run, counts: r.counts ?? {} };
}

export const assetsService = {
  // Wind Farms

  async getWindFarms(): Promise<WindFarm[]> {
    const { data, error } = await supabase
      .from('wind_farm')
      .select('id,name,location,latitude,longitude,created_at,updated_at,powering_date,manager_name,manager_role,country,client')
      .order('name');
    if (error) throw error;
    return data as WindFarm[];
  },

  async getWindFarm(id: string): Promise<WindFarm> {
    const { data, error } = await supabase
      .from('wind_farm')
      .select('id,name,location,latitude,longitude,created_at,updated_at,powering_date,manager_name,manager_role,country,client')
      .eq('id', id)
      .single();
    if (error) throw error;
    return data as WindFarm;
  },

  async createWindFarm(input: {
    name: string;
    location: string;
    country?: string;
    client?: string;
    latitude?: number;
    longitude?: number;
    manager_name?: string;
  }): Promise<WindFarm> {
    // Atomic create via SECURITY DEFINER RPC: inserts the wind_farm row AND the
    // creator's wind_farm_user assignment in a single transaction, then returns
    // the created row. This avoids the insert→select→assign RLS race that made a
    // plain .insert().select().single() fail with 403 (the SELECT policy needs
    // an assignment that didn't exist yet). See migration create_wind_farm().
    const { data, error } = await db.rpc('create_wind_farm', {
      p_name: input.name,
      p_location: input.location,
      p_country: input.country ?? undefined,
      p_client: input.client ?? undefined,
      p_latitude: input.latitude ?? undefined,
      p_longitude: input.longitude ?? undefined,
    });
    if (error) handleMutationError(error);

    // The RPC returns the wind_farm row (setof exposes an array; a scalar row
    // comes back as the object directly). Normalize to a single WindFarm.
    const row = (Array.isArray(data) ? data[0] : data) as WindFarm;

    // The create RPC doesn't take the document manager, so set it right after
    // (same user, same session). wind_farm.manager_name/manager_role feed the
    // signature page of the reports.
    if (input.manager_name) {
      const { data: updated, error: managerError } = await db
        .from('wind_farm')
        .update({ manager_name: input.manager_name, manager_role: DOCUMENT_MANAGER_ROLE })
        .eq('id', row.id)
        .select()
        .single();
      if (managerError) handleMutationError(managerError);
      return updated as WindFarm;
    }
    return row;
  },

  async updateWindFarm(
    id: string,
    input: Partial<{ name: string; location: string; country: string | null; client: string | null; latitude: number | null; longitude: number | null; manager_name: string | null }>,
  ): Promise<WindFarm> {
    // Picking a document manager also sets the title printed under the name.
    const payload = input.manager_name
      ? { ...input, manager_role: DOCUMENT_MANAGER_ROLE }
      : input;
    const { data, error } = await db
      .from('wind_farm')
      .update(payload)
      .eq('id', id)
      .select()
      .single();
    if (error) handleMutationError(error);
    return data as WindFarm;
  },

  /**
   * Dry run of the cascade delete: what WOULD be removed with the farm. Nothing
   * is changed (the RPC rolls its own deletes back).
   */
  async previewWindFarmDeletion(id: string): Promise<WindFarmDeletionSummary> {
    return callDeleteWindFarm(id, true);
  },

  /**
   * Permanently delete a wind farm TOGETHER WITH everything under it
   * (turbines, blades, inspections, campaigns, defects, repairs ...) in one
   * transaction, via the admin-only RPC delete_wind_farm_cascade. A plain
   * DELETE can't work: turbine/blade/inspection are ON DELETE RESTRICT.
   */
  async deleteWindFarm(id: string): Promise<WindFarmDeletionSummary> {
    return callDeleteWindFarm(id, false);
  },

  // Turbines

  async getTurbines(windFarmId: string): Promise<Turbine[]> {
    const { data, error } = await supabase
      .from('turbine')
      .select('id,wind_farm_id,name,model,created_at,updated_at,power_kw,serial_number,tower_serial_number,anticlockwise,powering_date,latitude,longitude,manufacturer')
      .eq('wind_farm_id', windFarmId)
      .order('name');
    if (error) throw error;
    return data as Turbine[];
  },

  async createTurbine(input: {
    wind_farm_id: string;
    name: string;
    model?: string;
    manufacturer?: string;
    power_kw?: number;
    serial_number?: string;
  }): Promise<Turbine> {
    const { data, error } = await supabase
      .from('turbine')
      .insert({
        wind_farm_id: input.wind_farm_id,
        name: input.name,
        model: input.model ?? null,
        manufacturer: input.manufacturer ?? null,
        power_kw: input.power_kw ?? null,
        serial_number: input.serial_number ?? null,
      })
      .select()
      .single();
    if (error) handleMutationError(error);
    return data as Turbine;
  },

  async updateTurbine(
    id: string,
    input: Partial<{
      name: string;
      model: string | null;
      manufacturer: string | null;
      power_kw: number | null;
      serial_number: string | null;
      wind_farm_id: string;
    }>,
  ): Promise<Turbine> {
    const { data, error } = await supabase
      .from('turbine')
      .update(input)
      .eq('id', id)
      .select()
      .single();
    if (error) handleMutationError(error);
    return data as Turbine;
  },

  async deleteTurbine(id: string): Promise<void> {
    const { error } = await supabase.from('turbine').delete().eq('id', id);
    if (error) handleMutationError(error);
  },

  // Blades

  async getBlades(turbineId: string): Promise<Blade[]> {
    const { data, error } = await supabase
      .from('blade')
      .select('id,turbine_id,position,serial_number,length_meters,created_at,updated_at')
      .eq('turbine_id', turbineId)
      .order('position');
    if (error) throw error;
    return data as Blade[];
  },

  async updateBlade(
    id: string,
    input: Partial<{ serial_number: string | null; length_meters: number | null }>,
  ): Promise<Blade> {
    const { data, error } = await supabase
      .from('blade')
      .update(input)
      .eq('id', id)
      .select()
      .single();
    if (error) handleMutationError(error);
    return data as Blade;
  },

  // Asset Tree (nested query)

  async getAssetTree(): Promise<WindFarm[]> {
    const { data, error } = await supabase
      .from('wind_farm')
      .select(`
        *,
        turbines:turbine(
          *,
          blades:blade(*)
        )
      `)
      .order('name');
    if (error) throw error;
    return data as WindFarm[];
  },

  // Wind Farms Dashboard (aggregated data via client-side calculation)

  async getWindFarmsDashboard(): Promise<WindFarmDashboardRow[]> {
    // Client-side aggregation using nested select — both inspection paths
    const { data: farms, error: farmError } = await supabase
      .from('wind_farm')
      .select(`
        id,
        name,
        powering_date,
        turbines:turbine(
          id,
          power_kw,
          blades:blade(
            inspections:inspection(id, created_at)
          ),
          direct_inspections:inspection!inspection_turbine_id_fkey(id, created_at)
        )
      `)
      .order('name');

    if (farmError) throw farmError;

    return ((farms as unknown) as Array<{
      id: string;
      name: string;
      powering_date: string | null;
      turbines: Array<{
        id: string;
        power_kw: number | null;
        blades: Array<{
          inspections: Array<{ id: string; created_at: string }>;
        }>;
        direct_inspections: Array<{ id: string; created_at: string }> | null;
      }> | null;
    }>).map((farm) => {
      const turbines = farm.turbines ?? [];
      // Collect from both paths and deduplicate by id
      const inspMap = new Map<string, { id: string; created_at: string }>();
      for (const t of turbines) {
        for (const b of (t.blades ?? [])) {
          for (const insp of (b.inspections ?? [])) inspMap.set(insp.id, insp);
        }
        for (const insp of (t.direct_inspections ?? [])) inspMap.set(insp.id, insp);
      }
      const allInspections = Array.from(inspMap.values());
      const oldestDate = allInspections.length > 0
        ? allInspections.reduce((min, i) => (i.created_at < min ? i.created_at : min), allInspections[0]!.created_at)
        : null;

      const totalPower = turbines.reduce((sum, t) => sum + (t.power_kw ?? 0), 0);

      return {
        id: farm.id,
        name: farm.name,
        subAssetsCount: turbines.length,
        inspectionsCount: allInspections.length,
        totalPower,
        poweringDate: farm.powering_date,
        oldestInspection: oldestDate,
      };
    });
  },
};
