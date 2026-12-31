#!/usr/bin/env python3
"""Decide the holder per cell from cand.json and write the staged tables.   usage: build.py <us root> <pack.json> <cand.json> <outdir>"""
import sys,json,re,csv,os,glob,hashlib
U,PACK,CAND,OUT=sys.argv[1:5]
pack=json.load(open(PACK)); X=json.load(open(CAND)); C,ROS,BOX=X['cand'],X['rosters'],X['box']
DAYS={'2001-01-21':107,'2009-01-21':111,'2017-01-21':115,'2021-01-21':117,'2025-01-21':119}
SEAT={d:{m['bio']:m for m in l} for d,l in pack['seats'].items()}
MAJ={('2001-01-21','S'):'R',('2009-01-21','S'):'D',('2017-01-21','S'):'R',('2021-01-21','S'):'D',('2025-01-21','S'):'R',('2001-01-21','H'):'R',('2009-01-21','H'):'D',('2017-01-21','H'):'R',('2021-01-21','H'):'D',('2025-01-21','H'):'R'}
ch=lambda k:'S' if k[0]=='S' and len(k)==6 else 'H'
CODES=[k['code'] for k in pack['ks'] if k['type']<=1 and k['code']!='QJ00']+['GW00']
def exists(d,k): return not(k=='HM00' and d<'2005') and not(k=='ZS00' and d<'2023') and not(k=='GW00' and d[:4]!='2009')
W='wikipedia/committees/'
man={}
for l in open(U+'/raw/hist2/wikipedia/committees/manifest.jsonl'): 
    r=json.loads(l); man[(r['file'])]=r
def page(k,asof): return PAGE[k]+'@'+asof+'.json'
exec(re.search(r"^H=dict.*?^PAGE\.update.*?$",open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'extract.py')).read(),re.S|re.M).group())
def sid(k,src,d):
    n=DAYS[d]
    return {'table':f"wp:{(man.get(page(k,'now')) or {}).get('revid')}",'snap':f"wp:{(man.get(page(k,d)) or {}).get('revid')}",'box':f"wp:{(man.get(page(k,d)) or {}).get('revid')}",
      'snap_feb':f"wp:{(man.get(page(k,'2009-02-06')) or {}).get('revid')}",'congress':f'wp-{n}','pdf':'sen-chairs','sres7':'cg-107-sres-7'}[src]
def latest(f):
    p=f'{U}/raw/hist2/congressgov/{f}'; 
    return json.load(open(p))['bill']['latestAction']['actionDate'] if os.path.exists(p) else None
# resolutions that put chairs and ranking members in office in that Congress (date, source, what is documented)
HR={'2001-01-21':{'chair':('2001-01-06','cg-107-hres-19'),'rank':None},'2009-01-21':{'chair':('2009-01-06','cg-111-hres-8'),'rank':('2009-01-06','cg-111-hres-12')},
    '2017-01-21':{'chair':('2017-01-03','cg-115-hres-6'),'rank':('2017-01-03','cg-115-hres-7')},'2021-01-21':{'chair':('2021-01-04','cg-117-hres-9'),'rank':('2021-01-04','cg-117-hres-10')},
    '2025-01-21':{'chair':('2025-01-06','cg-119-hres-13'),'rank':('2025-01-06','cg-119-hres-14')}}
LISTED={('2001-01-21','chair'):'AG00 AP00 AS00 BU00 ED00 IF00 BA00 GO00 FA00 JU00 II00 SY00 SM00 PW00 VR00 WM00',('2017-01-21','chair'):'AG00 AP00 AS00 BU00 ED00 IF00 SO00 BA00 FA00 HM00 HA00 JU00 II00 GO00 RU00 SY00 SM00 PW00 VR00 WM00',
    ('2017-01-21','rank'):'AP00 BU00 ED00 IF00 BA00 FA00 HM00 HA00 II00 GO00 RU00 SM00 WM00',('2025-01-21','chair'):'AG00 AP00 AS00 BU00 ED00 IF00 BA00 FA00 HM00 JU00 II00 GO00 SY00 SM00 PW00 VR00 WM00'}
