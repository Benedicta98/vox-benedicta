# python3 -I build.py <scriptdir> <ev.json> <pack.json> <wiki dir> <people wiki dir> <outdir>
import sys,json,csv,re,collections; sys.path.insert(0,sys.argv[1]); from cells import *
EV,PK,OW,PW,OUT=sys.argv[2:7]; J=json.load(open(EV)); E=J['ev']
for m in E.values(): m.pop('Q48803319',None)   # open-ended 'Secretary of State of Alabama' claim of 1989 contradicted by the office page; listed in conflicts
P=json.load(open(PK)); ST=P['st']
IX={}
for d in(OW,PW):
    for l in open(d+'/_index.jsonl'):
        r=json.loads(l)
        if not r.get('missing'): IX[r['asked']]=IX[r['title']]=r
REV=lambda t:f"wp:{IX[t]['revid']}"
def rule(u,d,k):
    r=P['r'].get(f'{u}|{d}|{k}'); return r if r and r[6] is not None else None  # no cell in the pack: None
AS=json.load(open(sys.argv[7]))
def rv(u,d,k): r=rule(u,d,k); return r[0] if r else None
PRI={'I':0,'L':1,'W':2}; NAMES={'I':'person article infobox','L':'office list page','W':'Wikidata','S':'party strength table'}
# ---- cells whose status differs from the pack's rule cell (documented)
STATUS={('FL','SS','2001'):('elected','exec.sos',REV('Secretary of State of Florida')),('FL','SP','2001'):('elected','exec.edu',REV('Florida Department of Education')),('MN','TR','2001'):('elected','exec.treas',REV('Minnesota State Treasurer')),
 ('NJ','LG','2001'):('no_office','gov.lg',REV('Lieutenant Governor of New Jersey')),('NJ','LG','2009'):('no_office','gov.lg',REV('Lieutenant Governor of New Jersey')),
 ('DC','AG','2017'):('elected','exec.ag',REV('Attorney General for the District of Columbia')),('DC','AG','2021'):('elected','exec.ag',REV('Attorney General for the District of Columbia')),('DC','AG','2025'):('elected','exec.ag',REV('Attorney General for the District of Columbia')),
 ('DC','AG','2001'):('appointed','exec.ag',REV('Attorney General for the District of Columbia')),('DC','AG','2009'):('appointed','exec.ag',REV('Attorney General for the District of Columbia')),
 ('GU','AG','2001'):('appointed','exec.ag',REV('Attorney General of Guam')),
 ('IN','SP','2021'):('appointed','exec.edu',REV('Indiana Superintendent of Public Instruction')),
 **{('FL','AU',y):('no_office','exec.comp',REV('Chief Financial Officer of Florida')) for y in('2009','2017','2021','2025')}}
XFLAG={('FL','AU',y):['merged_into_TR'] for y in('2009','2017','2021','2025')}; XFLAG['IN','SP','2021']=['elected_office_ended_2021-01-11']
# ---- holders decided by hand (each from a downloaded page): person id, since, precision, grade, source, flags
MAN={('ID','LG','2001'):dict(vac='2001-01-03',src=REV('Lieutenant Governor of Idaho')),('OH','LG','2025'):dict(vac='2025-01-21',src=REV('Lieutenant Governor of Ohio')),
 ('AZ','SS','2009'):dict(vac='2009-01-21',src=REV('Ken Bennett')+';'+REV('Jan Brewer'),flags=['conflict']),
 ('FL','AG','2025'):dict(p='n:john guard',s='2025-01-21',sp='d',sg='d',ss='end of previous holder '+REV('Ashley Moody'),flags=['acting']),
 ('CA','SS','2021'):dict(p='n:james schwab',s='2021-01-18',sp='d',sg='d',ss='end of previous holder '+REV('Alex Padilla'),flags=['acting']),
 ('CA','AG','2017'):dict(p='Q28230932',flags=['acting']),('NY','LG','2009'):dict(p='Q368078',flags=['acting','ex_officio']),
 ('LA','TR','2017'):dict(p='Q28822914',s='2017-01-07',sp='d',sg='t',ss=REV('Ron Henson'),flags=['acting']),
 ('IL','LG','2009'):dict(p='Q460291'),('SD','AG','2009'):dict(p='Q6490710',flags=['end_year_only','before_successor_start_2009-09-04']),
 ('UT','AG','2001'):dict(p='Q6769715',flags=['start_day_unknown']),('RI','SS','2001'):dict(p='n:edward inman',flags=['start_day_unknown','after_predecessor_end_2001-01-03']),
 ('MO','SS','2001'):dict(p='Q881141'),('NC','TR','2001'):dict(p='Q7326170'),('MT','SP','2001'):dict(p='Q6551816'),('AZ','SP','2001'):dict(p='Q13562235'),('ND','SP','2025'):dict(p='Q24061845'),('FL','TR','2025'):dict(p='Q6201036'),
 ('UT','TR','2009'):dict(p='n:richard ellis',flags=['start_day_unknown']),('VT','AU','2001'):dict(p='Q5363135',flags=['start_day_unknown']),('CO','TR','2001'):dict(p='Q547218',s='1999-01-03',sp='d',sg='t',ss=REV('Mike Coffman')),('MA','AG','2025'):dict(p='Q47541808'),('WY','SP','2001'):dict(p='n:judy catchpole',flags=['year_table_only'])}
