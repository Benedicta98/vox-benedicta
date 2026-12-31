# python3 -I list_terms.py <scriptdir> <wikidir> <office_titles.json> <out.json> : holders with terms from the office list pages
import sys,re,json; sys.path.insert(0,sys.argv[1]); import wt
W,OT,OUT=sys.argv[2:5]; ix={}
for l in open(W+'/_index.jsonl'): r=json.loads(l); ix[r['asked']]=r
O=json.load(open(OT)); O['DC:AG']=['Attorney General for the District of Columbia']; O['ND:SP']=['List of North Dakota superintendents of public instruction']; O['FL:SP']=['Florida Commissioner of Education','Florida Department of Education']
TERM=re.compile(r'term|tenure|took|left|entered|dates?\b|years?|served|service|from|until|in office|start|end\b|began|ended|assumed|period|^to$|days',re.I)
NAMEH=re.compile(r'name|holder|governor|attorney|secretary|treasurer|auditor|comptroller|controller|superintendent|commissioner|officer|incumbent|person|portrait',re.I)
BADN=re.compile(r'^(vacant|office|none|n/a|incumbent|democrat|republican|independent|dfl|whig|no\.|acting|image|elected|position|title|died|resign|appointed|succeed|term|state|lieutenant governor|abolish|current|\W*$)',re.I)
OPEN=re.compile(r'incumbent|present|current|in office',re.I)
def linkname(c):
    c2=re.sub(r'\[\[(?:File|Image):(?:[^\[\]]|\[\[[^\]]*\]\])*\]\]','',c,flags=re.I); m=re.findall(r'\[\[([^|\]#]+)(?:#[^|\]]*)?(?:\|([^\]]*))?\]\]',c2)
    m=[(a.strip(),(b or a).strip()) for a,b in m if not re.match(r'^(File|Image|Category|:)',a,re.I) and not re.search(r'\d{4}',a)]
    p=wt.plain(re.sub(r'<br ?/?>.*','',c2,flags=re.S|re.I) if wt.plain(re.sub(r'<br ?/?>.*','',c2,flags=re.S|re.I)) else c2); p=re.sub(r'§[^§]*§','',p); p=re.split(r'\(|\d',p)[0].strip(' ,–—-*†‡§#[]"')
    if m:
        n=wt.plain(m[0][1]); 
        if len(p.split())<2 or len(p)>45: p=n
        return p,m[0][0]
    return p,''
def looks(c):
    c=re.sub(r'^\s*center\|','',c.strip(),flags=re.I)
    p,l=linkname(c); 
    if BADN.match(p) or len(p)<5 or len(p)>48 or not re.match(r"^(?:[A-ZÁÉÍÓÚ][\w.'’\"“”()-]*|[a-z]{1,3}|[\"“(][\w. ]+[\"”)]),?(?: (?:[\"“'(]?[A-ZÁÉÍÓÚ][\w.'’,-]*[\"”')]?,?|[a-z]{1,3}|\"[^\"]*\"))+$",p): return None
    return p,l
def party(cells):
    for c in cells:
        for z in re.findall(r'§([^§]*)§',c): 
            m=re.search(r'democrat|republican|independent|libertarian|dfl|farmer|npl|nonpartisan|non-partisan|new progressive|popular',z,re.I)
            if m: return z.strip()
    for c in cells:
        p=wt.plain(re.sub(r'§[^§]*§','',c)).strip(); 
        if re.match(r'^(democrat|republican|independent|libertarian|dfl|dem|rep|d|r|i|non-?partisan|npl|democratic.*|farmer.*|d-npl)$',p,re.I) or re.match(r'^(democratic|republican|nonpartisan)',p,re.I) and len(p)<40: return p
    for c in cells:
        m=re.search(r'\((D|R|I|DFL|D-NPL|NP)\)',wt.plain(c)); 
        if m: return m.group(1)
    return ''
