"""Who was mayor on each start day: list pages (WL), biographies (BIO), Wikidata P6/P39 (WD) -> stage/hist2/mayors/*.csv"""
import sys; sys.path.insert(0,sys.argv[1])
from pages import *; from wikiparse import span,party as PARTY
import csv,re,unicodedata,collections,datetime
DAYS=['2001-01-21','2009-01-21','2017-01-21','2021-01-21','2025-01-21']; OUT=U+'/stage/hist2/mayors'
rd=lambda f:list(csv.DictReader(open(f,encoding='utf-8')))
cities=rd(TMP+'/cities.csv'); uni={r['geoid']:r for r in rd(U+'/stage/local-officials/_universe_step1.csv')}; persons=rd(TMP+'/persons.csv')
pq={p['qid']:p for p in persons if p['qid']}; pk={p['key']:p for p in persons}
WL=json.load(open(TMP+'/wl_terms.json')); BIO=json.load(open(TMP+'/bio_terms.json')); WD=json.load(open(TMP+'/wd_terms.json')); OFF=json.load(open(TMP+'/wd_offices.json'))
EX=json.load(open(TMP+'/extra_terms.json')) if os.path.exists(TMP+'/extra_terms.json') else {}
BP=load('biopages'); base={b['item']:b.get('enwiki','') for b in json.load(open(U+'/stage/local-officials/_wd_base.json'))}
OK_OFF={k for k,v in OFF.items() if re.search(r'mayor|supervisor of|president of',v['label'],re.I) and not re.search(r'vice|deputy|election|council|county|board|pro tem|borough president|chief of staff',v['label'],re.I)}
p1313={b['office'] for b in json.load(open(U+'/stage/local-officials/_wd_base.json')) if b.get('office')}
en2q={};q2en={}
for r in WD:
    if r.get('en'): en2q[r['en']]=r['person']; q2en[r['person']]=r['en']
for t,q in (json.load(open(TMP+'/title_qid.json')).items() if os.path.exists(TMP+'/title_qid.json') else ()): q and (en2q.setdefault(t,q), q2en.setdefault(q,t))
wparty=collections.defaultdict(list)
for r in json.load(open(TMP+'/wd_party.json'))+(json.load(open(TMP+'/wd_party2.json')) if os.path.exists(TMP+'/wd_party2.json') else []): 
    if not r['rank'].endswith('DeprecatedRank'): wparty[r['person']].append(r)
def norm(s): return re.sub(r'[^a-z ]','',re.sub(r"[-.]",' ',unicodedata.normalize('NFKD',s).encode('ascii','ignore').decode().lower())).strip()
SUF={'jr','sr','ii','iii','iv','v','md','phd','esq'}
NICK=[l.split() for l in '''william bill will billy willie|robert bob rob bobby bert|richard dick rick rich ricky richie|james jim jimmy jamie|john jack johnny jon|joseph joe joey|thomas tom tommy|charles charlie chuck chip|edward ed eddie ted ned|michael mike mick mickey|patrick pat paddy|patricia pat patty trish|elizabeth liz beth betty betsy eliza|margaret peggy maggie meg marge|kathleen kathy kay katie|katherine kathy kate katie kay catherine cathy|susan sue susie suzanne|deborah debbie deb debra|barbara barb|judith judy|jennifer jenny jen|christopher chris|christine chris chrissy christina|daniel dan danny|david dave davey|donald don donnie|douglas doug|eugene gene|frederick fred freddie|gerald jerry gerry|jerome jerry|lawrence larry laurence|leonard len lenny|matthew matt|nicholas nick|peter pete|philip phil phillip|raymond ray|ronald ron ronnie|samuel sam sammy|stephen steve steven|theodore ted teddy|timothy tim|vincent vince|walter walt|kenneth ken kenny|gregory greg|jeffrey jeff geoffrey|anthony tony|benjamin ben|andrew andy drew|alexander alex al|albert al bert|alfred al fred|arthur art|abraham abe|allen al|alan al|harold hal harry|henry hank harry|francis frank fran|franklin frank|george jorge|jacob jake|joshua josh|louis lou lewis luis|martin marty|melvin mel|nathaniel nate nathan|randall randy randolph|roger rod|roland rollie|russell russ|sandra sandy|stanley stan|stuart stu stewart|victoria vicki vicky|virginia ginny|wallace wally|wesley wes|zachary zach|jacqueline jackie|rebecca becky|cynthia cindy|pamela pam|teresa terry theresa terri|terrence terry terrance|clifford cliff|clinton clint|bradley brad|calvin cal|carolyn carol|cornelius neil|curtis curt|dennis denny|dorothy dottie dot|edwin ed|ernest ernie|florence flo|gilbert gil|herbert herb|irving irv|jonathan jon|kimberly kim|leroy roy lee|lillian lil|milton milt|mitchell mitch|norman norm|oliver ollie|reginald reggie|salvatore sal|sidney sid|sylvester sly|tobias toby|vernon vern|wilbur will|winifred winnie|antonio tony|jose joe|quentin quinton|robert roberto|steven stephen esteban'''.split('|')]
ng=collections.defaultdict(set)
for i,g in enumerate(NICK):
    for w in g: ng[w].add(i)
def parts(n):
    n=re.sub(r'\([^)]*\)','',n); qk=re.findall(r'["“”\']([A-Za-z. ]{2,14})["“”\']',n); w=[x for x in norm(re.sub(r'["“”][^"“”]*["“”]','',n)).split() if x not in SUF]
    return (w[0] if w else '',w[-1] if w else '',[x for x in w[:-1]]+[norm(q) for q in qk],w)
