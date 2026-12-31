"""Mayor lists (wikitables, bullet lists, navboxes) -> tmp/hist2/mayors/wl_terms.json : {qid:[{name,link,start,end,open,party,acting,page,revid,kind}]}"""
import sys; sys.path.insert(0,sys.argv[1])
from pages import *; from wikiparse import *
import csv
NOWORD=r'(present|incumbent|current|today|now|ongoing)'
SEP=r'\s*;?\s*(?:–|—|-|‒|−|to|until|till|thru|through|and ended|/)\s*;?\s*'
D1=DATE.pattern
ABB=re.compile(r'\b(1[89]\d\d|20[0-3]\d)\s*[–—-]\s*(\d\d)\b(?!\s*[-–/]\s*\d|\d)')
def norm(s):
    s=ABB.sub(lambda m:f'{m.group(1)}–{m.group(1)[:2] if int(m.group(2))>=int(m.group(1)[2:]) else int(m.group(1)[:2])+1}{m.group(2)}',s)
    s=re.sub(rf'\b{M}\s+(\d{{1,2}})\s*[–—-]\s*{M}\s+(\d{{1,2}}),?\s+{Y}',r'\1 \2, \5 – \3 \4, \5',s)      # Jan 1 – May 3, 2001
    s=re.sub(rf'\b{M}\s*[–—-]\s*{M}\s+{Y}\b',r'\1 \3 – \2 \3',s)
    s=re.sub(r'\b(c\.|circa|ca\.|about|by)\s*(?=\d)','',s); s=re.sub(r'\?','',s)
    return s
def ranges(s):
    s=norm(s); ds=dates(s); out=[];i=0
    while i<len(ds):
        a,b,d=ds[i]; gap_next=s[b:ds[i+1][0]] if i+1<len(ds) else None
        if gap_next is not None and re.fullmatch(SEP,gap_next): out.append([iso(d),iso(ds[i+1][2]),False,a,ds[i+1][1]]); i+=2; continue
        m=re.match(rf'{SEP}(?:the )?{NOWORD}',s[b:],re.I)
        if m: out.append([iso(d),'',True,a,b+m.end()])
        elif re.match(r'\s*(–|—|-)\s*($|[;,)])',s[b:]): out.append([iso(d),'',True,a,b+2])
        else: out.append([iso(d),None,False,a,b])
        i+=1
    return out
ACT=re.compile(r'\b(acting|interim|pro[ -]tem(pore)?)\b',re.I)
BADNAME=re.compile(r'\d{3}|^(vacant|none|office|title|mayor|total|unknown|name|see |position|commission|city|town|population|republican|democrat|nonpartisan|independent|present|incumbent|n/a|tbd|—|–|-)',re.I)
HNAME=re.compile(r'\b(mayors?|supervisor|names?|office ?holder|person|president|council president|incumbent|officeholders)\b',re.I); HST=re.compile(r'(start|began|begin|took|from|assumed|inaugurat|sworn|first day|entered)',re.I); HEN=re.compile(r'(\bend|left|^to$|until|expired|last day|vacated|\bto\b|out)',re.I)
HTERM=re.compile(r'(term|tenure|years?|dates?|served|in office|time in|period|reign|duration|service|mayoralty)',re.I); HBAD=re.compile(r'(elect|born|birth|lived|life|lifespan|death|note|council|manager|\bvice\b|deputy|running|picture|image|photo|party|occupation|comment|ref|prior|previous|\bage\b|other|length|by$|notable|remarks|citation|source|significance|background)',re.I)
def nameof(cell):
    c=clean(cell); c=re.sub(r'\{\{.*?\}\}','',c,flags=re.S)
    L=[(a,b) for a,b in links(c) if not re.match(r'(File|Image|Category|List of|Mayor|[12]\d{3}\b)',a) and not re.search(r'Party|\belection\b|County|, [A-Z][a-z]+$',a)]
    p=plain(c); p=re.split(r' ; |\n',p)[0] if re.search(r'[A-Za-z]{2}',re.split(r' ; |\n',p)[0]) else p
    p=re.sub(r'\([^)]*(?:\)|$)|\[[^\]]*\]','',p); p=re.sub(r'\b(Mayor|Hon\.|Honorable|The Honorable|Acting|Interim|Dr\.|Rev\.|Mrs\.|Mr\.|Ms\.)\s+','',p); p=re.sub(r'[*†‡§#^+♥●•■▲★☆]+','',p)
    p=re.split(r'\s[–—-]\s|\d|;|, (?!(Jr|Sr|II|III|IV))',p)[0].strip(' ,.:–—-"')+('.' if re.search(r'\b(Jr|Sr)\.?$',re.split(r'\s[–—-]\s|\d|;|, (?!(Jr|Sr|II|III|IV))',p)[0].strip()) else '')
    p=re.sub(r'\s+',' ',p).replace('..','.')
    ln=''
    for a,b in L:
        if b and (b.split()[-1] in p or p in b): ln=a;break
    return p,ln