PARTY={('NE','AU','2001'):('R',REV('Kate Witek')),('VT','LG','2017'):('PRG',''),('VT','AU','2009'):('D','')}
NONP={'CA:SP':'California State Superintendent of Public Instruction','WA:SP':'Washington State Office of Superintendent of Public Instruction','WI:SP':'Superintendent of Public Instruction of Wisconsin','ND:SP':'North Dakota Superintendent of Public Instruction','OR:SP':'Oregon Superintendent of Public Instruction','GU:AU':'Public Auditor of Guam','GU:AG':'2014 Guamanian general election'}
ALIAS={'n:ed inman':'n:edward inman','n:ed alter':'n:edward alter','n:richard butler':'n:dick butler'}
def pcode(l,u):
    l=re.sub(r'\(since.*','',l or ''); z=l.lower().strip()
    if not z: return ''
    if re.search(r'progressive|^vp/d|^p/d|^vp$|^prog',z) and u=='VT' and not z.startswith('d'): return 'PRG'
    if re.search(r'new progressive|^pnp$',z): return 'PNP'
    if re.search(r'popular dem|^ppd$|^pdp$',z): return 'PPD'
    if re.search(r'covenant|^c$',z): return ''
    if re.search(r'independence party|^ipm?$|^reform',z): return 'IPM'
    if re.search(r'republic|^r$|^rep$|np/r|^r/',z): return 'R'
    if re.search(r'democrat|dfl|npl|^d$|^dem$|np/d|^d/',z): return 'D'
    if re.search(r'independent|^i$|^ind',z): return 'I'
    if re.search(r'non-?partisan|^np$|^none',z): return 'NP'
    return '?'
def cur(rs,src,d):
    """interval of one source that covers d, joined with directly preceding ones"""
    L=[r for r in rs if r['src']==src and r['sp'] in 'dmy' and hold(r,d) in('Y','M')]
    if not L: return None
    L.sort(key=lambda r:(hold(r,d)=='Y',r['s'])); c=dict(L[-1]); ch=True
    while ch:
        ch=False
        for r in rs:
            if r['src']==src and r['sp'] in 'dmy' and r['e'] and r['s']<c['s'] and (r['e']==c['s'] or r['ep']=='d' and c['sp']=='d' and abs(days(r['e'])-days(c['s']))<=7 or r['ep']!='d' and r['e'][:4]==c['s'][:4]): c['s'],c['sp']=r['s'],r['sp']; ch=True
    return c
import datetime
def days(x): return datetime.date.fromisoformat(x).toordinal()
rows=[]; conf=[]; rcell=[]; note=[]
def cfl(d,u,o,field,a,sa,b,sb,ch,why): 
    z=[d,ST.index(u),u,o,field,a,sa,b,sb,ch,why]
    if z not in conf: conf.append(z)
