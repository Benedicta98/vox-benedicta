"""python3 -I build.py <scripts dir> <raw dir> <tmp dir> <research csv 2026> <OUT> : composition.csv, conflicts.csv, sources.csv, checks.json
Reads figures.csv (collect.py), pages (chambers.py), vac<year>.jsonl (vacant.py), decisions.csv, control.csv, extra.csv and manual_conflicts.csv (hand-made, each row names its source)."""
import sys,re,json,csv,os,subprocess,collections
S,R,T,RES,OUT=sys.argv[1:6]; W=R+'/wikipedia'; sys.path.insert(0,S)
pack=json.load(open(T+'/pack.json')); ST=pack['st']; IX={x['usps']:x['i'] for x in ST}; NM={x['en']:x['usps'] for x in ST}; NAMES={x['usps']:x['en'] for x in ST}; KIND={x['usps']:x['kind'] for x in ST}
Y=(2001,2009,2017,2021,2025); D0={y:f'{y}-01-21' for y in Y}; errs=[]
ON={'New Progressive':'PNP','Popular Democratic':'PPD','Puerto Rican Independence':'PIP','Project Dignity':'PD',"Citizen's Victory Movement":'MVC','Cov':'Covenant','I':'Independent','ind':'Independent','Ind':'Independent','Independent politician':'Independent','ind.':'Independent','prog':'Progressive','VP':'Progressive','P':'Progressive','Prog':'Progressive','L':'Libertarian','lib':'Libertarian','Non-partisan':'Nonpartisan','other':'non-major','PDP':'PPD','NPP':'PNP','Independent (politician)':'Independent'}
def oth(o): 
    c={}
    for k,v in o.items():
        if v: k=ON.get(k,k); c[k]=c.get(k,0)+v
    return c
def od(o): return ';'.join(f'{k}:{o[k]}' for k in sorted(o))
def pod(s): return {k:int(v) for k,v in (x.rsplit(':',1) for x in s.split(';') if x)}
# ---- sources with revision ids
SRC={}; used=set()
def src(i,**k): SRC.setdefault(i,k); return i
def meta(p): return json.load(open(p))
def wp(p,grade='t'):
    m=meta(p); i=f"wp-{m['revid']}"; src(i,title=m['title'],url=m['url'],as_of=m['timestamp'],downloaded=m['downloaded'],bytes=m['bytes'],sha256=m['sha256'],licence='CC BY-SA 4.0 (Wikipedia; facts only used)',grade=grade); return i
DL={r[0]:r for r in csv.reader(open(R+'/downloads.tsv'),delimiter='\t') if len(r)>=5}
def dl(i,suffix,title,as_of,lic,grade):
    r=next((r for k,r in DL.items() if k.endswith(suffix)),None)
    if not r: errs.append(f'no download log for {suffix}'); return i
    src(i,title=title,url=r[1],as_of=as_of,downloaded=r[2],bytes=r[3],sha256=r[4],licence=lic,grade=grade); return i