SR={'2009-01-21':('2009-01-21','cg-111-sres-18','cg-111-sres-19'),'2017-01-21':('2017-01-05','cg-115-sres-7','cg-115-sres-8'),'2025-01-21':('2025-01-07','cg-119-sres-16','cg-119-sres-17')}
# corrections after verification: holder and start read again from the Senate's list, the leadership table and the holders' own pages
FIXHOLD={('2017-01-21','SSRA00','chair'):'S000320'}
SPECIAL={ # (day, committee, role): (since, precision, grade, source, flag)
 ('2001-01-21','RU00','rank'):None,
 ('2001-01-21','HA00','chair'):('2001-01-20','day','d','cg-107-hres-21','day=election_of_majority_members'),
 ('2001-01-21','SO00','chair'):('2001-01-20','day','d','cg-107-hres-21','day=election_of_majority_members'),
 ('2021-01-21','HM00','rank'):('2021-01-04','day','d','cg-117-hres-10','day=election_resolution;leadership_table_start=2019;infobox_since=2020-12-07'),
 ('2021-01-21','SSAS00','chair'):('2018','year','o','sen-chairs','acting_from_2017_in_leadership_table'),
 ('2025-01-21','IG00','chair'):('2025-01-16','day','t','box',''),
 ('2021-01-21','SO00','rank'):('2021-01-12','day','t','box',''),
 ('2017-01-21','SSRA00','chair'):('2017-01-05','day','d','cg-115-sres-7','day=organising_resolution;corrected_holder'),
 ('2017-01-21','SLIA00','rank'):('2017-01-05','day','d','cg-115-sres-8','day=organising_resolution;corrected_since;leadership_table_overlaps=2015'),
 ('2001-01-21','SLET00','chair'):('2001-01-20','day','t','bio:Pat_Roberts','corrected_since;chair_vacant_2001-01-03_to_2001-01-20'),
 ('2001-01-21','IG00','rank'):('','','u','','unverified;since_unverified=1999_in_one_table'),
}
MON=dict(January=1,February=2,March=3,April=4,May=5,June=6,July=7,August=8,September=9,October=10,November=11,December=12)
def pdate(s):
    m=re.search(r'\{\{[Ss]tart date\|(\d{4})\|(\d+)\|(\d+)',s or ''); 
    if m: return '%s-%02d-%02d'%(m[1],int(m[2]),int(m[3]))
    m=re.search(r'([A-Z][a-z]+) (\d+), (\d{4})',s or ''); return '%s-%02d-%02d'%(m[3],MON[m[1]],int(m[2])) if m and m[1] in MON else ''
rows=[]; conf=[]
def y4(s): return int(re.search(r'\d{4}',s).group())
def names(d,k,role,bio):
    x=C[d][k].get(role,{}); o=['pdf','snap','table','congress','box','snap_feb']
    if d<'2009' : o=['pdf','table','congress']
    if d[:4]=='2021' and ch(k)=='S' and role=='chair': o=['pdf']+o
    for s in o:
        for c in x.get(s,[]):
            if c['bio']==bio: return c['name'],s
    return SEAT[d][bio]['name'],'pack'
def decide(d,k,role):
    x=C[d].get(k,{}).get(role,{}); y=int(d[:4]); n=str(DAYS[d]); fl=[]
    if (d,k,role) in FIXHOLD: return FIXHOLD[(d,k,role)],[]
    B=lambda s:[c['bio'] for c in x.get(s,[]) if c['bio']]
    if y==2001 and ch(k)=='S':
        if k in('SLET00','SPAG00'): return B('congress')[0],['not_named_in_s_res_7'] if role=='chair' else []
        return (B('sres7') if role=='chair' else B('congress'))[0],[]
    if y==2001: 
        if not B('congress'): return B('table')[0],[]
        return B('congress')[0],[]
    if y==2021 and ch(k)=='S':
        fl=['not_yet_organised','carried_over_from_116th','organising_resolution_2021-02-03']
        l=[c for s in ('table','pdf') for c in x.get(s,[]) if y4(c['start'])<2021 and re.search('2021',c['end'])]
        b=sorted({c['bio'] for c in l if c['bio']})
        assert len(b)<=1,(k,role,b)
        return (b[0] if b else ''),fl
    if (y,k,role)==(2025,'SO00','rank'): return '',['not_yet_organised','shown_vacant_in_dated_page']
    if (y,k,role)==(2009,'SLET00','rank'): return 'I000055',['changed_by_resolution_of_start_day']
    if (y,k,role)==(2025,'IG00','chair'): return B('box')[0],[]
    s=[c for c in x.get('snap',[]) if c.get('congress')==n and c['bio']]
    if s: return s[0]['bio'],[]
    s=[c for c in x.get('snap_feb',[]) if c['bio']]
    if s: return s[0]['bio'],[]
    S=[set(B(q)) for q in ('table','congress','snap') if B(q)]
    if y==2021: S=[set(B(q)) for q in ('table','congress') if B(q)]
    if (y,k,role)==(2021,'IG00','rank'): return B('box')[0],['committee_not_yet_reappointed']
    u=set.intersection(*S) if S else set(); assert len(u)==1,(d,k,role,x); return u.pop(),[]