def okname(n): return bool(n) and 3<len(n)<45 and ' ' in n and not BADNAME.search(n) and n[0].isupper() and not re.search(r'\b(Party|County|City of|elected|election|Council|became|served|appointed|was|the)\b',n)
def sections(t):
    ms=list(re.finditer(r'^(=+)\s*(.*?)\s*\1\s*$',t,re.M)); o=[('',t[:ms[0].start()] if ms else t,1)]
    path={}
    for i,m in enumerate(ms):
        lv=len(m.group(1)); path={k:v for k,v in path.items() if k<lv}; path[lv]=plain(clean(m.group(2)))
        o.append((' / '.join(path[k] for k in sorted(path)),t[m.end():ms[i+1].start() if i+1<len(ms) else len(t)],lv))
    return o
BADSEC=re.compile(r'(see also|chief|police|fire dep|reference|further reading|external|deput|vice|manager|^elections?$|/ elections?$|mayoral elections?$|election results|city president|living|bibliograph|notes$|sources|timeline|by party|demograph|council ?(members)?$|borough president|pro[- ]tem|sister|powers|succession|city clerk|treasurer|notable people|youth|town supervisors?$|former cit)',re.I)
def parse(t,onlymayor,kind):
    T=[]
    t=re.sub(r'\{\{\s*(?:hidden begin|hidden|collapse top|cot|hst)\s*\|(?:[^{}]|\{\{[^{}]*\}\})*?((?:List of )?[Mm]ayors[^|{}\n]*)(?:[^{}]|\{\{[^{}]*\}\})*\}\}',r'\n=== \1 ===\n',t)
    for sec,body,lv in sections(t):
        if BADSEC.search(sec) and not (kind=='town' and re.search('supervisors$',sec,re.I)): continue
        tb=tables(body); rest=body
        if kind=='town': 
            tb=[x for x in tb if re.search(r'\|\+[^\n]*supervisors',x[2],re.I) and not re.search(r'election results',x[2][:200],re.I)]; body=rest=''
            if not tb: continue
        elif onlymayor and not re.search(r'mayor',sec,re.I):
            tb=[x for x in tb if re.search(r'\n\|\+[^\n]*mayors',x[2],re.I) or re.search(r'\n![^\n]*mayor',x[2][:400],re.I) and not re.search(r'election|vote',x[2][:300],re.I)]; rest='' if not tb else body
            if not tb: continue
        for a,b,x in reversed(tb): rest=rest[:a]+'\n'+rest[b:]
        nT=None;prevx=''
        for a,b,x in tb+[(0,0,'')]:
            if nT is not None and len(T)==nT and re.search(r'\n\*',prevx): rest+='\n'+re.sub(r'\n\|[-}]?','\n',prevx)
            nT=len(T);prevx=x
            if not x: break
            g=grid(x); H=None;hi=-1
            if not g: continue
            for k,(ra,r) in enumerate(g[:4]):
                tx=[plain(clean(c[1])) for c in r]
                if sum(1 for c in r if c[2])>=max(2,len(r)*0.6) and any(HNAME.search(z) and not HBAD.search(z.replace('council president','')) or HTERM.search(z) or HST.search(z) for z in tx):
                    if H is None: H=tx;hi=k
                    else: H=[(H[i]+' '+tx[i] if i<len(tx) and tx[i]!=H[i] else H[i]) if i<len(H) else tx[i] for i in range(max(len(H),len(tx)))];hi=k
            H=H or []
            dup=[i for i,h in enumerate(H) if HNAME.search(h) and H.count(h)>1 and i+1<len(H) and H[i+1]!=h]; tm=[i for i,h in enumerate(H) if HTERM.search(h) and H.count(h)>1]
            if len(dup)>1 and len(tm)>=len(dup) and all(any(a<z<b for z in tm) for a,b in zip(dup,dup[1:]+[len(H)])) and len({H[a] for a in dup})==1:
                w=[(a,b) for a,b in zip(dup,dup[1:]+[len(H)])]; body2=[]
                for a0,b0 in w: body2+=[(ra,r[a0:b0]) for ra,r in g[hi+1:] if len(r)>=b0-1]
                H=H[w[0][0]:w[0][1]]; g=[('',[])]+body2; hi=0
            nc=sc=ec=tc=None
            for i,h in enumerate(H):
                if nc is None and HNAME.search(h) and not re.search(r'(vice|deputy|council(?! pres)|manager|party|term|year|pro tem|no\.|number)',h,re.I): nc=i
            cn={i:sum(1 for ra,r in g[hi+1:] if i<len(r) and okname(nameof(r[i][1])[0])) for i in range(max((len(r) for ra,r in g),default=0))}
            cand=[i for i,h in enumerate(H) if HNAME.search(h) and not re.search(r'(vice|deputy|council(?! pres)|manager|party|term|year|pro tem|no\.|number)',h,re.I)]
            if cand: nc=max(cand,key=lambda i:cn.get(i,0))
            H=[re.sub(r'\(?elections?\)?|\(elected\)','',h,flags=re.I) if HTERM.search(h) else h for h in H]
            for i,h in enumerate(H):
                if i==nc or re.search(r'born|birth|lifes|life|lived|manager|party',h,re.I): continue
                if ec is None and HEN.search(h) and not re.search(r'(elect|start|–|-|notes)',h,re.I): ec=i
                elif sc is None and HST.search(h) and not re.search(r'elect|notes',h,re.I): sc=i
                elif tc is None and HTERM.search(h) and not HBAD.search(h): tc=i
            if sc is None and ec is None and tc is not None and tc+1<len(H) and H[tc+1]==H[tc] and sum(1 for ra,r in g[hi+1:] if tc+1<len(r) and r[tc][1]!=r[tc+1][1] and re.match(rf'\s*({D1}|incumbent|present)',plain(clean(r[tc+1][1])),re.I))>=2: sc,ec=tc,tc+1
            if ec is not None and sc is None and tc is not None: sc=tc
            for ra,r in g[hi+1:]:
                if len({c[1] for c in r})<2: continue
                C=[clean(c[1]) for c in r]; P=[plain(c) for c in C]; n='';ln=''
                if nc is not None and nc<len(r): n,ln=nameof(r[nc][1])
                if not okname(n):
                    if nc is not None and len(H)==len(r): 
                        # two columns headed the same way (picture + name)
                        for j in range(nc+1,min(nc+3,len(r))):
                            q=nameof(r[j][1])
                            if okname(q[0]) and (H[j]==H[nc]): n,ln=q;break
                    else:
                        for j in range(len(r)):
                            q=nameof(r[j][1])
                            if okname(q[0]) and not dates(P[j][:12]): n,ln=q;break
                if not okname(n): continue
                rg=[]
                if sc is not None and ec is not None and sc!=ec and max(sc,ec)<len(r) and r[sc][1]==r[ec][1] and r[sc][1].strip(): continue
                if sc is not None and ec is not None and sc!=ec and max(sc,ec)<len(P):
                    a=dates(norm(P[sc]));b=dates(norm(P[ec]))
                    if a and r[sc][1]!=r[ec][1]: rg=[[iso(a[0][2]),iso(b[-1][2]) if b else '',not b and bool(re.search(NOWORD,P[ec],re.I) or not P[ec].strip(' –—-')),0,0]]
                    if rg and not b and not rg[0][2]: rg[0][1]=None
                elif tc is not None and tc<len(P): rg=ranges(P[tc])
                elif sc is not None and sc<len(P): rg=ranges(P[sc])
                if not rg:
                    for j,p in enumerate(P):
                        if j<len(H) and HBAD.search(H[j]): continue
                        q=[z for z in ranges(p) if z[1] is not None]
                        if q: rg=q;break
                    if not rg:
                        q=[j for j,p in enumerate(P) if dates(p) and len(p)<22 and not(j<len(H) and HBAD.search(H[j]))]
                        if len(q)>=2: rg=[[iso(dates(P[q[0]])[0][2]),iso(dates(P[q[1]])[0][2]),False,0,0]]
                        elif q: rg=ranges(P[q[0]])
                full=' '.join([ra]+[c[0]+' '+C[i] for i,c in enumerate(r)])
                pc=[i for i,h in enumerate(H) if re.search(r'party|affil',h,re.I)]
                pt=party(P[pc[0]]) if pc and pc[0]<len(P) else ''
                if not pt: pt=party(tpl(full))
                ac=bool(ACT.search((P[nc] if nc is not None and nc<len(P) else n)) or any(ACT.search(p) and len(p)<60 for p in P))
                if len(rg)>1 and all(z[1] is None for z in rg): rg=[[rg[0][0],rg[-1][0],False,0,0]]
                for z in rg: T.append({'name':n,'link':ln,'start':z[0],'end':z[1],'open':z[2],'party':pt,'acting':ac,'k':'table'})
        n0=len(T)
        if kind=='town' or onlymayor and not re.search(r'mayor',sec,re.I): rest=''
        for ln0 in strip(rest).split('\n'):
            s=ln0.strip()
            if kind=='navbox' : segs=re.split(r'\n|\s\*|\{\{•\}\}|\{\{·\}\}|<br ?/?>',s)
            else: segs=[s] if re.match(r'[*#:]|\d{4}|\[\[|\'\'\'',s) else []
            for sg in segs:
                raw=clean(sg.lstrip('*#:; |')); p=plain(raw); rg=ranges(p)
                rg=[z for z in rg]
                if not rg or len(p)>400 or (rg[0][1] is None and len(p)>110): continue
                p2=norm(p); first=rg[0]; before=p2[:first[3]].strip(' (,:–—-;'); after=p2[first[4]:].lstrip(' ),:–—-;.')
                n,ln=nameof(before) if okname(nameof(before)[0]) else nameof(after)
                if not okname(n): continue
                L=[(a,b) for a,b in links(raw)]
                for a,b in L:
                    if b.split() and b.split()[-1] in n: ln=a;break
                keep=[rg[0]]
                for z in rg[1:]:
                    if z[1] is not None and p2[keep[-1][4]:z[3]].strip(' ,;&)(and')=='' : keep.append(z)
                    else: break
                for z in keep: T.append({'name':n,'link':ln,'start':z[0],'end':z[1],'open':z[2],'party':party(p[:200]),'acting':bool(ACT.search(p[:120])),'k':'navbox' if kind=='navbox' else 'bullet'})
    # missing ends: the next entry's start
    for i,x in enumerate(T):
        if x['end'] is None:
            asc=sum(1 for a,b in zip(T,T[1:]) if a['start']<b['start'])>=sum(1 for a,b in zip(T,T[1:]) if a['start']>b['start'])
            nb=T[i+1:i+4] if asc else T[max(0,i-3):i][::-1]
            nx=[y['start'] for y in nb[:1] if y['start']>=x['start'] and y['name']!=x['name'] and y['end']!=x['start']] or [y['start'] for y in nb if y['start']>x['start']]
            x['end']=min(nx) if nx else ''; x['endinf']=1
            if not nx: x['unk']=1
    long=[x for x in T if x['end'] and int(x['end'][:4])-int(x['start'][:4])>=20 and len({y['name'] for y in T if y['name']!=x['name'] and y['start'][:4]>x['start'][:4] and y['end'] and y['end'][:4]<x['end'][:4]})>=3]
    T=[x for x in T if x not in long]
    return [x for x in T if '1900'<x['start'][:4]<'2027']
