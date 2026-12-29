-- S4: SECURITY DEFINER RPCs executable by any authenticated user (incl. `client`) without role checks.
-- STAFF = admin, supervisor, inspector, technician, analyst_sr, analyst_ss (same as the defect UPDATE policy).

-- 1) toggle_defect_resolved: same rule as the defect UPDATE policy (STAFF). auth.uid() IS NULL = service/trigger context.
create or replace function public.toggle_defect_resolved(p_defect_id uuid, p_resolved boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is not null
     and not public.user_has_any_role(array['admin','supervisor','inspector','technician','analyst_sr','analyst_ss']) then
    raise exception 'insufficient_privilege' using errcode = '42501';
  end if;
  update public.defect set resolved = p_resolved, updated_at = now() where id = p_defect_id;
end;
$$;

-- 2) recompute_campaign_defect_numbers: keep the existing body as an internal impl (not callable by clients)
--    and expose a guarded wrapper under the original name.
do $$
begin
  if to_regprocedure('public._recompute_campaign_defect_numbers_impl(uuid)') is null then
    alter function public.recompute_campaign_defect_numbers(uuid) rename to _recompute_campaign_defect_numbers_impl;
  end if;
end $$;

create or replace function public.recompute_campaign_defect_numbers(p_campaign_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is not null
     and not public.user_has_any_role(array['admin','supervisor','inspector','technician','analyst_sr','analyst_ss']) then
    raise exception 'insufficient_privilege' using errcode = '42501';
  end if;
  perform public._recompute_campaign_defect_numbers_impl(p_campaign_id);
end;
$$;

revoke execute on function public._recompute_campaign_defect_numbers_impl(uuid) from public, anon, authenticated;
grant execute on function public._recompute_campaign_defect_numbers_impl(uuid) to service_role;
revoke execute on function public.recompute_campaign_defect_numbers(uuid) from public, anon;
grant execute on function public.recompute_campaign_defect_numbers(uuid) to authenticated, service_role;

-- 3) recompute_repair_campaign_status is only called by trg_repair_recompute_campaign (SECURITY DEFINER trigger):
--    no client needs EXECUTE.
revoke execute on function public.recompute_repair_campaign_status(uuid) from public, anon, authenticated;
grant execute on function public.recompute_repair_campaign_status(uuid) to service_role;

-- 4) get_campaign_photo_stats is not used by the web or the mobile app.
revoke execute on function public.get_campaign_photo_stats(uuid) from public, anon, authenticated;
grant execute on function public.get_campaign_photo_stats(uuid) to service_role;

-- 5) Read RPCs that only read RLS-protected tables: run with the caller's rights.
alter function public.get_campaign_upload_progress(uuid) security invoker;
alter function public.get_repair_photos_by_stage(uuid) security invoker;
alter function public.get_repairs_for_quote(uuid) security invoker;