def since(d,k,role,bio):
    y=int(d[:4]); x=C[d][k].get(role,{}); 
    if (d,k,role) in SPECIAL and SPECIAL[(d,k,role)]: 
        a=SPECIAL[(d,k,role)]; return a[0],a[1],a[2],sid(k,a[3],d) if a[3]=='box' else a[3],a[4]
    if y==2001 and ch(k)=='S' and k not in('SLET00','SPAG00'):
        return ('2001-01-20','day','o','cg-107-sres-7','noon') if role=='chair' else ('2001-01-20','day','d','cg-107-sres-7','day=change_of_chairs')
    t=[c for c in LTAB.get((k,role),[]) if c['bio_ok'](d,bio)]
    st=None
    P=[c for c in x.get('table',[]) if c['bio']==bio] or [c for c in x.get('pdf',[]) if c['bio']==bio]
    if P: st=min(y4(c['start']) for c in P); src='table' if any(c['bio']==bio for c in x.get('table',[])) else 'pdf'
    if k=='SPAG00' and y==2001: return ('2001','year','t',sid(k,'table',d),'start_day_not_documented')
    if st is None: 
        b=pdate((x.get('box') or [{}])[0].get('since',''))
        if b and b<=d: return b,'day','t',sid(k,'box',d),''
        return ('','','u','','since_not_documented')
    # a later table row of the same person that starts where the former ends belongs to the same service; earlier contiguous rows too
    g=True
    while g:
        g=False
        for a,b,nm in FULL.get((k,role),[]):
            if b==st and a<st and same(nm,P[0]['name']): st=a; g=True
    if st<y:
        b=pdate((x.get('box') or [{}])[0].get('since','')) if any(c['bio']==bio for c in x.get('box',[])) else ''
        if b and int(b[:4])==st: return b,'day','t',sid(k,'box',d),''
        return str(st),'year','t' if src=='table' else 'o',sid(k,src,d),''
    if ch(k)=='S':
        if d in SR:
            a=SR[d]; r=a[1] if role=='chair' else a[2]
            o=d=='2025-01-21' and role=='chair'
            return a[0],'day','o' if o else 'd',r,'' if o else 'day=organising_resolution'
    else:
        h=HR[d][role]
        if h and (LISTED.get((d,role)) is None or k in LISTED[(d,role)].split()) and not (k in('HA00','SO00','IG00') and y in(2009,2025)):
            if k=='RU00' and y==2021: return str(y),'year','t',sid(k,'table',d),'start_day_not_documented'
            named=(d,role) in LISTED
            return h[0],'day','o' if named and y==2025 else 'd',h[1],('' if named and y==2025 else 'committee_listed_in_resolution' if named else 'day=election_resolution')
        if (y,role)==(2001,'rank'): return '2001','year','t',sid(k,'table',d),'start_day_not_documented'
    b=pdate((x.get('box') or [{}])[0].get('since','')) if any(c['bio']==bio for c in x.get('box',[])) else ''
    if b and b<=d: return b,'day','t',sid(k,'box',d),''
    return str(y),'year','t',sid(k,'table',d),'start_day_not_documented'
# full leadership tables, for the chain of service
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); import wt
FULL={}; LTAB={}
norm=lambda s:re.sub(r'[^a-z]','',re.sub(r'\(.*?\)','',s).lower())
same=lambda a,b:norm(a.split()[-1])==norm(b.split()[-1])
for k in CODES:
    f=U+'/raw/hist2/wikipedia/committees/'+page(k,'now')
    if not os.path.exists(f): continue
    t=wt.strip(json.load(open(f)).get('content',''))
    for s,tb in wt.tables(t):
        cap=re.search(r'\|\+(.*)',tb); role=''
        for q in ([cap.group(1)] if cap else reversed(re.findall(r'\n==+(.*?)==+',t[:s]))):
            if re.search('(?i)rank|vice',q): role='rank'; break
            if re.search('(?i)chair',q): role='chair'; break
        if role:
            for L,a,b,_ in wt.leader_table(tb):
                if re.search(r'\d{4}',a) and re.search(r'\d{4}',b): FULL.setdefault((k,role),[]).append((y4(a),y4(b),L[1]))
