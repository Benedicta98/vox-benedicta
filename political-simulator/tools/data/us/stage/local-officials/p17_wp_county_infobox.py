#!/usr/bin/env python3
"""Parse county article infoboxes (leads cached by p15) and merge with county_executives.csv + Wikidata -> stage/counties_heads.csv
usage: python3 -I p17_wp_county_infobox.py <stage_dir> <census-geo counties.csv>
Rows: the 150 most populous counties (2020 census) + every county listed with an elected executive in Wikipedia's 'County executive' table.
head_* = elected executive or presiding officer as named in the county article infobox (leader_title/leader_name), else Wikidata."""
import sys,os,re,csv,json,unicodedata
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from wpinfobox import infobox,strip_refs,party_in,clean,person,members
st,cgeo=sys.argv[1:3]
leads=json.load(open(st+'/_wp_county_leads.json'))
ex={r['county_fips']:r for r in csv.DictReader(open(st+'/county_executives.csv'))}
geo={r['geoid']:r for r in csv.DictReader(open(cgeo))}
def nk(n):
    n=unicodedata.normalize('NFKD',n).encode('ascii','ignore').decode().lower(); n=re.sub(r'\b(jr|sr|ii|iii|iv)\b\.?','',n); w=[x for x in re.findall(r"[a-z']+",n) if len(x)>1]
    return (w[-1],w[0][0]) if w else None
rows=[]
for f,L in leads.items():
    ib=infobox(L['wikitext']) or {}; e=ex.get(f,{}); g=geo.get(f,{})
    pairs=[]
    for suf in ['']+[str(i) for i in range(1,12)]:
        ti=clean(ib.get('leader_title'+suf,'')); na=ib.get('leader_name'+suf,'')
        if ti or na.strip(): pairs.append((ti,na))
    head=('','',''); body=('','')
    for ti,na in pairs:
        tl=ti.lower()
        if not na.strip(): continue
        if not head[0] and re.search(r'executive|mayor|judge|president|chair|supervisor$|administrator|manager|ceo|chief executive',tl) and not re.search(r'vice|deputy|pro tem|assistant',tl):
            n,p=person(na)
            if n and len(members(na))<3: head=(n,ti,p or party_in(ib.get('leader_party','')))
        elif not body[0] and re.search(r'council|commission|supervisors|board|legislature|court|jury|freeholder',tl):
            ms=members(na)
            if len(ms)>=3: body=(len(ms),ti)
    wdh=e.get('wd_holder','')
    agree='yes' if head[0] and wdh and nk(head[0])==nk(wdh) else ('no' if head[0] and wdh else '')
    elected=bool(e) or bool(re.search(r'executive|mayor|judge|president',head[1],re.I)) and not re.search(r'manager|administrator|ceo|officer',head[1],re.I)
    rows.append(dict(county_fips=f,county=L['title'],pop2020=g.get('pop2020_blocks',''),in_wp_executive_table=int(bool(e)),executive_title_wp_table=e.get('executive_title',''),
        head_title=head[1],head_name=head[0] or wdh,head_party=head[2] or (e.get('wd_party','') if not head[0] else ''),head_start=e.get('wd_start','') if (wdh and (not head[0] or agree=='yes')) else '',
        head_source=('wp county infobox'+('+wikidata' if agree=='yes' else '')) if head[0] else ('wikidata' if wdh else ''),wd_holder=wdh,wd_agrees=agree,
        confidence=('high' if agree=='yes' else 'medium' if head[0] else 'low' if wdh else 'none'),head_kind=('elected executive (per Wikipedia table)' if e else 'as titled in infobox - may be an appointed manager or a rotating board chair') if (head[0] or wdh) else '',
        governing_body=clean(ib.get('governing_body',''))[:60],government_type=clean(ib.get('government_type',''))[:60],body_size_listed=body[0],body_title=body[1],leader_titles=' | '.join(p[0] for p in pairs)[:140],
        wp_rev=f"https://en.wikipedia.org/w/index.php?oldid={L['revid']}",wp_rev_date=L['timestamp'][:10]))
rows.sort(key=lambda r:-int(r['pop2020'] or 0))
with open(st+'/counties_heads.csv','w',newline='') as fo:
    w=csv.DictWriter(fo,fieldnames=list(rows[0])); w.writeheader(); w.writerows(rows)
import collections
n=len(rows); c=lambda fn: sum(1 for r in rows if fn(r))
print(f"counties {n} | head named {c(lambda r:r['head_name'])} | from infobox {c(lambda r:'infobox' in r['head_source'])} | wikidata agrees {c(lambda r:r['wd_agrees']=='yes')} disagrees {c(lambda r:r['wd_agrees']=='no')} | party {c(lambda r:r['head_party'])} | body size listed {c(lambda r:r['body_size_listed'])}")
ex_rows=[r for r in rows if r['in_wp_executive_table']]
print(f"of the {len(ex_rows)} executive-table counties fetched: head named {sum(1 for r in ex_rows if r['head_name'])}")
print('top-50 counties by 2020 pop with a head named:',sum(1 for r in rows[:50] if r['head_name']),'/50')
print(collections.Counter(r['head_title'] for r in rows).most_common(12))
for r in rows[:14]: print(r['county'][:32],'|',r['head_title'][:26],'|',r['head_name'],'|',r['head_party'],'|',r['confidence'],'| body',r['body_size_listed'],r['body_title'][:22])
