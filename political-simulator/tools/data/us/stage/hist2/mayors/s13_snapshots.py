"""The city article as it stood 30 days after a start day (last revision not later than that): the infobox names the mayor then in office.
Fetched for the cells that the dated sources leave open, for one-source cells of the 150 largest places, and for a control sample of 80 two-source cells (seed 20261231)."""
import sys; sys.path.insert(0,sys.argv[1])
from net import *
import csv,random,datetime
base={b['item']:b.get('enwiki','') for b in json.load(open(U+'/stage/local-officials/_wd_base.json'))}; base['Q6966932']='Nashville, Tennessee'
uni={r['geoid']:r['qid'] for r in csv.DictReader(open(U+'/stage/local-officials/_universe_step1.csv'))}
F=TMP+'/snap_todo.json'                      # [geoid, day, kind]; delete to plan again from the present state of the staged table
if os.path.exists(F): todo=json.load(open(F))
else:
    R=[r for r in csv.DictReader(open(U+'/stage/hist2/mayors/mayors.csv')) if r['day']>'2001-12']
    G=TMP+'/snap_control.json'
    if os.path.exists(G): ctl=json.load(open(G))
    else:
        c=[r for r in R if r['status']=='held' and int(r['n_sources'])>1]; random.Random(20261231).shuffle(c); ctl=[[r['geoid'],r['day'],'control'] for r in c[:80]]; json.dump(ctl,open(G,'w'))
    a=[r for r in R if r['status']=='u']; b=[r for r in R if r['status']=='held' and r['n_sources']=='1' and int(r['city_row'])<150]
    e=[[r['geoid'],r['day'],'conflict'] for r in R if r['status']=='held' and ('conflict' in r['flags'].split() or 'changeover_day_derived' in r['flags'] or r['how']=='only_possible')]
    todo=ctl+e+[t[1:] for t in sorted([(int(r['city_row']),r['geoid'],r['day'],k) for k,L in (('open',a),('single',b)) for r in L])]
    json.dump(todo,open(F,'w'))
O=TMP+'/snaps.json'; S=json.load(open(O)) if os.path.exists(O) else {}
print('cells',len(todo),flush=True); n=0
for g,d,k in todo:
    if g+'|'+d in S: continue
    t=base.get(uni[g]); 
    if not t: continue
    e=(datetime.date.fromisoformat(d)+datetime.timedelta(days=30)).isoformat()
    j=api({'action':'query','prop':'revisions','rvprop':'content|timestamp|ids','rvslots':'main','rvsection':'0','rvlimit':'1','rvdir':'older','rvstart':e+'T00:00:00Z','redirects':'1','titles':t},'snap')
    p=j['query']['pages'][0]; r=(p.get('revisions') or [None])[0]
    S[g+'|'+d]={'title':p['title'],'kind':k,'revid':r['revid'],'ts':r['timestamp'],'text':r['slots']['main'].get('content','')} if r else {'title':p['title'],'kind':k,'revid':0}
    n+=1
    if n%50==0: json.dump(S,open(O+'.t','w'),ensure_ascii=False); os.rename(O+'.t',O); print(n,flush=True)
json.dump(S,open(O+'.t','w'),ensure_ascii=False); os.rename(O+'.t',O); print('done',len(S))