def same(a,b):
    """a,b: (name,title,qid)"""
    if a[2] and b[2] and a[2]==b[2]: return True
    if a[1] and b[1] and a[1]==b[1]: return True
    if a[1] and b[1] and a[1]!=b[1] and a[1] in BP['pages'] and b[1] in BP['pages']: return False
    x=parts(a[0]);y=parts(b[0])
    if x[1]!=y[1] and x[1] not in y[3][1:] and y[1] not in x[3][1:]: 
        return False
    for i,f in enumerate(x[2] or [x[0]]):
        for j,g in enumerate(y[2] or [y[0]]):
            if f==g and len(f)>1 or (len(f)==1 or len(g)==1) and i==j==0 and f[:1]==g[:1] or f[:3]==g[:3] and len(f)>2 or ng[f]&ng[g]: return True
    return False
INF='9999-12-31'
def term(src,name,title,qid,s,e,opn,party='',acting=False,ref='',raw='',unk=False):
    t=resolve(BP,title) if title else ''
    if t and src!='BIO' and (re.search(r'\{\{\s*(hndis|disambig|surname|human name)|may (also )?refer to',BP['pages'][t]['text'],re.I) or not re.search(r'mayor|supervisor',BP['pages'][t]['text'],re.I)): t=''   # link leads to somebody else or to a name page
    title=t or ''; qid=qid or en2q.get(title,'')
    if not title and qid: title=q2en.get(qid,'')
    a,b=span(s); 
    if opn: c=d=INF
    elif e: c,d=span(e)
    else: c,d=a,INF
    if len(e or '')==10: d=c
    if d<b and len(s)<10: b=max(a,d)
    return dict(src=src,name=name,title=title,qid=qid,s=s,e='' if opn else (e or ''),open=opn,smin=a,smax=b,emin=c,emax=d,party=party,acting=acting,ref=ref,raw=raw,unk=unk)
def sane(t): return not (t['e'] and t['e'][:4]<t['s'][:4])
H27={r['geoid']:r for r in rd(U+'/stage/local-officials/cities_50k_mayors.csv')}
def pairwd(L):
    """one statement with several start/end qualifiers: pair them in order"""
    g=collections.defaultdict(list)
    for r in L: g[r['via'],r.get('st') or r['person'],r['person']].append(r)
    o=[]
    for v in g.values():
        S=sorted({(r['start'],r.get('sp')) for r in v}); E=sorted({(r['end'],r.get('ep')) for r in v if r.get('end')})
        if len(S)<2 and len(E)<2: o.append(v[0]); continue
        for i,(a,p) in enumerate(S):
            r={k:x for k,x in v[0].items() if k not in('end','ep')}; r['start']=a;r['sp']=p
            ee=[e for e in E if e[0]>=a and (i+1>=len(S) or e[0]<=S[i+1][0][:4]+'-12-31T')]
            if ee: r['end'],r['ep']=ee[0]
            elif i+1<len(S): r['end'],r['ep']=S[i+1]
            o.append(r)
    return o
def build(c):
    q=uni[c['geoid']]['qid']; T=[]
    for x in WL.get(q,[]):
        T.append(term('WL',x['name'],x['link'],'',x['start'],x['end'],x['open'],x['party'],x['acting'],f"{x['page']}@{x['revid']}",'endinf' if x.get('endinf') else x['k'],bool(x.get('unk'))))
    for x in BIO.get(q,[]): T.append(term('BIO',x['name'],x['link'],'',x['start'],x['end'],x['open'],x['party'],x['acting'],f"{x['page']}@{x['revid']}",x['partyraw']))
    for x in EX.get(c['geoid'],[]): T.append(term(x['src'],x['name'],x.get('link',''),'',x['start'],x['end'],x.get('open',False),x.get('party',''),x.get('acting',False),x['ref']))
    T+=elecs(c)
    T=[t for t in T if not any(t['src']==z[0] and re.search(z[1],t['name']) and (not z[2] or t['s'].startswith(z[2])) for z in DROP.get(c['geoid'],[]))]
    for d in DAYS:
        x=SNAP.get(c['geoid']+'|'+d)
        if x: T.append(term('SNAP',x['name'],x['link'],'',d,plus(d,1),False,x['party'],x['acting'],x['ref']))
    h=H27.get(c['geoid'])
    if h and h['confidence'] in('high','medium') and h['head_name'] and h['head_start'] and h['head_start']<='2025-01-21' and c['conf'] in('h','m') and h['head_name'].split()[-1]==c['name2027'].split()[-1]:
        hs=h['head_start']; pr={r.get('sp') for r in WDC.get(q,[]) if r['start'][:10]==hs}
        if pr and '11' not in pr: hs=hs[:7] if '10' in pr else hs[:4]
        elif not pr and hs[5:]=='01-01' and c['usps'] not in('NJ','NY') : hs=hs[:4]
        T.append(term('P27',c['name2027'],'','',hs,'',True,'',False,'stage/local-officials/cities_50k_mayors.csv#'+c['geoid']))
    for r in pairwd(WDC.get(q,[])):
        s=r['start'][:10]; sp=r.get('sp'); s=s if sp=='11' else s[:7] if sp=='10' else s[:4]
        e=r.get('end','')[:10]; ep=r.get('ep'); e=(e if ep=='11' else e[:7] if ep=='10' else e[:4]) if e else ''
        if s[5:]=='01-01': s=s[:4]                    # day-precise 1 January is often only a year in Wikidata
        if e[5:]=='01-01': e=e[:4]
        nm=r.get('personLabel',''); nm=LAB.get(r['person'],nm) if re.fullmatch(r'Q\d+',nm) else nm
        T.append(term('WD',nm,r.get('en',''),r['person'],s,e,not e,'',r.get('role')=='Q4676846',f"{q}#{r['via']}/{r['person']}"))
    return [t for t in T if sane(t) and not any(t['src']==z[0] and re.search(z[1],t['name']) and (not z[2] or t['s'].startswith(z[2])) for z in DROP.get(c['geoid'],[]))]
WDC=collections.defaultdict(list)
LAB=json.load(open(TMP+'/wd_labels.json')) if os.path.exists(TMP+'/wd_labels.json') else {}
q2c={uni[c['geoid']]['qid']:c for c in cities}
def city_in_label(o,q): 
    l=norm(OFF[o]['label']); n=norm((base.get(q) or q2c[q]['name']).split(',')[0]); return n.replace('saint ','st ') in l.replace('saint ','st ') or n.split()[0] in l
