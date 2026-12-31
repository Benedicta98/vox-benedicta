"""python3 -I strength.py <scripts dir> <wikipedia dir> : year rows of 'Political party strength in <state>' -> json lines"""
import sys,re,json,glob,os; sys.path.insert(0,sys.argv[1]); import wt
YEARS=('2000','2001','2008','2009','2016','2017','2020','2021','2024','2025')
for p in sorted(glob.glob(sys.argv[2]+'/Political_party_strength_in_*@now.wikitext')):
    m=json.load(open(p.replace('.wikitext','.meta.json'))); st=m['asked'].split(' in ',1)[1]
    t,N=wt.notes_out(open(p).read()); got=0
    for _,src in wt.tables(t):
        g=wt.grid(src); hdr=None
        for ri,r in enumerate(g[:6]):
            lab=[wt.plain(c[0]).lower() for c in r]
            if any(re.search(r'\bsenate\b|council|legislature',x) for x in lab) and not hdr: hdr=lab
            if any(re.search(r'\bsenate$',x) for x in lab): hdr=lab
        if not hdr: continue
        iu=[i for i,x in enumerate(hdr) if re.search(r'^(state |.* )?senate$',x) and 'u.s.' not in x]; il=[i for i,x in enumerate(hdr) if re.search(r'house|assem|delegates',x) and 'u.s.' not in x]
        iy=0
        for r in g:
            y=wt.plain(r[iy][0])[:4]
            if y not in YEARS: continue
            got+=1
            for ch,ix in (('U',iu),('L',il)):
                if ix and ix[0]<len(r):
                    c=r[ix[0]]; sh=re.search(r'arty shading/([^}|]*)',c[1]+c[0]); 
                    print(json.dumps(dict(state=st,y=int(y),ch=ch,cell=wt.plain(re.sub(r'\{\{[Pp]arty shading/[^}]*\}\}\s*\|?','',c[0])),shade=sh[1] if sh else '',notes=[N[k] for k in wt.ns(c[0])]),ensure_ascii=False))
    if not got: print('NO TABLE',st,file=sys.stderr)
