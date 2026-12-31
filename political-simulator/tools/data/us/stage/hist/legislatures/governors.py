"""python3 -I governors.py <scripts> <raw dir> <tmp dir> <nga by-date csv> <bos t4_1.txt> <out dir>: pack governor party per start day against other sources; writes the differences + a summary"""
import sys,re,json,csv; S,R,T,NG,BOS,OUT=sys.argv[1:7]; sys.path.insert(0,S); import wt,rda
pack=json.load(open(T+'/pack.json')); st=pack['st']; EN={x['en']:x['usps'] for x in st}; EN.update({'Georgia (U.S. state)':'GA','US Virgin Islands':'VI','United States Virgin Islands':'VI','U. S. Virgin Islands':'VI','Northern Mariana Islands':'MP','District of Columbia':'DC'})
P={(d[:4],st[i]['usps']):v['gov'] for d,V in pack['days'].items() for i,v in enumerate(V)}; F=[]
def norm(p):
    q=p.lower().strip(' .')
    for k,v in (('progressive party (pu','PNP'),('new progressive','PNP'),('popular democratic','PPD'),('farmer','D'),('independence party','IPM'),('independent','I'),('democrat','D'),('republican','R')): 
        if k in q or q in ('dfl','minnesota') and k=='farmer': return v
    return p
d=rda.frame(rda.load(R+'/cspp/correlates.rda')[0][1])
for i,y in enumerate(d['year']):
    if y in (2001,2009) and d['govparty_a'][i] is not None:
        a=d['govparty_a'][i]; b=d['govparty_b'][i]; f=lambda v:{1:'D',0:'R',.5:'non-major'}.get(v,'split %.2f'%v); F.append((str(int(y)),d['st'][i],f(a) if a==b else f'{f(a)} (year share {a:.2f}, at the November election {f(b)})','klarner',f'{int(y)} (year)'))
for y in ('2009','2017','2021','2025'):
    p=f'{R}/wikipedia/List_of_United_States_state_legislatures@{y}-01-21'; m=json.load(open(p+'.meta.json')); t,_=wt.notes_out(open(p+'.wikitext').read()); done=set()
    for _,src in wt.tables(t):
        for r in wt.grid(src):
            n=EN.get(wt.plain(re.sub(r'\{\{(?:[Ff]lag|flagu)\|\s*([^}|]*)[^}]*\}\}',r'\1',r[0][0])).strip()); 
            c=next((c for c in r[1:4] if re.search(r'overnor|Mayor',c[0])),None)
            if n and c and n not in done:
                sh=re.search(r'arty shading/([^}|]*)',c[1]+c[0])
                if sh: done.add(n); F.append((y,n,norm(sh[1]),f"wp-list rev {m['revid']}",m['timestamp'][:10]))
for r in csv.DictReader(open(NG)):
    y=r['date'][:4]
    if r['date'][5:]=='01-21' or r['date'][5:]=='01-20':
        if y in ('2001','2009','2017','2021','2025'): F.append((y,r['st'],norm(r['party_nga']),'nga (terms on '+r['date']+')',r['date']))
for l in open(BOS):
    m=re.match(r'^([A-Z][A-Za-z. ]+?)\s{2,}\S.*?\(([A-Z]+)\)\s',l)
    if m and EN.get(m[1].strip()): F.append(('2021',EN[m[1].strip()],norm({'D':'Democratic','R':'Republican','DFL':'farmer','PDP':'popular democratic','NPP':'new progressive'}.get(m[2],m[2])),'bos2021 table 4.1','2021'))
ix={x['usps']:x['i'] for x in st}; diff=[]; tot={}
for y,s,p,src,as_of in F:
    if s not in ix: continue
    q=P[y,s]; k=(y,src.split(' ')[0]); a=tot.setdefault(k,[0,0]); a[0]+=1
    same=q==p or (p=='non-major' and q not in('D','R')) or (p=='D' and q in('DFL',)) 
    if not same: a[1]+=1; diff.append((y+'-01-21',ix[s],s,q,p,src,as_of))
w=csv.writer(open(OUT+'/governors_check.csv','w'),lineterminator='\n'); w.writerow('start,st,usps,pack_party,source_party,source,as_of'.split(',')); w.writerows(sorted(diff))
for k,v in sorted(tot.items()): print(k,'compared',v[0],'different',v[1])
for x in sorted(diff): print(x)
