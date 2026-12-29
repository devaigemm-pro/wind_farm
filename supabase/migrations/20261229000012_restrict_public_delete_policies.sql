-- SECURITY: cleaning_photo_delete and hoist_photo_delete were `FOR DELETE TO public USING (true)`,
-- so the `anon` role (the publishable key shipped in the front) could delete rows without logging in.
-- Restrict them to signed-in users. The app always deletes as an authenticated user.
alter policy cleaning_photo_delete on public.cleaning_photo to authenticated;
alter policy hoist_photo_delete on public.hoist_cert_photo to authenticated;
-- The "techs manage ..." policies were also granted TO public; they call get_user_role(), which
-- anon can no longer execute (see 20261229000011), so restrict them to signed-in users too.
alter policy "techs manage cleaning photos" on public.cleaning_photo to authenticated;
alter policy "techs manage hoist items" on public.hoist_cert_item to authenticated;
alter policy "techs manage hoist photos" on public.hoist_cert_photo to authenticated;