NAMES={k['code']:k['en'] for k in pack['ks']}; NAMES['GW00']='Select Committee on Energy Independence and Global Warming'
for d in DAYS:
    for k in CODES:
        if not exists(d,k): continue
        for role in ('chair','rank'):
            if (int(d[:4]),k)==(2009,'x'): continue
            bio,fl=decide(d,k,role); x=C[d].get(k,{}).get(role,{}); y=int(d[:4])
            sup=[];con=[]
            for s,l in x.items():
                if s=='snap' and ((l[0].get('congress') not in ('',str(DAYS[d])) and y!=2009 and not(y==2021 and ch(k)=='S')) ) and bio not in [c['bio'] for c in l]: continue    # roster of the former Congress
                if any(c['bio']==bio and bio for c in l): sup.append(s)
                elif s=='snap' and y==2009 and l[0].get('congress')=='110': continue
                elif s=='box' and y in(2025,2021) and pdate(l[0].get('since','')) and pdate(l[0]['since'])[:4]<str(y): continue  # infobox not yet updated
                elif s=='box' and not l[0]['bio'] and re.search('(?i)tbd',l[0]['name']): continue
                else: con.append(s)
            carry=y==2021 and ch(k)=='S'
            if carry: con=[s for s in con if s not in('table','pdf','congress')]                 # they give the holder from 3 February
            if not bio and not carry: sup=['box']; con=[s for s in con if s!='box']; con=[s for s in con if s not in('table','congress','snap')]
            pages=sorted({sid(k,s,d) for s in sup}); 
            if carry: pages+=['wp-117','cg-117-sres-28']
            if d=='2001-01-21' and ch(k)=='S' and k not in('SLET00','SPAG00') and role=='rank': pages+=['cg-107-sres-7']
            offic=[p for p in pages if p.startswith(('cg-','sen-'))]
            grade='o' if (role=='chair' and any(s in sup for s in('pdf','sres7')) and not carry) else 't'
            if carry and bio and role=='chair' and 'pdf' in sup: grade='t'
            srcs=[p for p in pages if p not in('cg-117-sres-28',) and not(p=='cg-107-sres-7' and role=='rank') and not (carry and p=='wp-117')]
            if len(set(srcs))<2: fl.append('single_source')
            elif not offic: fl.append('wikipedia_pages_only')
            n0=len(conf)
            for s in con:
                for c in ([c for c in x[s] if c['bio']!=bio] if (d,k,role) in FIXHOLD else x[s]):
                    if not c['bio'] and not re.search('(?i)vacant',c['name']): continue            # former member, no longer in the chamber
                    if s=='congress' and (d,k,role) not in FIXHOLD and re.search(r'from (January 11, 2018|November 26, 2017|March 17)|since',c.get('note','')): continue
                    conf.append(dict(day=d,code=k,role='ranking' if role=='rank' else 'chair',chosen=bio,chosen_source=';'.join(pages),other=c['bio'] or c['name'],other_source=sid(k,s,d),
                       rule={'congress':'congress_page_names_a_holder_whose_term_ended_before_d0' if (d,k,role) in FIXHOLD else 'congress_page_shows_later_holder','table':'chosen_name_missing_from_leadership_table','pdf':'list','snap':'dated_page_not_updated_from_the_114th_congress' if (d,k,role) in FIXHOLD else 'dated_page_before_the_organising_resolution','snap_feb':'later_revision','box':'infobox_changed_before_the_organising_resolution' if carry else 'infobox'}[s]))
            if len(conf)>n0: fl.append('conflict')
            if bio:
                m=SEAT[d][bio]; nm,ns=names(d,k,role,bio); si=since(d,k,role,bio)
                assert m['ch']==ch(k),(d,k,role,bio)
                if si[4]: fl+=si[4].split(';')
                if (d,k,role)==('2017-01-21','BU00','chair'): fl.append('acting_on_congress_page')
                if y==2001 and ch(k)=='H' and role=='rank' and k not in('RU00','HA00','SO00','IG00','II00'): fl+=['house_elected_minority_members_2001-01-31','designated_by_party_not_yet_elected_by_house','unverified']; grade='u'
                elif y==2001 and ch(k)=='H' and role=='rank' and si[0]=='2001': fl.append('unverified'); grade='u'
                rows.append(dict(day=d,congress=DAYS[d],chamber=ch(k),code=k,role='ranking' if role=='rank' else 'chair',status='held',name=nm,person_key='r'+bio,bioguide=bio,wikidata=m['wd'],party=m['party'],caucus=m['caucus'],since=si[0],since_precision=si[1],since_grade=si[2],since_source=si[3],grade=grade,n_sources=len(set(srcs)),sources=';'.join(pages),flags=';'.join(dict.fromkeys(fl))))
            else:
                rows.append(dict(day=d,congress=DAYS[d],chamber=ch(k),code=k,role='ranking' if role=='rank' else 'chair',status='vacant',name='',person_key='',bioguide='',wikidata='',party='',caucus='',since='',since_precision='',since_grade='',since_source='',grade='t',n_sources=len(set(srcs)) or 1,sources=';'.join(pages),flags=';'.join(dict.fromkeys(fl))))
conf.append(dict(day='2025-01-21',code='SO00',role='ranking',chosen='vacant',chosen_source='wp:%s'%man[page('SO00','2025-01-21')]['revid'],other='D000623',other_source='bio:Mark_DeSaulnier',rule='dated_page_over_generic_first_day_of_congress_(2025-01-03)'))
for r in rows:
    if (r['day'],r['code'],r['role'])==('2025-01-21','SO00','ranking'): r['flags']+=';conflict'
    if (r['day'],r['code'],r['role']) in(('2017-01-21','SLIA00','ranking'),('2001-01-21','SLET00','chair')): r['flags']+=';since_conflict'
conf.append(dict(day='2017-01-21',code='SLIA00',role='ranking',chosen='since 2017-01-05',chosen_source='cg-115-sres-8;bio:Tom_Udall;bio:Jon_Tester',other='since 2015',other_source=sid('SLIA00','table','2017-01-21'),rule='leadership_table_rows_overlap'))
conf.append(dict(day='2001-01-21',code='SLET00',role='chair',chosen='since 2001-01-20',chosen_source='bio:Pat_Roberts',other='since 1999',other_source=sid('SLET00','table','2001-01-21'),rule='continuous_service_includes_d0'))
conf.sort(key=lambda r:(r['day'],r['code'],r['role']))
# ---- ratios and rosters
ratio=[]; mem=[]
FIN={}
import snap
for k in CODES:                                                   # rosters of the whole Congress on the current page, only for comparison
    f=U+'/raw/hist2/wikipedia/committees/'+page(k,'now')
    if not os.path.exists(f): continue
    for h,cs in snap.rosters(json.load(open(f)).get('content','')):
        m=re.search(r'(1[01]\d)(?:st|nd|rd|th)',h)
        if m: FIN[(k,m.group(1))]=(len(cs[0]),len(cs[1]))
