"""python3 -I collect.py <scripts dir> <raw dir> <tmp dir> : every source's figure for every chamber and start -> figures.csv
Inputs: cspp (Klarner), statab txt (pdftotext -layout), jsonl made by strength.py / elections.py / listpage.py, pack.json"""
import sys,re,json,csv,os; S,R,T,BOS=sys.argv[1:5]; sys.path.insert(0,S); import rda
pack=json.load(open(T+'/pack.json')); IX={x['usps']:x['i'] for x in pack['st']}
NAME={x['en']:x['usps'] for x in pack['st']}; NAME.update({'Washington (state)':'WA','Georgia (U.S. state)':'GA','Northern Mariana Islands':'MP','US Virgin Islands':'VI','United States Virgin Islands':'VI','U.S. Virgin Islands':'VI','U. S. Virgin Islands':'VI','District of Columbia':'DC','Washington, D.C.':'DC','New York (state)':'NY'})
ST50=[x['usps'] for x in pack['st'] if x['kind']=='state']; out=[]
def add(start,usps,ch,src,as_of,dem,rep,oth,vac,ctl='',raw=''):
    oth={k:v for k,v in oth.items() if v}; out.append(dict(start=start,usps=usps,chamber=ch,src=src,as_of=as_of,dem=dem,rep=rep,oth=json.dumps(oth,sort_keys=True,ensure_ascii=False),vac='' if vac is None else vac,total=(dem or 0)+(rep or 0)+sum(oth.values())+(vac or 0),ctl=ctl,raw=raw))
# 1 Klarner via CSPP
d=rda.frame(rda.load(R+'/cspp/correlates.rda')[0][1])
for i in range(len(d['year'])):
    y=d['year'][i]; st=d['st'][i]
    if y in (2001,2009) and st in ST50 and st!='NE':
        for ch,p in (('U','sen_'),('L','hs_')):
            g=lambda k:None if d[p+k][i] is None else round(d[p+k][i]); c=d[p+'cont_alt'][i]
            add(int(y),st,ch,'klarner',f'{int(y)} session',g('dem_in_sess'),g('rep_in_sess'),{'non-major':g('ind_in_sess') or 0},g('vac_in_sess'),{1:'D',0:'R',.5:'tie'}.get(c,''),f"tot={g('tot_in_sess')}")
# 2 Statistical Abstract
def rows(f,a,b,n):
    t=open(f).read(); t=t[t.index(a):]; t=t[:t.index(b)]
    for l in t.split('\n'):
        m=re.match(r'\s*([A-Z]{2})\b(.*)$',l)
        if not m or m[1] not in ST50 or m[1]=='NE': continue
        x=re.sub(r'^\s*\d{0,2}\s*(?:\.\s*)+','',m[2]); v=[0 if q in '–-' else int(q) for q in re.findall(r'\d+|[–-]',x)]
        if len(v)!=n: print('ROW?',f,m[1],len(v),v,file=sys.stderr); continue
        yield m[1],v
seen=set()
for st,v in rows(R+'/statab/122_election.txt','No. 387.','No. 388.',16):
    add(2001,st,'L','sa2002-2001','2001',v[6],v[7],{},None); add(2001,st,'U','sa2002-2001','2001',v[14],v[15],{},None)
    add(2001,st,'L','sa2002-2000','2000 elections',v[4],v[5],{},None); add(2001,st,'U','sa2002-2000','2000 elections',v[12],v[13],{},None)
for f,s,a,l,u in (('10s0401','sa2010','Table 401. Composition',4,12),('11s0411','sa2011','Table 411. Composition',0,8)):
    for st,v in rows(f'{R}/statab/{f}.txt',a,'Represents zero',16):
        if (st,s) in seen: continue
        seen.add((st,s))
        for ch,k in (('L',l),('U',u)): add(2009,st,ch,s,'2009-03',v[k],v[k+1],{'other':v[k+2]},v[k+3])
# 3 Wikipedia cells such as "26R, 8D, 1I" / "R 72-33, 1 vac"
def strength(c):
    c=re.sub(r'\(.*?\)','',c); o={}
    for n,p in re.findall(r'(\d+)\s*([A-Za-z][A-Za-z.\- ]*)',c): p=p.strip(' .-'); o[p]=o.get(p,0)+int(n)
    return o
def put(start,usps,ch,src,as_of,o,ctl,raw):
    dem=rep=0; vac=0; oth={}
    for k,v in o.items():
        q=k.lower().strip()
        if 'dfl' in q or 'democratic-npl' in q: q='d'
        if q in ('d','dfl','d-npl','dnpl','democratic','dem','democratic-npl','democratic-farmer-labor','democrat'): dem+=v
        elif q in ('r','republican','rep','ir'): rep+=v
        elif q.startswith('v') and q in ('v','vac','vacant','vacancy','vacancies'): vac+=v
        else: oth[k]=oth.get(k,0)+v
    add(start,usps,ch,src,as_of,dem,rep,oth,vac,ctl,raw)
