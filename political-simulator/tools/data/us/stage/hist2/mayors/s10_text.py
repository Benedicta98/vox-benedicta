"""Dated 'mayor of X from A to B' statements in article text and succession boxes; election infoboxes -> tmp/hist2/mayors/extra_terms.json (src ART), elec_terms.json"""
import sys; sys.path.insert(0,sys.argv[1])
sys.argv=sys.argv[:2]
import io,contextlib
from wikiparse import party as PARTYF
with contextlib.redirect_stdout(io.StringIO()):
    from s06_parse_bios import *
got={(x['page'],q) for q,v in out.items() for x in v}
ex={}
RNG=rf'(?:{D})' if False else ''
D1=DATE.pattern
FULL=load('biofull')
def sent(t):
    t=re.sub(r'\{\{Infobox.*?\n\}\}','',strip(t),flags=re.S|re.I)
    ib=infobox(strip(t)); t=clean(t)
    t=re.sub(r'\b(Jr|Sr|St|Dr|Mr|Mrs|U\.S|No|Lt|Gov|Sen|Rep|Inc|[A-Z])\.',lambda m:m.group(1)+'\u2024',t)
    return [x.replace('\u2024','.') for x in re.split(r'(?<=[.;])\s+|\n+',t)]
PAT=re.compile(r'\b(?:(\d+(?:st|nd|rd|th))\s+)?(?<!vice )(?<!vice-)(?<!deputy )(?<!tem )mayor of (?:the )?(?:City of |Town of |city of |Township of )?(\[\[[^\]]+\]\](?:, (?:\[\[[^\]]+\]\]|[A-Z][a-z]+(?: [A-Z][a-z]+)?))?|[A-Z][\w.\'’-]+(?: [A-Z][\w.\'’-]+){0,3}(?:, [A-Z][a-z]+(?: [A-Z][a-z]+)?)?)',re.I)
n=0;pages=dict(S['pages']); pages.update(FULL['pages'])
def add(r,t,s,e,o,rev,kind,ac=False):
    global n
    if s<'1940': return
    ex.setdefault(r['geoid'],[]).append({'src':'ART','name':re.sub(r' \(.*','',t),'link':t,'start':s,'end':e,'open':o,'party':'','acting':ac,'ref':f'{t}@{rev}','k':kind}); n+=1
