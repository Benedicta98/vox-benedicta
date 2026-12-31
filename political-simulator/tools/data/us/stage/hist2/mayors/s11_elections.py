"""Mayoral election articles 1996-2025 (infobox: date, office, holder before, holder after) -> tmp/hist2/mayors/elections.json"""
import sys; sys.path.insert(0,sys.argv[1])
from pages import *; from wikiparse import *
T=set()
for y in range(1996,2026):
    for c in (f'Category:{y} United States mayoral elections',):
        cont={}
        while 1:
            d=api({'action':'query','list':'categorymembers','cmtitle':c,'cmlimit':'500','cmprop':'title|type',**cont},'cat')
            T|={x['title'] for x in d['query']['categorymembers'] if ':' not in x['title'][:10]}
            if 'continue' not in d: break
            cont=d['continue']
print('titles',len(T),flush=True); json.dump(sorted(T),open(TMP+'/election_titles.json','w'),indent=0,ensure_ascii=False)
fetch('elecpages',sorted(T),section=0)