for r in WD:
    if r.get('start') and r['person'].startswith('Q') and not r['rank'].endswith('DeprecatedRank') and not r['start'].startswith('-') and (r['via']!='P39' or r['office'] in OK_OFF and city_in_label(r['office'],r['item']) or r['office'] in p1313 and re.search(r'mayor|supervisor|president',OFF.get(r['office'],{}).get('label',''),re.I) and city_in_label(r['office'],r['item'])): WDC[r['item']].append(r)
def cluster(T):
    P=[]
    for t in T:
        a=(t['name'],t['title'],t['qid'])
        for p in P:
            if any(same(a,(x['name'],x['title'],x['qid'])) for x in p): p.append(t);break
        else: P.append([t])
    for i,p in enumerate(P):
        for t in p: t['p']=i
    return P
def close(T):
    """an open-ended statement (Wikidata without end date, infobox without end) ends when somebody else is documented to have started later"""
    cur={t['p']:t['smin'] for t in T if t['src']=='P27'}
    for t in T:
        if t['p'] in cur and t['smin']>=plus(cur[t['p']],-400): continue      # still in office on 2026-12-31
        if t['open'] and t['src'] in('WD','BIO') or t['src']=='WL' and (t['open'] or t['unk']):
            L=[o for o in T if o['p']!=t['p'] and o['smin']>t['smax'] and not o['acting'] and not o['unk'] and o['src']!='SNAP' and (o['src']!=t['src'] or t['src']=='WD' or t['src']=='WL')]
            if t['src'] in ('WL','BIO') : L=[o for o in L if o['src']=='WL' or t['src']=='BIO']
            if t['src']=='WD' and False: pass
            if L:
                o=min(L,key=lambda o:(o['smin'],o['smax'])); t['open']=False; t['closed']=o['s']; t['emin'],t['emax']=o['smin'],o['smax']
                if len(o['s'])==10: t['emin']=t['emax']=o['s']
SNAP=json.load(open(TMP+'/snap_ok.json')); REJ=json.load(open(TMP+'/snap_rejected.json')); CHO=json.load(open(TMP+'/chosen_by.json'))
exec(open(sys.argv[1]+'/corrections.py').read())
VAC={**json.load(open(TMP+'/snap_vacant.json')),**(json.load(open(TMP+'/snap_vacant_a.json')) if os.path.exists(TMP+'/snap_vacant_a.json') else {})}
ELC=collections.defaultdict(list)
if os.path.exists(TMP+'/elec_terms.json'):
    for e in json.load(open(TMP+'/elec_terms.json')):
        if len(e['date'])>=7 and '1995'<e['date'] and e['before'] and e['after']: ELC[e['geoid']].append({**e,'date':e['date'] if len(e['date'])==10 else e['date']+'-28'})
    for v in ELC.values(): v.sort(key=lambda e:e['date'])
def plus(d,n): return (datetime.date.fromisoformat(d)+datetime.timedelta(days=n)).isoformat()
def nameok(n): return bool(re.search(r'[A-Za-z]{2,} .*[A-Za-z]{2,}',n)) and not re.search(r'TBD|vacant|election|elect',n,re.I)
def elecs(c):
    """the winner of one election who is the incumbent at the next one (at most 5 years later) held the office in between"""
    L=ELC.get(c['geoid'],[]); T=[]
    for a,b in zip(L,L[1:]):
        if nameok(a['after']) and nameok(b['before']) and same((a['after'],a['after_link'],''),(b['before'],b['before_link'],'')) and b['date']<=plus(a['date'],1830) and b['date']>a['date']:
            t=term('EL',a['after'],a['after_link'],'',a['date'],b['date'],False,'',False,a['ref']+' + '+b['ref'],'',False)
            if same((a['before'],a['before_link'],''),(a['after'],a['after_link'],'')): t['smax']=t['smin']
            else: t['smax']=plus(a['date'],75); t['elec']=1
            t['emax']=plus(b['date'],75); T.append(t)
    return T
def refine(c,T,P):
    """election articles narrow year-precise dates: the incumbent on election day was still in office, the newcomer not yet"""
    for e in ELC.get(c['geoid'],[]):
        E=e['date']
        for p in P:
            n=(p[0]['name'],next((t['title'] for t in p if t['title']),''),next((t['qid'] for t in p if t['qid']),''))
            isb=nameok(e['before']) and same((e['before'],resolve(BP,e['before_link']) or '',''),n); isa=nameok(e['after']) and same((e['after'],resolve(BP,e['after_link']) or '',''),n)
            for t in p:
                if t['src'] in('EL','SNAP'): continue
                if isb and t['emin']<E<=t['emax'] and t['smin']<E and len(t['e'])<10 and not t['open']: t['emin']=E;t['ref']+=' + EL:'+e['ref'] if e['ref'] not in t['ref'] else ''
                if isa and not isb and t['smin']<E<=t['smax'] and len(t['s'])<10: t['smin']=E;t['ref']+=' + EL:'+e['ref'] if e['ref'] not in t['ref'] else ''
def weaken(c,T):
    """a start without a documented end proves nothing about later years unless the person is the holder of the pack's 2026-12-31 row"""
    inc={t['p'] for t in T if c['name2027'] and c['conf'] in('h','m') and same((t['name'],t['title'],t['qid']),(c['name2027'],q2en.get(c['key'],''),c['key'] if c['key'].startswith('Q') else ''))}
    for t in T:
        o=t['open'] or t.get('closed')
        t['weak']=bool(o) and t['p'] not in inc and t['src'] in('WD','BIO','ART') or t['src']=='WL' and not t['open'] and t['raw']=='endinf' and t['emin']>plus(t['smax'],4400)
