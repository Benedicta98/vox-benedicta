"""Further dated revisions of the city articles, to confirm or reject what the +30-day snapshot and lone Wikidata claims say.
A = last revision not later than the start day itself; C = last revision not later than the start day + 130 days.
D (second argument "d", after s16 has run) = last revision not later than the start day + 400 days, for articles that did not change or whose stated term had run out.
usage: s15_confirm.py <scripts/mayors> [d]   plan: tmp/hist2/mayors/confirm_todo.json ([which, geoid, day]; delete to plan again) -> snaps_a.json, snaps_c.json"""
import sys; sys.path.insert(0,sys.argv[1])
from net import *
import csv,datetime
base={b['item']:b.get('enwiki','') for b in json.load(open(U+'/stage/local-officials/_wd_base.json'))}; base['Q6966932']='Nashville, Tennessee'
uni={r['geoid']:r['qid'] for r in csv.DictReader(open(U+'/stage/local-officials/_universe_step1.csv'))}
S=json.load(open(TMP+'/snaps.json')); T=json.load(open(TMP+'/snap_terms.json')); F=TMP+'/confirm_todo.json'
import re,unicodedata
LV=json.load(open(RAW+'/later_verifier.json'))
no=lambda s:re.sub(r'[^a-z ]',' ',unicodedata.normalize('NFKD',s).encode('ascii','ignore').decode().lower()); nm=lambda s:[x for x in no(s).split() if x not in('jr','sr','ii','iii','iv')][-1]
if os.path.exists(F): todo=json.load(open(F))
else:
    R=[r for r in csv.DictReader(open(U+'/stage/hist2/mayors/mayors.csv')) if r['day']>'2002']; a=[];c=[];z=[]
    R.sort(key=lambda r:(r['usps']!='CA',int(r['city_row'])))
    for r in R:
        k=r['geoid']+'|'+r['day']; src={x.split(':')[0] for x in r['sources'].split(' | ')}
        lone=r['status']=='held' and src<={'WD','P27'}
        if lone or k in T and S[k]['ts'][:10]>r['day']: (a if lone or r['how']=='snapshot' else z).append(['a',r['geoid'],r['day']])
        # the verifier already downloaded many of the +130-day revisions (raw/hist2/mayors/later_verifier.json keeps the infobox lines); only those that do not repeat the name are read in full
        v=LV.get(k) or {}; seen=v.get('k')=='snap' and nm(r['name']) in no(' '.join(v.get('lead') or [])).split()
        if lone or r['how']=='snapshot' and not seen: c.append(['c',r['geoid'],r['day']])
    todo=a+c+z; json.dump(todo,open(F,'w'))
na=next(i for i,t in enumerate(todo) if t[0]=='c'); nc=next((i for i in range(na,len(todo)) if todo[i][0]=='a'),len(todo))
PH=(('a',0,todo[:na]),('c',130,todo[na:nc]),('a',0,todo[nc:]))
if sys.argv[2:]==['d']:
    FD=TMP+'/confirm_todo_d.json'
    if not os.path.exists(FD): json.dump([['d',*k.split('|')] for k,x in json.load(open(TMP+'/snap_rejected.json')).items() if x['why'] in('name_in_one_revision_only','stated_term_ended_before_the_start_day')],open(FD,'w'))
    PH=(('d',400,json.load(open(FD))),)
for w,off,L in PH:
    O=TMP+f'/snaps_{w}.json'; X=json.load(open(O)) if os.path.exists(O) else {}; n=0; print(w,len(L),'have',len(X),flush=True)
    for _,g,d in L:
        k=g+'|'+d
        if k in X: continue
        t=(S.get(k) or {}).get('title') or base.get(uni[g])
        if not t: continue
        e=(datetime.date.fromisoformat(d)+datetime.timedelta(days=off)).isoformat()
        j=api({'action':'query','prop':'revisions','rvprop':'content|timestamp|ids','rvslots':'main','rvsection':'0','rvlimit':'1','rvdir':'older','rvstart':e+'T23:59:59Z','redirects':'1','titles':t},'snap')
        p=j['query']['pages'][0]; r=(p.get('revisions') or [None])[0]
        X[k]={'title':p['title'],'kind':w,'revid':r['revid'],'ts':r['timestamp'],'text':r['slots']['main'].get('content','')} if r else {'title':p['title'],'kind':w,'revid':0}
        n+=1
        if n%50==0: json.dump(X,open(O+'.t','w'),ensure_ascii=False); os.rename(O+'.t',O); print(w,n,flush=True)
    json.dump(X,open(O+'.t','w'),ensure_ascii=False); os.rename(O+'.t',O); print(w,'done',len(X),flush=True)
