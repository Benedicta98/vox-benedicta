#!/usr/bin/env python3
"""Wikidata head-of-government candidates per unit. Reads stage/_universe_step1.csv + _wd_*.json (from p02) -> stage/_wd_city_heads.csv
usage: python3 -I p05_wd_heads.py <stage_dir>
Two independent routes:  (A) P6 statement on the city item (no end date; preferred rank, else latest start);
                          (B) person with P39 = the city's own 'office held by head of government' item (P1313), no end date, latest start.
Offices shared by more than one unit of the universe (generic 'mayor' items) are ignored in route B."""
import sys,csv,json,collections
st=sys.argv[1]
L=lambda n: json.load(open(f'{st}/_wd_{n}.json'))
uni=list(csv.DictReader(open(f'{st}/_universe_step1.csv')))
base,heads,bodies,holders,parties=L('base'),L('heads'),L('bodies'),L('holders'),L('parties')
import os,re
open(f'{st}/_wd_qids_nolabel.txt','w').write('\n'.join(sorted({x['person'] for x in heads+holders if re.match(r'^Q\d+$',x.get('personLabel','')) and re.match(r'^Q\d+$',x['person'])})))   # input of p02b/p02c
fix=json.load(open(f'{st}/_wd_labels_fix.json')) if os.path.exists(f'{st}/_wd_labels_fix.json') else {}
for x in heads+holders:   # the label service returns the bare QID when the person has no English label -> use the resolved label
    if re.match(r'^Q\d+$',x.get('personLabel','')) and x['person'] in fix: x['personLabel']=fix[x['person']]
holders=[x for x in holders if re.match(r'^Q\d+$',x['person'])]; heads=[x for x in heads if re.match(r'^Q\d+$',x['person'])]   # drop 'unknown value' nodes
info=collections.defaultdict(lambda: collections.defaultdict(set))
for b in base:
    for k in('enwiki','gnis','office','officeLabel','parent','parentLabel','parentFips','website','itemLabel'):
        if b.get(k): info[b['item']][k].add(b[k])
    if b.get('office'): info[b['item']]['officepair'].add((b['office'],b.get('officeLabel','')))
    if b.get('parent'): info[b['item']]['parentpair'].add((b['parent'],b.get('parentLabel',''),b.get('parentFips','')))
off_use=collections.Counter(o for q in info for o in info[q]['office'])
pparty=collections.defaultdict(list)
for p in parties: pparty[p['person']].append(p)
def party_of(pid):
    c=[p for p in pparty.get(pid,[]) if not p.get('end') and p['rank'].endswith('Rank') and not p['rank'].endswith('DeprecatedRank')]
    if not c: return '',0
    pref=[p for p in c if p['rank'].endswith('PreferredRank')] or c
    pref.sort(key=lambda p:p.get('start',''),reverse=True)
    return pref[0]['partyLabel'],len({p['party'] for p in c})
CUT='2026-12-30'   # game start: statements that begin later are 'incoming' (mayors-elect), not current
isdate=lambda v: bool(re.match(r'^\d{4}-\d\d-\d\d$',v))
def incoming(sts):
    c=[s for s in sts if not s.get('end') and isdate(s.get('start','')) and s['start']>CUT and not s['rank'].endswith('DeprecatedRank')]
    return '; '.join(sorted({f"{s['personLabel']} ({s['start']})" for s in c}))
def pick(sts):
    c=[s for s in sts if not s.get('end') and not s['rank'].endswith('DeprecatedRank') and not (isdate(s.get('start','')) and s['start']>CUT)]
    for s in c:
        if s.get('start') and not isdate(s['start']): s['start']=''
    if not c: return None,0
    pref=[s for s in c if s['rank'].endswith('PreferredRank')] or c
    pref.sort(key=lambda s:s.get('start',''),reverse=True)
    return pref[0],len({s['person'] for s in c})