def term(cells):
    """cells texts in order -> (start,prec,end,prec)"""
    if len(cells)>=2:
        a=wt.dates(wt.plain(re.sub(r'§[^§]*§','',cells[0]))); b=wt.dates(wt.plain(re.sub(r'§[^§]*§','',cells[1])))
        if a and len(a)==1 and (b and len(b)==1 or OPEN.search(cells[1]) or not wt.plain(cells[1])): return [a[0][0],a[0][1],b[0][0] if b else '',b[0][1] if b else ('o' if OPEN.search(cells[1]) else '')]
    for c in cells:
        p=wt.plain(re.sub(r'§[^§]*§','',c)); p=re.sub(r'\b((?:1[789]|20)\d\d)\s*[–—-]\s*(\d\d)(?!\d)',lambda m:m.group(1)+'–'+m.group(1)[:2]+m.group(2),p)
        m=re.match(r'^([A-Z][a-z]+)\s+(\d{1,2})\s*[–—-]\s*([A-Z][a-z]+)\s+(\d{1,2}),\s*(\d{4})',p)
        if m and m.group(1).lower() in wt.MON and m.group(3).lower() in wt.MON: y=m.group(5); return [f"{y}-{wt.MON[m.group(1).lower()]:02d}-{int(m.group(2)):02d}",'d',f"{y}-{wt.MON[m.group(3).lower()]:02d}-{int(m.group(4)):02d}",'d']
        d=wt.dates(p)
        if not d or d[0][2]>25: continue
        rest=p[d[0][3]:]; m=re.match(r'^[^\w]{0,3}\s*(?:[–—-]|to|until|through)\s*',rest) or re.match(r'^\s+(?=[A-Z])',rest)
        if m:
            r2=rest[m.end():]
            if len(d)>1 and d[1][2]-d[0][3]-m.end()<=6: return [d[0][0],d[0][1],d[1][0],d[1][1]]
            if OPEN.match(r2.strip(' (')) or not r2.strip(' ()') or OPEN.search(r2[:30]): return [d[0][0],d[0][1],'','o' if OPEN.search(r2) else '']
            return [d[0][0],d[0][1],'','']
        if len(d)>1 and d[1][2]-d[0][3]<=6: return [d[0][0],d[0][1],d[1][0],d[1][1]]
        if len(p)<=22: return [d[0][0],d[0][1],d[0][0] if d[0][1]=='y' else '',d[0][1] if d[0][1]=='y' else '']
    return None
