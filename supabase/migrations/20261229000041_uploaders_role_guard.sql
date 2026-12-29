-- get_*_photo_uploaders are SECURITY DEFINER (they read storage.objects.owner_id) and returned the
-- uploader's name to ANY authenticated user. Require an app role (internal roles or client) to get rows.
create or replace function public.get_cleaning_photo_uploaders(photo_ids uuid[])
 returns table(photo_id uuid, uploader_name text)
 language sql
 security definer
 set search_path to 'public', 'storage'
as $function$
  select cp.id as photo_id, powner.name as uploader_name
  from public.cleaning_photo cp
  left join storage.objects o
    on o.bucket_id = 'inspection-photos'
   and o.name = cp.storage_path
  left join public.profiles powner
    on powner.id = o.owner_id::uuid
  where cp.id = any(photo_ids)
    and (select public.user_has_any_role(array['admin','supervisor','inspector','technician','analyst_sr','analyst_ss','client']));
$function$;

create or replace function public.get_hoist_photo_uploaders(photo_ids uuid[])
 returns table(photo_id uuid, uploader_name text)
 language sql
 security definer
 set search_path to 'public', 'storage'
as $function$
  select hp.id as photo_id, powner.name as uploader_name
  from public.hoist_cert_photo hp
  left join storage.objects o
    on o.bucket_id = 'inspection-photos'
   and o.name = hp.storage_path
  left join public.profiles powner
    on powner.id = o.owner_id::uuid
  where hp.id = any(photo_ids)
    and (select public.user_has_any_role(array['admin','supervisor','inspector','technician','analyst_sr','analyst_ss','client']));
$function$;

create or replace function public.get_repair_photo_uploaders(photo_ids uuid[])
 returns table(photo_id uuid, uploader_name text)
 language sql
 security definer
 set search_path to 'public', 'storage'
as $function$
  select
    rp.id as photo_id,
    -- Real uploader (storage.objects.owner_id) with fallback to the assigned technician.
    coalesce(powner.name, ptech.name) as uploader_name
  from public.repair_photo rp
  left join storage.objects o
    on o.bucket_id = 'inspection-photos'
   and o.name = rp.storage_path
  left join public.profiles powner
    on powner.id = o.owner_id::uuid
  left join public.repair r
    on r.id = rp.repair_id
  left join public.profiles ptech
    on ptech.id = r.technician_id
  where rp.id = any(photo_ids)
    and (select public.user_has_any_role(array['admin','supervisor','inspector','technician','analyst_sr','analyst_ss','client']));
$function$;
