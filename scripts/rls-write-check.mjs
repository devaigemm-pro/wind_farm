#!/usr/bin/env node
// Write-permission matrix check (UPDATE/DELETE) per role, read-only in effect:
// everything runs inside BEGIN ... ROLLBACK. For each role the script turns a real
// user into exactly that role (inside the transaction), switches to `authenticated`
// and tries to UPDATE/DELETE one existing row per table. An FK/constraint error
// after RLS passed counts as ALLOWED (the row was reachable).
// Usage: set -a; . ./.env.production.local; set +a
//        node scripts/rls-write-check.mjs [--with-migration supabase/migrations/X.sql]
//        node scripts/rls-write-check.mjs --local     (local Supabase in Docker, no credentials needed)
// With --with-migration the SQL is applied inside the same rolled-back transaction,
// so a migration can be verified BEFORE touching production.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const STAFF = ['admin', 'supervisor', 'inspector', 'technician', 'analyst_sr', 'analyst_ss'];
const ANALYSIS = ['admin', 'supervisor', 'inspector', 'analyst_sr', 'analyst_ss'];
const LEAD = ['admin', 'supervisor'];
const FIELD = ['technician', 'inspector', 'admin', 'supervisor'];
const INSPDEL = ['admin', 'supervisor', 'inspector'];
const QUOTEW = [...STAFF, 'client'];
const ROLES = [...STAFF, 'client'];

// [table, action, allowed roles]  (matrix: docs/MATRIZ-PERMISOS.md)
const MATRIX = [
  ['annotation', 'UPDATE', STAFF], ['annotation', 'DELETE', ANALYSIS],
  ['annotation_comment', 'DELETE', ANALYSIS],
  ['defect', 'UPDATE', STAFF], ['defect', 'DELETE', ANALYSIS],
  ['defect_comment', 'DELETE', ANALYSIS],
  ['inspection', 'UPDATE', STAFF],
  ['inspection_photo', 'UPDATE', STAFF], ['inspection_photo', 'DELETE', INSPDEL],
  ['asset_document', 'UPDATE', LEAD], ['asset_document', 'DELETE', LEAD],
  ['campaign', 'DELETE', LEAD],
  ['quote', 'UPDATE', QUOTEW], ['quote', 'DELETE', LEAD],
  ['quote_item', 'UPDATE', STAFF], ['quote_item', 'DELETE', LEAD],
  ['work_order', 'UPDATE', STAFF], ['work_order', 'DELETE', LEAD],
  ['repair', 'UPDATE', FIELD], ['repair', 'DELETE', LEAD],
  ['repair_stage', 'UPDATE', FIELD], ['repair_stage', 'DELETE', LEAD],
  ['repair_photo', 'DELETE', FIELD], ['cleaning_photo', 'DELETE', FIELD], ['hoist_cert_photo', 'DELETE', FIELD],
  ['report', 'UPDATE', STAFF], ['report', 'DELETE', STAFF],
];

const mi = process.argv.indexOf('--with-migration');
const migration = mi > 0 ? readFileSync(process.argv[mi + 1], 'utf8') : '';

// --local runs against the local Supabase in Docker (psql inside the db container) instead of
// the linked production project. Results are returned as JSON in both modes.
const LOCAL = process.argv.includes('--local');
const LOCAL_CONTAINER = process.env.RLS_DB_CONTAINER ?? 'supabase_db_wind-blade-inspection';
function run(file) {
  if (LOCAL) {
    const out = execFileSync('docker', ['exec', '-i', LOCAL_CONTAINER, 'psql', '-U', 'postgres', '-d', 'postgres', '-tA', '-q', '-v', 'ON_ERROR_STOP=1'], {
      input: readFileSync(file, 'utf8'), encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['pipe', 'pipe', 'ignore'],
    });
    const line = out.split('\n').map((l) => l.trim()).filter((l) => l.startsWith('[')).pop() ?? '[]';
    return JSON.parse(line);
  }
  const out = execFileSync('supabase', ['db', 'query', '--linked', '-o', 'json', '-f', file], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'] });
  return JSON.parse(out.slice(out.indexOf('['), out.lastIndexOf(']') + 1));
}
function runSql(sql) {
  const f = join(mkdtempSync(join(tmpdir(), 'w-')), 'q.sql');
  writeFileSync(f, LOCAL ? `select coalesce(json_agg(t), '[]'::json) from (${sql}) t;` : sql);
  return run(f);
}
const subject = runSql("select user_id from user_roles where role='supervisor' limit 1")[0].user_id;

// Tables with no rows cannot be tested (nothing to update/delete): skip and report them.
const tableNames = [...new Set(MATRIX.map(([t]) => t))];
const counts = runSql(`select ${tableNames.map((t) => `(select count(*) from public.${t}) as ${t}`).join(', ')}`)[0];
const empty = new Set(tableNames.filter((t) => Number(counts[t]) === 0));
if (empty.size) console.log('skipped (empty tables):', [...empty].join(', '));
const ACTIVE = MATRIX.filter(([t]) => !empty.has(t));
const tests = ACTIVE.map(([t, a]) => `'${t}:${a}'`).join(',');
const dir = mkdtempSync(join(tmpdir(), 'wcheck-'));
let fails = 0;
console.log(`subject user: ${subject}${migration ? '  (migration applied inside the rollback)' : ''}`);
for (const role of ROLES) {
  const f = join(dir, `${role}.sql`);
  writeFileSync(f, `begin;
${migration}
delete from public.user_roles where user_id='${subject}';
insert into public.user_roles(user_id, role) values ('${subject}', '${role}');
update public.profiles set role='${role}' where id='${subject}';
select set_config('request.jwt.claims', '{"sub":"${subject}","role":"authenticated"}', true);
set local role authenticated;
do $$
declare t text; a text; n int; res text := ''; tbl text; act text;
begin
  foreach t in array array[${tests}] loop
    tbl := split_part(t, ':', 1); act := split_part(t, ':', 2);
    begin
      if act = 'DELETE' then
        execute format('with d as (delete from public.%I where ctid in (select ctid from public.%I limit 1) returning 1) select count(*) from d', tbl, tbl) into n;
      else
        execute format('with u as (update public.%I set id = id where ctid in (select ctid from public.%I limit 1) returning 1) select count(*) from u', tbl, tbl) into n;
      end if;
      res := res || t || '=' || (case when n > 0 then 'allow' else 'deny' end) || ';';
    exception when others then
      res := res || t || '=' || (case when sqlstate in ('42501') then 'deny' else 'allow' end) || ';';
    end;
  end loop;
  perform set_config('app.res', res, true);
end $$;
${LOCAL ? "select json_agg(json_build_object('res', current_setting('app.res')));" : "select current_setting('app.res') as res;"}
rollback;`);
  const res = run(f)[0].res.split(';').filter(Boolean);
  const got = Object.fromEntries(res.map((x) => x.split('=')));
  for (const [t, a, allowed] of ACTIVE) {
    const expected = allowed.includes(role) ? 'allow' : 'deny';
    const actual = got[`${t}:${a}`];
    if (actual !== expected) { fails++; console.log(`FAIL ${role.padEnd(11)} ${t}:${a} expected ${expected} got ${actual}`); }
  }
  console.log(`${role}: checked ${ACTIVE.length}`);
}
console.log(fails === 0 ? 'ALL MATCH the matrix' : `${fails} mismatches`);
process.exit(fails === 0 ? 0 : 1);
