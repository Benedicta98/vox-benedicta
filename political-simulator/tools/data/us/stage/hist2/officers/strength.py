# python3 -I strength.py <scriptdir> <strength dir> <officers wiki dir> <out.json> : office holders per year from the "Political party strength in <state>" tables
import sys,re,json,glob,os; sys.path.insert(0,sys.argv[1]); import wt
SD,W,OUT=sys.argv[2:5]
N=dict(zip('AL AK AZ AR CA CO CT DE FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY'.split(),'Alabama;Alaska;Arizona;Arkansas;California;Colorado;Connecticut;Delaware;Florida;Georgia;Hawaii;Idaho;Illinois;Indiana;Iowa;Kansas;Kentucky;Louisiana;Maine;Maryland;Massachusetts;Michigan;Minnesota;Mississippi;Missouri;Montana;Nebraska;Nevada;New Hampshire;New Jersey;New Mexico;New York;North Carolina;North Dakota;Ohio;Oklahoma;Oregon;Pennsylvania;Rhode Island;South Carolina;South Dakota;Tennessee;Texas;Utah;Vermont;Virginia;Washington;West Virginia;Wisconsin;Wyoming'.split(';')))
F={}
for u,n in N.items():
    for m in glob.glob(SD+'/Political_party_strength_in_*@now.meta.json'):
        j=json.load(open(m)); t=j['title']
        if t in(f'Political party strength in {n}',f'Political party strength in {n} (state)',f'Political party strength in {n} (U.S. state)'):
            f=m.replace('.meta.json','.wikitext')
            if os.path.getsize(f)>3000: F[u]=(f,j['title'],j['revid'])
for l in open(W+'/_index.jsonl'):
    r=json.loads(l)
    for u,n in {'GU':'Guam','PR':'Puerto Rico','AS':'American Samoa','VI':'the United States Virgin Islands','MP':'the Northern Mariana Islands'}.items():
        if r['asked']=='Political party strength in '+n and not r.get('missing'): F[u]=(W+'/'+r['file'],r['title'],r['revid'])
def off(h):
    h=h.lower()
    if re.search(r'lieut|lt\.? ?gov',h): return 'LG'
    if re.search(r'attorney|atty',h): return 'AG'
    if re.search(r'sec\w*\.? *of *(the )?(state|common)|^secretary$',h): return 'SS'
    if 'treas' in h or 'financial officer' in h or 'cfo' in h: return 'TR'
    if re.search(r'audit|comptr|controller|compt',h): return 'AU'
    if re.search(r'pub|educ|school|instr|supt|superint',h) and not re.search(r'land|serv|util|safety|commissioners',h): return 'SP'
res={}; RUN={}
for u,(f,title,rev) in sorted(F.items()):
    x=open(f).read()
    for tb in wt.tables(x):
        G=wt.grid(tb); 
        if len(G)<5: continue
        cols={}
        for row in G[:3]:
            for j,c in enumerate(row):
                o=off(wt.plain(c[0])) if c[2] else None
                if o and o not in cols.values(): cols[j]=o
                elif o and o in cols.values() and cols.get(j)!=o: cols[j]=o+'2' if o+'2' not in cols.values() else None
        cols={j:o for j,o in cols.items() if o}
        for row in G[2:]:
            y=None
            for c in row[:2]:
                m=re.match(r'^((?:19|20)\d\d)',wt.plain(c[0])); 
                if m: y=m.group(1); break
            if not y or y<'1960': continue
            for j,o in cols.items():
                if j>=len(row): continue
                c=re.sub(r'§[^§]*§','',row[j][0]); p=wt.plain(c); 
                if not p: continue
                m=re.search(r'\[\[([^|\]#]+)',c); pm=re.search(r'\((D|R|I|DFL|D-NPL|NP|P|PNP|PPD|PDP|[A-Z/]+)\)',p); nm=re.split(r'\(',p)[0].strip()
                e=[nm,m.group(1) if m else '',pm.group(1) if pm else '']
                ru=RUN.setdefault((u,o),{})
                r0=ru.get(e[0]); ru[e[0]]=[r0[0] if r0 and int(y)-int(r0[1])<=1 else y,y]
                if y not in('2001','2009','2017','2021','2025'): continue
                L=res.setdefault(u,{}).setdefault(o,{}).setdefault(y,[]); e.append(ru[e[0]][0])
                if e[:3] not in [z[:3] for z in L]: L.append(e)
    res.setdefault(u,{})['_src']=[title,rev]
json.dump(res,open(OUT,'w'),ensure_ascii=False,indent=0)
for u in res: print(u,{o:{y:'/'.join(e[0]+'('+e[2]+')' for e in l) for y,l in v.items()} for o,v in res[u].items() if o!='_src'})