def turnover(T):
    """documented month-day of the city's changeovers since 1985"""
    md=set()
    for t in T:
        if t['src'] not in('EL','SNAP') and not t['acting'] and t['s']>='1985' and len(t['s'])>=7 and not(t['src']=='WD' and len(t['s'])<10): md.add(t['s'][:10])
    return md
def early(md,exclude):
    """True: every documented regular changeover lies in Nov..20 Jan; False: all outside 1..31 Jan and Nov/Dec; None: mixed or fewer than two"""
    m=sorted({x for x in md})
    yrs={x[:7] for x in m}
    if len(yrs)<1: return None
    a=[x for x in m if x[5:7]=='01' and (len(x)==7 or x[8:]<='20') or x[5:7] in('11','12')]
    if len(a)==len(m) and all(len(x)>7 or x[5:7]!='01' for x in m): return True
    b=[x for x in m if '02'<=x[5:7]<='10']
    if len(b)==len(m): return False
    return None
W=collections.defaultdict(set)
def view(T,src,d):
    D=set();Z=set()
    for t in T:
        if t['src']!=src: continue
        if t['weak'] and d>plus(t['smax'],400): W[d].add(t['p']); continue
        if t['smax']<=d and d<t['emin'] and not t['unk']: D.add(t['p'])
        elif t['smin']<=d and d<t['emax'] : Z.add(t['p'])
    return D,Z-D
def cont(p,d,srcs=None):
    """continuous service of person p's terms (one source) that includes d -> earliest start term"""
    L=sorted([t for t in p if t['smin']<=d],key=lambda t:(t['smin'],t['emax'])); cur=None
    L=[t for t in L]
    # walk back from the term that includes d
    inc=[t for t in L if d<=t['emax']]
    if not inc: return None
    cur=max(inc,key=lambda t:(t['smax']<=d,t['smin'])); ch=True
    while ch:
        ch=False
        for t in L:
            if t['smin']<cur['smin']:
                gap=(datetime.date.fromisoformat(cur['smin'])-datetime.date.fromisoformat(min(t['emax'],'2100-01-01'))).days
                if t['emax']>=cur['smin'] or gap<=31: cur=t;ch=True;break
    return cur
def party_at(raw,d):
    seg=[s for s in re.split(r' ; |\n',raw) if PARTY(s)]
    if not seg: return ''
    if len({PARTY(s) for s in seg})==1: return PARTY(seg[0])
    y=int(d[:4]); hit=set()
    for s in seg:
        m=re.search(r'(before|until|prior to)\s+(?:\w+ )?(\d{4})',s,re.I); n=re.search(r'(\d{4})\s*[–—-]\s*(\d{4}|present)?',s); k=re.search(r'(since|after)\s+(\d{4})',s,re.I)
        if m: ok=y<int(m.group(2))
        elif n: ok=int(n.group(1))<=y and (not n.group(2) or n.group(2)=='present' or y<int(n.group(2)))
        elif k: ok=y>=int(k.group(2))
        else: ok=None
        if ok: hit.add(PARTY(s))
    return hit.pop() if len(hit)==1 else '?'
WPN={'Q29552':'D','Q29468':'R','Q327591':'I','Q1384':'','Q558334':'L','Q849158':'G','Q5020915':'O'}
def wdparty(q,d):
    H=set()
    for r in wparty.get(q,[]):
        if r.get('start','')[:10]>d or (r.get('end') and r['end'][:10]<=d): continue
        c=PARTY(r['partyLabel']) or ('I' if 'independent' in r['partyLabel'].lower() else ''); 
        if c: H.add(c)
        else: UNM[r['partyLabel']]+=1
    return H.pop() if len(H)==1 else ('?' if H else '')
