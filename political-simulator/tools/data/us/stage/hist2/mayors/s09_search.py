"""Wikipedia full-text search '"mayor of <city>"' (6 cities per request, officeholder articles only) for every city with an undocumented cell; leads of the hits go to store 'biopages'"""
import sys; sys.path.insert(0,sys.argv[1])
from pages import *
import csv
base={b['item']:b.get('enwiki','') for b in json.load(open(U+'/stage/local-officials/_wd_base.json'))}
uni={r['geoid']:r['qid'] for r in csv.DictReader(open(U+'/stage/local-officials/_universe_step1.csv'))}
F=TMP+'/search_cities.json'
if os.path.exists(F): names=json.load(open(F))
else:
    miss={}
    for r in csv.DictReader(open(U+'/stage/hist2/mayors/mayors.csv')):
        if r['status']=='u' or r['flags'].find('single_source')>=0: miss.setdefault(int(r['city_row']),[r['geoid'],r['usps'],r['city']])
    names=[]
    for i in sorted(miss):
        g,us,nm=miss[i]; s=(base.get(uni[g]) or nm).split(',')[0]
        for v in [f'"mayor of {s}"']+([f'"{s} town supervisor"',f'"supervisor of {s}"',f'"supervisor of the Town of {s}"'] if us=='NY' else []):
            if v not in names: names.append(v)
    json.dump(names,open(F,'w'),indent=0)
print('phrases',len(names),flush=True); T=[]
for i,c in enumerate(chunks(names,6)):
    cont={}
    while 1:
        d=api({'action':'query','list':'search','srsearch':'('+' OR '.join(c)+') hastemplate:"Infobox officeholder"','srlimit':'500','srprop':'','srinfo':'totalhits','srnamespace':'0',**cont},'search')
        if 'query' not in d: print('search error',str(d)[:200],flush=True); break
        T+=[x['title'] for x in d['query']['search']]
        if 'continue' not in d or cont.get('sroffset',0)>=1000: break
        cont=d['continue']
    if i%10==9: print(i+1,len(T),len(set(T)),flush=True)
json.dump(sorted(set(T)),open(TMP+'/search_titles.json','w'),indent=0,ensure_ascii=False); print('titles',len(set(T)),flush=True)