last=set()
for l in open(T+'/strength.jsonl'):
    r=json.loads(l); u=NAME.get(r['state'])
    if not u: print('NAME?',r['state'],file=sys.stderr); continue
    if r['y'] in (2001,2009,2017,2021,2025) and u in ST50:
        k=(u,r['y'],r['ch']); 
        src='wp-strength' if k not in last else 'wp-strength-later'; last.add(k); put(r['y'],u,r['ch'],src,f"{r['y']}",strength(r['cell']),r['shade'],r['cell'])
for y0,s in ((2000,2001),(2008,2009),(2016,2017),(2020,2021),(2024,2025)):
    for l in open(T+'/elections.jsonl'):
        r=json.loads(l)
        if r['y']!=y0: continue
        u=NAME.get(re.sub(r'\s*\(.*','',r['state'])) or NAME.get(r['state']); c=r['cap']
        if not u: print('NAME?',r['state'],file=sys.stderr); continue
        ch='U' if re.search(r'Senate|Nebraska Leg|Council|Legislature',c) else 'L' if re.search('House|Assembly|Delegates',c) else '?'
        o={k:int(m[0]) for k,v in r['after'].items() if (m:=re.match(r'\d+',v)) and not k.lower().startswith('total') and not k.isdigit()}
        put(s,u,ch,'wp-election',f'{y0}-11 elections',o,'',c+' '+json.dumps(r['after'],ensure_ascii=False))
for s in (2009,2017,2021,2025):
    f=f'{T}/list{s}.jsonl'
    if not os.path.exists(f): continue
    asof=json.load(open(f'{R}/wikipedia/List_of_United_States_state_legislatures@{s}-01-21.meta.json'))['timestamp'][:10]
    for l in open(f):
        r=json.loads(l); u=NAME.get(r['state']); c=r['cell'].replace('}}','')
        if not u: print('NAME?',r['state'],file=sys.stderr); continue
        m=re.match(r'^(D|R|DFL)\s+(\d+)(?:-(\d+))?(.*)$',c); o={}
        if m:
            o['D' if m[1]!='R' else 'R']=int(m[2]); o['R' if m[1]!='R' else 'D']=int(m[3] or 0)
            for k,v in strength(m[4]).items(): o[k]=o.get(k,0)+v
        if u=='PR':
            o={}
            c2=re.sub(r'NPP (\d+)-(\d+) PDP',r'\1 PNP, \2 PPD',c); c2=re.sub(r'(PNP|PPD) (\d+)-(\d+)',lambda m:f"{m[2]} {m[1]}, {m[3]} {'PPD' if m[1]=='PNP' else 'PNP'}",c2); c2=re.sub(r'PIP (\d+)$',r', \1 PIP',c2)
            for n,k in re.findall(r'(\d+) ([A-Za-z]+)',c2): o[k]=o.get(k,0)+int(n)
        put(s,u,r['ch'],'wp-list',asof,o,r['shade'],c)
# 4 Book of the States 2021, Table 3.3 (April 2021)
for l in open(BOS):
    m=re.match(r'\s*([A-Z][A-Za-z.\s]+?)(?:\*\*|\s\(i\))?\s{3,}(.*)$',l)
    if not m: continue
    u=NAME.get(m[1].strip()) or {'Dist. of Columbia':'DC','CNMI':'MP','U.S. Virgin Islands':'VI'}.get(m[1].strip())
    if not u or u in ('NE','AS'): continue
    v=[0 if q[0] in '.' else int(q) for q in re.findall(r'\.\.+|\d+',re.sub(r'\(\w\)','',m[2].replace('(a)','...')))]
    uni=len(v)<9 or 'Unicameral' in l; n=5
    def b(ch,w):
        a=('PPD','PNP') if u=='PR' else None
        if a: add(2021,u,ch,'bos2021','2021-04',0,0,{a[0]:w[0],a[1]:w[1],'other':w[2]},w[3],'',l.strip()[:60])
        else: add(2021,u,ch,'bos2021','2021-04',w[0],w[1],{'other':w[2]},w[3],'','')
    b('U',v[:4])
    if not uni: b('L',v[6:10])
f=csv.DictWriter(open(T+'/figures.csv','w'),fieldnames=list(out[0]),lineterminator='\n'); f.writeheader(); f.writerows(sorted(out,key=lambda r:(r['start'],IX[r['usps']],r['chamber'],r['src'])))
print(len(out))