p6=collections.defaultdict(list)
for h in heads: p6[h['item']].append(h)
hold=collections.defaultdict(list)
for h in holders: hold[h['office']].append(h)
bod=collections.defaultdict(list)
for b in bodies: bod[b['item']].append(b)
rows=[]
for u in uni:
    q=u['qid']; i=info[q]
    a,na=pick(p6.get(q,[]))
    offs=[o for o in i['officepair'] if off_use[o[0]]==1]
    b=None;nb=0;boff=''
    for o in offs:
        cand,n=pick(hold.get(o[0],[]))
        if cand and (b is None or cand.get('start','')>b.get('start','')): b,nb,boff=cand,n,o[1]
    r=dict(geoid=u['geoid'],kind=u['kind'],usps=u['usps'],name=u['name'],pop2025=u['pop2025'],qid=q,enwiki='|'.join(sorted(i['enwiki'])),gnis='|'.join(sorted(i['gnis'])),
           wd_parent='; '.join(f'{p[1]} [{p[0]}{"/"+p[2] if p[2] else ""}]' for p in sorted(i['parentpair'])),
           wd_office='; '.join(f'{o[1]} [{o[0]}]' for o in sorted(i['officepair'])),wd_office_specific=int(bool(offs)),
           wd_body='; '.join(f"{x['bodyLabel']} [{x['body']}]"+(f" seats={x['seats']}" if x.get('seats') else '') for x in bod.get(q,[])),
           p6_n_statements=len(p6.get(q,[])),p6_person=a['personLabel'] if a else '',p6_qid=a['person'] if a else '',p6_start=a.get('start','') if a else '',p6_rank=a['rank'].split('#')[-1] if a else '',p6_n_open=na,
           p6_party=party_of(a['person'])[0] if a else '',p6_person_enwiki=a.get('personEnwiki','') if a else '',p6_dob=a.get('dob','') if a else '',
           p39_person=b['personLabel'] if b else '',p39_qid=b['person'] if b else '',p39_start=b.get('start','') if b else '',p39_n_open=nb,p39_party=party_of(b['person'])[0] if b else '',p39_person_enwiki=b.get('personEnwiki','') if b else '',p39_dob=b.get('dob','') if b else '',p39_office=boff,wd_incoming='; '.join(x for x in [incoming(p6.get(q,[]))]+[incoming(hold.get(o[0],[])) for o in offs] if x))
    rows.append(r)
with open(f'{st}/_wd_city_heads.csv','w',newline='') as f:
    w=csv.DictWriter(f,fieldnames=list(rows[0])); w.writeheader(); w.writerows(rows)
pl=[r for r in rows if r['kind']=='place']
def cov(lst,label):
    n=len(lst); f=lambda fn: sum(1 for r in lst if fn(r))
    print(f"{label}: n={n} | P6 any open={f(lambda r:r['p6_person'])} with start={f(lambda r:r['p6_start'])} start>=2023={f(lambda r:r['p6_start']>='2023')} start>=2019={f(lambda r:r['p6_start']>='2019')} "
          f"| P39(own office) open={f(lambda r:r['p39_person'])} with start={f(lambda r:r['p39_start'])} start>=2023={f(lambda r:r['p39_start']>='2023')} "
          f"| either={f(lambda r:r['p6_person'] or r['p39_person'])} agree={f(lambda r:r['p6_qid'] and r['p6_qid']==r['p39_qid'])} disagree={f(lambda r:r['p6_qid'] and r['p39_qid'] and r['p6_qid']!=r['p39_qid'])} "
          f"| P1313={f(lambda r:r['wd_office'])} own-office={f(lambda r:r['wd_office_specific'])} P194={f(lambda r:r['wd_body'])} party(P6 person)={f(lambda r:r['p6_party'])} gnis={f(lambda r:r['gnis'])} parent={f(lambda r:r['wd_parent'])}")
cov(pl[:50],'top50 places'); cov(pl[:100],'top100 places'); cov(pl[:350],'top350 places'); cov(pl,'all places>=50k'); cov([r for r in rows if r['kind']=='mcd'],'MCD>=50k')
for r in pl[:25]: print(r['name'],r['usps'],'| P6:',r['p6_person'],r['p6_start'],r['p6_party'],'| P39:',r['p39_person'],r['p39_start'],r['p39_party'])
