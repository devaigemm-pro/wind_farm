-- Fixes from Supabase Security/Performance Advisors (2026-12-29).
-- 1) security_invoker on repair_photos_detailed (view ran with owner rights, bypassing RLS)
-- 2) fixed search_path on public functions flagged as mutable
-- 3) wrap auth.uid() in (select ...) in flagged RLS policies so it is evaluated once per query (initplan)

do $$
begin
  if to_regclass('public.repair_photos_detailed') is not null then
    execute 'alter view public.repair_photos_detailed set (security_invoker = true)';
  end if;
end $$;

do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as sig
    from pg_proc p
    where p.pronamespace = 'public'::regnamespace
      and p.prokind = 'f'
      and p.proname in (
        'get_cleaning_photos_by_zone','get_hoist_cert_items','get_wind_farms_dashboard',
        'get_wind_farm_detail','get_wind_farm_subassets','toggle_defect_resolved',
        'transition_inspection_to_report','transition_inspection_to_annotate',
        'transition_inspection_to_analyze','transition_inspection_to_inspect',
        'update_flight_config_updated_at','get_campaign_upload_progress',
        'get_campaign_photo_stats','get_upload_records','touch_updated_at',
        'trg_repair_recompute_campaign','recompute_repair_campaign_status',
        'get_defects_dashboard')
      and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')
  loop
    execute format('alter function %s set search_path = public, pg_temp', f.sig);
  end loop;
end $$;

do $$
declare p record; new_qual text; new_check text; stmt text;
begin
  for p in
    select schemaname, tablename, policyname, qual, with_check
    from pg_policies
    where schemaname = 'public'
      and ((qual ~ 'auth\.(uid|role|jwt)\(\)' ) or (with_check ~ 'auth\.(uid|role|jwt)\(\)'))
  loop
    new_qual  := regexp_replace(p.qual,       '(?<!select )auth\.(uid|role|jwt)\(\)', '(select auth.\1())', 'gi');
    new_check := regexp_replace(p.with_check, '(?<!select )auth\.(uid|role|jwt)\(\)', '(select auth.\1())', 'gi');
    if new_qual is not distinct from p.qual and new_check is not distinct from p.with_check then continue; end if;
    stmt := format('alter policy %I on %I.%I', p.policyname, p.schemaname, p.tablename);
    if new_qual is not null then stmt := stmt || ' using (' || new_qual || ')'; end if;
    if new_check is not null then stmt := stmt || ' with check (' || new_check || ')'; end if;
    execute stmt;
  end loop;
end $$;
