"""python3 -I members.py <wikipedia/chambers dir> [year] : rows 'Vacant' of the member table of each dated page, with the party counts of the numbered rows (second look at the infobox)"""
import re,sys,glob,os
for p in sorted(glob.glob(sys.argv[1]+'/*@%s*.wikitext'%(sys.argv[2] if len(sys.argv)>2 else ''))):
    t=re.sub(r'<ref[^>]*/>|<ref.*?</ref>','',open(p).read(),flags=re.S); c={}; v=[]
    for r in re.split(r'\n\|-',t):
        if re.search(r'legend|percentage|[Bb]egin|[Cc]ommittee|[Ll]eader|Chair|rowspan="?3"?\|?Vacant|Affiliation|political_groups',r): continue
        if not re.search(r'district|istrict,|\n[|!]\s*(?:align[^|]*\|)?\s*\d{1,3}\s*(\n|\|)',r): continue
        q='vac' if re.search(r"\|[^=\n]*[Vv]acant",r) else 'D' if 'Democratic' in r or 'DFL' in r else 'R' if 'Republican' in r else 'I' if 'Independent' in r else None
        if q: c[q]=c.get(q,0)+1
        if q=='vac': v.append(re.sub(r'\s+',' ',r)[:110])
    if v: print(os.path.basename(p)[:-9],c); [print('     ',x) for x in v[:8]]
