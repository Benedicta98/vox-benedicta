# python3 -I evidence.py <scriptdir> <terms.json> <strength.json> <officers wiki dir> <people wiki dir> <wikidata dir> <out.json>
# collects, per (state, office), every person with dated evidence: L office list page, I person's article infobox, S party-strength table (year only), W Wikidata P39
import sys,re,json,glob,urllib.parse; sys.path.insert(0,sys.argv[1]); import wt
TF,SF,OW,PW,WD,OUT=sys.argv[2:8]
NAMES={'AL':'Alabama','AK':'Alaska','AZ':'Arizona','AR':'Arkansas','CA':'California','CO':'Colorado','CT':'Connecticut','DE':'Delaware','DC':'District of Columbia','FL':'Florida','GA':'Georgia','HI':'Hawaii','ID':'Idaho','IL':'Illinois','IN':'Indiana','IA':'Iowa','KS':'Kansas','KY':'Kentucky','LA':'Louisiana','ME':'Maine','MD':'Maryland','MA':'Massachusetts','MI':'Michigan','MN':'Minnesota','MS':'Mississippi','MO':'Missouri','MT':'Montana','NE':'Nebraska','NV':'Nevada','NH':'New Hampshire','NJ':'New Jersey','NM':'New Mexico','NY':'New York','NC':'North Carolina','ND':'North Dakota','OH':'Ohio','OK':'Oklahoma','OR':'Oregon','PA':'Pennsylvania','RI':'Rhode Island','SC':'South Carolina','SD':'South Dakota','TN':'Tennessee','TX':'Texas','UT':'Utah','VT':'Vermont','WV':'West Virginia','VA':'Virginia','WA':'Washington','WI':'Wisconsin','WY':'Wyoming','AS':'American Samoa','GU':'Guam','MP':'Northern Mariana Islands','PR':'Puerto Rico','VI':'Virgin Islands'}
def office_of(t):
    """(state, office) pairs named by an office title"""
    t=re.sub(r"[’']s\b",'',t); l=t.lower()
    if re.search(r'\b(deputy|assistant|chief of staff|chief deputy|first assistant|nominee|candidate|member|counsel|solicitor|senator|agricultur|labor|health|transport|commerce|revenue|insurance commissioner of (?!florida)|public safety|natural|administration|environment|human|city|county|counties|association|president|chair|united states (attorney|deputy|assistant)|legislative|homeland)',l) and not re.search(r'(auditor|treasurer).*insurance|insurance.*(auditor|treasurer)|financial officer',l): return []
    o=None
    if re.search(r'lieutenant governor|lt\. governor',l): o='LG'
    elif 'attorney general' in l: o='AG'
    elif re.search(r'secretary of (the )?(state|commonwealth)',l): o='SS'
    elif re.search(r'superintendent of (public instruction|education|public schools|schools)|state superintendent|school superintendent|state schools? superintendent|commissioner of education|education commissioner',l): o='SP'
    elif re.search(r'treasurer|chief financial officer',l) and 'comptroller of the' not in l: o='TR'
    elif re.search(r'auditor|comptroller|controller|commissioner of securities',l): o='AU'
    if not o: return []
    r=t
    for u in ['WV']+[k for k in NAMES if k!='WV']:
        n=NAMES[u]
        if re.search(r'\b'+n+r'\b',r): 
            if u=='WA' and 'Washington, D' in r: return [('DC',o)]
            return [] if o=='AU' and u in('CA','CT','FL','ID','IL','MD','NV','NY','SC','TX') and not re.search('comptroller|controller',l) else [(u,o)]
    return []
ix={}; q2t={}
for d in(OW,PW):
    for l in open(d+'/_index.jsonl'):
        r=json.loads(l); 
        if r.get('missing'): continue
        r['dir']=d; ix[r['asked']]=r; ix[r['title']]=r
        if r['qid']: q2t[r['qid']]=r['title']
def nk(n):
    import unicodedata
    n=''.join(c for c in unicodedata.normalize('NFD',n) if not unicodedata.combining(c)).lower(); n=re.sub(r'["“”(][^"“”)]*["“”)]',' ',n); n=re.sub(r"[^a-z' -]",' ',n.replace('.','. ')).replace("'",''); 
    p=[x for x in n.replace('-',' ').split() if x not in('jr','sr','ii','iii','iv','dr','mrs','mr')]; return (p[0]+' '+p[-1]) if len(p)>1 else ' '.join(p)
