-- SECURITY: these dashboard RPCs were SECURITY DEFINER with no access check, so they
-- bypassed the per-wind-farm RLS: a user assigned to 1 farm got data of all 7 farms
-- (e.g. analyst_sr: 1 defect via RLS, 149 via get_defects_dashboard).
-- As SECURITY INVOKER they run with the caller's RLS. Verified inside a rolled-back
-- transaction for admin/analyst_sr/inspector/supervisor: RPC counts == RLS counts.
alter function public.get_wind_farms_dashboard() security invoker;
alter function public.get_wind_farm_detail(uuid) security invoker;
alter function public.get_wind_farm_subassets(uuid) security invoker;
alter function public.get_defects_dashboard(text, integer, integer, text, text) security invoker;