LM={}
for l in open(U+'/raw/hist2/wikipedia/committees/later/manifest.jsonl'): r=json.loads(l); LM[r['file'][6:]]=r
LIM={2009:'2009-04-15',2017:'2017-03-31',2021:'2020-12-10'}
def later(k,y):
    '''(majority, minority, vacancies, id, date) counted on the revision some weeks after (2021: before) the start day'''
    f=PAGE[k]+'@'+LIM.get(y,'')+'.json'
    if f not in LM: return None
    j=json.load(open(U+'/raw/hist2/wikipedia/committees/later/'+f)); r=snap.rosters(j['content'])
    if not r or re.search(r'1[01]\d',r[0][0]) and not re.search({2009:'111',2017:'115',2021:'116'}[y],r[0][0]): return None
    a,b=[cnt(x) for x in r[0][1][:2]]; return a[0]+a[1],b[0]+b[1],a[1],b[1],'wp:%s'%LM[f]['revid'],LM[f]['timestamp'][:10]
# rows whose dated roster was shown to be incomplete or not yet updated; the count comes from the later revision
RFIX={('2009-01-21','RU00'),('2009-01-21','IF00'),('2017-01-21','IG00'),('2017-01-21','WM00'),('2017-01-21','FA00'),('2009-01-21','SSSB00')}
NOTMEM={('2009-01-21','RU00'):{'C001066','S001174','W000800'}}
def cnt(l):
    s=sum(1 for x in l if 'link' in x); v=0
    for x in l:
        if 'vac' in x: m=re.search(r'\((\d+)\)',x['raw']); v+=int(m.group(1)) if m else 1
    return s,v
