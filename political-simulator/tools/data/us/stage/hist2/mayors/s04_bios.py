"""Lead sections of the mayors' own articles: category members + Wikidata sitelinks (terms that can touch 2001-2025) + optional extra title list -> store 'biopages'"""
import sys; sys.path.insert(0,sys.argv[1])
from pages import *
t=[]
for r in json.load(open(TMP+'/wd_terms.json')):
    if r.get('en') and not (r.get('end') and r['end'][:4]<'2001' and not r['end'].startswith('-')) and not(r.get('start') and r['start'][:4]<'1960' ) and not (r.get('dob') and r['dob'][:4]<'1905'): t.append(r['en'])
S=load('biopages')
if len(sys.argv)>2: t+=json.load(open(sys.argv[2]))
else: t+=list(json.load(open(TMP+'/bios.json')))
fetch('biopages',t,section=0,n=50)
