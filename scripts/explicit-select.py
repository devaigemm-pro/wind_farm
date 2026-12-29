#!/usr/bin/env python3
"""Replace .select('*') by the explicit column list of the table (real DB columns, see COLS below)."""
import re,subprocess,sys
import json,os
# Real columns of the linked DB. Produce it with:
#   supabase db query --linked -o json "select table_name t, string_agg(column_name, ',' order by ordinal_position) c
#     from information_schema.columns where table_schema='public' group by 1"  -> /tmp/cols.json ({table: [cols]})
COLS=json.load(open(os.environ.get('COLS_JSON','/tmp/cols.json')))
def cols(table): return COLS.get(table)
files=subprocess.run(['grep','-rl',"select('\\*')",'src'],capture_output=True,text=True).stdout.split()
for f in files:
    if f.endswith('types/supabase.ts'): continue
    L=open(f).read().split('\n'); changed=False
    for i,l in enumerate(L):
        if ".select('*')" in l:
            tbl=None
            for j in range(i,max(i-10,-1),-1):
                m=re.search(r"\.from\('(\w+)'\)",L[j])
                if m: tbl=m.group(1); break
            c=cols(tbl) if tbl else None
            if not c: print('SKIP',f,i+1,tbl); continue
            L[i]=l.replace(".select('*')",".select('"+','.join(c)+"')"); changed=True
    if changed: open(f,'w').write('\n'.join(L)); print('ok',f)
