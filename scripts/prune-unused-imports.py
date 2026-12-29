import re,sys,json,subprocess,collections
files=sys.argv[1:]
out=subprocess.run(['npx','eslint','-f','json']+files,capture_output=True,text=True).stdout
d=json.loads(out)
for f in d:
    names=[re.match(r"'(\w+)' is defined but never used",m['message']).group(1) for m in f['messages'] if m['ruleId']=='@typescript-eslint/no-unused-vars' and "is defined but never used" in m['message']]
    if not names: continue
    s=open(f['filePath']).read()
    def fix(m):
        stmt=m.group(0)
        for n in names:
            # aliased specifier `X as n`: drop the whole specifier
            stmt=re.sub(r'(?:type\s+)?\w+\s+as\s+'+n+r'\b\s*,?\s*','',stmt)
            stmt=re.sub(r'(?<![\w$])(?:type\s+)?'+n+r'\s*,\s*',' ',stmt,count=1) if re.search(r'(?<![\w$])'+n+r'\s*,',stmt) else re.sub(r',?\s*(?:type\s+)?(?<![\w$])'+n+r'(?![\w$])','',stmt,count=1)
        return stmt
    s2=re.sub(r"^import[^;]*?from\s+'[^']+';",fix,s,flags=re.M|re.S)
    # drop empty imports
    s2=re.sub(r"^import (?:type )?\{\s*\} from '[^']+';\n",'',s2,flags=re.M)
    # normalize spacing left by removed names
    s2=re.sub(r"^(import (?:type )?\{)([^}\n]*)(\} from )", lambda m: m.group(1)+' '+', '.join(x.strip() for x in m.group(2).split(',') if x.strip())+' '+m.group(3), s2, flags=re.M)
    open(f['filePath'],'w').write(s2)