QN={}; BORN={}; BIO={}; PAR={}; HUM=set()
MERGE={'Q16208416':'Q4661949'} # the article's sitelink item is a disambiguation item
ev={}   # key -> pid -> record
def pid(name,title='',qid=''):
    if title:
        t=urllib.parse.unquote(title).replace('_',' ').strip(); t=t[0].upper()+t[1:]
        r=ix.get(t)
        if r and r['dir']==PW and r['qid'] and r['title']!='' : return r['qid']
    return qid or 'n:'+nk(name)
def add(k,p,src,name,s,sp,e,ep,party='',ref='',acting=False,run=''):
    if src in 'WI' and (s and s<'1960'): return
    if k=='CA:AU' and src!='S' and p in('Q140047401',): return
    p=MERGE.get(p,p)
    ev.setdefault(k,{}).setdefault(p,[]).append(dict(src=src,name=name,s=s,sp=sp,e=e,ep=ep,party=party,ref=ref,acting=acting,run=run))
T=json.load(open(TF))
for k,m in T.items():
    for o in m:
        if o['e']=='' and o['ep']=='' and o['s']<'1998' and o['how']=='table' and o['name']!='VACANT' and k in('CA:SP','WI:SP'): pass
        add(k,'VACANT' if o['name']=='VACANT' else pid(o['name'],o['link']),'L',o['name'],o['s'],o['sp'],o['e'],o['ep'] ,o['party'],f"wp:{o['rev']}",o['acting'])
SS=json.load(open(SF))
for u,v in SS.items():
    if '_src' not in v: continue
    rev=v['_src'][1]
    for o,y in v.items():
        if o=='_src': continue
        o2={'SP2':'SP','LG2':'LG'}.get(o,o)
        if u in('SD','NM') and o in('SP','SP2'): continue
        for yy,l in y.items():
            for e in l:
                if re.search(r'^\d|appoint|abolish|established',e[0],re.I): continue
                add(f'{u}:{o2}','VACANT' if re.match(r'vacant',e[0],re.I) else pid(e[0],e[1]),'S',e[0],yy+'-01-01','Y',yy+'-12-31','Y',e[2],f'wp:{rev}',run=e[3])
# infoboxes
def infobox(x):
    m=re.search(r'\{\{\s*infobox (officeholder|politician|governor|lt governor|state representative|state senator)',x,re.I)
    if not m: return None
    i=m.start(); d=0; j=i
    while j<len(x):
        if x.startswith('{{',j): d+=1; j+=2; continue
        if x.startswith('}}',j): 
            d-=1; j+=2
            if d==0: break
            continue
        j+=1
    b=x[i:j]; F={}; cur=None
    # split fields at depth 1
    d=0; br=0; parts=['']; k=2
    while k<len(b)-2:
        if b.startswith('{{',k): d+=1; parts[-1]+='{{'; k+=2; continue
        if b.startswith('}}',k): d-=1; parts[-1]+='}}'; k+=2; continue
        if b.startswith('[[',k): br+=1; parts[-1]+='[['; k+=2; continue
        if b.startswith(']]',k): br=max(0,br-1); parts[-1]+=']]'; k+=2; continue
        if b[k]=='|' and d==0 and br==0: parts.append(''); k+=1; continue
        parts[-1]+=b[k]; k+=1
    for p in parts[1:]:
        if '=' in p: a,c=p.split('=',1); F[a.strip().lower().replace(' ','_')]=c.strip()
    return F