for t,p in pages.items():
    if re.search(r'Marvel|character|comics|fictional',t+p['text'][:600]): continue
    if t.startswith(('List of','Mayor of')) or re.search(r'\belections?\b|, [A-Z][a-z]+$',t): continue
    st=cats.get(t,{}).get('st',''); tx=p['text']
    if not re.search(r'mayor of',tx,re.I): continue
    ss=sent(tx); lead=plain(' '.join(ss[:12]))[:3000]
    for s in ss:
        if not re.search(r'mayor of',s,re.I): continue
        ms=list(PAT.finditer(s))
        for j,m in enumerate(ms):
            pre=s[max(0,m.start()-60):m.start()]
            if re.search(r'(candidate|ran|run|running|bid|campaign|nomin|elect|chief of staff|aide|assistant|son|daughter|brother|sister|wife|husband|father|mother|grand|nephew|uncle|defeat|succeed|against|under|former .* by|appointed by|by the|to the|then|, the) *(for|to|as|of|by|the)? *(the )?(first |second |current |then-)?$',pre,re.I): continue
            seg=s[m.end():(ms[j+1].start() if j+1<len(ms) else len(s))]; seg=plain(seg)[:130]
            g=re.match(rf'[^.;]{{0,60}}?\bfrom (?:about )?({D1}) (?:to|until|through|till|–|-) (?:his |her )?[^.;\d]{{0,25}}?({D1})'.replace('(?:st|nd','(?:st|nd'),seg,re.I)
            L=links(m.group(2)); lk=L[0][0] if L else ''; tt=plain(m.group(2)); r=None
            for a in (lk,''):
                r=city(a,tt,st,lead)
                if r: break
            if not r or (t,r['qid']) in got: continue
            ds=dates(seg); 
            if g and len(ds)>=2: add(r,t,iso(ds[0][2]),iso(ds[1][2]),False,p['revid'],'sentence')
            elif re.match(r'[^.;\d]{0,30}\(\s*(?:\w+ )?(?:\d+, )?\d{4}\s*[–-]',seg) and ds:
                z=ranges(seg[seg.index('('):seg.index(')')+1] if ')' in seg else seg)
                if z: add(r,t,z[0][0],z[0][1] or '',z[0][2],p['revid'],'sentence')
            elif re.match(r'[^.;\d]{0,40}\b(since|from) ',seg) and len(ds)==1 and re.search(r'\b(is|serving|current|incumbent)\b',s[:m.start()]): add(r,t,iso(ds[0][2]),'',True,p['revid'],'sentence')
            elif len(ms)==1 and len(re.findall(r'\bmayor\b',s,re.I))==1:
                q=plain(re.sub(r'\([^)]*(?:born|\d{4}\s*[–-]\s*[A-Z\d])[^)]*\)','',s,count=1) if re.match(r'[^,]{3,60}\(',plain(s)) and not re.search(r'mayor[^(]*\(',s) else s)
                h=[z for z in re.finditer(rf'(?:from|between|\() ?({D1}) ?(?:to|until|through|till|and|–|-) ?({D1})',q,re.I)]
                k=re.search(r'mayor of',q,re.I)
                if len(h)==1 and k:
                    mid=q[k.end():h[0].start()] if h[0].start()>k.start() else q[h[0].end():k.start()]
                    dd=dates(h[0].group(0))
                    if len(dd)==2 and len(mid)<110 and not re.search(r'senat|house|assembly|council|member|representative|commission|board|director|president|professor|teacher|judge|attorney|congress|school|vice|deputy|elect',mid,re.I): add(r,t,iso(dd[0][2]),iso(dd[1][2]),False,p['revid'],'sentence')
            elif re.match(r'[^.;\d]{0,40}\bbetween ',seg) and len(ds)>=2: add(r,t,iso(ds[0][2]),iso(ds[1][2]),False,p['revid'],'sentence')
    for m in re.finditer(r'\{\{\s*s-ttl\s*\|((?:[^{}]|\{\{[^{}]*\}\})*)\}\}',tx,re.I):
        b=m.group(1); ti=re.search(r'title\s*=\s*((?:\[\[[^\]]*\]\]|[^|])*)',b); yr=re.search(r'years\s*=\s*([^|]*)',b)
        if ti and yr and re.search(r'mayor',ti.group(1),re.I) and not re.search(r'deputy|vice|pro tem|candidate|nominee',ti.group(1),re.I):
            c=clean(ti.group(1)); L=[a for a,x in links(c)]
            r=None
            for a in L+['']:
                r=city(a,plain(c),st,lead)
                if r: break
            if r and (t,r['qid']) not in got:
                for z in ranges(plain(clean(yr.group(1)))): add(r,t,z[0],z[1] or '',z[2] or z[1] is None,p['revid'],'succession',bool(ACT.search(plain(c))))