for d,n in DAYS.items():
    for k in CODES:
        if not exists(d,k): continue
        base=dict(day=d,congress=n,chamber=ch(k),code=k); y=int(d[:4]); LT=later(k,y) if y in LIM and not(y==2021 and ch(k)=='H') else None
        def out(st,a='',b='',va='',vb='',g='u',src='',fl='',boxr=''): ratio.append(dict(base,status=st,maj_party=MAJ[(d,ch(k))] if not(y==2021 and ch(k)=='S') else 'R',maj=a,min=b,maj_vacant=va,min_vacant=vb,infobox_ratio=boxr,later_ratio='%d:%d'%LT[:2] if LT else '',later_source='%s@%s'%LT[4:] if LT else '',grade=g,source=src,flags=fl))
        if y==2001 and ch(k)=='S':
            if k=='SLET00': out('u',fl='not_documented')
            else: out('equal',g='o',src='cg-107-sres-8',fl='seats_not_documented')
            continue
        if y==2001: out('u',fl='not_documented'); continue
        asof=d
        if y==2009 and ch(k)=='S': asof='2009-02-06'
        r=ROS.get(f'{d}|{k}|{asof}'); b=BOX.get(f'{d}|{k}',{}); bx=''
        try:
            g=lambda q:int(re.match(r'\d+',b[q]).group()); m1,m2=g('majority1_seats')+(g('majority2_seats') if 'majority2_seats' in b else 0),g('minority1_seats')+(g('minority2_seats') if 'minority2_seats' in b else 0); bx=f'{m1}:{m2}'
        except Exception: pass
        good=False
        if r:
            want={str(n)}; 
            if y==2021 and ch(k)=='S': want={'116'}
            cong=r['congress']
            if not cong and k in('AP00','SSHR00','SLET00') and r['ts'][:10]>=f'{y}-01-03': cong=str(n)
            s0,v0=cnt(r['sides'][0]); s1,v1=cnt(r['sides'][1])
            good=cong in want and s0+v0>2 and s1+v1>2 and min(s0,s1)>1
        if y==2021 and ch(k)=='S' and good:
            # a page that keeps the departed member next to the successor: the departed one does not hold a seat any more
            left=lambda x:'link' in x and re.search(r'until (January|December) \d+, 20(19|20)',x['raw']) and not x['bio']
            dbl=[sum(1 for x in l if left(x)) for l in r['sides'][:2]]; came=[sum(1 for x in l if 'link' in x and re.search(r'\(from ',x['raw'])) for l in r['sides'][:2]]
            dbl=[a if b else 0 for a,b in zip(dbl,came)]                # without a listed successor the seat stays, vacant
            r['sides']=[[x for x in l if not(left(x) and dbl[i])] for i,l in enumerate(r['sides'][:2])]; s0-=dbl[0]; s1-=dbl[1]
            nowv=lambda l:sum(1 for x in l if 'link' in x and not x['bio'])
            out('carried_over_from_116th',s0+v0,s1+v1,v0+nowv(r['sides'][0]),v1+nowv(r['sides'][1]),'t','wp:%s'%r['rev'],'not_yet_organised;vacant_counts_members_who_left_the_senate;organising_resolution_2021-02-03'+(';corrected_departed_member_listed_with_successor=%d'%sum(dbl) if sum(dbl) else ''),bx); continue
        if y==2021 and ch(k)=='H' and k!='RU00':
            out('u',fl='not_yet_organised;chair_and_ranking_member_only',boxr=''); continue
        if not good: out('u',fl='no_complete_roster_dated_by_start_day',boxr=bx); continue
        a,bb=s0+v0,s1+v1; fl=[]
        gone=[sum(1 for x in l if 'link' in x and not x['bio']) for l in r['sides'][:2]]
        if y==2009 and ch(k)=='S':                                  # revision of early February: senators seated after the start day are not staged
            v0+=gone[0]; v1+=gone[1]
            r['sides']=[[x for x in l if x.get('bio') or 'link' not in x] for l in r['sides'][:2]]
            if sum(gone): fl.append('seats_filled_after_start_day=%d'%sum(gone))
        elif sum(gone): fl.append('roster_lists_%d_former_member'%sum(gone))
        f=FIN.get((k,str(n)))
        if f and (abs(f[0]-a)>1 or abs(f[1]-bb)>1): fl.append('differs_from_roster_of_whole_congress=%d:%d'%f)
        if bx and bx!=f'{a}:{bb}': fl.append('infobox_differs')
        if asof!=d: fl.append('roster_after_resolution_of_start_day')
        fl.append('counted_from_roster')
        full=a>=bb and not any('former' in x for x in fl)
        if y==2025:                                                 # the page of the whole Congress also lists replacements: compare with the pack's ratio (end of 2026) and the infobox
            p=[c for c in pack['ks'] if c['code']==k][0]; pr='%d:%d'%(p['maj'],p['min']); fl=[x for x in fl if not x.startswith('differs')]
            fl.append('pack_ratio_2026='+pr); full=f'{a}:{bb}' in(pr,bx)
        if asof==d and any(x.startswith('differs') for x in fl): full=False
        src='wp:%s'%r['rev']; okr=full
        if y in(2009,2017):
            if (d,k) in RFIX:
                fl=['corrected_from_later_revision','dated_roster_count=%d:%d'%(a,bb)]; a,bb,v0,v1=LT[:4]; src=LT[4]; full=True; okr=False
            elif full and LT and LT[:2]==(a,bb): fl.append('same_in_later_revision')
            elif full and LT: full=okr=False; fl.append('unverified'); fl.append('later_revision_differs=%d:%d'%LT[:2])
            elif full: fl.append('no_later_revision_to_compare')
        if not full and LT and LT[:2]==(a,bb): fl.append('same_in_later_revision')
        if not full and 'unverified' not in fl: fl.append('unverified')
        out('adopted' if full else 'partial',a,bb,v0,v1,'t' if full else 'u',src,';'.join(fl),bx)
        for sd,l in enumerate(r['sides'][:2]):
            i=0
            for x in l:
                if 'link' not in x: continue
                if not x['bio'] or x['bio'] in NOTMEM.get((d,k),()): continue
                i+=1; bio=x['bio']; ro=x.get('role','').lower(); 
                rr='chair' if re.fullmatch(r'chair(man|woman|person)?',ro) else 'ranking' if ro.startswith('ranking') or (sd==1 and ro.startswith('vice') and k in('SSAP00','SLIN00','SLIA00','SLET00')) else 'vice_chair' if 'vice chair' in ro or ro=='vice chairman' else 'vice_ranking' if 'vice rank' in ro or 'vice-rank' in ro else 'member'
                if (d,k)==('2017-01-21','SSRA00') and sd==0: rr={'S000320':'chair','B000575':'member'}.get(bio,rr)
                mem.append(dict(base,side='maj' if sd==0 else 'min',rank=i,name=x['name'],person_key='r'+bio if bio else '',bioguide=bio,party=SEAT[d][bio]['party'] if bio else '',role=rr,roster_date=r['ts'][:10],grade='t',source='wp:%s'%r['rev'],flags=';'.join(x for x in ('' if okr else 'partial_roster','probably_not_updated_from_the_110th_congress' if (d,k,sd)==('2009-01-21','SO00',0) else '','role_corrected' if (d,k)==('2017-01-21','SSRA00') and bio in('S000320','B000575') else '','roster_after_resolution_of_start_day' if asof!=d else '','' if bio else 'not_a_member_on_start_day') if x)))
# one person once per committee
def w(f,l,keys=None):
    with open(os.path.join(OUT,f),'w',newline='') as h:
        c=csv.DictWriter(h,keys or list(l[0]),lineterminator='\n'); c.writeheader(); c.writerows(l)