unm=[]
IB={}
for t,r in list(ix.items()):
    if r['dir']!=PW or r['title']!=t or r['title'] in IB: continue
    x=wt.clean(open(PW+'/'+r['file']).read()); F=infobox(x)
    if not F: unm.append(t); continue
    IB[t]=1; par=wt.plain(re.sub(r'<br.*','',wt.tpl(F.get('party','')),flags=re.S|re.I)); bd=wt.dates(wt.plain(wt.tpl(re.sub(r'\{\{\s*(birth[^|}]*|b-da)\|(?:df=\w+\||mf=\w+\|)?(\d{4})\|(\d+)\|(\d+)[^}]*\}\}',r'\2-\3-\4',F.get('birth_date',''),flags=re.I))))
    # a numbered term without its own office key continues the previous office
    last=''
    for n in ['']+[str(i) for i in range(1,17)]:
        own=[F.get(q+n) for q in('office','title','order')]; other=[q for q in F if re.match(r'^(state_\w+|jr/sr|constituency\w*|ambassador_from|country|district|state|minister|majority\w*|minority\w*)'+n+'$',q) and F[q]] if n else []
        if any(own): last=n
        elif n and F.get('term_start'+n) and re.search(r'\d(st|nd|rd|th)\b.*(,|and|&).*\d(st|nd|rd|th)\b',F.get('office'+last) or '') and not other and not(n=='1' and not F.get('term_start')): F['office'+n]=F.get('office'+last) or F.get('title'+last) or ''
    for f,v in list(F.items()):
        m=re.match(r'^(office|title|state_\w+|order|position|jr/sr)(\d*)$',f)
        if not m or not v or m.group(1) not in('office','title','order','position'): continue
        n=m.group(2); v2=wt.plain(wt.tpl(v)); A=office_of(v2) 
        if not A and m.group(1)=='office' and F.get('order'+n): A=office_of(wt.plain(wt.tpl(F['order'+n]))+' '+v2)
        if not A: continue
        alt=n if any(F.get(q+n) for q in('term_start','termstart','term')) else ('1' if n=='' and not F.get('office1') and not F.get('title1') else '' if n=='1' and not F.get('office') and not F.get('title') else n)
        g=lambda q:F.get(q+alt) or ''
        ts=wt.plain(wt.tpl(g('term_start') or g('termstart'))); te=wt.plain(wt.tpl(g('term_end') or g('termend')))
        a=wt.dates(ts); b=wt.dates(te)
        if not a: 
            ts=wt.plain(wt.tpl(g('term'))); a=wt.dates(ts); b=a[1:]
            if not a: continue
        for u,o in A: add(f'{u}:{o}',r['qid'] or 'n:'+nk(t),'I',re.sub(r' \(.*','',t),a[0][0],a[0][1],b[0][0] if b else '',b[0][1] if b else 'o',par,f"wp:{r['revid']}",bool(re.search('acting|interim',ts+v2,re.I)))
# wikidata
def iso(v): return v['value'].lstrip('+')[:10] if v else ''
PR={'11':'d','10':'m','9':'y'}
pos=json.load(open(WD+'/_positions.json'))
for f in sorted(glob.glob(WD+'/ppid_*.json')):
    for r in json.load(open(f))['results']['bindings']:
        q=r['p']['value'].split('/')[-1]; QN[q]=r.get('pLabel',{}).get('value','')
        if r.get('human',{}).get('value','').endswith('/Q5'): HUM.add(q)
        if 'born' in r: BORN.setdefault(q,r['born']['value'][:10])
        if 'bio' in r: BIO[q]=r['bio']['value']
        if 'party' in r: 
            z=[r.get('partyLabel',{}).get('value',''),iso(r.get('ps')),iso(r.get('pe'))]
            if z not in PAR.setdefault(q,[]): PAR[q].append(z)
seen=set()
def wd(q,name,ks,r,pq):
    if r['rank']['value'].endswith('Deprecated'): return
    s,e=iso(r.get('s')),iso(r.get('e')); 
    for k in ks:
        z=(q,k,s,e)
        if z in seen: continue
        seen.add(z); add(k,q,'W',name,s,PR.get(r.get('sprec',{}).get('value'),'n') if s else 'n',e,PR.get(r.get('eprec',{}).get('value'),'n') if e else 'o',r.get('partyLabel',{}).get('value',''),f'wd:{q}#{pq}')
for f in sorted(glob.glob(WD+'/pp39_*.json')):
    for r in json.load(open(f))['results']['bindings']:
        q=r['p']['value'].split('/')[-1]; pq=r['pos']['value'].split('/')[-1]; ks=set(pos.get(pq,[])); lab=r.get('posLabel',{}).get('value','')+' '+r.get('ofLabel',{}).get('value','')
        if pq not in pos: ks|={f'{u}:{o}' for u,o in office_of(lab)}
        if ks: wd(q,QN.get(q,''),ks,r,pq)
for f in sorted(glob.glob(WD+'/p39_*.json')):
    for r in json.load(open(f))['results']['bindings']:
        q=r['p']['value'].split('/')[-1]; pq=r['pos']['value'].split('/')[-1]; 
        if q in QN: continue
        if 'article' in r and False: pass
        nm=r.get('pLabel',{}).get('value',''); wd(q,nm,pos[pq],r,pq); BORN.setdefault(q,r.get('born',{}).get('value','')[:10])
# unify name-only ids with QIDs inside the same office
for k,m in ev.items():
    byn={}
    for p in m:
        if p.startswith('Q'):
            for r in m[p]: byn.setdefault(nk(r['name']),set()).add(p)
    for p in [p for p in m if p.startswith('n:')]:
        c=byn.get(p[2:]) or set()
        if len(c)==1: m[next(iter(c))]+=m.pop(p)
json.dump(dict(ev=ev,name=QN,born=BORN,bio=BIO,party=PAR,title=q2t,human=sorted(HUM)),open(OUT,'w'),ensure_ascii=False,indent=0)
print(len(ev),'offices; no infobox:',unm)