# the cities' own articles: 'Name, mayor of X (1999-2007)' among the notable people, 'previous mayors include A (1999-2007), B (...)'
CA=load('cityart')
for r in u:
    e=base.get(r['qid']); t=resolve(CA,e) if e else None
    if not t: continue
    p=CA['pages'][t]; s0=e.split(',')[0]
    for ln in strip(p['text']).split('\n'):
        if not re.search(r'\bmayors?\b',ln,re.I) or ln.lstrip().startswith('|'): continue
        c=clean(ln); q=plain(c)
        m=re.match(r'^[*\s]*(?:\'\')?([A-Z][\w.\'’"“” -]+?(?:,? Jr\.)?)(?: \([^)]*\),?|,| [–-]) (.*)$',q)
        if ln.lstrip().startswith('*') and m:
            k=re.search(rf'(?<!vice )(?<!deputy )(?<!acting )\bmayor(?: of ([A-Z][\w. ]+?))?(?: from|,)? *\(?({D1}) *(?:to|until|–|-) *(?:({D1})|present)',m.group(2),re.I)
            if k and (not k.group(1) or k.group(1).strip()==s0):
                z=ranges(k.group(0)[k.group(0).lower().index('mayor'):]); L=links(c); nm=m.group(1).strip()
                if z and ' ' in nm and len(nm)<40: 
                    n+=1; ex.setdefault(r['geoid'],[]).append({'src':'ART','name':nm,'link':L[0][0] if L and L[0][1].split()[-1] in nm else '','start':z[0][0],'end':z[0][1] or '','open':z[0][2],'party':'','acting':False,'ref':f"{t}@{p['revid']}",'k':'city'})
        else:
            for s1 in re.split(r'(?<=[a-z\)])\.\s',c):
                if re.search(r'\bmayors\b.{0,60}(includ|were|:|are|years)',plain(s1)) and not re.search(r'council',s1):
                    for y in re.finditer(r"((?:[A-Z][\w.'’\"-]*\.? ){1,3}[A-Z][\w'’-]+)\s*\((\d{4})\s*[–-]\s*(\d{4}|present)\)",re.sub(r'\[\[(?:[^\]|]*\|)?([^\]]*)\]\]',r'\1',s1)):
                        n+=1; ex.setdefault(r['geoid'],[]).append({'src':'ART','name':re.sub(r'^(Democrat|Republican|Mayor|Judge|Dr\.) ','',y.group(1)),'link':'','start':y.group(2),'end':'' if y.group(3)=='present' else y.group(3),'open':y.group(3)=='present','party':'','acting':False,'ref':f"{t}@{p['revid']}",'k':'city'})
json.dump(ex,open(TMP+'/extra_terms.json','w'),indent=0,ensure_ascii=False)
print('text terms',n,'cities',len(ex))
# elections
E=load('elecpages'); el=[]; bad=0
for t,p in E['pages'].items():
    b=infobox(strip(p['text']))
    if not b: continue
    m=re.match(r'(\d{4}(?:[–-]\d+)?) (.*?),? (?:mayoral|municipal|city|general|local)',t)
    if not m: bad+=1; continue
    ed=dates(plain(clean(b.get('election_date','')))); L0=[a for a,x in links(clean(b.get('title','')+' '+b.get('post','')))]; r=city('',m.group(2),'',plain(clean(p['text']))[:3000])
    if not r:
        s0=m.group(2); L=short.get(s0.split(',')[0].lower(),[]); Z=[x for x in L if f"{s0}, {NAMES[x['usps']]}" in p['text'] or f"places in {NAMES[x['usps']]}" in p['text']]
        r=Z[0] if len(Z)==1 else L[0] if len(L)==1 and ',' not in s0 else None
    if not r:
        for a in L0:
            r=city(a,'','','')
            if r and r['name'].split(' ')[0].lower()!=m.group(2).split(' ')[0].lower(): r=None
            if r: break
    if not r or not ed: bad+=1; continue
    if not re.search(r'mayor',(b.get('title','')+b.get('post','')+t),re.I): continue
    def who(k):
        v=clean(b.get(k,'')); lk=links(v); pv=plain(v); pv=re.sub(r'\(.*|\btook office.*','',pv).split(' ; ')[0].strip(); return (pv,lk[0][0] if lk else '')
    A=who('before_election');B=who('after_election')
    el.append({'geoid':r['geoid'],'date':max(iso(z[2]) for z in ed),'first':min(iso(z[2]) for z in ed),'before':A[0],'before_link':A[1],'after':B[0],'after_link':B[1],'before_party':PARTYF(b.get('before_party','')),'after_party':PARTYF(b.get('after_party','')),'ref':f"{t}@{p['revid']}"})
json.dump(el,open(TMP+'/elec_terms.json','w'),indent=0,ensure_ascii=False)
print('elections',len(el),'unmapped',bad,'cities',len({e['geoid'] for e in el}))