dl('klarner','cspp/correlates.rda','C. Klarner, State Partisan Balance Data 1937-2011, as carried in the Correlates of State Policy Project data (csppData 0.2.61; variables sen_/hs_ dem, rep, ind, vac, tot _in_sess and cont_alt)','2001 and 2009 sessions','GPL-3 (R package csppData)','c')
PD='U.S. Government work, public domain (table credits NCSL)'
dl('sa2002','122_election.pdf','Statistical Abstract of the United States 2002, table 387','2000 elections; 2001',PD,'c')
dl('sa2010','10s0401.pdf','Statistical Abstract of the United States 2010, table 401','2009-03',PD,'c'); dl('sa2011','11s0411.pdf','Statistical Abstract of the United States 2011, table 411','2009-03',PD,'c')
dl('sa2010g','10s0400.pdf','Statistical Abstract of the United States 2010, table 400 (legislatures by party control)','1983-2009',PD,'c')
dl('sa2011g','11s0410.pdf','Statistical Abstract of the United States 2011, table 410 (legislatures by party control)','1984-2010',PD,'c')
src('bos2021',title='The Council of State Governments, The Book of the States 2021, table 3.3',url='https://www.nga.org/wp-content/uploads/2022/10/CSG-book-of-the-states-2021.pdf',as_of='2021-04',downloaded='see stage/state-rules-government',bytes='',sha256='',licence='(c) CSG; facts only used',grade='c')
# evidence added after verification: ws-* = sections of the web search notes; pg:<file> / later:<file> = Wikipedia pages under wikipedia/pages and wikipedia/later (later revision, used only for rows with an event date)
NOTES=R+'/websearch/notes-2026-12-30.md'; import hashlib; nb=open(NOTES,'rb').read()
WS={m[1]:' '.join(re.findall(r'https?://\S+',m[2])) for m in re.finditer(r'^## (ws-\S+)\n(.*?)(?=^## |\Z)',nb.decode(),re.M|re.S)}
def ext(x):
    if x.startswith('ws-'):
        if x not in WS: errs.append('no search note '+x); return x
        return src(x,title='Web search note (search summary; the page itself was not opened)',url=WS[x],as_of='see notes file',downloaded='2026-12-30',bytes=len(nb),sha256=hashlib.sha256(nb).hexdigest(),licence='facts only used',grade='t')
    k,f=x.split(':',1); return wp(f"{W}/{ {'pg':'pages/','later':'later/','root':''}[k]}{f}.meta.json")
EXTRA={}
for r in csv.DictReader(l for l in open(S+'/extra.csv') if not l.startswith('#')): EXTRA[int(r['start']),r['usps'],r['chamber']]=r
def fsrc(r):
    s,y,u=r['src'],r['start'],r['usps']
    if s=='klarner': return 'klarner'
    if s.startswith('sa2002'): return 'sa2002'
    if s in('sa2010','sa2011','bos2021'): return s
    if s=='wp-list': return wp(f'{W}/List_of_United_States_state_legislatures@{y}-01-21.meta.json')
    if s=='wp-election': return wp(f'{W}/{int(y)-1}_United_States_state_legislative_elections@now.meta.json')
    n=next(x['en'] for x in ST if x['usps']==u)
    for v in (n,n+' (U.S. state)',n+' (state)'):
        p=f"{W}/{re.sub(r'[^A-Za-z0-9_.-]+','_','Political party strength in '+v)}@now.meta.json"
        if os.path.exists(p) and not (v==n and n in('Georgia','New York','Washington')): return wp(p)
    raise SystemExit('no strength page '+u)
# ---- figures
G=collections.defaultdict(list)
for r in csv.DictReader(open(T+'/figures.csv')):
    if not int(r['total']): continue
    ch=r['chamber']
    if r['usps'] in('GU','VI','DC','NE'): ch='unicameral'
    G[int(r['start']),r['usps'],ch].append(dict(src=r['src'],as_of=r['as_of'],dem=int(r['dem']),rep=int(r['rep']),oth=oth(json.loads(r['oth'])),vac=None if r['vac']=='' else int(r['vac']),ctl=r['ctl'],r=r,later=r['src'].endswith('later')))
for l in subprocess.run([sys.executable,'-I',S+'/chambers.py',S,W+'/chambers'],capture_output=True,text=True,check=True).stdout.split('\n'):
    if not l: continue
    r=json.loads(l); t=r['title'].replace('Senate of Virginia','Virginia Senate').replace('Northern Mariana Islands','Commonwealth of the Northern Mariana Islands').replace('Senate of Puerto Rico','Puerto Rico Senate').replace('House of Representatives of Puerto Rico','Puerto Rico House').replace('Legislature of Guam','Guam Legislature').replace('Legislature of the Virgin Islands','U.S. Virgin Islands Legislature').replace('Council of the District of Columbia','District of Columbia Council')
    st=next((NM[n] for n in sorted(NM,key=len,reverse=True) if t.startswith(n)),None) or ('VI' if 'Virgin' in t else None)
    if not st: errs.append('page? '+t); continue
    ch='unicameral' if st in('GU','VI','DC','NE') else 'U' if 'Senate' in t else 'L'
    y=int(r['wanted'][:4]); tot={k:v for k,v in (r.get('tot') or {}).items() if not k.startswith('?')}
    if not tot or st=='NE': continue
    p=wp(f"{W}/chambers/{re.sub(r'[^A-Za-z0-9_.-]+','_',r['title'])}@{r['wanted']}.meta.json")
    G[y,st,ch].append(dict(src='wp-page',sid=p,as_of=r['ts'][:10],dem=tot.pop('D',0),rep=tot.pop('R',0),vac=tot.pop('vacant',0),oth=oth(tot),ctl='',later=False))
