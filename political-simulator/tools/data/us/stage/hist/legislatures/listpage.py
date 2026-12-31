"""python3 -I listpage.py <scripts dir> <wikitext> : party strengths of 'List of U.S. state legislatures' (one dated revision)"""
import sys,re,json; sys.path.insert(0,sys.argv[1]); import wt
raw=open(sys.argv[2]).read(); t,N=wt.notes_out(raw)
for _,src in wt.tables(t):
    g=wt.grid(src); ih=next((i for i,r in enumerate(g[:4]) if sum('strength' in wt.plain(c[0]).lower() for c in r)>=2),None)
    if ih is None: continue
    ix=[i for i,c in enumerate(g[ih]) if 'strength' in wt.plain(c[0]).lower()]
    for r in g[ih+1:]:
        if len(r)<=ix[1]: continue
        st=wt.plain(re.sub(r'\{\{(?:[Ff]lag|flagu|#invoke:flag\|)\|?([^}|]*)[^}]*\}\}',r'\1',r[0][0]))
        for ch,i in (('L',ix[0]),('U',ix[1])):
            c=r[i]; sh=re.search(r'arty shading/([^}|]*)',c[1]+c[0]); print(json.dumps(dict(state=st,ch=ch,cell=wt.plain(re.sub(r'\{\{[Pp]arty shading/[^}]*\}\}\s*\|?','',c[0])),shade=sh[1] if sh else '',notes=[N[k] for k in wt.ns(c[0])]),ensure_ascii=False))
