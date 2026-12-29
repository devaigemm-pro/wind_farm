import re,sys,json,os
# usage: split_components.py <file.tsx> <config.json>
path=sys.argv[1]; cfg=json.load(open(sys.argv[2]))
src=open(path).read(); L=src.split('\n')
# --- header imports
imp_end=0; i=0
while i<len(L):
    if L[i].startswith('import '):
        j=i
        while not re.search(r"from\s+'[^']+';\s*$|^import\s+'[^']+';\s*$",L[j]): j+=1
        imp_end=j+1; i=j+1
    elif L[i].strip()=='' : i+=1
    else: break
header='\n'.join(L[:imp_end])
imports=[]  # (names:list[(local,spec_text,is_type)], default, ns, source, whole)
for m in re.finditer(r"import\s+(type\s+)?([^;]*?)\s+from\s+'([^']+)';",header,re.S):
    isType=bool(m.group(1)); clause=m.group(2); srcm=m.group(3)
    named=[]; default=None
    mm=re.search(r'\{([^}]*)\}',clause)
    if mm:
        for part in mm.group(1).split(','):
            part=part.strip()
            if not part: continue
            t=part.startswith('type ')
            p=part[5:] if t else part
            local=p.split(' as ')[-1].strip()
            named.append((local,p,t or isType))
        rest=clause.replace(mm.group(0),'').strip(' ,')
    else: rest=clause
    if rest and not rest.startswith('*'): default=rest.strip(' ,')
    ns=re.match(r'\*\s+as\s+(\w+)',rest).group(1) if rest.startswith('*') else None
    imports.append(dict(named=named,default=default,ns=ns,source=srcm,type=isType))
# --- segments
body=L[imp_end:]
starts=[]
kind={}
decl=re.compile(r'^(export\s+)?(default\s+)?(async\s+)?(function|interface|type|const|let|enum)\s+(\w+)')
for k,l in enumerate(body):
    m=decl.match(l)
    if m: starts.append((k,m.group(5))); kind[m.group(5)]=m.group(4)
segs=[]  # (name,start,end)
for n,(k,name) in enumerate(starts):
    s=k
    while s>0 and (body[s-1].startswith('//') or body[s-1].startswith('/**') or body[s-1].startswith(' *') or body[s-1].startswith(' */') or body[s-1].startswith('/*')): s-=1
    segs.append([name,s,None])
for n in range(len(segs)):
    segs[n][2]=segs[n+1][1] if n+1<len(segs) else len(body)
prefix=body[:segs[0][1]]
segtext={name:'\n'.join(body[s:e]).rstrip('\n') for name,s,e in segs}
order=[n for n,_,_ in segs]
owner={}
for gname,names in cfg['groups'].items():
    for n in names:
        assert n in segtext,(n,'not found',list(segtext))
        owner[n]=gname
main_names=[n for n in order if n not in owner]
def words(text): return set(re.findall(r'[A-Za-z_$][\w$]*',text))
outdir=os.path.join(os.path.dirname(path),cfg['dir'])
os.makedirs(outdir,exist_ok=True)
def exportize(t):
    out=[]
    for line in t.split('\n'):
        if decl.match(line) and not line.startswith('export'): line='export '+line
        out.append(line)
    return '\n'.join(out)
def rel_fix(source):
    return '../'+source[2:] if source.startswith('./') else ('.'+source if source.startswith('../') else source)
def gen_imports(text,relfix,exclude_owner=None, sibling_prefix='./',main_exports=False):
    w=words(text); lines=[]
    for im in imports:
        named=[(l,p,t) for l,p,t in im['named'] if l in w]
        d=im['default'] if im['default'] and im['default'] in w else None
        ns=im['ns'] if im['ns'] and im['ns'] in w else None
        if not named and not d and not ns: continue
        srcp=rel_fix(im['source']) if relfix else im['source']
        parts=[]
        if d: parts.append(d)
        if ns: parts.append('* as '+ns)
        if named:
            parts.append('{ '+', '.join((('type ' if t and not im['type'] else '')+p) for l,p,t in named)+' }')
        kw='import type ' if im['type'] else 'import '
        lines.append(f"{kw}{', '.join(parts)} from '{srcp}';")
    return lines
files={}
for gname,names in cfg['groups'].items():
    text='\n\n'.join(exportize(segtext[n]) for n in order if owner.get(n)==gname)
    imps=gen_imports(text,True)
    # sibling imports
    w=words(text)
    sib={}
    for n,o in owner.items():
        if o!=gname and n in w: sib.setdefault(o,[]).append(n)
    for o,ns in sib.items(): imps.append("import { %s } from './%s';"%(', '.join(sorted(('type '+n if kind[n] in ('interface','type') else n) for n in ns)),o))
    files[gname]='\n'.join(imps)+'\n\n'+text+'\n'
for g,t in files.items(): open(os.path.join(outdir,g+'.tsx'),'w').write(t)
# main
main_text='\n'.join(prefix)+'\n'+'\n\n'.join(segtext[n] for n in main_names)+'\n'
w=words(main_text)
# keep original header but drop unused imports
imps=gen_imports(main_text,False)
# components imports from groups
sib={}
for n,o in owner.items():
    if n in w: sib.setdefault(o,[]).append(n)
for o,ns in sib.items(): imps.append("import { %s } from './%s/%s';"%(', '.join(sorted(('type '+n if kind[n] in ('interface','type') else n) for n in ns)),cfg['dir'],o))
open(path,'w').write('\n'.join(imps)+'\n'+main_text)
print('main names',main_names); print({g:len(v.split('\n')) for g,v in files.items()})