for k in G:
    for f in G[k]: f.setdefault('sid',fsrc(f['r']) if 'r' in f else None); f['tot']=f['dem']+f['rep']+sum(f['oth'].values())+(f['vac'] or 0)
V=collections.defaultdict(list)
for y in (2021,2025):
    for l in open(f'{T}/vac{y}.jsonl'):
        r=json.loads(l)
        if not r['filled']: continue
        u=NM.get(r['state'],'WA' if 'Washington' in r['state'] else None); q=(r['state'],r['ch'],r['district'],r['vacant_since'])
        if q not in [x['q'] for x in V[y,u,r['ch']]]: V[y,u,r['ch']].append(dict(q=q,party=r['party'],since=r['vacant_since'],sid=wp(f"{W}/{r['page']}_United_States_state_legislative_elections@now.meta.json")))
INT={(int(r['start']),r['usps'],r['chamber'],r['district']):r['filled_by_appointment'] for r in csv.DictReader(l for l in open(S+'/interim.csv') if not l.startswith('#'))}
ALLV=dict(V); V=collections.defaultdict(list,{k:[v for v in vs if INT.get((*k,v['q'][2]),'9999')>D0[k[0]]] for k,vs in V.items()})
DEC={}
for r in csv.DictReader(l for l in open(S+'/decisions.csv') if not l.startswith('#')): DEC[int(r['start']),r['usps'],r['chamber']]=r
CTL={}
for r in csv.DictReader(l for l in open(S+'/control.csv') if not l.startswith('#')): CTL[int(r['start']),r['usps'],r['chamber']]=r
# Puerto Rico: no Democrats or Republicans, all seats stand in 'other'; two figures agree only if the party split agrees (a source with one 'other' number: PNP, PPD and the rest)
PRG=W+'/pages/Political_party_strength_in_Puerto_Rico@now'; prt=open(PRG+'.wikitext').read()
for y in Y:
    m=re.search(r'\n!(?:rowspan=\d+ *\|)?'+str(y)+r'\n(.*?)(?=\n!|\n\|\})',prt,re.S); c=[l for l in m[1].replace('&nbsp;',' ').split('\n') if re.search(r'\d+ PPD',l)]; assert len(c)==2,(y,c)
    for ch,l in zip('UL',c):
        o=oth({'I' if k=='Ind' else k:int(n) for n,k in re.findall(r'(\d+) \[*(?:[^\[\]|]*\|)?(PNP|PPD|PIP|MVC|PD|Ind)\b',l.split('{{efn')[0])}); G[y,'PR',ch].append(dict(src='wp-strength',sid=wp(PRG+'.meta.json'),as_of=str(y),dem=0,rep=0,vac=None,oth=o,ctl='',later=False,tot=sum(o.values())))
def prkey(o,merge): return (o.get('PNP',0),o.get('PPD',0),sum(v for k,v in o.items() if k not in('PNP','PPD'))) if merge else tuple(sorted((k,v) for k,v in o.items() if v))
def prsame(o,vac,f):
    q='non-major' in f['oth']; return prkey(o,q)==prkey(f['oth'],q) and (f['vac'] is None or f['vac']==vac)
