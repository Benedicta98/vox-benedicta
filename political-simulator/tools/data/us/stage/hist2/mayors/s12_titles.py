"""Second round: leads of the persons linked from the lists, elections and search hits; Wikidata ids and parties of every article used"""
import sys; sys.path.insert(0,sys.argv[1])
from pages import *
import re
WL=json.load(open(TMP+'/wl_terms.json')); EL=json.load(open(TMP+'/elec_terms.json')); t=[]
for v in WL.values():
    for x in v:
        if x['link'] and x['start']<='2025-02' and (x['end']>='1999' or not x['end']): t.append(x['link'])
for e in EL: t+=[e['before_link'],e['after_link']]
a=[x for x in dict.fromkeys(t) if x and not re.match(r'(List of|Mayor|\d)',x)]
s=json.load(open(TMP+'/search_titles.json')) if os.path.exists(TMP+'/search_titles.json') else []
print('links',len(a),'search',len(s)); S=fetch('biopages',a+s,section=0)
Q=json.load(open(TMP+'/title_qid.json')) if os.path.exists(TMP+'/title_qid.json') else {}
T=set(a)|{x['page'] for v in json.load(open(TMP+'/bio_terms.json')).values() for x in v}|{x['link'] for v in json.load(open(TMP+'/extra_terms.json')).values() for x in v}
T={resolve(S,x) for x in T}-{None}
todo=sorted(x for x in T if x not in Q); print('pageprops',len(todo),flush=True)
for c in chunks(todo,50):
    d=api({'action':'query','prop':'pageprops','ppprop':'wikibase_item','titles':'|'.join(c)},'props')
    for x in d['query']['pages']: Q[x['title']]=x.get('pageprops',{}).get('wikibase_item','')
json.dump(Q,open(TMP+'/title_qid.json','w'),indent=0,ensure_ascii=False,sort_keys=True)
P=json.load(open(TMP+'/wd_party.json')); have={r['person'] for r in json.load(open(TMP+'/wd_terms.json'))}; F=TMP+'/wd_party2.json'
new=sorted({q for q in Q.values() if q}-have); print('new persons',len(new),flush=True); pa=[]
for c in chunks(new,200): pa+=sparql('SELECT ?person ?party ?partyLabel ?rank ?start ?end WHERE { VALUES ?person { '+' '.join('wd:'+x for x in c)+' } ?person p:P102 ?st . ?st ps:P102 ?party ; wikibase:rank ?rank . OPTIONAL { ?st pq:P580 ?start } OPTIONAL { ?st pq:P582 ?end } SERVICE wikibase:label { bd:serviceParam wikibase:language "en". } }')
json.dump(pa,open(F,'w'),indent=0,ensure_ascii=False); print('done')
