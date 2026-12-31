"""Wikidata: P6 and P39 mayor statements of the pack's cities, with date precision -> tmp/hist2/mayors/wd_terms.json, wd_party.json"""
import sys; sys.path.insert(0,sys.argv[1])
from net import *
import csv,re
u=[r for r in csv.DictReader(open(U+'/stage/local-officials/_universe_step1.csv')) if r['qid']]
qs=[r['qid'] for r in u]; V=lambda l:' '.join('wd:'+x for x in l)
base=json.load(open(U+'/stage/local-officials/_wd_base.json')); GENERIC={'Q30185'}
off={}
for b in base:
    if b.get('office') and b['office'] not in GENERIC: off.setdefault(b['office'],{'label':b.get('officeLabel',''),'cities':set()})['cities'].add(b['item'])
for c in chunks(qs,100):
    for r in sparql('SELECT ?item ?office ?officeLabel WHERE { VALUES ?item { '+V(c)+' } ?office wdt:P1001|wdt:P2389|wdt:P17931 ?item ; rdfs:label ?l . FILTER(LANG(?l)="en" && REGEX(?l,"mayor|supervisor|president","i")) SERVICE wikibase:label { bd:serviceParam wikibase:language "en". } }'):
        off.setdefault(r['office'],{'label':r.get('officeLabel',''),'cities':set()})['cities'].add(r['item'])
off={k:v for k,v in off.items() if k not in GENERIC}
for k,v in off.items():
    if len(v['cities'])>1: print('multi-city office',k,v['label'],len(v['cities']))
print('offices',len(off),flush=True)
D='OPTIONAL { ?st pqv:P580 [ wikibase:timeValue ?start ; wikibase:timePrecision ?sp ] } OPTIONAL { ?st pqv:P582 [ wikibase:timeValue ?end ; wikibase:timePrecision ?ep ] } OPTIONAL { ?st pq:P4100 ?gparty } OPTIONAL { ?st pq:P1366 ?next } OPTIONAL { ?st pq:P1365 ?prev } OPTIONAL { ?st pq:P5054|pq:P3831|pq:P1310|pq:P5102 ?role } OPTIONAL { ?a schema:about ?person ; schema:isPartOf <https://en.wikipedia.org/> ; schema:name ?en } OPTIONAL { ?person wdt:P569 ?dob } SERVICE wikibase:label { bd:serviceParam wikibase:language "en". } }'
H='SELECT DISTINCT ?item ?office ?st ?rank ?person ?personLabel ?en ?dob ?start ?sp ?end ?ep ?gparty ?next ?prev ?role WHERE { '
rows=[]
for c in chunks(qs,60):
    for r in sparql(H+'VALUES ?item { '+V(c)+' } ?item p:P6 ?st . ?st ps:P6 ?person ; wikibase:rank ?rank . '+D): rows.append({**r,'via':'P6'})
print('P6',len(rows),flush=True)
for c in chunks(sorted(off),50):
    for r in sparql(H+'VALUES ?office { '+V(c)+' } ?person p:P39 ?st . ?st ps:P39 ?office ; wikibase:rank ?rank . '+D):
        for it in off[r['office']]['cities'] if len(off[r['office']]['cities'])==1 else []: rows.append({**r,'item':it,'via':'P39'})
print('+P39',len(rows),flush=True)
for c in chunks(qs,60):
    for r in sparql(H+'VALUES ?item { '+V(c)+' } ?st (pq:P642|pq:P1001|pq:P768|pq:P131|pq:P276) ?item ; ps:P39 ?office ; wikibase:rank ?rank . VALUES ?office { wd:Q30185 wd:Q29645886 wd:Q4175034 wd:Q13218630 } ?person p:P39 ?st . '+D): rows.append({**r,'via':'P39q'})
print('+P39 qualified',len(rows),flush=True)
seen=set();o=[]
for r in rows:
    k=json.dumps(r,sort_keys=True)
    if k not in seen: seen.add(k);o.append(r)
json.dump(o,open(TMP+'/wd_terms.json','w'),indent=0,ensure_ascii=False)
ppl=sorted({r['person'] for r in o if r['person'].startswith('Q')});print('rows',len(o),'people',len(ppl),flush=True)
pa=[]
for c in chunks(ppl,200): pa+=sparql('SELECT ?person ?party ?partyLabel ?rank ?start ?end WHERE { VALUES ?person { '+V(c)+' } ?person p:P102 ?st . ?st ps:P102 ?party ; wikibase:rank ?rank . OPTIONAL { ?st pq:P580 ?start } OPTIONAL { ?st pq:P582 ?end } SERVICE wikibase:label { bd:serviceParam wikibase:language "en". } }')
json.dump(pa,open(TMP+'/wd_party.json','w'),indent=0,ensure_ascii=False)
json.dump({k:{'label':v['label'],'cities':sorted(v['cities'])} for k,v in off.items()},open(TMP+'/wd_offices.json','w'),indent=0,sort_keys=True)
print('party rows',len(pa))
nl=sorted({r['person'] for r in o if re.fullmatch(r'Q\d+',r.get('personLabel',''))}); lab={}
for c in chunks(nl,200):
    for r in sparql('SELECT ?person ?l (LANG(?l) AS ?g) WHERE { VALUES ?person { '+V(c)+' } ?person rdfs:label ?l }'):
        if r['g'] in('mul','en','en-us','en-gb','es','nl','de','fr','ast','sq','ga','ca') and (r['person'] not in lab or r['g'] in('mul','en-us')): lab[r['person']]=r['l']
json.dump(lab,open(TMP+'/wd_labels.json','w'),indent=0,ensure_ascii=False,sort_keys=True); print('labels',len(nl),len(lab))
