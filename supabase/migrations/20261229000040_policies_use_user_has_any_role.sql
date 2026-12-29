-- get_user_role() returns ONE role (select ... limit 1, no ORDER BY) even when the user has several
-- (e.g. admin + technician), so a policy using it could grant or deny depending on physical row order.
-- Rewrite every public policy that uses `get_user_role() = ANY (ARRAY[...])` to the order-independent
-- `user_has_any_role(ARRAY[...])`. Same role lists; multi-role users now get the union of their roles.
do $$
declare
  p record;
  pat constant text := 'get_user_role\(\)\s*=\s*ANY\s*\(\s*(ARRAY\[[^\]]*\])\s*\)';
  new_qual text;
  new_check text;
  stmt text;
begin
  for p in
    select schemaname, tablename, policyname, qual, with_check
    from pg_policies
    where schemaname = 'public'
      and (coalesce(qual, '') ~ 'get_user_role' or coalesce(with_check, '') ~ 'get_user_role')
  loop
    new_qual  := case when p.qual is null then null
                 else regexp_replace(p.qual, pat, '(select public.user_has_any_role(\1))', 'g') end;
    new_check := case when p.with_check is null then null
                 else regexp_replace(p.with_check, pat, '(select public.user_has_any_role(\1))', 'g') end;
    if coalesce(new_qual, '') ~ 'get_user_role' or coalesce(new_check, '') ~ 'get_user_role' then
      raise exception 'policy % on % still uses get_user_role() after rewrite', p.policyname, p.tablename;
    end if;
    stmt := format('alter policy %I on %I.%I', p.policyname, p.schemaname, p.tablename);
    if new_qual is not null then stmt := stmt || ' using (' || new_qual || ')'; end if;
    if new_check is not null then stmt := stmt || ' with check (' || new_check || ')'; end if;
    execute stmt;
  end loop;
end $$;
