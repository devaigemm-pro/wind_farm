#!/usr/bin/env node
// Read-only RLS regression check. For each role (one real user per role in
// user_roles) it counts the rows visible in every public table/view while
// impersonating that user (set role authenticated + jwt claims, then ROLLBACK).
// Run before and after any RLS change and diff the JSON.
// Usage: set -a; . ./.env.production.local; set +a
//        node scripts/rls-snapshot.mjs [out.json]   (default docs/rls-baseline.json)
import { execFileSync } from 'node:child_process';
import { writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

function query(sql, file = false) {
  const args = ['db', 'query', '--linked', '-o', 'json', ...(file ? ['-f', sql] : [sql])];
  const out = execFileSync('supabase', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'] });
  return JSON.parse(out.slice(out.indexOf('['), out.lastIndexOf(']') + 1));
}

const roles = query(`select distinct on (role) role, user_id from user_roles order by role, created_at`);
const dir = mkdtempSync(join(tmpdir(), 'rls-'));
const result = {};
for (const { role, user_id } of roles) {
  const f = join(dir, `${role}.sql`);
  writeFileSync(f, `begin;
select set_config('request.jwt.claims', '{"sub":"${user_id}","role":"authenticated"}', true);
set local role authenticated;
select c.relname as t,
  (xpath('/row/c/text()', query_to_xml(format('select count(*) as c from public.%I', c.relname), false, true, '')))[1]::text::int as n
from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind in ('r','v') order by 1;
rollback;`);
  const rows = query(f, true);
  result[role] = Object.fromEntries(rows.map((r) => [r.t, r.n]));
  console.log(role, Object.keys(result[role]).length, 'relations');
}
const out = process.argv[2] ?? 'docs/rls-baseline.json';
writeFileSync(out, JSON.stringify({ generatedAt: new Date().toISOString(), counts: result }, null, 2) + '\n');
console.log('wrote', out);
