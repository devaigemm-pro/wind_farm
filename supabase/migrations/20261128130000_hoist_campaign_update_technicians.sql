-- Technicians could not save hoist data on the web: hoist_details (label OCR
-- runs on open), report comment/recommendation and status live in `campaign`,
-- whose UPDATE policy only allows inspector/admin/supervisor → "new row
-- violates row-level security policy for table campaign".
-- Allow the same roles that already manage hoist items/photos
-- (technician, inspector, admin, supervisor) to UPDATE hoist campaigns only.
drop policy if exists "Hoist roles can update hoist campaigns" on public.campaign;
create policy "Hoist roles can update hoist campaigns"
  on public.campaign
  for update
  to authenticated
  using (
    type in ('hoist_certification', 'hoist_certification_group')
    and get_user_role() = any (array['technician', 'inspector', 'admin', 'supervisor'])
  )
  with check (
    type in ('hoist_certification', 'hoist_certification_group')
    and get_user_role() = any (array['technician', 'inspector', 'admin', 'supervisor'])
  );