real_q={r[4]:r for r in P['real'] if r[4]}; real_b={r[3]:r for r in P['real'] if r[3]}
def nk(n):
    import unicodedata
    n=''.join(c for c in unicodedata.normalize('NFD',n) if not unicodedata.combining(c)).lower(); n=re.sub(r'["“”(][^"“”)]*["“”)]',' ',n); n=re.sub(r"[^a-z' -]",' ',n.replace('.','. ')).replace("'",''); p=[x for x in n.replace('-',' ').split() if x not in('jr','sr','ii','iii','iv','dr','mrs','mr')]; return (p[0]+' '+p[-1]) if len(p)>1 else ' '.join(p)
byname=collections.defaultdict(list)
for r in P['real']: byname[nk(r[1])].append(r)
links=[]; ASD=[]
def nk2(t):
    import unicodedata
    return ''.join(c for c in unicodedata.normalize('NFD',t.replace("'",'').replace('’','')) if not unicodedata.combining(c)).lower()
def keys(p,name,u,o,born):
    q=p if p.startswith('Q') else ''; bio=J['bio'].get(q,''); bio=bio if bio in real_b else ''; r=real_q.get(q) or real_b.get(bio)
    if r: return ('r'+r[0],'pack',r[3] or bio,q,'')
    # same name, no contradicting identifier, office in the same state
    c=[x for x in byname.get(nk(name),[]) if not(x[4] and q and x[4]!=q) and not(x[2] and born and str(x[2])!=born[:4]) and any(a.split(':')[-1]==u for a in P['own'].get(x[0],[]))]
    lk=''
    if c:
        want={'LG':'O:L:','AG':'O:A:','SS':'O:S:','TR':'O:T:','AU':'O:U:'}.get(o,'-')+u
        s=[x for x in c if want in P['own'].get(x[0],[])]
        if len(s)==1: return ('r'+s[0][0],'pack_same_office_name',s[0][3] or bio,q,'')
        lk='|'.join('r'+x[0]+'='+'+'.join(P['own'][x[0]]) for x in c)
    if q: return ('rQ'+q[1:] if False else 'r'+(bio or q),'bioguide' if bio else 'qid',bio,q,lk)
    return ('n:'+nk(name).replace(' ','_')+':'+u,'name_only',bio,'',lk)
def el(u,o,d):
    y=d[:4]; s=STATUS.get((u,o,y))
    if s: return s[0],s[1],s[2],True
    if o=='LG':
        a,b=rv(u,d,'gov.lg'),rv(u,d,'gov.lg.elect')
        if b in('s','j'): return 'elected','gov.lg.elect','',False
        if b=='x': return 'appointed','gov.lg.elect','',False
        if b=='n' or a==0: return 'no_office','gov.lg','',False
        return 'u','gov.lg','',False
    v=[(k,rv(u,d,k)) for k in KEY[o]]
    for k,x in v[::-1]:
        if x=='e': return 'elected',k,'',False
    for k,x in v:
        if x in('a','l','c'): return 'appointed',k,'',False
    if all(x is None for k,x in v): return 'u',v[0][0],'',False
    return 'no_office',v[0][0],'',False