key=lambda f:(f['dem'],f['rep'],sum(f['oth'].values()),f['vac'] or 0)
sh=lambda f:f"{f['dem']}/{f['rep']}/{sum(f['oth'].values())}/{'' if f['vac'] is None else f['vac']}"
def size(st,ch,y):
    if st in ('NE',): return 49
    v=pack['sizes'].get(st,{}).get(ch) if 'sizes' in pack else None
    return v
out=[]; todo=[]; CONF=[]
CH=[(x['usps'],c) for x in ST for c in (('unicameral',) if x['usps'] in('NE','DC','GU','VI') else ('U','L'))]
for y in Y:
    for st,ch in CH:
        k=(y,st,ch); fs=G.get(k,[]); by={}
        for f in fs:
            if f['src'] not in by: by[f['src']]=f
        row=dict(start=y,st=IX[st],usps=st,chamber=ch,seats='',dem='',rep='',other='',other_detail='',vacant='',control='',control_note_code='',as_of='',source='',grade='',flag='',confirmed_by=''); fl=[]
        if st=='AS':
            if y==2001: continue
            i=fsrc(dict(src='wp-list',start=str(y),usps=st)); used.add(i); row.update(seats=18 if ch=='U' else 21,control_note_code='nonpartisan',as_of=SRC[i]['as_of'][:10],source=i,grade='t',flag='nonpartisan'+('' if ch=='U' else '|one_seat_is_a_nonvoting_delegate')); out.append(row); continue
        if st=='NE':
            i=fsrc(dict(src='wp-list',start=str(y),usps=st)) if y!=2001 else 'sa2002'; used.add(i)
            row.update(seats=49,control='',control_note_code='nonpartisan',as_of='2001' if y==2001 else SRC[i]['as_of'][:10],source=i,grade='c' if i[0]!='w' else 't',flag='nonpartisan'); out.append(row); continue
        ch0=None; auto_why=None; d=DEC.get(k)
        if d:
            o=pod(d['other_detail']); ch0=dict(dem=int(d['dem']),rep=int(d['rep']),oth=o,vac=int(d['vacant']),as_of=d['as_of'])
            p=[by.get(s) for s in d['primary'].split('+') if s not in('event','extra')]; x=EXTRA.get(k)
            if None in p: errs.append(f'decision {k} primary missing {d["primary"]}'); continue
            ids=[f['sid'] for f in p]+([v['sid'] for v in V[k]] if 'event' in d['primary'] else [])
            gr=d['grade'] or ('t' if 'event' not in d['primary'] else 'd'); fl+=[x for x in d['flag'].split('|') if x]
            if 'event' in d['primary']: fl.append('event_adjusted')
        elif 'klarner' in by:
            f=by['klarner']; ch0=dict(f); ids=['klarner']; gr='c'; fl.append('asof_year'); ch0['as_of']=str(y)
            if f['oth']:
                n=sum(f['oth'].values())
                for s in ('wp-election','wp-strength','wp-list'):
                    g=by.get(s)
                    if g and sum(g['oth'].values())==n and 'Undecided' not in g['oth']: ch0['oth']=g['oth']; ids.append(g['sid']); fl.append('other_detail_from_second_source'); break
        else:
            vs=V.get(k,[]); base=by.get('wp-election') or by.get('wp-strength') or by.get('wp-list'); P=by.get('wp-page'); L=by.get('wp-list'); X=None
            if base:
                X=dict(dem=base['dem']-sum(v['party']=='D' for v in vs),rep=base['rep']-sum(v['party']=='R' for v in vs),oth=dict(base['oth']),vac=(base['vac'] or 0)+len(vs))
                if any(v['party'] not in 'DR' for v in vs): X=None
            fresh=P and P['as_of']>=f'{y-1}-11-15'
            if X and P and key(P)==key(X) and fresh: ch0=dict(P); ids=[P['sid']]; gr='t'; ch0['oth']=max(P['oth'],X['oth'],key=len); 
            elif X and not vs and L and key(L)==key(X) and (not P or not fresh or P['tot']!=X['dem']+X['rep']+sum(X['oth'].values())+X['vac']): ch0=dict(L); ids=[L['sid']]; gr='t'
            elif X and not vs and L and 'wp-election' in by and 'wp-strength' in by and P and not P['vac'] and key(L)==key(X)==key(by['wp-strength']): ch0=dict(L); ids=[L['sid']]; gr='t'; auto_why='infobox_not_updated_after_the_election'
            elif X and vs and not P: ch0=dict(X); ch0['as_of']=max(v['since'] for v in vs); ids=[base['sid']]+[v['sid'] for v in vs]; gr='d'; fl.append('event_adjusted')
        if not ch0:
            if fs: todo.append((k,[(f['src'],sh(f),f['as_of']) for f in fs],[(v['party'],v['since']) for v in V.get(k,[])]))
            continue
        c=(ch0['dem'],ch0['rep'],sum(ch0['oth'].values()),ch0['vac'] or 0); row.update(dem=c[0],rep=c[1],other=c[2],other_detail=od(ch0['oth']),vacant=c[3],seats=sum(c),as_of=ch0['as_of'],source=';'.join(dict.fromkeys(ids)),grade=gr)
        if st=='PR': row.update(dem='',rep='')
        # control
        e=CTL.get(k); kc=by['klarner']['ctl'] if 'klarner' in by and not d else None; s=sum(c)
        if e: row.update(control=e['control'],control_note_code=e['code']); used.add(e['source']) if e['source'] in SRC else None; ce=[by[x]['sid'] if x in by else wp(f"{W}/chambers/{NAMES[st].replace(' ','_')}_House_of_Representatives@{D0[y]}.meta.json") for x in e['source'].split('+') if x in by or x=='wp-page']; row['source']=';'.join(dict.fromkeys(row['source'].split(';')+ce))
        elif st in('PR',):
            q=max(ch0['oth'],key=ch0['oth'].get); row.update(control=q,control_note_code='majority' if ch0['oth'][q]>s/2 else 'plurality')
        else:
            a='D' if c[0]>s/2 else 'R' if c[1]>s/2 else None
            if a: row.update(control=a,control_note_code='majority')
            else:
                q=s-c[3]; a='D' if c[0]>q/2 else 'R' if c[1]>q/2 else None
                if a: row.update(control=a,control_note_code='majority_of_filled')
                else: todo.append((k,'control',c)); row.update(control='',control_note_code='TODO')
            if kc and kc!=a: errs.append(f'control {k} klarner {kc} auto {a}')
        x=EXTRA.get(k)
        if x: 
            fl+=[q for q in x['flag'].split('|') if q]; row['source']=';'.join(dict.fromkeys([q for q in row['source'].split(';') if q]+[ext(q) for q in x['evidence'].split(' ') if q]))
        used.update(row['source'].split(';'))
        conf=[ext(q) for q in x['confirmed_by'].split(' ') if q] if x else []
        for f in fs:
            if f['src']=='wp-page' and f['tot']<0.9*s: continue
            if f['later'] or f['sid'] in row['source'].split(';') and f['src']!='wp-election' and not (d and x): continue
            g=key(f)
            same=(g==c) if f['vac'] is not None else g[:2]==c[:2]
            if st=='PR': same=prsame(ch0['oth'],c[3],f)
            if same: conf.append(f['sid']); continue
            if (f['src']=='wp-page' and not f['as_of']>=f'{y-1}-11-15'): why='source_is_older_than_the_last_election'
            elif x and x['why'] and f['src']!='sa2002-2001': why=dict(q.split('=') for q in x['why'].split('|'))[f['src']] if '=' in x['why'] else x['why']
            elif d and d['why'] and not (d['why']=='dated_chamber_page_preferred' and f['src']=='wp-page'): why=d['why']
            elif auto_why and f['src']=='wp-page': why=auto_why
            elif f['vac']==0 and c[3] and f['dem']+f['rep']+g[2]==s and f['dem']>=c[0] and f['rep']>=c[1] and g[2]>=c[2]: why='other_source_counts_vacant_seats_by_party'
            elif f['as_of'][:7] in('2021-04','2009-03'): why='other_source_is_later_than_the_start_day'
            elif f['src']=='sa2002-2001': why='other_source_is_from_later_in_the_year'
            elif 'klarner' in by: why='academic_data_set_preferred'
            elif f['src']=='wp-strength': why='other_source_gives_the_year_not_the_day'
            elif f['src']=='wp-page': why='list_page_preferred_to_the_infobox'
            else: why='dated_chamber_page_preferred' if 'wp-page' in by and by['wp-page']['sid'] in row['source'].split(';') else 'dated_list_page_preferred'
            CONF.append(dict(start=y,st=IX[st],usps=st,chamber=ch,chosen_dem=c[0] if st!='PR' else '',chosen_rep=c[1] if st!='PR' else '',chosen_other=c[2],chosen_other_detail=od(ch0['oth']),chosen_vacant=c[3],chosen_as_of=ch0['as_of'],chosen_source=row['source'],alt_dem=f['dem'] if st!='PR' else '',alt_rep=f['rep'] if st!='PR' else '',alt_other=g[2],alt_other_detail=od(f['oth']),alt_vacant='' if f['vac'] is None else f['vac'],alt_as_of=f['as_of'],alt_source=f['sid'],reason_code=why)) if (used.add(f['sid']) or True) else 0
        used.update(conf); row['confirmed_by']=';'.join(dict.fromkeys(x for x in conf if x not in row['source'].split(';')))
        if not row['confirmed_by'] and ';' not in row['source']: fl.append('single_source')
        row['flag']='|'.join(dict.fromkeys(fl)); out.append(row)
    if y==Y[0]: pass
