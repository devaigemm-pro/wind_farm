-- Reports bucket: allow regenerating and cleaning up report files.
--
-- ROOT CAUSE: storage.objects only had INSERT and SELECT policies for the
-- 'reports' bucket. Regenerating a report uploads with upsert=true to the same
-- path (needs UPDATE) after trying to remove the previous file (needs DELETE).
-- Both were denied, so every regeneration failed and the `report` row was saved
-- with a 'pending/...' placeholder path that has no file → "No se encontró el
-- archivo del reporte" in /inspections/reports.
drop policy if exists "Authenticated users can update reports" on storage.objects;
create policy "Authenticated users can update reports"
  on storage.objects for update
  to authenticated
  using (bucket_id = 'reports')
  with check (bucket_id = 'reports');

drop policy if exists "Authenticated users can delete reports" on storage.objects;
create policy "Authenticated users can delete reports"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'reports');

-- Backfill: point placeholder rows to the file that really exists in the bucket
-- (the first successful upload of that repair report, same filename).
update public.report r
set storage_path = 'repair/' || substring(r.storage_path from length('pending/') + 1)
where r.type = 'repair'
  and r.storage_path like 'pending/%'
  and exists (
    select 1 from storage.objects o
    where o.bucket_id = 'reports'
      and o.name = 'repair/' || substring(r.storage_path from length('pending/') + 1)
  );
