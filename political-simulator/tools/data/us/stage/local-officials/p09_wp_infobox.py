#!/usr/bin/env python3
"""Parse the settlement infobox in the cached Wikipedia lead sections -> stage/_wp_city_infobox.csv
usage: python3 -I p09_wp_infobox.py <stage_dir>
Fields: government_type, governing_body, mayor (leader_title* containing 'Mayor'/'Supervisor'/'Executive' without vice/deputy/pro tem),
mayor party (leader_party or '(D)'/'(R)' markers or party links next to the name), city manager, council size counted from a listed council (only when the infobox lists the members)."""
import sys,re,csv,json
st=sys.argv[1]
leads=json.load(open(st+'/_wp_city_leads.json'))
import os
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from wpinfobox import infobox,strip_refs,party_in,clean,person,members
rows=[]
for qid,L in leads.items():
    ib=infobox(L['wikitext'])
    r=dict(qid=qid,title=L['title'],revid=L['revid'],rev_time=L['timestamp'],has_infobox=int(bool(ib)),government_type='',governing_body='',mayor='',mayor_link='',mayor_title='',mayor_party='',manager='',manager_title='',council_size_listed='',council_title='',leader_titles='')
    if ib:
        r['government_type']=clean(ib.get('government_type',''))[:80]; r['governing_body']=clean(ib.get('governing_body',''))[:80]
        pairs=[]
        for suf in ['']+[str(i) for i in range(1,12)]:
            ti=clean(ib.get('leader_title'+suf,'')); na=ib.get('leader_name'+suf,'')
            if ti or na: pairs.append((ti,na,suf))
        r['leader_titles']=' | '.join(p[0] for p in pairs)[:160]
        for ti,na,suf in pairs:
            tl=ti.lower()
            if not na.strip(): continue
            if not r['mayor'] and re.search(r'mayor|town supervisor|supervisor|executive|first selectman|township supervisor|council president|chair|president',tl) and not re.search(r'vice|deputy|pro[ -]?tem|manager|administrat|clerk|council(?! president)|board|assistant|attorney|treasurer',tl):
                if re.search(r'council president|chair|president',tl) and not re.search(r'mayor|supervisor|executive',tl): continue
                n,p=person(na)
                if n:
                    r['mayor'],r['mayor_title']=n,ti; r['mayor_party']=p or (party_in(ib.get('leader_party','')) if suf=='' else '')
                    lk=re.match(r'\s*(?:\{\{nowrap\|)?\[\[([^\]|#]+)',strip_refs(na)); r['mayor_link']=lk.group(1).strip() if lk else ''
            elif not r['manager'] and re.search(r'manager|administrator|chief administrative',tl) and not re.search(r'assistant|deputy',tl):
                n,p=person(na); r['manager'],r['manager_title']=n,ti
            elif not r['council_size_listed'] and re.search(r'council|alder|commission|supervisors|selectmen|select board|trustees',tl) and not re.search(r'president|chair|clerk|manager',tl):
                ms=members(na)
                if len(ms)>=3: r['council_size_listed']=len(ms); r['council_title']=ti
        if not r['mayor_party'] and r['mayor']: r['mayor_party']=party_in(ib.get('leader_party',''))
    rows.append(r)
with open(st+'/_wp_city_infobox.csv','w',newline='') as f:
    w=csv.DictWriter(f,fieldnames=list(rows[0])); w.writeheader(); w.writerows(rows)
n=len(rows); c=lambda k: sum(1 for r in rows if r[k])
print(f"leads {n} infobox {c('has_infobox')} gov_type {c('government_type')} governing_body {c('governing_body')} mayor {c('mayor')} party {c('mayor_party')} manager {c('manager')} council_listed {c('council_size_listed')}")
import collections
print(collections.Counter(r['government_type'] for r in rows).most_common(12))
print(collections.Counter(r['mayor_title'] for r in rows).most_common(12))
print([ (r['title'],r['leader_titles']) for r in rows if r['has_infobox'] and not r['mayor']][:12])
for r in rows[:12]: print(r['title'],'|',r['government_type'],'|',r['mayor_title'],':',r['mayor'],r['mayor_party'],'| mgr',r['manager'],'| council',r['council_size_listed'],r['council_title'],'|',r['rev_time'][:10])