KIND={'LG':'L','AG':'A','SS':'S','TR':'T','AU':'U','SP':''}
for d in D:
    y=d[:4]
    for u in ST:
        for o in OFF:
            st,rk,ssrc,ov=el(u,o,d); r=rule(u,d,rk); base=dict(day=d,st=ST.index(u),usps=u,office=o,pack_kind=KIND[o],rule_key=rk,status=st,name='',name_in_source='',person_key='',key_kind='',bioguide='',qid='',party='',party_label='',affiliation='',since='',since_prec='',since_grade='',since_source='',grade='',sources='',n_sources=0,wp_pages='',acting_name='',acting_key='',acting_qid='',acting_party='',acting_since='',acting_source='',asof_check='',asof_source='',flags='')
            fl=list(XFLAG.get((u,o,y),[]))
            if ov:
                if not r or r[0] is None: rcell.append([d,ST.index(u),u,rk,'',{'elected':'e','appointed':'a','no_office':'0'}[st],ssrc,'the pack has no cell'])
                else:
                    new={'elected':'e','appointed':'a','no_office':0 if rk=='gov.lg' else 'x'}[st]
                    if r[0]!=new: rcell.append([d,ST.index(u),u,rk,r[0],new,ssrc,'pack value differs from the documented state on the day' if not r[3] else 'pack value is a back-projection'])
                fl.append('status_from_source')
            if st!='elected':
                if st=='appointed' and o=='LG': fl.append('ex_officio_senate_president')
                if st=='appointed' and r and r[0]=='l': fl.append('chosen_by_legislature')
                if st=='u': fl.append('no_rule_cell')
                base['grade']='t' if ov else (r[2] if r else 'u'); base['sources']=ssrc or (f'pack:{rk}' if r else ''); base['n_sources']=1 if base['sources'] else 0
                if not ov and r and not r[4]: fl.append('rule_value_not_dated')
                base['flags']=';'.join(fl); rows.append(base); continue
            k=f'{u}:{o}'; ps={}
            for p,rs in E.get(k,{}).items(): ps.setdefault(ALIAS.get(p,p),[]).extend(rs)
            m=MAN.get((u,o,y))
            if m and 'vac' in m:
                if (u,o,y)==('AZ','SS','2009'): cfl(d,u,o,'holder','vacant until 2009-01-26',m['src'],'Ken Bennett from 2009-01-21',next(r2['ref'] for r2 in ps['Q3195014'] if r2['src']=='L'),'first','the office list gives the day the previous holder left; the article and Wikidata give the later day of entry')
                base.update(status='vacant',since=m['vac'],since_prec='d',since_grade='t',since_source=m['src'],grade='t',sources=m['src'],n_sources=m['src'].count(';')+1); fl+=m.get('flags',[]); base['flags']=';'.join(fl); rows.append(base); continue
            if m: p=m['p']
            else:
                c=[]
                for q,rs in ps.items():
                    if q=='VACANT': continue
                    v={s:best(rs,s,d) for s in 'LISW'}
                    wp=[v['I'],v['L']]
                    if 'Y' in wp and not('N' in (v['I'],)): c.append((q,v))
                if len(c)!=1: 
                    base.update(status='u',grade='u'); base['flags']=';'.join(fl+['unresolved']); rows.append(base); note.append((d,u,o,[(q,ps[q][0]['name'],v) for q,v in c])); continue
                p=c[0][0]
            rs=ps[p]; v={s:best(rs,s,d) for s in 'LISW'}; iv={s:cur(rs,s,d) for s in 'LIW'}
            src=[s for s in 'LISW' if v[s] in('Y','M')]
            refs=[]; 
            for s in src:
                for r2 in rs:
                    if r2['src']==s and (hold(r2,d) in('Y','M')) and r2['ref'] not in refs: refs.append(r2['ref'])
            wdok=v['W']=='Y'; wpok=any(s in src for s in 'LIS'); und=any(r2['src']=='W' and r2['sp']=='n' and not(r2['e'] and r2['e']<=d) for r2 in rs) and not wdok
            base['status']='held'; base['n_sources']=int(wdok or v['W']=='M')+int(wpok)
            if base['n_sources']<2: fl.append('single_source')
            if und: fl.append('wikidata_undated')
            if v['W']=='N' and any(r2['src']=='W' and r2['sp'] in 'dmy' for r2 in rs) and not und:
                w=sorted([r2 for r2 in rs if r2['src']=='W' and r2['sp'] in 'dmy'],key=lambda r2:abs(days(r2['s'])-days(d)))[0]; cfl(d,u,o,'term',f"holder on the day",';'.join(refs),f"{w['s']}..{w['e'] or 'open'}",w['ref'],'first','Wikidata term does not cover the day'); fl.append('conflict')
            if len([s for s in 'LIS' if s in src])>1: base['wp_pages']=(len({r2 for r2 in refs if r2.startswith('wp')}))
            # other persons with a covering dated claim
            for q,rq in ps.items():
                if q in(p,'VACANT') : continue
                for s in 'IWL':
                    if best(rq,s,d)=='Y' and not(k=='FL:SS' or q in('Q48803319','Q105496026')):
                        b=[r2 for r2 in rq if r2['src']==s and hold(r2,d)=='Y'][0]
                        if b['acting'] or b['s']<'1980' : continue
                        cfl(d,u,o,'holder',rs[0]['name'],';'.join(refs),b['name'],b['ref'],'first','another dated term also covers the day'); fl.append('conflict'); break
            tx=AS.get(f'{d}|{u}|{o}'); ln0=[nk(n2['name']).split(' ')[-1] for n2 in rs if n2['name']]
            if tx and o=='LG' and y=='2009': tx=[t for t in tx if not re.match(r'^[^|]*\| (Republican|Democrat|Covenant|Independent)',t[3])]
            if tx:
                ok=[t for t in tx if any(re.search(r'\b'+re.escape(z)+r'\b',re.sub(r"[^a-z]+",' ',nk2(t[3]))) for z in ln0)]
                prev=[q for q,rq in ps.items() if q!=p and any(r2['e'] and r2['e'][:4]>=str(int(y)-1) and r2['e']<=d and any(re.search(r'\b'+re.escape(nk(r2['name']).split(' ')[-1])+r'\b',re.sub('[^a-z]+',' ',nk2(t[3]))) for t in tx) for r2 in rq)]
                base['asof_check']='match' if ok else 'page_still_shows_previous_holder' if prev else 'differs'; b=(ok or tx)[0]; base['asof_source']=f'wp:{b[0]}@{b[1]}'
                if not ok: ASD.append((d,u,o,rs[0]['name'],base['asof_check'],[t[3][:190] for t in tx]))
            # name
            tt=J['title'].get(p); nm=re.sub(r' \([^)]*\)$','',tt) if tt else next((r2['name'] for s in 'LIS' for r2 in rs if r2['src']==s),rs[0]['name'])
            ln=next((r2['name'] for s in 'LS' for r2 in rs if r2['src']==s and hold(r2,d) in('Y','M')),'')
            base['name']=nm; base['name_in_source']=ln or nm
            born=J['born'].get(p,'') if p.startswith('Q') else ''
            K=keys(p,nm,u,o,born); base.update(person_key=K[0],key_kind=K[1],bioguide=K[2],qid=K[3])
            if K[4]: links.append([d,u,o,nm,K[0],K[4]])
            # since
            cand=[(('d','m','y').index(iv[s]['sp']),PRI[s],s,iv[s]) for s in 'ILW' if iv[s]]
            run=next((r2['run'] for r2 in rs if r2['src']=='S' and r2['s'][:4]==y),'')
            if cand:
                cand.sort(key=lambda z:z[:2])
                yy=collections.Counter([c[3]['s'][:4] for c in cand]+([run] if run and run!=y and run>'1961' or run==y else [])); top=yy.most_common(2)
                if len(top)>1 and top[0][1]>top[1][1]: cand.sort(key=lambda z:(z[3]['s'][:4]!=top[0][0],)+z[:2])
                _,_,s,z=cand[0]; sv,sp,sg,ss=z['s'],z['sp'],'t',z['ref']
                for _,_,s2,z2 in cand[1:]:
                    n={'d':10,'m':7,'y':4}[max(sp,z2['sp'],key='dmy'.index)]
                    if z2['s'][:n]!=sv[:n]: cfl(d,u,o,'since',sv[:{'d':10,'m':7,'y':4}[sp]],ss,z2['s'][:{'d':10,'m':7,'y':4}[z2['sp']]],z2['ref'],'first','start of service differs'+(' by a year or more' if z2['s'][:4]!=sv[:4] else '')); fl.append('since_conflict')
            elif run: sv,sp,sg,ss=run+'-01-01','y','t',next(r2['ref'] for r2 in rs if r2['src']=='S'); fl.append('since_from_year_table')
            else: sv=sp=sg=ss=''
            if run and sv and abs(int(run)-int(sv[:4]))>=2 and run>'1961': cfl(d,u,o,'since',sv[:4],ss,run,next(r2['ref'] for r2 in rs if r2['src']=='S'),'first','first year of the unbroken run in the year table differs by two or more')
            if m and 's' in m: sv,sp,sg,ss=m['s'],m['sp'],m['sg'],m['ss']
            base.update(since=sv[:{'d':10,'m':7,'y':4}.get(sp,0)],since_prec=sp,since_grade=sg or 'u',since_source=ss)
            # party: the office's own pages first (they give the party during the term), then the article
            pl=[]
            for s in 'LSI':
                for r2 in rs:
                    if r2['src']==s and r2['party'] and (hold(r2,d) in('Y','M')): pl.append((s,r2['party'],r2['ref'])); break
            wpar=[z for z in J['party'].get(p,[]) if (not z[1] or z[1]<=d) and (not z[2] or z[2]>d)]
            npo=k in NONP; cs=[(s,pcode(l,u),l,f) for s,l,f in pl]; good=[c for c in cs if c[1] and c[1]!='NP' and c[1]!='?'] 
            unm=[c for c in cs if c[1] in('','?')]
            if not good and not unm and len({z[0] for z in wpar})==1: good=[('W',pcode(wpar[0][0],u),wpar[0][0],f'wd:{p}#P102')] if pcode(wpar[0][0],u) not in('','?') else []
            if unm and not good: base['party_label']=re.sub(r'[|].*','',unm[0][2])[:40]; fl.append('party_unmapped')
            if good:
                g=good[0]; base['party_label']=re.sub(r'\s*[|;].*','',g[2])[:40]
                if npo: base['affiliation']=g[1]; base['party']='NP'
                else: base['party']=g[1]
                oth=[c for c in good if c[1]!=g[1] and c[0]!='I'] 
                pp=PARTY.get((u,o,y))
                if pp and not npo: base['party']=pp[0]; fl.append('party_checked_by_hand')
                if oth: cfl(d,u,o,'party',g[1],g[3],oth[0][1],oth[0][3],'first' if base['party']==g[1] else 'second','party differs between the pages'); fl.append('party_conflict')
            elif npo: base['party']='NP'
            if npo: fl.append('nonpartisan_office')
            if not base['party'] and not unm: fl.append('party_not_documented')
            if m: fl+=m.get('flags',[])
            if 'S'==''.join(src): fl.append('year_only') if 'year_table_only' not in fl else None
            base['grade']='t'; base['sources']=';'.join(refs); base['flags']=';'.join(dict.fromkeys(fl)); rows.append(base)
