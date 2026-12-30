#!/usr/bin/env python3
"""County executives: Wikipedia 'County executive' per-state table (which counties elect an executive, the title) joined with Wikidata
(P882 FIPS county code, P6 head of government, holders of the county's own P1313 office).
usage: python3 -I p14_counties.py <raw_wikipedia_dir> <stage_dir>   -> county_executives.csv
Persons come only from Wikidata (coverage is thin); the Wikipedia table documents the existence and title of the office, not the holder."""
import sys,re,csv,json,collections
raw,st=sys.argv[1:3]
L=lambda n: json.load(open(f'{st}/_wd_county_{n}.json'))
items,p6,off,holders=L('items'),L('p6'),L('off'),L('holders')
by_title={x['enwiki']:x for x in items if x.get('enwiki')}; by_item={x['item']:x for x in items}
t=open(raw+'/page_County_executive.wikitext').read()
rev=[l.rstrip('\n').split('\t') for l in open(raw+'/pages_index.tsv') if l.startswith('County executive\t')][-1]
strip=lambda s: re.sub(r'<ref[^>]*?/>|<ref.*?</ref>','',s,flags=re.S)
CUT='2026-12-30'
def cur(sts):
    c=[s for s in sts if not s.get('end') and not s['rank'].endswith('DeprecatedRank') and not s.get('start','')>CUT and re.match(r'^Q\d+$',s['person'])]
    if not c: return None
    c=[s for s in c if s['rank'].endswith('PreferredRank')] or c
    return max(c,key=lambda s:s.get('start',''))
p6i=collections.defaultdict(list)
for x in p6: p6i[x['item']].append(x)
offi=collections.defaultdict(set)
for x in off:
    if x.get('office'): offi[x['item']].add((x['office'],x.get('officeLabel','')))
use=collections.Counter(o[0] for v in offi.values() for o in v)
hold=collections.defaultdict(list)
for x in holders: hold[x['office']].append(x)
rows=[]; seen=set()
for tab in re.findall(r'(?s)\{\|.*?\n\|\}',t):
    for chunk in tab.split('\n|-')[1:]:
        cells=chunk.strip().lstrip('|').split('||')
        if len(cells)<2 or '[[' not in cells[0]: continue
        state=re.sub(r'\[\[(?:[^\]|]*\|)?([^\]]*)\]\]',r'\1',cells[0]).strip(); body=cells[1]
        for m in re.finditer(r'\[\[([^\]|]+)(?:\|[^\]]*)?\]\]\s*(?:<small>\(?(.*?)\)?</small>)?,?\s*(<ref[^>]*>.*?</ref>)?',body,flags=re.S):
            target=m.group(1).strip(); it=by_title.get(target)
            if not it: continue                      # not a county(-equivalent) article -> title links, 'List of ...' etc.
            title=re.sub(r'\[\[(?:[^\]|]*\|)?([^\]]*)\]\]',r'\1',m.group(2) or '').strip('() ')
            ref=m.group(3) or ''; g=lambda k: (re.search(r'\|\s*'+k+r'\s*=\s*([^|}]*)',ref) or [None,''])[1].strip()
            a=cur(p6i.get(it['item'],[])); b=None
            for o in offi.get(it['item'],[]):
                if use[o[0]]==1:
                    c=cur(hold.get(o[0],[]))
                    if c and (b is None or c.get('start','')>b.get('start','')): b=c
            best=max([x for x in (a,b) if x],key=lambda x:x.get('start',''),default=None)
            if it['item'] in seen: continue
            seen.add(it['item'])
            rows.append(dict(state=state,county_fips=it['fips'],county=target,qid=it['item'],executive_title=title,title_source=rev[4],cited_page_title=g('title'),cited_url=g('url'),cited_access_date=g('access-date'),
                             wd_holder=best['personLabel'] if best else '',wd_start=best.get('start','') if best else '',wd_party=best.get('partyLabel','') if best else '',wd_route=('P6' if best is a else 'P39') if best else '',
                             wd_agree=('yes' if a and b and a['person']==b['person'] else 'no' if a and b else ''),confidence=('medium' if best and best.get('start','')>='2023' else 'low') if best else 'none'))
rows.sort(key=lambda r:(r['state'],r['county']))
with open(st+'/county_executives.csv','w',newline='') as f:
    w=csv.DictWriter(f,fieldnames=list(rows[0])); w.writeheader(); w.writerows(rows)
print('counties with an elected executive listed by Wikipedia:',len(rows),'| with a Wikidata holder:',sum(1 for r in rows if r['wd_holder']),'| start>=2023:',sum(1 for r in rows if r['wd_start']>='2023'))
print(collections.Counter(r['state'] for r in rows).most_common())
# all counties: Wikidata P6 coverage overall
allc=[x for x in items if re.match(r'^\d{5}$',x['fips']) and x['fips'][:2]<'57']
print('Wikidata county items with 5-digit FIPS (50 states+DC):',len({x['fips'] for x in allc}),'| with any P6:',len({by_item[i]['fips'] for i in p6i if i in by_item}),'| with P1313:',len(offi))
for r in rows[:6]: print(r)
