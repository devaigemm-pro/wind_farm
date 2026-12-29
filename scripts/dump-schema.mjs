#!/usr/bin/env node
// Generates supabase/schema_snapshot.sql (reference DDL of the linked project's
// public schema) WITHOUT Docker/pg_dump, by reading the Postgres catalog through
// `supabase db query --linked`. Needs SUPABASE_ACCESS_TOKEN (see .env.production.local).
// Usage: set -a; . ./.env.production.local; set +a; node scripts/dump-schema.mjs
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';

function q(sql) {
  const out = execFileSync('supabase', ['db', 'query', '--linked', '-o', 'json', sql], {
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
  return JSON.parse(out.slice(out.indexOf('['), out.lastIndexOf(']') + 1));
}

const parts = ['-- Reference snapshot of schema "public". NOT a migration.', `-- Generated ${new Date().toISOString()} by scripts/dump-schema.mjs`, ''];

const tables = q(`select c.relname as t, c.relrowsecurity as rls,
  (select string_agg(format('  %I %s%s%s', a.attname, format_type(a.atttypid, a.atttypmod),
      case when a.attnotnull then ' not null' else '' end,
      case when d.adbin is not null then ' default ' || pg_get_expr(d.adbin, d.adrelid) else '' end), E',\n' order by a.attnum)
   from pg_attribute a left join pg_attrdef d on d.adrelid=a.attrelid and d.adnum=a.attnum
   where a.attrelid=c.oid and a.attnum>0 and not a.attisdropped) as cols
  from pg_class c join pg_namespace n on n.oid=c.relnamespace
  where n.nspname='public' and c.relkind in ('r','p') order by 1`);
for (const t of tables) {
  parts.push(`create table public.${t.t} (\n${t.cols}\n);`);
  if (t.rls) parts.push(`alter table public.${t.t} enable row level security;`);
}

const cons = q(`select conrelid::regclass::text as t, conname, pg_get_constraintdef(oid) as def
  from pg_constraint where connamespace='public'::regnamespace order by contype='f', conrelid::regclass::text, conname`);
for (const c of cons) parts.push(`alter table ${c.t} add constraint ${c.conname} ${c.def};`);

for (const i of q(`select indexdef from pg_indexes where schemaname='public' and indexname not in (select conname from pg_constraint) order by 1`)) {
  parts.push(`${i.indexdef};`);
}
for (const v of q(`select viewname, definition, (select reloptions::text from pg_class where oid=format('public.%I',viewname)::regclass) as opts from pg_views where schemaname='public' order by 1`)) {
  parts.push(`-- options: ${v.opts}\ncreate or replace view public.${v.viewname} as ${v.definition}`);
}
for (const f of q(`select pg_get_functiondef(p.oid) as def from pg_proc p where p.pronamespace='public'::regnamespace and p.prokind='f' order by p.proname`)) {
  parts.push(`${f.def};`);
}
for (const t of q(`select pg_get_triggerdef(t.oid) as def from pg_trigger t join pg_class c on c.oid=t.tgrelid where c.relnamespace='public'::regnamespace and not t.tgisinternal order by 1`)) {
  parts.push(`${t.def};`);
}
for (const p of q(`select format('create policy %I on %I.%I as %s for %s to %s%s%s;', policyname, schemaname, tablename, permissive, cmd, array_to_string(roles, ', '),
  case when qual is not null then ' using (' || qual || ')' else '' end,
  case when with_check is not null then ' with check (' || with_check || ')' else '' end) as def
  from pg_policies where schemaname='public' order by tablename, policyname`)) {
  parts.push(p.def);
}

writeFileSync('supabase/schema_snapshot.sql', parts.join('\n\n') + '\n');
console.log('wrote supabase/schema_snapshot.sql');
