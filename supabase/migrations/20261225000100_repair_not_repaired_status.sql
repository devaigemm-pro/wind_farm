-- Un defecto reportado como "no reparado" (repair.status = 'not_repaired', candado rojo)
-- cuenta como cerrado para el estado de la campaña: la campaña pasa a repair_done
-- cuando todas las reparaciones están 'completed' o 'not_repaired'.
-- defect.resolved NO cambia: solo 'completed' marca el defecto como resuelto.
create or replace function public.recompute_repair_campaign_status(p_quote_id uuid)
returns void
language plpgsql
security definer
as $function$
declare
  v_total int;
  v_done  int;
  v_status text;
begin
  if p_quote_id is null then
    return;
  end if;

  select count(*),
         count(*) filter (where r.status in ('completed', 'not_repaired'))
    into v_total, v_done
  from work_order wo
  left join repair r on r.work_order_id = wo.id
  where wo.quote_id = p_quote_id;

  v_status := case
    when v_total > 0 and v_done = v_total then 'repair_done'
    when v_done > 0 then 'repair_in_progress'
    else 'repair_open'
  end;

  update campaign
     set status = v_status,
         updated_at = now()
   where quote_id = p_quote_id
     and type = 'repair'
     and status is distinct from v_status;

  update defect d
     set resolved = true
    from work_order wo
    join repair r on r.work_order_id = wo.id
   where wo.defect_id = d.id
     and wo.quote_id = p_quote_id
     and r.status = 'completed'
     and d.resolved is distinct from true;

  update defect d
     set resolved = false
    from work_order wo
    left join repair r on r.work_order_id = wo.id
   where wo.defect_id = d.id
     and wo.quote_id = p_quote_id
     and (r.status is distinct from 'completed')
     and d.resolved is distinct from false;
end;
$function$;