res={}; 
for k,T in O.items():
    out=[]; done=set()
    for t in T:
        r=ix.get(t)
        if not r or r.get('missing') or r['title'] in done or r['title'] in('State treasurer','State auditor','South Carolina Department of Education','California State Auditor','South Carolina State Auditor','California Department of Education'): continue
        done.add(r['title']); x=open(W+'/'+r['file']).read()
        for ti,tb in enumerate(wt.tables(x)):
            G=wt.grid(tb)
            if len(G)<2: continue
            H=[]; hi=0
            for i,row in enumerate(G[:4]):
                if len({id(c) for c in row})==1 and len(row)>2: 
                    if hi==i: hi=i+1
                    continue
                if i and hi!=i: break
                if sum(1 for c in row if c[2])>=max(2,len(row)*0.6) and not wt.dates(' '.join(wt.plain(c[0]) for c in row)): 
                    hi=i+1; H=[(H[j] if j<len(H) else '')+' '+wt.plain(c[0]) for j,c in enumerate(row)]
            H=[h.strip() for h in H]
            tc=[j for j,h in enumerate(H) if TERM.search(h) and not re.search(r'elect|length|governor',h.replace('Term','').replace('term',''),re.I)]
            nc=[j for j,h in enumerate(H) if NAMEH.search(h) and j not in tc and not re.search(r'under|governor\(s\)',h,re.I)]
            if any(re.search(r'candidate|votes|opponent|democratic.*republican|percent',' '.join(H),re.I) for _ in [0]): continue
            for row in G[hi:]:
                uniq=[]; 
                for j,c in enumerate(row):
                    if not any(c is u[1] for u in uniq): uniq.append((j,c))
                nm=None
                for j,c in uniq:
                    if H and j not in nc and not(j-1 in nc and row[j-1] is c): continue
                    q=looks(c[0]); 
                    if q: nm=(q,j); break
                if not nm and not H:
                    for j,c in uniq:
                        q=looks(c[0]); 
                        if q: nm=(q,j); break
                vac=any(re.match(r'^\W*(vacant|office vacant|vacancy)',wt.plain(re.sub(r'§[^§]*§','',c[0])),re.I) for j,c in uniq)
                tcells=[c[0] for j,c in uniq if j in tc] or [c[0] for j,c in uniq if not nm or j!=nm[1]]
                tm=term(tcells) or term([c[0] for j,c in uniq if (not nm or j!=nm[1])])
                if not tm and nm: tm=term([re.sub(r'^.*?<br ?/?>','',row[nm[1]][0],count=1,flags=re.S)]) if '<br' in row[nm[1]][0] else None
                if tm and (nm or vac) and tm[0]>='1960': out.append({'name':nm[0][0] if nm and not vac else 'VACANT','link':nm[0][1] if nm and not vac else '','party':party([c[0] for j,c in uniq if not nm or j!=nm[1]]+([row[nm[1]][0]] if nm else [])),'s':tm[0],'sp':tm[1],'e':tm[2],'ep':tm[3],'acting':bool(re.search(r'\bacting\b|interim',' '.join(wt.plain(c[0]) for j,c in uniq[:4]),re.I)),'page':r['title'],'rev':r['revid'],'how':'table'})
        if not [o for o in out if o['s']>='1995']:
            for l in wt.tpl(wt.clean(x)).split('\n'):
                if not re.match(r'^[*#:]',l): continue
                l=re.sub(r'§[^§]*§','',l); l0=l.strip('*#: '); q=None; m=re.search(r'\[\[(?!File|Image)([^|\]#]+)(?:\|([^\]]*))?\]\]',l0); p=wt.plain(l0); d=wt.dates(p)
                if not d or len(p)>170: continue
                mm=re.match(r"^\W*((?:19|20)\d\d\s*[–—-]\s*(?:(?:19|20)?\d\d|present)?\W+)?([A-Z][\w.'’\"“”-]*(?: (?:[\"“(]?[A-Z][\w.'’,-]*[\"”)]?|[a-z]{1,3}))+)",p)
                if m and not re.search(r'\d',m.group(1)): nm=(wt.plain(m.group(2) or m.group(1)),m.group(1))
                elif mm: nm=(mm.group(2).strip(' ,'),'')
                else: continue
                a=p.find(d[0][2:3] and p[d[0][2]:d[0][3]]); tm=term([p[d[0][2]:]])
                if tm and tm[0]>='1960' and not BADN.match(nm[0]): out.append({'name':nm[0],'link':nm[1],'party':party([p]),'s':tm[0],'sp':tm[1],'e':tm[2],'ep':tm[3],'acting':'acting' in p.lower(),'page':r['title'],'rev':r['revid'],'how':'list'})
    # a list that gives only the day of entry: the term ends when the next holder enters
    for i,o in enumerate(out):
        if not o['e'] and not o['ep'] and o['name']!='VACANT':
            nx=[q for q in out[i+1:] if q['page']==o['page'] and q['s']>o['s']]
            if nx: o['e']=nx[0]['s']; o['ep']=nx[0]['sp']; o['end_from_next']=True
    out=[o for o in out if not(o['name']=='VACANT' and not o['e'])]
    m=[]
    for o in out:
        if any(all(o[f]==q[f] for f in('name','link','s','e')) for q in m): continue
        m.append(o)
    res[k]=m
json.dump(res,open(OUT,'w'),indent=0,ensure_ascii=False)
D0=['2001-01-21','2009-01-21','2017-01-21','2021-01-21','2025-01-21']
if len(sys.argv)>5:
    for k,m in res.items():
        z=[]
        for d in D0:
            y=d[:4]; c=[o for o in m if (o['s']<=d) and (not o['e'] or (o['e']>d if o['ep']=='d' else o['e'][:4]>=y))]
            z.append(y[2:]+':'+('/'.join(f"{o['name']}[{o['party'][:3]}]{o['s'] if o['sp']=='d' else o['s'][:4]}~{o['e'] if o['ep']=='d' else o['e'][:4]}" for o in c) or '???'))
        print(k,'  '.join(z))
