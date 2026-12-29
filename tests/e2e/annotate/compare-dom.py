import sys,re,difflib,os
def norm(s):
    # the overlay rect depends on when the full-res image finished loading
    s=re.sub(r'top: -?[\d.]+px; left: -?[\d.]+px; width: [\d.]+px; height: [\d.]+px; transform: scale','top: X; left: X; width: X; height: X; transform: scale',s)
    # React reuses DOM nodes of the loading placeholder in the old tree, so the ORDER of
    # declarations inside style="" can differ while the computed style is identical: sort them.
    def sort_style(m):
        decls=[d.strip() for d in m.group(1).split(';') if d.strip()]
        return 'style=\\"'+'; '.join(sorted(decls))+';\\"'
    s=re.sub(r'style=\\"([^"\\]*)\\"', sort_style, s)
    return s
A,B=sys.argv[1],sys.argv[2]; bad=0
for f in sorted(os.listdir(A)):
    if not f.endswith('.html'): continue
    a=norm(open(os.path.join(A,f)).read()); b=norm(open(os.path.join(B,f)).read())
    if a==b: print(f,'IGUAL'); continue
    bad+=1; print(f,'DISTINTO')
    sa=re.split(r'(?=<)',a); sb=re.split(r'(?=<)',b); n=0
    for d in difflib.unified_diff(sa,sb,lineterm='',n=0):
        if d.startswith(('+','-')) and not d.startswith(('+++','---')):
            print('   ',d[:200]); n+=1
        if n>6: break
print('TOTAL DISTINTOS',bad)
