# python3 -I people_titles.py <terms.json> <strength.json> <wikidata dir> <out> : article titles of everybody who may have held an office near a start day
import json,sys,glob,urllib.parse
T=json.load(open(sys.argv[1])); S=json.load(open(sys.argv[2])); WD=sys.argv[3]; Y=['2001','2009','2017','2021','2025']; out={}
for k,m in T.items():
    for o in m:
        if o['link'] and any(o['s'][:4]<=y and (not o['e'] or o['e'][:4]>=y) for y in Y) and not(not o['e'] and not o['ep'] and o['s']<'1995'): out[o['link']]=1
for u,v in S.items():
    for o,y in v.items():
        if o!='_src':
            for l in y.values():
                for e in l:
                    if e[1]: out[e[1]]=1
for f in glob.glob(WD+'/p39*.json'):
    for r in json.load(open(f))['results']['bindings']:
        s=r.get('s',{}).get('value','')[:4]; e=r.get('e',{}).get('value','')[:4]
        if 'article' in r and s and any(s<=y and (not e or e>=y) for y in Y): out[urllib.parse.unquote(r['article']['value'].split('/wiki/')[1]).replace('_',' ')]=1
import re
out=[t[0].upper()+t[1:] for t in (x.replace('_',' ').strip() for x in out) if not re.match(r'(List of|Lieutenant Gov|Secretary of|Attorney General of|wikt:|Special:)',t)]
open(sys.argv[4],'w').write('\n'.join(dict.fromkeys(out))+'\n'); print(len(set(out)))