ACT5={('NY','LG','2009'),('CA','AG','2017'),('LA','TR','2017'),('CA','SS','2021'),('FL','AG','2025')}
OKL={'Q2355703':'x759eb7e7','Q104075775':'x832090ae','Q16957384':'x93ee082a','Q2834391':'x5ac54b83','Q6375625':'xd580452c','Q7383055':'x2d7fb735','Q7811658':'xc476656a','Q49658197':'x741c6981'}  # same person: the article names both offices
NOL={'Q6228121':'x187c34fe','Q1000':''}
m1={}
for r in rows:
    if r['qid'] in OKL: r['person_key']='r'+OKL[r['qid']]; r['key_kind']='pack_same_person_article'
    if r['key_kind'].startswith('pack') and r['qid']: m1.setdefault(r['qid'],(r['person_key'],r['key_kind']))
for r in rows:
    if r['qid'] in m1: r['person_key'],r['key_kind']=m1[r['qid']]
links.extend([d2,'CA','TR','Fiona Ma','rx759eb7e7','rx759eb7e7=U:CA (incoming lieutenant governor)'] for d2 in ('2021-01-21','2025-01-21'))
links.sort(key=lambda l:(l[0],l[1],l[2]))
for r in rows:
    if (r['usps'],r['office'],r['day'][:4]) in ACT5:
        assert 'acting' in r['flags'],r
        r.update(status='vacant',acting_name=r['name'],acting_key=r['person_key'],acting_qid=r['qid'],acting_party=r['party'],acting_since=r['since'],acting_source=r['since_source'],name='',name_in_source='',person_key='',key_kind='',bioguide='',qid='',party='',party_label='',affiliation='',since='',since_prec='',since_grade='',since_source='')
        r['flags']=';'.join(dict.fromkeys([f for f in r['flags'].split(';') if f not in('acting','party_not_documented')]+['office_vacant_duties_performed_by_acting_person']))
    elif 'acting' in r['flags'].split(';'): raise SystemExit('acting row without the rule: %s'%r)