rows.sort(key=lambda r:(r['day'],r['chamber'],r['code'],r['role']))
w('committee_leaders.csv',rows); w('committee_ratio.csv',ratio); w('committee_members.csv',mem); w('conflicts.csv',conf)
# ---- committees.csv
import yaml
H2={c['thomas_id']:c for c in yaml.safe_load(open(U+'/raw/congress/legislators/committees-historical.yaml'))}
com=[]
for k in CODES:
    tid=k[:4] if ch(k)=='S' else {'IG00':'HLIG','ZS00':'HSZS','GW00':'HSGW'}.get(k,'HS'+k[:2]); h=(H2.get(tid) or {}).get('names',{}); nn={int(a):b for a,b in h.items()}
    p=[c for c in pack['ks'] if c['code']==k]
    r=dict(code=k,chamber=ch(k),type={0:'standing',1:'select'}[p[0]['type']] if p else 'select',pack_code=k if p else 'new',thomas_id=tid,name_pack=NAMES[k] if p else '')
    for d,n in DAYS.items():
        v=nn.get(n,'')
        if k=='SSSB00' and n==107: v='Small Business'
        if n==117 and exists(d,k): v={'ED00':'Education and Labor','GO00':'Oversight and Reform'}.get(k) or nn.get(115,'')
        if n==119 and exists(d,k): v=re.sub(r'^(Committee on (the )?)','',NAMES[k])
        if k=='SLET00' and n<119: v='Ethics (Select)'                 # not in the file; name as on the Congress pages
        r['name_%d'%n]=v if exists(d,k) else ''
    r['flags']={'SSSB00':'renamed_2001-06-29(S.Res.123)','SO00':'name_changed_between_111th_and_115th','HM00':'standing_since_2005-01-04;not_in_107th','GW00':'not_in_pack;111th_only_of_the_five','ZS00':'119th_only_of_the_five'}.get(k,'')
    com.append(r)
w('committees.csv',com)
cov=[]
for d in DAYS:
    for c in 'HS':
        for role in('chair','ranking'):
            q=[r for r in rows if (r['day'],r['chamber'],r['role'])==(d,c,role)]
            cov.append(dict(day=d,chamber=c,item=role,expected=len(q),two_or_more_sources=sum(1 for r in q if r['n_sources']>=2 and r['grade']!='u'),one_source=sum(1 for r in q if r['n_sources']<2 and r['grade']!='u'),unverified=sum(1 for r in q if r['grade']=='u'),vacant=sum(1 for r in q if r['status']=='vacant'),missing=0))
        q=[r for r in ratio if (r['day'],r['chamber'])==(d,c)]
        two=lambda r:r['maj']!='' and f"{r['maj']}:{r['min']}" in(r['infobox_ratio'],r['later_ratio'] if 'corrected' not in r['flags'] else '')
        cov.append(dict(day=d,chamber=c,item='ratio',expected=len(q),two_or_more_sources=sum(1 for r in q if r['grade']!='u' and two(r)),one_source=sum(1 for r in q if r['grade']!='u' and not two(r)),unverified=sum(1 for r in q if r['grade']=='u' and r['maj']!=''),vacant=0,missing=sum(1 for r in q if r['status']=='u')))
w('coverage.csv',cov)
# ---- checks
seen=set()
for r in rows:
    key=(r['day'],r['code'],r['role']); assert key not in seen; seen.add(key)
    if r['since']: assert r['since']<=r['day'],r
    if r['status']=='held':
        maj=MAJ[(r['day'],r['chamber'])]
        if r['day'][:4]=='2021' and r['chamber']=='S': maj='R'
        ok=(r['caucus']==maj)==(r['role']=='chair'); assert ok,r
