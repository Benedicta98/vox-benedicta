"""python3 -I elections.py <scripts dir> <wikipedia dir> : 'After' column of the per-state tables of '<year> United States state legislative elections'"""
import sys,re,json,glob; sys.path.insert(0,sys.argv[1]); import wt
for y in (2000,2007,2008,2015,2016,2019,2020,2023,2024):
    try: raw=open(f'{sys.argv[2]}/{y}_United_States_state_legislative_elections@now.wikitext').read()
    except FileNotFoundError: continue
    t,N=wt.notes_out(raw)
    parts=re.split(r'^===\s*([^=].*?)\s*===\s*$',t,flags=re.M)
    for st,body in zip(parts[1::2],parts[2::2]):
        body=re.split(r'^==[^=]',body,flags=re.M)[0]; st=wt.plain(st)
        for off,src in wt.tables(body):
            cap=re.search(r'^\|\+(.*(?:\n(?![|!]).*)*)',src,re.M); cap=wt.plain(wt.split_attr(cap[1])[1] if cap else '')
            g=wt.grid(src); h=next((i for i,r in enumerate(g) if any(wt.plain(c[0]).lower()=='after' for c in r)),None)
            if h is None: continue
            lab=[wt.plain(c[0]).lower() for c in g[h]]; ia=lab.index('after')
            if not cap: cap=wt.plain(body[:off].strip().split('\n')[-1])
            o={}; prev=None
            for r in g[h+1:]:
                if len(r)<=ia: continue
                nm=wt.plain(r[0][0]) if wt.plain(r[0][0]) and 'arty color' not in r[0][0] else wt.plain(r[1][0]); 
                a=wt.plain(re.sub(r'\{\{[Pp]arty shading/[^}]*\}\}\s*\|?','',r[ia][0]))
                k=re.sub(r'\{\{.*','',nm).strip()
                if k and r[ia] is not prev: o[k]=str(int(o[k])+int(a)) if k in o and re.fullmatch(r'\d+',o[k]) and re.fullmatch(r'\d+',a) else a
                prev=r[ia]
            print(json.dumps(dict(y=y,state=st,cap=cap,after=o),ensure_ascii=False))