UNM=collections.Counter()
PN=collections.defaultdict(list)
for p in persons: PN[parts(p['name'])[:2]].append(p)
sp=lambda t:' (named in the dated article)' if t['src']=='SNAP' else f" ({t['s']}–{t['e']})"
HP={}; rows=[];conf=[];amb=[];cov=collections.Counter()
pri={'WL':0,'GOV':0,'BIO':1,'ART':2,'EL':3,'WD':4,'SNAP':5,'P27':6}
def refs(P,srcs,d): return ' | '.join(sorted({t['src']+':'+t['ref'] for t in P if t['src'] in srcs and t['smin']<=d and d<t['emax']}))
keyreg={}
SZ=lambda i:'001-050' if i<50 else '051-150' if i<150 else '151-300' if i<300 else '301-600' if i<600 else '601-982'
for i,c in enumerate(cities):
    T=build(c)
    for d in DAYS:                                    # the later name is documented to have started after the start day: the article of the start day was right
        x=REJ.get(c['geoid']+'|'+d)
        if x and x['why'].startswith('another_name') and x['later'] and x['term']:
            st=[t for t in T if t['src'] in('WL','BIO','ART','WD','EL') and any(same((n,'',''),(t['name'],t['title'],t['qid'])) for n in x['later']) and t['smax']>=d]
            ex_=[t for t in st if d<t['smin']<=plus(d,140)]
            if ex_ and not any(t['smin']<=d<t['emax'] for t in st):
                y=x['term']; o=ex_[0]; T.append(term('SNAP',y['name'],y['link'],'',d,plus(d,1),False,y['party'],y['acting'],y['ref']+f"; successor from {o['s']} in {o['src']}:{o['ref']}")); T[-1]['okh']=1; REJ.pop(c['geoid']+'|'+d)
    P=cluster(T); close(T); refine(c,T,P); weaken(c,T); md=turnover(T); S=sorted({t['src'] for t in T},key=lambda s:pri[s])
    for d in DAYS:
        z=HOLD.get((c['geoid'],d)); u0=SETU.get((c['geoid'],d)); br=dict(day=d,city_row=c['city_row'],geoid=c['geoid'],place=c['place'],st=c['st'],usps=c['usps'],city=c['name'],status='u')
        if u0:
            rows.append(dict(br,flags='unverified',sources=u0[1])); cov[d,SZ(i),'missing']+=1
            conf.append(dict(day=d,geoid=c['geoid'],usps=c['usps'],city=c['name'],field='holder',value_kept='u',source_kept=u0[1],value_other=u0[0],source_other=u0[2])); continue
        if z:
            nm=z['name']; qid=z.get('qid','') or en2q.get(z.get('link',''),''); key=z.get('key') or (pq[qid]['key'] if qid in pq else qid) or (c['key'] if c['key'] and same((nm,'',''),(c['name2027'],'','')) else 'm'+c['geoid']+'-'+re.sub(r' +','-',norm(nm)))
            kt='pack' if key in pk else 'wikidata' if key.startswith('Q') else 'provisional'
            if kt=='provisional':
                for (g,k,n) in list(keyreg):
                    if g==c['geoid'] and k.startswith('m') and same((nm,'',''),(n,'','')): key=k
                keyreg[c['geoid'],key,nm]=1
            sv=z.get('since',''); rows.append(dict(br,status='held',name=nm,person_key=key,key_type=kt,wikidata=qid,wikipedia_title=z.get('link',''),party=z.get('party',''),party_source=z.get('psrc',''),since=sv,since_precision={10:'day',7:'month',4:'year',0:''}[len(sv)],since_source=z.get('ssrc','') if sv else '',since_grade=z.get('sg','t') if sv else 'u',office_title=c['title'],form=c['form'],grade=z.get('grade','t'),how='corrected',n_sources=z.get('n',1),sources=z['src'],flags=' '.join(sorted({'corrected',*z.get('flags',[]),*(['single_source'] if z.get('n',1)<2 else []),*([] if sv else ['since_undocumented'])})),_c=[]))
            ct='two' if z.get('n',1)>1 else 'one'; cov[d,SZ(i),ct]+=1
            if 'acting' in z.get('flags',[]): cov[d,SZ(i),'acting']+=1
            for o in z.get('other',[]): conf.append(dict(day=d,geoid=c['geoid'],usps=c['usps'],city=c['name'],field='holder',value_kept=nm,source_kept=z['src'],value_other=o[0],source_other=o[1]))
            HP[c['geoid']]=(d,None); continue
        # same side of 21 January both before and after the start day
        ea,eb=early({x for x in md if x[:4]<d[:4] and x[:4]>=str(int(d[:4])-25)},None),early({x for x in md if x[:4]>d[:4]},None); er=ea if ea is not None and ea==eb else None
        W.clear(); V={s:view(T,s,d) for s in S}; wk=set(W[d]); vote=collections.defaultdict(set); soft=collections.defaultdict(set); fl=set()
        for s,(D,Z) in V.items():
            if s=='WL' and len(D)>1 or s=='WD' and len(D)>1 or s=='BIO' and len(D)>1:
                # overlapping statements of one source: the latest start; acting service does not displace
                ts=[t for t in T if t['src']==s and t['p'] in D and t['smax']<=d<t['emin']]; b=max(ts,key=lambda t:(t['smin'],t['emin']!=INF)); 
                if sum(1 for t in ts if t['smin']==b['smin'] and t['p']!=b['p']): 
                    for x in D: soft[x].add(s)
                    fl.add('overlap_in_'+s); continue
                fl.add('overlap_in_'+s); D={b['p']}
            for x in D: vote[x].add(s)
            if not D:
                for x in Z: soft[x].add(s)
            else:
                for x in Z: 
                    if x not in D: soft[x].add(s+'?')
        if (CHO.get(c['geoid'],{}).get('v')=='council' or c['usps']=='CA') and any('SNAP' in v for v in vote.values()):
            for x in [x for x,v in vote.items() if v<={'WD','P27'}]:            # where the council chooses the mayor an open-ended or many-year Wikidata claim does not count against two dated articles
                ts=[t for t in P[x] if t['src'] in vote[x] and t['smax']<=d<t['emin']]
                if all(t['open'] or t.get('closed') or t['emin']>plus(t['smax'],900) for t in ts):
                    o=next(t for y in vote if 'SNAP' in vote[y] for t in P[y] if t['src']=='SNAP' and t['smax']<=d<t['emin'])
                    conf.append(dict(day=d,geoid=c['geoid'],usps=c['usps'],city=c['name'],field='holder',value_kept=o['name'],source_kept='SNAP:'+o['ref'],value_other=ts[0]['name']+sp(ts[0]),source_other=ts[0]['src']+':'+ts[0]['ref'])); del vote[x]
        win=None; how=''
        if vote:
            # the pack's 2027 row repeats Wikidata's start day: it only counts against a list that still names somebody else as the present mayor
            for x in list(vote):
                if 'P27' in vote[x] and 'WD' in vote[x] and len(vote)>1 and not any(t['src']=='WL' and t['open'] for y in vote if y!=x for t in P[y] if t['smax']<=d<t['emin']): vote[x]=vote[x]-{'P27'}
            prec=lambda x:max((len(t['s'])>=7 and len(t['e'])>=7 and not t.get('closed')) for t in P[x] if t['src'] in vote[x] and t['smax']<=d<t['emin'])
            lone=lambda x:vote[x]=={'WD'} and all(t['open'] or t.get('closed') for t in P[x] if t['src']=='WD' and t['smax']<=d<t['emin'])
            # a dated article that names the predecessor may lag behind a recent handover; against an older claim it is the contemporary record
            recent=any(t['smin']>=plus(d,-400) for y in vote if vote[y]!={'SNAP'} for t in P[y] if t['src'] in vote[y] and t['smax']<=d<t['emin'])
            dated=any(not t['open'] and not t.get('closed') and t['src'] in vote[y] or t['src'] in('WL','EL') and not t.get('closed') and t['src'] in vote[y] for y in vote if vote[y]!={'SNAP'} for t in P[y] if t['smax']<=d<t['emin'])
            snapk=lambda x:(1 if recent or dated else 0) if vote[x]=={'SNAP'} else 0
            R=sorted(vote,key=lambda x:(snapk(x),-len(vote[x]),lone(x),vote[x]!={'SNAP'} and any(v=={'SNAP'} for v in vote.values()) and not recent,not prec(x),min(pri[s] for s in vote[x]),str(P[x][0]['name'])))
            win=R[0]; how='definite'
            if len(R)>1 and len(vote[R[0]])==len(vote[R[1]])==1 and not prec(R[0]) and not prec(R[1]) and not (vote[R[0]]|vote[R[1]])&{'WL','EL'}:
                for x in R[:2]:
                    for t in P[x]:
                        if t['smax']<=d<t['emin']: amb.append(dict(day=d,geoid=c['geoid'],usps=c['usps'],city=c['name'],name=t['name'],start=t['s'],end=t['e'] or 'open',source=t['src'],ref=t['ref']))
                rows.append(dict(day=d,city_row=c['city_row'],geoid=c['geoid'],place=c['place'],st=c['st'],usps=c['usps'],city=c['name'],status='u',flags='conflict_unresolved')); cov[d,SZ(i),'missing']+=1; continue
            # a lone Wikidata open-ended claim loses against a list that names somebody else (even if only with year precision)
            if len(R)>1: fl.add('conflict')
            else:
                oth={x for x in soft if x!=win and any('?' not in s for s in soft[x])}
                if oth and vote[win]=={'WD'} and not soft[win]-{'WD'}:
                    ts=[t for t in P[win] if t['src']=='WD' and t['smax']<=d<t['emin']]
                    if any(t['open'] for t in ts): win=None; how='amb'; 
        if win is None:
            sx={x:{s for s in v if '?' not in s} for x,v in soft.items()}; sx={x:v for x,v in sx.items() if v}
            if vote:
                for x in vote: sx.setdefault(x,set()).update(vote[x])
            # narrow every person's dates by combining the sources that agree with each other
            merged={}
            for x in sx:
                ts=[t for t in P[x] if t['smin']<=d<t['emax'] and not t['unk'] and not (t['weak'] and d>plus(t['smax'],400))]
                if not ts: continue
                lo=max(t['smin'] for t in ts);hi=min(t['smax'] for t in ts);e0=max(t['emin'] for t in ts);e1=min(t['emax'] for t in ts)
                if lo<=hi and e0<=e1: merged[x]=(lo,hi,e0,e1)
            de=[x for x,(lo,hi,e0,e1) in merged.items() if hi<=d<e0]
            def handed(x):
                """year-precise edge on d's year: the neighbour in office must be documented on the right side of d"""
                if x not in merged: return False
                lo,hi,e0,e1=merged[x]; ok=True
                if hi>d: ok=any(t['p']!=x and t['emax']<=d and t['emax']>=plus(d,-400) and t['smin']<d and not t['unk'] for t in T)
                if ok and e0<=d: ok=any(t['p']!=x and t['smin']>d and t['smin']<=plus(d,400) for t in T)
                return ok
            if len(de)==1: win=de[0]; how='combined'
            elif len(sx)==1 and handed(next(iter(sx))): win=next(iter(sx)); how='only_possible'; fl.add('year_precision')
            elif len(sx)>1 and er is not None:
                # changeover in the start year at an unknown day; city's documented changeovers all fall on one side of 21 January
                y=d[:4]; inn=[x for x in sx if any(t['s'][:4]==y and len(t['s'])==4 and t['src'] in sx[x] for t in P[x])]; outg=[x for x in sx if any(t['e'][:4]==y and len(t['e'])==4 and t['src'] in sx[x] for t in P[x])]
                z=(set(inn)-set(outg)) if er else (set(outg)-set(inn))
                if len(inn)==1 and len(outg)==1 and len(sx)==2 and len(z)==1: win=z.pop(); how='changeover'; fl.add('changeover_day_derived')
        if win is not None and vote.get(win,set())|soft.get(win,set())<={'WD','WD?','P27','P27?'}:
            ts=[t for t in P[win] if t['src'] in('WD','P27') and t['smin']<=d<t['emax']]; opn=all(t['open'] or t.get('closed') for t in ts); lng=all(t['open'] or t.get('closed') or t['emin']>plus(t['smax'],900) for t in ts)       # a council that chooses its mayor every year or two: one statement over many years is not one term
            lt=[n for q in 'bc' for n in [(REJ.get(c['geoid']+'|'+d) or {}).get(q)] if n]
            if lt and all(same((n,'',''),(P[win][0]['name'],'','')) for n in lt[-1:]) and min(t['smin'] for t in ts)>=plus(d,-400): fl.add('named_in_the_later_article'); opn=lng=False      # recent start, and the next article revision names the same person
            if (opn or lng) and (CHO.get(c['geoid'],{}).get('v')=='council' or c['usps']=='CA'):
                rj=REJ.get(c['geoid']+'|'+d,{})
                conf.append(dict(day=d,geoid=c['geoid'],usps=c['usps'],city=c['name'],field='holder',value_kept='u',source_kept=(rj.get('a_ref') and f"{rj['a']}: SNAP:{rj['a_ref']}") or 'open-ended Wikidata claim is no proof where the council chooses the mayor',value_other=ts[0]['name']+sp(ts[0]),source_other=ts[0]['src']+':'+ts[0]['ref']))
                rows.append(dict(day=d,city_row=c['city_row'],geoid=c['geoid'],place=c['place'],st=c['st'],usps=c['usps'],city=c['name'],status='u',flags='unverified '+('open_wikidata_claim_only' if opn else 'long_wikidata_claim_only'),sources=ts[0]['src']+':'+ts[0]['ref'])); cov[d,SZ(i),'missing']+=1; continue
            if opn: fl.add('open_wikidata_claim_only')
        size=SZ(i); row=dict(day=d,city_row=c['city_row'],geoid=c['geoid'],place=c['place'],st=c['st'],usps=c['usps'],city=c['name'],status='u')
        if win is None:
            if vote or wk or any('?' not in s for v in soft.values() for s in v):
                for x in set(vote)|set(soft)|wk:
                    for t in P[x]:
                        if t['smin']<=d<t['emax']: amb.append(dict(day=d,geoid=c['geoid'],usps=c['usps'],city=c['name'],name=t['name'],start=t['s'],end=t['e'] or ('open' if t['open'] else ''),source=t['src'],ref=t['ref']))
                row['flags']='ambiguous_dates' if vote or soft else 'end_undocumented'
            rj=REJ.get(c['geoid']+'|'+d)
            if rj and (rj['a'] or rj['b']): 
                row['flags']=(row.get('flags','')+' unverified article_not_confirmed='+rj['why']).strip(); row['sources']=' | '.join(f"SNAP:{rj[q+'_ref']} names {rj[q]}" for q in 'abc' if rj[q])
            if c['geoid']+'|'+d in VAC: row['flags']=(row.get('flags','')+' vacant_in_dated_article').strip(); row['sources']='SNAP:'+VAC[c['geoid']+'|'+d]+(' | '+row['sources'] if row.get('sources') else '')
            rows.append(row); cov[d,size,'missing']+=1; continue
        ps=P[win]; sup={s for s in vote[win]|{s for s in soft[win] if '?' not in s}}; 
        for s in V:
            if win in V[s][1] : sup.add(s)
        if win in wk: sup|={t['src'] for t in ps if t['weak'] and t['smin']<=d<t['emax']}
        if any(t['src']=='WL' and t['open'] for t in ps) and not any(t['e'] for t in ps if t['src']!='SNAP') and not any(t['src']=='P27' for t in ps) and c['name2027'] and not same((ps[0]['name'],'',''),(c['name2027'],'','')): fl.add('end_undocumented')
        if sup-{'P27'}: sup-={'P27'}        # the pack's 2027 row rests on the same articles: never counted as a second source
        else: fl.add('source_pack2027_only')
        # since
        ST=[]
        for s in S:
            if s=='SNAP': continue
            t=cont([t for t in ps if t['src']==s],d)
            if t: ST.append(t)
        ST.sort(key=lambda t:(-len(t['s']),pri[t['src']])); best=None
        def comp(a,b): return a['smin'][:10]<=b['smax'] and b['smin']<=a['smax']
        ST2=[t for t in ST if t['smin']<=d]
        ph=HP.get(c['geoid'])
        if ph and ph[1] is not None and ph[1]!=win: ST2=[t for t in ST2 if t['smax']>ph[0]]          # somebody else is documented on an earlier start day
        if ST2:
            score=lambda t:(t['src']!='EL',sum(1 for o in ST2 if comp(t,o) and o['src']!='EL'),t['src']!='WD',len(t['s']),-pri[t['src']]); best=max(ST2,key=score)
            if best.get('elec'): fl.add('since_is_election_day')
            for o in ST2:
                if o['src'] in('EL','P27'): continue
                if not comp(best,o):
                    days=abs((datetime.date.fromisoformat(best['smin'])-datetime.date.fromisoformat(o['smin'])).days)
                    if days>31 : 
                        fl.add('since_conflict'); conf.append(dict(day=d,geoid=c['geoid'],usps=c['usps'],city=c['name'],field='since',value_kept=best['s'],source_kept=best['src']+':'+best['ref'],value_other=o['s'],source_other=o['src']+':'+o['ref']))
                    else: fl.add('since_day_differs')
        HP[c['geoid']]=(d,win)
        if best is None: fl.add('since_undocumented'); best={'s':'','src':'','smin':d}
        if 'conflict' in fl:
            for x in vote:
                if x!=win:
                    a=sorted([t for t in ps if t['src'] in vote[win] and t['smin']<=d<t['emax']],key=lambda t:t['src'] in('SNAP','P27'))[0]
                    for s in sorted(vote[x]):
                        o=[t for t in P[x] if t['src']==s and t['smin']<=d<t['emax']][0]
                        conf.append(dict(day=d,geoid=c['geoid'],usps=c['usps'],city=c['name'],field='holder',value_kept=a['name']+sp(a),source_kept=refs(ps,vote[win],d),value_other=o['name']+sp(o),source_other=o['src']+':'+o['ref']))
        ins=[t for t in ps if t['smin']<=d<t['emax'] and t['src'] in sup] or [t for t in ps if t['smin']<=d<t['emax']]
        if any(t['acting'] for t in ins) and best['smin']>=plus(d,-730): fl.add('acting')
        # identity
        title=next((t['title'] for t in sorted(ps,key=lambda t:pri[t['src']]) if t['title']),''); qid=next((t['qid'] for t in ps if t['qid']),'')
        nm=sorted(ins,key=lambda t:(pri[t['src']],))[0]['name']
        key='';kt=''
        if qid and qid in pq: key=pq[qid]['key'];kt='pack'
        elif c['key'] and same((nm,title,qid),(c['name2027'],'','')) : key=c['key'];kt='pack'
        elif qid: key=qid;kt='wikidata'
        else: key='m'+c['geoid']+'-'+re.sub(r' +','-',norm(nm)); kt='provisional'
        if kt!='pack' and title:
            a=parts(nm); tx=BP['pages'][title]['text'].replace('[[','').replace(']]','')
            for p in PN.get((a[0],a[1]),[]):
                m=re.search(r'\b[UL]:'+c['usps']+r'-(\w+)@',p['codes'])
                if m and re.search(r'\b'+re.escape(m.group(1).lstrip('0'))+r'(st|nd|rd|th)?\b',tx) and re.search(r'State (Senat|Hous|Assembl|Rep)|House of (Rep|Del)|General Assembly|Assembly|Senate',tx): key=p['key'];kt='pack';fl.add('pack_key_by_article')
        if kt=='provisional':
            # one person, one key: same city, earlier row with another spelling
            for (g,k,n) in list(keyreg):
                if g==c['geoid'] and k.startswith('m') and same((nm,'',''),(n,'','')): key=k
            keyreg[c['geoid'],key,nm]=1
        if (qid or key) in KEYFIX and KEYFIX[qid or key] in pk: key=KEYFIX[qid or key]; kt='pack'; fl.add('pack_key_by_article')
        # party
        wl=[t['party'] for t in ins if t['src'] in('WL','GOV') and t['party']]; wl=[p for p in wl]
        lab='NP' if 'NP' in wl else ''; wlp=[p for p in wl if p!='NP']; bi=[party_at(t['raw'],d) for t in ps if t['src']=='BIO']; bi=[p for p in bi if p and p!='NP']; wp=wdparty(qid,d) if qid else ''
        pt='';psrc=''
        for s,v in (('WL',wlp[0] if len(set(wlp))==1 else ''),('BIO',bi[0] if bi else ''),('WD',wp),('SNAP',next((t['party'] for t in ins if t['src']=='SNAP' and t['party']!='NP'),''))):
            if v and v!='?' and not pt: pt=v;psrc=s
        al={x for x in set(wlp)|set(bi)|{wp} if x and x not in('?','NP')}
        if len(al)>1: 
            fl.add('party_conflict')
            for s,v in (('WL',wlp[0] if wlp else ''),('BIO',bi[0] if bi else ''),('WD',wp)):
                if v and v not in(pt,'?'): conf.append(dict(day=d,geoid=c['geoid'],usps=c['usps'],city=c['name'],field='party',value_kept=pt,source_kept=refs(ps,[psrc],d) or psrc,value_other=v,source_other=s))
        if (c['geoid'],d) in PARTYFIX: pt,psrc=PARTYFIX[c['geoid'],d]; fl.add('party_corrected')
        for x in FLAGADD.get((c['geoid'],d),[]): fl.add(x)
        if '?' in bi+[wp] and not pt: fl.add('party_undetermined')
        if lab: fl.add('listed_nonpartisan')
        if c['nonpartisan']=='1': fl.add('nonpartisan_office')
        if len(sup)==1: fl.add('single_source')
        if sup=={'SNAP'}: fl.add('infobox_snapshot'); how='snapshot'; cov[d,SZ(i),'snapshot_only']+=1
        ct='two' if len(sup)>1 else 'one'; cov[d,size,ct]+=1
        for f in ('conflict','changeover_day_derived','acting'): 
            if f in fl: cov[d,size,f]+=1
        e=sorted({t['e'] for t in ins if t['e']},key=lambda x:-len(x))
        row.update(status='held',name=nm,person_key=key,key_type=kt,wikidata=qid,wikipedia_title=title,party=pt,party_source=psrc,since=best['s'],since_precision={10:'day',7:'month',4:'year',0:''}[len(best['s'])],since_source=best['src'],since_grade='t' if best['s'] else 'u',office_title=c['title'],form=c['form'],grade='d' if how=='changeover' else 't',how=how,n_sources=len(sup),sources=refs(ps,sup,d),flags=' '.join(sorted(fl)))
        row['_c']=[(t['smin'],t['emax']) for t in ps]; rows.append(row)
