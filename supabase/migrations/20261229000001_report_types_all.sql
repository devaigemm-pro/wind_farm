-- Report registry: every generated report (not only inspections/repairs) is
-- kept in public.report so /inspections/reports lists all of them.
--
-- New types (reference_id in parentheses):
--   cleaning              (campaign.id, type 'cleaning')
--   hoist_certification   (campaign.id, turbine campaign or 'hoist_certification_group') — Anexo I
--   hoist_not_certified   (same as above) — Anexo II, equipos no certificados
--   campaign_progress     (wind_farm.id) — "Informe de Avance" PDF
--   repair_history        (wind_farm.id) — "Reporte histórico de palas" PDF
--   repair_category_xlsx  (campaign.id, type 'repair') — Excel de categorías
--
-- Only the CHECK constraint changes. Existing rows already satisfy it, and the
-- SELECT / INSERT / DELETE policies on public.report don't discriminate by type.
alter table public.report drop constraint if exists report_type_check;
alter table public.report
  add constraint report_type_check
  check (type in (
    'inspection',
    'consolidated',
    'repair',
    'cleaning',
    'hoist_certification',
    'hoist_not_certified',
    'campaign_progress',
    'repair_history',
    'repair_category_xlsx'
  ));
