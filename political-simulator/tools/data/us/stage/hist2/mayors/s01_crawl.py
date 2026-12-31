"""Wikipedia category crawl: list pages, navbox templates and biographies of US mayors. -> tmp/hist2/mayors/{lists,bios,templates}.json"""
import sys; sys.path.insert(0,sys.argv[1])
from net import *
import csv,re
ST="Alabama,Alaska,Arizona,Arkansas,California,Colorado,Connecticut,Delaware,Florida,Georgia,Hawaii,Idaho,Illinois,Indiana,Iowa,Kansas,Kentucky,Louisiana,Maine,Maryland,Massachusetts,Michigan,Minnesota,Mississippi,Missouri,Montana,Nebraska,Nevada,New Hampshire,New Jersey,New Mexico,New York,North Carolina,North Dakota,Ohio,Oklahoma,Oregon,Pennsylvania,Rhode Island,South Carolina,South Dakota,Tennessee,Texas,Utah,Vermont,Virginia,Washington,West Virginia,Wisconsin,Wyoming".split(',')
def cat(c):
    out=[];cont={}
    while 1:
        d=api({'action':'query','list':'categorymembers','cmtitle':c,'cmlimit':'500','cmprop':'title|type',**cont},'cat')
        out+=[x['title'] for x in d['query']['categorymembers']]
        if 'continue' not in d: return out
        cont=d['continue']
lists={};bios={};sub={};tpl=set();done=set()
SKIP=re.compile(r'by (century|city|state|county)$|century|African|Hispanic|Women|Jewish|Asian|LGBT|Native American|elections|Assassinated|assassinated|recall',re.I)
def walk(c,st,depth):
    if c in done or depth>3: return
    done.add(c)
    for t in cat(c):
        if t.startswith('Category:'):
            if re.search(r'by (city|county|place)$',t) or (re.search(r'[Mm]ayors of |Lists of mayors',t) and not re.search(r'century|African|Hispanic|Women|Jewish|Asian|LGBT|elections',t)): (sub.setdefault(t,st) if re.search(r'^Category:(Mayors|Borough presidents) of (?!places)',t) else walk(t,st,depth+1))
        elif t.startswith('Template:'): tpl.add(t)
        elif re.match(r'(List of |Mayor(s|alty)? of |List of mayors)',t): lists.setdefault(t,st)
        elif ':' in t[:10]: pass
        else: bios.setdefault(t,{'st':st,'cats':[]})['cats'].append(c[9:])
for s in ST:
    q=s+(' (U.S. state)' if s in('Georgia',) else ' (state)' if s=='Washington' else '')
    a=len(bios);b=len(lists)
    for c in (f'Category:Mayors of places in {q}',f'Category:Lists of mayors of places in {q}'): walk(c,s,0)
    print(s,len(bios)-a,len(lists)-b,flush=True)
walk('Category:Lists of mayors of places in the United States','',0); walk('Category:Mayors of Washington, D.C.','',0)
for n,o in (('lists',lists),('bios',bios),('templates',sorted(tpl)),('subcats',sub),('cats',sorted(done))): json.dump(o,open(TMP+f'/{n}.json','w'),indent=0,ensure_ascii=False)
print(len(sub),len(lists),len(bios),len(tpl),len(done))