def w(f,R,cols):
    with open(OUT+'/'+f,'w',newline='',encoding='utf-8') as h:
        x=csv.DictWriter(h,cols,restval='',lineterminator='\n',extrasaction='ignore'); x.writeheader(); x.writerows(R)
prev={}
for r in rows:
    q=prev.get(r['geoid'])
    if q and r['status']=='held' and q['status']=='held' and q['person_key']==r['person_key'] and q['since']!=r['since'] and q['since'] and (not r['since'] or span(r['since'])[0]<=q['day'] or any(a<=q['day'] and b>r['day'] for a,b in r['_c'])):
        for k in ('since','since_precision','since_source'): r[k]=q[k]
    prev[r['geoid']]=r
rows.sort(key=lambda r:(r['day'],int(r['city_row'])))
for r in rows:
    if r.get('person_key') and r['key_type'] in('pack','wikidata'): r['person_key']='r'+r['person_key']          # one key format in all hist2 tables: r + the pack's realKey() (or the QID); provisional keys keep their m
    x=CHO.get(r['geoid'],{}); r['chosen_by_now']=x.get('v','')+('_yearly' if x.get('yearly') else ''); r['chosen_by_source']='wp:'+x['ref'].rsplit('@',1)[1] if x.get('ref') else ''
C='day city_row geoid place st usps city status name person_key key_type wikidata wikipedia_title party party_source since since_precision since_source since_grade office_title form grade how n_sources sources flags chosen_by_now chosen_by_source'.split()
w('mayors.csv',rows,C)
seen=set();cf=[]
for r in sorted(conf,key=lambda r:(r['day'],r['geoid'],r['field'],r['value_other'],r['source_other'])):
    k=tuple(r.values())
    if k not in seen: seen.add(k);cf.append(r)
w('conflicts.csv',cf,'day geoid usps city field value_kept source_kept value_other source_other'.split())
seen=set();am=[]
for r in sorted(amb,key=lambda r:(r['day'],r['geoid'],r['start'],r['name'],r['source'])):
    k=tuple(r.values())
    if k not in seen: seen.add(k);am.append(r)
w('ambiguous.csv',am,'day geoid usps city name start end source ref'.split())
cr=[]
for d in DAYS:
    for s,n in (('001-050',50),('051-150',100),('151-300',150),('301-600',300),('601-982',382)):
        cr.append(dict(day=d,size_class=s,expected=n,two_sources=cov[d,s,'two'],one_source=cov[d,s,'one'],missing=cov[d,s,'missing'],holder_conflict=cov[d,s,'conflict'],changeover_derived=cov[d,s,'changeover_day_derived'],acting=cov[d,s,'acting'],snapshot_only=cov[d,s,'snapshot_only']))
w('coverage.csv',cr,list(cr[0]))
for r in cr: print(*r.values())
print('conflicts',collections.Counter(r['field'] for r in cf),'ambiguous cells',len({(r['day'],r['geoid']) for r in am}),'unmapped party labels',UNM.most_common(12))
