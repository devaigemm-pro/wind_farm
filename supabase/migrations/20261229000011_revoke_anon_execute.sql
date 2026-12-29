-- Advisor 0028: SECURITY DEFINER functions in public were executable by `anon`
-- (via the default PUBLIC grant). None of them is meant for signed-out users:
-- the shared-link page reads tables under its own RLS, not these RPCs.
-- Revoke from PUBLIC/anon and keep authenticated + service_role.
do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as sig
    from pg_proc p
    where p.pronamespace = 'public'::regnamespace
      and p.prokind = 'f'
      and p.prosecdef
      and has_function_privilege('anon', p.oid, 'execute')
  loop
    execute format('revoke execute on function %s from public, anon', f.sig);
    execute format('grant execute on function %s to authenticated, service_role', f.sig);
  end loop;
end $$;
