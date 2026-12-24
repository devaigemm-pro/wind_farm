-- Índices en FKs usadas como filtro/join que no tenían índice (auditoría de performance).
-- Idempotente y tolerante: omite tablas/columnas que no existan en el entorno.
do $$
declare
  r record;
begin
  for r in
    select * from (values
      ('inspection_photo','inspection_id'),
      ('inspection_photo','defect_id'),
      ('hoist_cert_photo','hoist_item_id'),
      ('turbine','wind_farm_id'),
      ('repair','defect_id'),
      ('repair','turbine_id'),
      ('repair','assigned_technician_id'),
      ('work_order','quote_item_id')
    ) as t(tbl, col)
  loop
    if exists (
      select 1 from information_schema.columns
      where table_schema = 'public' and table_name = r.tbl and column_name = r.col
    ) then
      execute format('create index if not exists %I on public.%I (%I)',
        'idx_' || r.tbl || '_' || r.col, r.tbl, r.col);
    end if;
  end loop;
end $$;
