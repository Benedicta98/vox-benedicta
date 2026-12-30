#!/usr/bin/env python3
"""Parse English Wikipedia list pages (wikitext cached by p03) -> stage CSVs.
usage: python3 -I p06_wp_lists.py <raw_wikipedia_dir> <stage_dir>
 - wp_mayors_top50.csv : 'List of mayors of the 50 largest cities in the United States'
 - wp_county_executives_by_state.csv : per-state table of 'County executive' (which counties elect an executive, and the title)"""
import sys,re,csv
raw,st=sys.argv[1:3]
def clean(s):
    s=re.sub(r'<!--.*?-->','',s,flags=re.S)
    s=re.sub(r'<ref[^>]*?/>','',s); s=re.sub(r'<ref.*?</ref>','',s,flags=re.S); s=re.sub(r'\{\{efn.*?\}\}','',s,flags=re.S)
    s=re.sub(r'\{\{sortname\|([^|}]*)\|([^|}]*)(?:\|[^}]*)?\}\}',r'\1 \2',s)
    s=re.sub(r'\{\{(?:small|nowrap)\|([^}]*)\}\}',r'\1',s); s=re.sub(r'<small>|</small>|<br ?/?>',' ',s)
    s=re.sub(r'\[\[(?:[^\]|]*\|)?([^\]]*)\]\]',r'\1',s); s=re.sub(r"'''?",'',s); s=re.sub(r'\{\{[^}]*\}\}','',s)
    return re.sub(r'\s+',' ',s).strip()
def link(s):
    m=re.search(r'\[\[([^\]|]*)',s); return m.group(1).strip() if m else ''
idx={l.split('\t')[0]:l.rstrip('\n').split('\t') for l in open(raw+'/pages_index.tsv')}
# ---- top 50 mayors
t=open(raw+'/page_List_of_mayors_of_the_50_largest_cities_in_the_United_States.wikitext').read()
rev=idx['List of mayors of the 50 largest cities in the United States']
tab=t[t.index('{|class="wikitable'):]; tab=tab[:tab.index('\n|}')]
rows=[]
for chunk in tab.split('\n|-')[1:]:
    cells=[c for c in re.split(r'\n[!|]',chunk) if c.strip()!='']
    cells=[c.lstrip('|') for c in cells]
    if len(cells)<11: continue
    name,photo,party,city,state,pop,rank,start,elec,nxt,form=cells[:11]
    de_jure_np='De jure nonpartisan' in party or 'name=NP' in party or 'name="NP"' in party
    switched=re.search(r'Switched[^}]*',party)
    pp=re.sub(r'\{\{efn.*?\}\}','',party,flags=re.S)
    party_c=clean(pp.split('|')[-1] if '{{party shading' in pp else pp).rstrip(']')
    rows.append(dict(rank=clean(rank),city=clean(city),city_article=link(city),state=clean(state),pop_list=clean(pop).replace(',',''),mayor=clean(re.sub(r'^scope="row" *\|','',name)),party=party_c,de_jure_nonpartisan=int(de_jure_np),party_note=switched.group(0) if switched else '',start=clean(start),elections=clean(elec),next_election=clean(nxt),form=clean(form),source_rev=rev[4],source_rev_time=rev[2]))
with open(st+'/wp_mayors_top50.csv','w',newline='') as f:
    w=csv.DictWriter(f,fieldnames=list(rows[0])); w.writeheader(); w.writerows(rows)
import collections
print('top50 rows',len(rows),collections.Counter(r['party'] for r in rows),collections.Counter(r['form'] for r in rows))
for r in rows[:4]+rows[-2:]: print(r)
# ---- county executives by state
t=open(raw+'/page_County_executive.wikitext').read(); rev=idx['County executive']
i=t.index('{|',t.index('==')); tabs=re.findall(r'(?s)\{\|.*?\n\|\}',t)
out=[]
for tab in tabs:
    for chunk in tab.split('\n|-')[1:]:
        cells=[c for c in re.split(r'\|\|',chunk.strip().lstrip('|'))]
        if len(cells)<2 or '[[' not in cells[0]: continue
        state=clean(cells[0]); body=cells[1]
        cos=re.findall(r'\[\[([^\]|]*(?:County|Parish|Borough|Municipality)[^\]|]*)(?:\|[^\]]*)?\]\]\s*(?:<small>\(?(.*?)\)?</small>)?',re.sub(r'<ref.*?</ref>|<ref[^>]*/>','',body,flags=re.S))
        seen=[]
        for c,ti in cos:
            if c.startswith('List of'): continue
            seen.append((c.strip(),clean(ti).strip('()')))
        out.append(dict(state=state,n_counties_listed=len(seen),counties='; '.join(f'{c} ({ti})' if ti else c for c,ti in seen),text=clean(body)[:600],notes=clean(cells[2])[:300] if len(cells)>2 else '',source_rev=rev[4]))
with open(st+'/wp_county_executives_by_state.csv','w',newline='') as f:
    w=csv.DictWriter(f,fieldnames=list(out[0])); w.writeheader(); w.writerows(out)
print('county exec states',len(out),'counties listed',sum(o['n_counties_listed'] for o in out))
for o in out[:6]: print(o['state'],o['n_counties_listed'],'|',o['text'][:160])