for r in rows:   # both person articles give 2007-01-20 while the other offices filled at the same election start on 1 or 3 January: no second source
    if r['usps']=='NV' and r['office'] in('TR','AU') and r['since']=='2007-01-20': r['since_grade']='u'; r['flags']=';'.join([f for f in r['flags'].split(';') if f]+['since_unverified'])
for l in links: l.append('same person' if any(l[5].startswith('r'+v) for v in OKL.values()) else 'different person (two articles)' if l[1]=='MI' else 'not decided')
links[:]=[l[:4]+[next(r['person_key'] for r in rows if r['day']==l[0] and r['usps']==l[1] and r['office']==l[2])]+l[5:] for l in links]
for d in D: cfl(d,'AL','SS','holder',next(r['name'] for r in rows if r['day']==d and r['usps']=='AL' and r['office']=='SS'),next(r['sources'] for r in rows if r['day']==d and r['usps']=='AL' and r['office']=='SS'),'Q48803319','wd:Q48803319#Q7444359','first','open-ended claim from 1989, not on the office page')
def w(n,h,R): 
    f=open(OUT+'/'+n,'w',newline=''); c=csv.writer(f,lineterminator='\n'); c.writerow(h); c.writerows(R); f.close(); print(n,len(R))
H=list(rows[0]); w('officers.csv',H,[[r[h] for h in H] for r in rows])
conf.sort(key=lambda z:(z[4],z[0],z[1],z[3])); w('conflicts.csv','day,st,usps,office,field,value_a,source_a,value_b,source_b,chosen,why'.split(','),conf)
rcell.sort(); w('rule_cells.csv','day,st,usps,rule_key,pack_value,documented_value,source,note'.split(','),rcell)
C=[]
for d in D:
    for o in OFF:
        R=[r for r in rows if r['day']==d and r['office']==o]; e=[r for r in R if r['status'] in('held','vacant','u') and 'no_rule_cell' not in r['flags']]
        C.append([d,o,len(e),sum(r['status']=='held' and r['n_sources']>=2 for r in e),sum(r['status']=='held' and r['n_sources']==1 for r in e),sum(r['status']=='vacant' for r in e),sum(r['status']=='u' for r in e),sum(r['status']=='appointed' for r in R),sum(r['status']=='no_office' for r in R),sum('no_rule_cell' in r['flags'] for r in R)])