if __name__=='__main__':
    base={}
    for b in json.load(open(U+'/stage/local-officials/_wd_base.json')):
        if b.get('enwiki'): base[b['item']]=b['enwiki']
    u=list(csv.DictReader(open(U+'/stage/local-officials/_universe_step1.csv')))
    SN=dict(zip("AL AK AZ AR CA CO CT DE FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY DC".split(),"Alabama,Alaska,Arizona,Arkansas,California,Colorado,Connecticut,Delaware,Florida,Georgia,Hawaii,Idaho,Illinois,Indiana,Iowa,Kansas,Kentucky,Louisiana,Maine,Maryland,Massachusetts,Michigan,Minnesota,Mississippi,Missouri,Montana,Nebraska,Nevada,New Hampshire,New Jersey,New Mexico,New York,North Carolina,North Dakota,Ohio,Oklahoma,Oregon,Pennsylvania,Rhode Island,South Carolina,South Dakota,Tennessee,Texas,Utah,Vermont,Virginia,Washington,West Virginia,Wisconsin,Wyoming,District of Columbia".split(',')))
    S=load('listpages'); R=json.load(open(TMP+'/extra_pages.json')) if os.path.exists(TMP+'/extra_pages.json') else {}
    out={};used={}; LST=json.load(open(TMP+'/lists.json'))
    base['Q6966932']='Nashville, Tennessee'
    CA=load('cityart')
    for q,t in R.items(): pass
    for r in u:
        q=r['qid']; e=base.get(q)
        if not e: continue
        s=e.split(',')[0]; st=SN.get(r['usps'],r['usps']); c=['List of mayors of '+e,'Mayor of '+e,f'List of mayors of {s}, {st}',f'Mayor of {s}, {st}','Template:Mayors of '+e]+['List of mayors of '+s,'Template:Mayors of '+s]+(['Mayor of '+s] if s==e else [])+R.get(q,[])
        for t in dict.fromkeys(c):
            p=resolve(S,t)
            if not p or p in used.get(q,()) or p in ('List of mayors of Vancouver',): continue   # the Canadian city
            tx=S['pages'][p]['text']; own=re.match(r'(List of|Mayor|Template)',p)
            if not own and p!=e and not re.search('mayor',tx,re.I): continue
            if own and LST.get(p) and st in SN.values() and LST[p]!=st: continue
            if s!=e and e not in p and not (LST.get(p)==st or re.search(r'\[\['+re.escape(s)+r', '+re.escape(st)+r'[|\]]|'+re.escape(s)+r', '+re.escape(st)+r'\b',tx[:8000])) : print('state not confirmed',e,p); continue
            if own and re.match(r'(List of mayors|Mayors?|Template:Mayors) of ',p) and st not in p and re.search(r', (?:'+'|'.join(v for v in SN.values() if v!=st)+r')$',p): print('other state',e,p); continue
            k='navbox' if p.startswith('Template') else ''
            T=parse(tx,not own,k); used.setdefault(q,set()).add(p)
            for x in T: x.update(page=p,revid=S['pages'][p]['revid'])
            out.setdefault(q,[]).extend(T)
    for r in u:
        q=r['qid']; p=resolve(CA,base.get(q,'')) if base.get(q) else None
        if out.get(q) or not p: continue
        T=parse(CA['pages'][p]['text'],True,'town' if r['usps']=='NY' and r['kind']!='place' else '')
        if p in ('Kingsport, Tennessee',): continue            # table of council members with expiry dates
        for x in T: x.update(page=p,revid=CA['pages'][p]['revid'])
        if T: out[q]=T; print('article list',p,len(T),[(x['name'],x['start'],x['end']) for x in T][-3:])
    json.dump(out,open(TMP+'/wl_terms.json','w'),ensure_ascii=False,indent=0)
    json.dump({q:sorted(v) for q,v in used.items()},open(TMP+'/wl_used.json','w'),ensure_ascii=False,indent=0)
    print('cities with a list page',len(used),'with terms',sum(1 for v in out.values() if v),'terms',sum(map(len,out.values())))
    for r in u[:150]:
        T=out.get(r['qid'],[]); n=sum(1 for x in T if x['start']>='1995')
        if n<4: print('weak',r['rank2025'],r['name'],r['usps'],n,sorted(used.get(r['qid'],[])))