for m in errs: print('ERR',m)
for t in todo: print('TODO',*t)
def dump(n,rows,cols=None):
    f=csv.DictWriter(open(f'{OUT}/{n}','w',newline=''),fieldnames=cols or list(rows[0]),lineterminator='\n'); f.writeheader(); f.writerows(rows)
o2={'U':0,'L':1,'unicameral':2}; out.sort(key=lambda r:(r['start'],r['st'],o2[r['chamber']])); CONF.sort(key=lambda r:(r['start'],r['st'],o2[r['chamber']],r['alt_source'],str(r['alt_as_of'])))
for r in csv.DictReader(l for l in open(S+'/manual_conflicts.csv') if not l.startswith('#')):
    c=next(q for q in out if (q['start'],q['usps'],q['chamber'])==(int(r['start']),r['usps'],r['chamber'])); i=ext(r['alt_source']); used.add(i)
    CONF.append(dict(start=c['start'],st=c['st'],usps=c['usps'],chamber=c['chamber'],chosen_dem=c['dem'],chosen_rep=c['rep'],chosen_other=c['other'],chosen_other_detail=c['other_detail'],chosen_vacant=c['vacant'],chosen_as_of=c['as_of'],chosen_source=c['source'],alt_dem=r['alt_dem'],alt_rep=r['alt_rep'],alt_other=r['alt_other'],alt_other_detail=r['alt_other_detail'],alt_vacant=r['alt_vacant'],alt_as_of=r['alt_as_of'],alt_source=i,reason_code=r['reason_code']))
CONF.sort(key=lambda r:(r['start'],r['st'],o2[r['chamber']],r['alt_source'],str(r['alt_as_of'])))
dump('composition.csv',out); dump('conflicts.csv',CONF)
sr=[dict(id=i,**{k:SRC[i].get(k,'') for k in('title','url','as_of','downloaded','bytes','sha256','licence','grade')}) for i in sorted(used|{'sa2010g','sa2011g'}) if i in SRC]; dump('sources.csv',sr)
miss=[u for u in used if u not in SRC]; print('unknown ids',miss)
print(len(out),'rows',len(CONF),'conflicts',len(sr),'sources',collections.Counter(r['start'] for r in out if KIND[r['usps']]=='state'))
