-- P1: replace write policies with condition `true` (any authenticated user) by role-based ones.
-- Roles: STAFF = internal roles (excludes client); ANALYSIS = STAFF minus technician; LEAD = admin, supervisor.
-- Writes (INSERT/UPDATE) -> STAFF; deletes -> narrower. Reads are NOT changed.
-- Approved matrix: docs/MATRIZ-PERMISOS.md. Idempotent (drop if exists + create).

-- annotation / comments
drop policy if exists "Authenticated users can create annotations" on public.annotation;
drop policy if exists "Authenticated users can update annotations" on public.annotation;
drop policy if exists "Authenticated users can delete annotations" on public.annotation;
drop policy if exists "annotation_staff_insert" on public.annotation;
create policy "annotation_staff_insert" on public.annotation as permissive for INSERT to authenticated with check ((select public.user_has_any_role(ARRAY['admin','supervisor','inspector','technician','analyst_sr','analyst_ss'])));
drop policy if exists "annotation_staff_update" on public.annotation;
create policy "annotation_staff_update" on public.annotation as permissive for UPDATE to authenticated using ((select public.user_has_any_role(ARRAY['admin','supervisor','inspector','technician','analyst_sr','analyst_ss']))) with check ((select public.user_has_any_role(ARRAY['admin','supervisor','inspector','technician','analyst_sr','analyst_ss'])));
drop policy if exists "annotation_staff_delete" on public.annotation;
create policy "annotation_staff_delete" on public.annotation as permissive for DELETE to authenticated using ((select public.user_has_any_role(ARRAY['admin','supervisor','inspector','analyst_sr','analyst_ss'])));
drop policy if exists "Authenticated users can insert annotation comments" on public.annotation_comment;
drop policy if exists "Authenticated users can delete annotation comments" on public.annotation_comment;
drop policy if exists "annotation_comment_insert" on public.annotation_comment;
create policy "annotation_comment_insert" on public.annotation_comment as permissive for INSERT to authenticated with check ((select public.user_has_any_role(ARRAY['admin','supervisor','inspector','technician','analyst_sr','analyst_ss'])));
drop policy if exists "annotation_comment_delete" on public.annotation_comment;
create policy "annotation_comment_delete" on public.annotation_comment as permissive for DELETE to authenticated using ((select public.user_has_any_role(ARRAY['admin','supervisor','inspector','analyst_sr','analyst_ss'])));
-- defect
drop policy if exists "Authenticated users can create defects" on public.defect;
drop policy if exists "Authenticated users can update defects" on public.defect;
drop policy if exists "Authenticated users can update defect resolved status" on public.defect;
drop policy if exists "Authenticated users can delete defects" on public.defect;
drop policy if exists "defect_staff_insert" on public.defect;
create policy "defect_staff_insert" on public.defect as permissive for INSERT to authenticated with check ((select public.user_has_any_role(ARRAY['admin','supervisor','inspector','technician','analyst_sr','analyst_ss'])));
drop policy if exists "defect_staff_update" on public.defect;
create policy "defect_staff_update" on public.defect as permissive for UPDATE to authenticated using ((select public.user_has_any_role(ARRAY['admin','supervisor','inspector','technician','analyst_sr','analyst_ss']))) with check ((select public.user_has_any_role(ARRAY['admin','supervisor','inspector','technician','analyst_sr','analyst_ss'])));
drop policy if exists "defect_staff_delete" on public.defect;
create policy "defect_staff_delete" on public.defect as permissive for DELETE to authenticated using ((select public.user_has_any_role(ARRAY['admin','supervisor','inspector','analyst_sr','analyst_ss'])));
drop policy if exists "Authenticated users can delete defect comments" on public.defect_comment;
drop policy if exists "defect_comment_delete" on public.defect_comment;
create policy "defect_comment_delete" on public.defect_comment as permissive for DELETE to authenticated using ((select public.user_has_any_role(ARRAY['admin','supervisor','inspector','analyst_sr','analyst_ss'])));
drop policy if exists "Authenticated users can insert defect imports" on public.defect_import;
drop policy if exists "defect_import_insert" on public.defect_import;
create policy "defect_import_insert" on public.defect_import as permissive for INSERT to authenticated with check ((select public.user_has_any_role(ARRAY['admin','supervisor','inspector','technician','analyst_sr','analyst_ss'])));
drop policy if exists "Authenticated users can insert defect import rows" on public.defect_import_row;
drop policy if exists "defect_import_row_insert" on public.defect_import_row;
create policy "defect_import_row_insert" on public.defect_import_row as permissive for INSERT to authenticated with check ((select public.user_has_any_role(ARRAY['admin','supervisor','inspector','technician','analyst_sr','analyst_ss'])));
-- inspection
drop policy if exists "Any authenticated user can update inspection stage" on public.inspection;
drop policy if exists "Authenticated users can update vertical_blade" on public.inspection;
drop policy if exists "inspection_staff_update" on public.inspection;
create policy "inspection_staff_update" on public.inspection as permissive for UPDATE to authenticated using ((select public.user_has_any_role(ARRAY['admin','supervisor','inspector','technician','analyst_sr','analyst_ss']))) with check ((select public.user_has_any_role(ARRAY['admin','supervisor','inspector','technician','analyst_sr','analyst_ss'])));
-- inspection_photo (ALL true + INSERT true replaced)
drop policy if exists "Supervisors and admins can manage inspection photos" on public.inspection_photo;
drop policy if exists "Authenticated users can insert inspection photos" on public.inspection_photo;
drop policy if exists "inspection_photo_staff_insert" on public.inspection_photo;
create policy "inspection_photo_staff_insert" on public.inspection_photo as permissive for INSERT to authenticated with check ((select public.user_has_any_role(ARRAY['admin','supervisor','inspector','technician','analyst_sr','analyst_ss'])));
drop policy if exists "inspection_photo_staff_update" on public.inspection_photo;
create policy "inspection_photo_staff_update" on public.inspection_photo as permissive for UPDATE to authenticated using ((select public.user_has_any_role(ARRAY['admin','supervisor','inspector','technician','analyst_sr','analyst_ss']))) with check ((select public.user_has_any_role(ARRAY['admin','supervisor','inspector','technician','analyst_sr','analyst_ss'])));
drop policy if exists "inspection_photo_staff_delete" on public.inspection_photo;
create policy "inspection_photo_staff_delete" on public.inspection_photo as permissive for DELETE to authenticated using ((select public.user_has_any_role(ARRAY['admin','supervisor','inspector'])));
-- asset_document / campaign (ALL replaced; their SELECT policies are separate and unchanged)
drop policy if exists "Supervisors and admins can manage asset documents" on public.asset_document;
drop policy if exists "asset_document_lead_insert" on public.asset_document;
create policy "asset_document_lead_insert" on public.asset_document as permissive for INSERT to authenticated with check ((select public.user_has_any_role(ARRAY['admin','supervisor'])));
drop policy if exists "asset_document_lead_update" on public.asset_document;
create policy "asset_document_lead_update" on public.asset_document as permissive for UPDATE to authenticated using ((select public.user_has_any_role(ARRAY['admin','supervisor']))) with check ((select public.user_has_any_role(ARRAY['admin','supervisor'])));
drop policy if exists "asset_document_lead_delete" on public.asset_document;
create policy "asset_document_lead_delete" on public.asset_document as permissive for DELETE to authenticated using ((select public.user_has_any_role(ARRAY['admin','supervisor'])));
drop policy if exists "Supervisors and admins can manage campaigns" on public.campaign;
drop policy if exists "campaign_lead_insert" on public.campaign;
create policy "campaign_lead_insert" on public.campaign as permissive for INSERT to authenticated with check ((select public.user_has_any_role(ARRAY['admin','supervisor'])));
drop policy if exists "campaign_lead_update" on public.campaign;
create policy "campaign_lead_update" on public.campaign as permissive for UPDATE to authenticated using ((select public.user_has_any_role(ARRAY['admin','supervisor']))) with check ((select public.user_has_any_role(ARRAY['admin','supervisor'])));
drop policy if exists "campaign_lead_delete" on public.campaign;
create policy "campaign_lead_delete" on public.campaign as permissive for DELETE to authenticated using ((select public.user_has_any_role(ARRAY['admin','supervisor'])));
-- quotes (client may request/respond)
drop policy if exists "quote_insert" on public.quote;
drop policy if exists "quote_update" on public.quote;
drop policy if exists "quote_delete" on public.quote;
drop policy if exists "quote_roles_insert" on public.quote;
create policy "quote_roles_insert" on public.quote as permissive for INSERT to authenticated with check ((select public.user_has_any_role(ARRAY['admin','supervisor','inspector','technician','analyst_sr','analyst_ss','client'])));
drop policy if exists "quote_roles_update" on public.quote;
create policy "quote_roles_update" on public.quote as permissive for UPDATE to authenticated using ((select public.user_has_any_role(ARRAY['admin','supervisor','inspector','technician','analyst_sr','analyst_ss','client']))) with check ((select public.user_has_any_role(ARRAY['admin','supervisor','inspector','technician','analyst_sr','analyst_ss','client'])));
drop policy if exists "quote_roles_delete" on public.quote;
create policy "quote_roles_delete" on public.quote as permissive for DELETE to authenticated using ((select public.user_has_any_role(ARRAY['admin','supervisor'])));
drop policy if exists "quote_item_insert" on public.quote_item;
drop policy if exists "quote_item_update" on public.quote_item;
drop policy if exists "quote_item_delete" on public.quote_item;
drop policy if exists "quote_item_roles_insert" on public.quote_item;
create policy "quote_item_roles_insert" on public.quote_item as permissive for INSERT to authenticated with check ((select public.user_has_any_role(ARRAY['admin','supervisor','inspector','technician','analyst_sr','analyst_ss'])));
drop policy if exists "quote_item_roles_update" on public.quote_item;
create policy "quote_item_roles_update" on public.quote_item as permissive for UPDATE to authenticated using ((select public.user_has_any_role(ARRAY['admin','supervisor','inspector','technician','analyst_sr','analyst_ss']))) with check ((select public.user_has_any_role(ARRAY['admin','supervisor','inspector','technician','analyst_sr','analyst_ss'])));
drop policy if exists "quote_item_roles_delete" on public.quote_item;
create policy "quote_item_roles_delete" on public.quote_item as permissive for DELETE to authenticated using ((select public.user_has_any_role(ARRAY['admin','supervisor'])));
drop policy if exists "work_order_insert" on public.work_order;
drop policy if exists "work_order_update" on public.work_order;
drop policy if exists "work_order_delete" on public.work_order;
drop policy if exists "work_order_roles_insert" on public.work_order;
create policy "work_order_roles_insert" on public.work_order as permissive for INSERT to authenticated with check ((select public.user_has_any_role(ARRAY['admin','supervisor','inspector','technician','analyst_sr','analyst_ss'])));
drop policy if exists "work_order_roles_update" on public.work_order;
create policy "work_order_roles_update" on public.work_order as permissive for UPDATE to authenticated using ((select public.user_has_any_role(ARRAY['admin','supervisor','inspector','technician','analyst_sr','analyst_ss']))) with check ((select public.user_has_any_role(ARRAY['admin','supervisor','inspector','technician','analyst_sr','analyst_ss'])));
drop policy if exists "work_order_roles_delete" on public.work_order;
create policy "work_order_roles_delete" on public.work_order as permissive for DELETE to authenticated using ((select public.user_has_any_role(ARRAY['admin','supervisor'])));
-- repair / repair_stage: keep field write access, restrict delete to LEAD (techs manage ALL replaced)
drop policy if exists "techs manage repairs" on public.repair;
drop policy if exists "repair_delete" on public.repair;
drop policy if exists "repair_field_insert" on public.repair;
create policy "repair_field_insert" on public.repair as permissive for INSERT to authenticated with check ((select public.user_has_any_role(ARRAY['technician','inspector','admin','supervisor'])));
drop policy if exists "repair_field_update" on public.repair;
create policy "repair_field_update" on public.repair as permissive for UPDATE to authenticated using ((select public.user_has_any_role(ARRAY['technician','inspector','admin','supervisor']))) with check ((select public.user_has_any_role(ARRAY['technician','inspector','admin','supervisor'])));
drop policy if exists "repair_field_delete" on public.repair;
create policy "repair_field_delete" on public.repair as permissive for DELETE to authenticated using ((select public.user_has_any_role(ARRAY['admin','supervisor'])));
drop policy if exists "techs manage repair stages" on public.repair_stage;
drop policy if exists "repair_stage_delete" on public.repair_stage;
drop policy if exists "repair_stage_field_insert" on public.repair_stage;
create policy "repair_stage_field_insert" on public.repair_stage as permissive for INSERT to authenticated with check ((select public.user_has_any_role(ARRAY['technician','inspector','admin','supervisor'])));
drop policy if exists "repair_stage_field_update" on public.repair_stage;
create policy "repair_stage_field_update" on public.repair_stage as permissive for UPDATE to authenticated using ((select public.user_has_any_role(ARRAY['technician','inspector','admin','supervisor']))) with check ((select public.user_has_any_role(ARRAY['technician','inspector','admin','supervisor'])));
drop policy if exists "repair_stage_field_delete" on public.repair_stage;
create policy "repair_stage_field_delete" on public.repair_stage as permissive for DELETE to authenticated using ((select public.user_has_any_role(ARRAY['admin','supervisor'])));
-- photos: the open *_delete policies are redundant; the existing "techs manage ..." ALL policies already allow delete to technician/inspector/admin/supervisor
drop policy if exists "repair_photo_delete" on public.repair_photo;
drop policy if exists "cleaning_photo_delete" on public.cleaning_photo;
drop policy if exists "hoist_photo_delete" on public.hoist_cert_photo;
-- report (regeneration deletes/updates previous report rows: any internal role)
drop policy if exists "Authenticated users can update reports" on public.report;
drop policy if exists "Authenticated users can delete reports" on public.report;
drop policy if exists "report_delete" on public.report;
drop policy if exists "report_staff_update" on public.report;
create policy "report_staff_update" on public.report as permissive for UPDATE to authenticated using ((select public.user_has_any_role(ARRAY['admin','supervisor','inspector','technician','analyst_sr','analyst_ss']))) with check ((select public.user_has_any_role(ARRAY['admin','supervisor','inspector','technician','analyst_sr','analyst_ss'])));
drop policy if exists "report_staff_delete" on public.report;
create policy "report_staff_delete" on public.report as permissive for DELETE to authenticated using ((select public.user_has_any_role(ARRAY['admin','supervisor','inspector','technician','analyst_sr','analyst_ss'])));