w('coverage.csv','day,office,elected_cells,held_two_sources,held_one_source,vacant,missing,appointed,no_office,no_rule_cell'.split(','),C)
w('person_links.csv','day,usps,office,name,person_key,possible_pack_person,decision'.split(','),links)
PD=[['2021-01-21',ST.index('CA'),'CA','SS','Shirley Weber','rQ7498880','Q7498880','D','2020-12-22','2021-01-29',REV('Shirley Weber'),'t','appointed subject to confirmation'],['2025-01-21',ST.index('FL'),'FL','AG','James Uthmeier','rQ131765900','Q131765900','R','2025-01-16','2025-02-17',REV('James Uthmeier'),'t','announced intention, in the event of a vacancy']]
qk={r['qid']:r['person_key'] for r in rows if r['qid']}
for z in PD:
    K=keys(z[6],z[4],z[2],z[3],J['born'].get(z[6],'')); z[5]=qk.get(z[6],K[0])
w('pending.csv','day,st,usps,office,name,person_key,qid,party,decided,takes_office,source,grade,flag'.split(','),PD)
for n in ASD: print('ASOF',n)
for n in note: print('UNRESOLVED',n)
fc=collections.Counter(f.split('=')[0] for r in rows for f in r['flags'].split(';') if f); print(fc)