used=set()
for r in rows: used|=set(r['sources'].split(';'))|{r['since_source']}
for r in ratio+mem: used.add(r['source']); used.add(r.get('later_source','').split('@')[0])
for r in conf: used|=set(r['chosen_source'].split(';'))|({r['other_source']} if ' ' not in r['other_source'] else set())
used|={'bio:Richard_Shelby','bio:Roy_Blunt','bio:Tom_Udall','bio:Jon_Tester','bio:Pat_Roberts','cg-107-sres-7','cg-107-sres-8','cg-117-sres-27','cg-117-sres-28','cg-107-hres-25','cg-107-hres-6','cg-107-hres-22','cgl-hist'}; used.discard('')
def sha(p): b=open(p,'rb').read(); return len(b),hashlib.sha256(b).hexdigest()
rev={'wp:%s'%m['revid']:m for m in [*man.values(),*LM.values()]}; src=[]
BIOREV={}
for l in open(U+'/raw/hist2/wikipedia/committees/later/manifest_bio.jsonl'): r=json.loads(l); BIOREV[r['id']]=(r['url'],str(r['revid']))
fed={int(json.loads(l)['file'][10:13]):json.loads(l) for l in open(U+'/raw/hist/federal/downloads.jsonl') if re.match(r'wikipedia/\d+th_',json.loads(l)['file'])}
for u in sorted(used):
    if u in rev: m=rev[u]; src.append(dict(id=u,grade='t',title=m['title'],as_of=m['timestamp'][:10],url=m['url'],date=m['date'],bytes=m['size'],sha256=m['sha256'],licence=m['licence'],file='raw/hist2/'+W+m['file'])); continue
    if u=='sen-chairs': f='raw/hist2/senate/artandhistory_history_resources_pdf_CommitteeChairs.pdf'; t=('o','Chairmen of Senate Standing Committees, 1789-present (Senate Historical Office)','2025-01','https://www.senate.gov/artandhistory/history/resources/pdf/CommitteeChairs.pdf','US government work')
    elif u.startswith('bio:'): f=f'raw/hist2/wikipedia/committees/later/bio_{u[4:]}.wiki'; q=BIOREV[u[4:]]; t=('t',u[4:].replace('_',' ')+' (article; dates of the committee post only)',q[1],q[0],'CC BY-SA 4.0')
    elif u=='cgl-hist': f='raw/congress/legislators/committees-historical.yaml'; t=('c','unitedstates/congress-legislators, committees-historical','','https://raw.githubusercontent.com/unitedstates/congress-legislators/main/committees-historical.yaml','CC0-1.0')
    elif u.startswith('wp-'): n=int(u[3:]); m=fed[n]; f='raw/hist/federal/'+m['file']; t=('t',f'{n}th United States Congress','',m['url'],'CC BY-SA 4.0')
    else:
        _,c,a,n=u.split('-'); f=''
        for q in (f'{c}_{a}_{n}_summaries.json',f'bill_{c}_{a}_{n}_summaries.json',f'bill_{c}_{a}_{n}.json'):
            if os.path.exists(U+'/raw/hist2/congressgov/'+q): f='raw/hist2/congressgov/'+q; break
        ur=f'https://api.congress.gov/v3/bill/{c}/{a}/{n}'+('/summaries' if 'summ' in f else '')
        if not f: f=sorted(glob.glob(U+f'/raw/hist2/congressgov/bill_{c}_{a}_limit*'))[0][len(U)+1:]; ur=f'https://api.congress.gov/v3/bill/{c}/{a} (list; title and latest action)'
        t=('o',f'{c}th Congress, {a} {n}','',ur,'US government work')
    b,h=sha(U+'/'+f); src.append(dict(id=u,grade=t[0],title=t[1],as_of=t[2],url=t[3],date='2026-12-30' if u.startswith('wp-') else '2026-12-31',bytes=b,sha256=h,licence=t[4],file=f))
w('sources.csv',src)
# agreement of the Senate's own list with the chosen chairs; the pack's leaders of the 119th Congress (end of 2026) against 2025-01-21
def inforce(r,s):
    '''names whose term in source s includes the start day: a term that ends in the start year does not count when another one starts in that year (2021 Senate: the change came after the start day)'''
    l=C[r['day']].get(r['code'],{}).get('chair' if r['role']=='chair' else 'rank',{}).get(s,[]); y=r['day'][:4]
    new=[c for c in l if c.get('start','')[-4:]==y or re.search(y,c.get('start',''))]
    if y in('2021','2001') and r['chamber']=='S': return [c['bio'] for c in l]
    return [c['bio'] for c in (new or l)]
# holders whose successor also started in the start year, read one by one: the change came after the start day (conflicts.csv, the holders' articles)
REVIEWED={'2001 RU00 ranking','2001 SSBU00 ranking','2009 ED00 ranking','2009 SSAF00 chair','2009 SSHR00 chair','2009 SSJU00 ranking','2017 GO00 chair','2017 JU00 ranking','2017 SSAS00 chair','2021 SSAS00 chair','2025 HM00 chair'}
for r in rows:
    if r['status']=='held' and r['bioguide'] not in (inforce(r,'table') or [r['bioguide']]) and f"{r['day'][:4]} {r['code']} {r['role']}" not in REVIEWED: raise SystemExit('not reviewed: %s'%r)
    if 0: print('  leadership table names somebody else from the start year:',r['day'],r['code'],r['role'],r['name'],inforce(r,'table'),r['flags'])
a=[(r['day'],r['code'],r['bioguide'],inforce(r,'pdf')) for r in rows if r['chamber']=='S' and r['role']=='chair' and r['status']=='held']
a=[x for x in a if x[3]]; print('senate list contains the chosen chair:',sum(x[2] in x[3] for x in a),'of',len(a))
pk={k['code']:k for k in pack['ks']}
z=[(r['code'],r['role']) for r in rows if r['day']=='2025-01-21' and r['bioguide']!=pk[r['code']][r['role']] and r['code'] in pk and pk[r['code']][r['role']]]; print('2025-01-21 differs from the pack (end of 2026):',z)
L={(r['day'],r['code'],r['role']):r['bioguide'] for r in rows}; dup=set(); bad=[]; odd=[]
for m in mem:
    q=(m['day'],m['code'],m['bioguide'])
    if q in dup: bad.append(q)
    dup.add(q)
    c=SEAT[m['day']][m['bioguide']]; assert c['ch']==m['chamber']
    if (c['caucus']==MAJ[(m['day'],m['chamber'])])!=(m['side']=='maj'): odd.append(q)
    if m['role'] in('chair','ranking') and L[(m['day'],m['code'],m['role'])]!=m['bioguide']: odd.append(q+(m['role'],))
print('duplicate members:',bad,'side or role mismatches:',odd)
print(len(rows),'leaders',len(ratio),'ratios',len(mem),'members',len(conf),'conflicts')
