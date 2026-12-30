#!/usr/bin/env python3
"""Parse 'Infobox officeholder' of mayors' Wikipedia articles (leads cached by p13) -> stage/_wp_mayor_terms.csv
usage: python3 -I p16_wp_mayor_parse.py <stage_dir>
One row per (article, office group): office text, term_start (ISO where parseable), term_end, predecessor, party, birth year."""
import sys,re,csv,json,datetime
st=sys.argv[1]; d=json.load(open(st+'/_wp_mayor_leads.json')); pages=d['pages']
def strip(s):
    s=re.sub(r'<ref[^>]*?/>','',s); s=re.sub(r'<ref.*?</ref>','',s,flags=re.S); s=re.sub(r'<!--.*?-->','',s,flags=re.S); return s
def clean(s):
    s=strip(s); s=re.sub(r'\[\[(?:[^\]|]*\|)?([^\]]*)\]\]',r'\1',s); s=re.sub(r'\{\{(?:nowrap|small)\|([^{}]*)\}\}',r'\1',s); s=re.sub(r'<br\s*/?>',' / ',s); s=re.sub(r'<[^>]+>','',s); s=re.sub(r"'''?",'',s)
    return re.sub(r'\s+',' ',s).strip()
MON={m:i for i,m in enumerate(['january','february','march','april','may','june','july','august','september','october','november','december'],1)}
def date(s):
    s=strip(s)
    m=re.search(r'\{\{\s*(?:start date(?: and age)?|dts|date)\s*\|\s*(\d{4})\s*\|\s*(\d{1,2})\s*\|\s*(\d{1,2})',s,re.I)
    if m: return f"{m.group(1)}-{int(m.group(2)):02d}-{int(m.group(3)):02d}"
    s=clean(s); m=re.search(r'([A-Z][a-z]+)\.? (\d{1,2}), (\d{4})',s)
    if m and m.group(1).lower() in MON: return f"{m.group(3)}-{MON[m.group(1).lower()]:02d}-{int(m.group(2)):02d}"
    m=re.search(r'(\d{1,2}) ([A-Z][a-z]+) (\d{4})',s)
    if m and m.group(2).lower() in MON: return f"{m.group(3)}-{MON[m.group(2).lower()]:02d}-{int(m.group(1)):02d}"
    m=re.search(r'([A-Z][a-z]+) (\d{4})',s)
    if m and m.group(1).lower() in MON: return f"{m.group(2)}-{MON[m.group(1).lower()]:02d}"
    m=re.search(r'\b(\d{4})\b',s); return m.group(1) if m else ''
def params(t):
    m=re.search(r'\{\{\s*Infobox (officeholder|politician|mayor|person|[a-z ]+)',t,re.I)
    if not m: return {}
    i=m.start(); depth=0; j=i
    while j<len(t):
        if t.startswith('{{',j): depth+=1; j+=2; continue
        if t.startswith('}}',j):
            depth-=1; j+=2
            if depth==0: break
            continue
        j+=1
    body=t[i+2:j-2]; parts=[];cur=[];d1=d2=0;k=0
    while k<len(body):
        two=body[k:k+2]
        if two in('{{','[['): d1+=1;cur.append(two);k+=2;continue
        if two in('}}',']]'): d1-=1;cur.append(two);k+=2;continue
        if body[k]=='|' and d1==0: parts.append(''.join(cur));cur=[]
        else: cur.append(body[k])
        k+=1
    parts.append(''.join(cur)); out={}
    for p in parts[1:]:
        if '=' in p: a,b=p.split('=',1); out[a.strip().lower()]=b.strip()
    return out
rows=[]
for title,pg in pages.items():
    ib=params(pg['wikitext'])
    party=clean(ib.get('party','')); party=re.split(r' / | \(',party)[0][:60]
    by=re.search(r'\b(1[89]\d\d|20\d\d)\b',strip(ib.get('birth_date','')))
    sufs=sorted({re.sub(r'^\D+','',k) for k in ib if re.match(r'^(office|title|order|term_start)\d*$',k)},key=lambda x:int(x or 0))
    for s in sufs:
        office=clean(ib.get('office'+s,'') or ib.get('title'+s,'') or ib.get('order'+s,''))
        if not office and not ib.get('term_start'+s): continue
        rows.append(dict(title=title,group=s or '0',office=office[:120],term_start=date(ib.get('term_start'+s,'')),term_end=date(ib.get('term_end'+s,'')),term_end_raw=clean(ib.get('term_end'+s,''))[:40],predecessor=clean(ib.get('predecessor'+s,''))[:80],party=party,birth_year=by.group(1) if by else '',revid=pg['revid'],rev_date=pg['timestamp'][:10]))
with open(st+'/_wp_mayor_terms.csv','w',newline='') as f:
    w=csv.DictWriter(f,fieldnames=['title','group','office','term_start','term_end','term_end_raw','predecessor','party','birth_year','revid','rev_date']); w.writeheader(); w.writerows(rows)
print('pages',len(pages),'rows',len(rows),'mayor groups open-ended:',sum(1 for r in rows if 'mayor' in r['office'].lower() and not r['term_end_raw']))
