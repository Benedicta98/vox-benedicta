"""Wikitext helpers: dates with precision, cell cleaning, tables with row/colspans, list rows, infobox offices."""
import re,html,calendar
MON={m.lower():i for i,m in enumerate(calendar.month_name) if m}; MON.update({m.lower():i for i,m in enumerate(calendar.month_abbr) if m}); MON['sept']=9
M=r'(January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sept|Sep|Oct|Nov|Dec)\.?'
Y=r'(1[789]\d\d|20[0-3]\d)'
DATE=re.compile(rf'\b{M}\s+(\d{{1,2}})(?:st|nd|rd|th)?,?\s+{Y}\b|\b(\d{{1,2}})\s+{M},?\s+{Y}\b|\b{M},?\s+{Y}\b|\b(\d{{4}})-(\d\d)-(\d\d)\b|\b(\d{{1,2}})/(\d{{1,2}})/{Y}\b|\b{Y}\b',re.I)
def dates(s):
    out=[]
    for m in DATE.finditer(s):
        g=m.groups()
        try:
            if g[0]: d=(int(g[2]),MON[g[0].lower().rstrip('.')],int(g[1]))
            elif g[3]: d=(int(g[5]),MON[g[4].lower()],int(g[3]))
            elif g[6]: d=(int(g[7]),MON[g[6].lower()],0)
            elif g[8]: d=(int(g[8]),int(g[9]),int(g[10]))
            elif g[11]: d=(int(g[13]),int(g[11]),int(g[12]))
            else: d=(int(g[14]),0,0)
        except (KeyError,ValueError): continue
        if d[1]>12 or d[2]>31: d=(d[0],0,0)
        out.append((m.start(),m.end(),d))
    return out
def iso(d):
    y,m,x=d; return f'{y:04d}'+(f'-{m:02d}' if m else '')+(f'-{x:02d}' if m and x else '')
def span(s):
    """iso with reduced precision -> (earliest,latest) full iso"""
    if len(s)==4: return s+'-01-01',s+'-12-31'
    if len(s)==7: return s+'-01',s+'-%02d'%calendar.monthrange(int(s[:4]),int(s[5:]))[1]
    return s,s
def strip(t):
    t=re.sub(r'<!--.*?-->','',t,flags=re.S)
    t=re.sub(r'<ref\b[^>]*/\s*>','',t,flags=re.I); t=re.sub(r'<ref\b[^>]*>.*?</ref\s*>','',t,flags=re.S|re.I)
    return t
def tpl(t):
    """expand the few inline templates that matter, drop the others"""
    for _ in range(6):
        def f(m):
            b=m.group(1); p=b.split('|'); n=p[0].strip().lower(); a=[x for x in p[1:]]
            pos=[x.strip() for x in a if not re.match(r'\s*[\w ]+\s*=',x)]
            if n in('sortname','sort name'):
                nm=' '.join(pos[:2]); return f'[[{pos[2]}|{nm}]]' if len(pos)>2 and pos[2] else (nm if any(re.match(r'\s*nolink',x) for x in a) else f'[[{nm}]]')
            if n in('dts','start date','end date','date','dtsa','start date and age','start-date','date table sorting','birth date'):
                q=[x for x in pos if x]
                if len(q)>=3 and all(re.fullmatch(r'\d+',x) for x in q[:3]): return f'{int(q[0]):04d}-{int(q[1]):02d}-{int(q[2]):02d}'
                if len(q)==2 and all(re.fullmatch(r'\d+',x) for x in q): return f'{calendar.month_name[int(q[1])] if 0<int(q[1])<13 else ""} {q[0]}'
                return ' '.join(q)
            if n in('nowrap','small','nobold','center','big','abbr','nobr','smaller','larger','sort','sronly','flatlist','plainlist','longitem','resize','font','font color','align','sfrac','no wrap','smalldiv','ill','interlanguage link','bold','strong','hs','fs interval'):
                if n=='sort' and len(pos)>1: return pos[1]
                if n in('hs',): return ''
                if n in('font color','resize','align') and len(pos)>1: return pos[-1]
                return pos[0] if pos else ''
            if n in('ayd','age in years and days','age in years, months and days','age in years','age','efn','refn','r','sfn','rp','cn','citation needed','cite web','cite news','note','efn-ua','ref label','dagger','double-dagger','clarify','when'): return ''
            if n in('snd','spnd','ndash','en dash','spaced ndash','–','endash'): return ' – '
            if n in('mdash','em dash','spaced mdash'): return ' — '
            if n=='!': return '|'
            if n=='present': return 'present'
            if n in('okina','hamza'): return "'"
            if re.search(r'party|/meta/|shading',n): return ' ~P:'+re.sub(r'.*?/','',n if '/' in n else '')+' '+' '.join(pos[:1])+'~ '
            return ' '
        u=re.sub(r'\{\{([^{}]*)\}\}',f,t)
        if u==t: break
        t=u
    return t
def clean(t):
    t=tpl(strip(t)); t=re.sub(r'\[\[(?:File|Image):(?:[^\[\]]|\[\[[^\]]*\]\])*\]\]','',t,flags=re.I)
    t=re.sub(r'<br\s*/?>',' ; ',t,flags=re.I); t=re.sub(r'<[^>]+>','',t); t=html.unescape(t).replace('\xa0',' ').replace('\u2009',' ')
    t=t.replace("'''''",'').replace("'''",'').replace("''",''); return t.strip()
def links(t): return [(a.strip(),(b or a).strip()) for a,b in re.findall(r'\[\[([^\[\]|#]*)(?:#[^\[\]|]*)?(?:\|([^\[\]]*))?\]\]',t)]
def plain(t):
    t=re.sub(r'\[\[[^\[\]|]*\|([^\[\]]*)\]\]',r'\1',t); t=re.sub(r'\[\[([^\[\]]*)\]\]',r'\1',t); t=re.sub(r'\[https?://\S+\s*([^\]]*)\]',r'\1',t)
    return re.sub(r'\s+',' ',re.sub(r'~P:[^~]*~','',t)).strip(' ;')
def tables(t):
    out=[];st=[];inner=[]
    for m in re.finditer(r'\{\||\n\s*:*\s*\|\}(?!\})',t):
        if m.group().startswith('{|'): st.append(m.start())
        elif st:
            a=st.pop()
            if len(st)==1: inner.append((a,m.end()))
            if not st:
                x='';q=a
                for i,j in inner: x+=t[q:i];q=j
                out.append((a,m.end(),x+t[q:m.end()])); inner=[]
    if st: out.append((st[0],len(t),t[st[0]:]))
    return out
def splitcells(line,sep):
    # split on || or !! outside links/templates
    o=[];d=0;c='';i=0
    while i<len(line):
        if line[i:i+2] in('[[','{{'): d+=1;c+=line[i:i+2];i+=2;continue
        if line[i:i+2] in(']]','}}'): d=max(0,d-1);c+=line[i:i+2];i+=2;continue
        if d==0 and (line[i:i+2]=='||' or (sep=='!' and line[i:i+2]=='!!')): o.append(c);c='';i+=2;continue
        c+=line[i];i+=1
    return o+[c]
def attr(cell):
    """split 'attrs | content'"""
    d=0
    for i,ch in enumerate(cell):
        if cell[i:i+2] in('[[','{{'): d+=1
        elif cell[i:i+2] in(']]','}}'): d-=1
        elif ch=='|' and d<=0:
            a=cell[:i]
            if re.search(r'=|^\s*(nowrap|scope)',a) or len(a.strip())==0 or a.strip().startswith('{{'): return a,cell[i+1:]
            return '',cell
    return '',cell
def grid(tb):
    """rows of [(rawcell,is_header)], row attribute text"""
    tb=strip(tb); lines=tb.split('\n'); rows=[];cur=None;ra=''
    d=0
    def bal(s): return s.count('{{')-s.count('}}')+s.count('[[')-s.count(']]')
    buf=[]
    for ln in lines[1:]:
        s=ln.strip()
        if d<=0 and (s.startswith('|-') or s.startswith('|}')):
            if cur: rows.append((ra,cur))
            cur=[];ra=s[2:]; d=0; continue
        if d<=0 and s.startswith('|+'): continue
        if d<=0 and s[:1] in('|','!') and not s.startswith('|}}'):
            if cur is None: cur=[]
            for c in splitcells(s[1:],s[0]): cur.append([c,s[0]=='!'])
        elif cur: cur[-1][0]+='\n'+ln
        d=max(0,d+bal(ln))
    if cur: rows.append((ra,cur))
    carry={};out=[]
    for ra,cells in rows:
        r=[];col=0;it=iter(cells);pend=list(cells);i=0
        while i<len(pend) or col in carry:
            if col in carry:
                n,v=carry[col]; r.append(v); 
                if n>1: carry[col]=(n-1,v)
                else: del carry[col]
                col+=1; continue
            raw,h=pend[i];i+=1; a,b=attr(raw)
            rs=re.search(r'rowspan\s*=\s*["\']?\s*(\d+)',a,re.I); cs=re.search(r'colspan\s*=\s*["\']?\s*(\d+)',a,re.I)
            v=(a if 'party' in a.lower() else '',b,h); k=min(int(cs.group(1)),30) if cs else 1
            for _ in range(k):
                if rs and int(rs.group(1))>1: carry[col]=(int(rs.group(1))-1,v)
                r.append(v);col+=1
        for k in list(carry):
            if k>=col and False: pass
        out.append((ra,r))
    return out
PAR=[('Democratic–Farmer–Labor|Democratic-Farmer-Labor|\\bDFL\\b','D'),('Democratic[- ]Republican','O'),('Democrat','D'),('Republican','R'),('Libertarian','L'),('Green Party|\\bGreen\\b','G'),('Working Families','O'),('Non-?partisan|No party','NP'),('Independent|Unaffiliated','I')]
def party(t):
    for p,c in PAR:
        if re.search(p,t,re.I if len(p)>8 else 0): return c
    m=re.search(r'\((D|R|I|NP|DFL)(?:-[A-Z][\w. ]*)?\)',t)
    return {'D':'D','R':'R','I':'I','NP':'NP','DFL':'D'}[m.group(1)] if m else ''
def infobox(t,geo=False):
    m=re.search(r'\{\{\s*(?:Infobox|Geobox)' if geo else r'\{\{\s*Infobox',t,re.I)
    if not m: return None
    d=0;i=m.start()
    while i<len(t):
        if t[i:i+2]=='{{': d+=1;i+=2;continue
        if t[i:i+2]=='}}':
            d-=1;i+=2
            if d==0: break
            continue
        i+=1
    b=t[m.start()+2:i-2]; d=0;p=[];c='';j=0
    while j<len(b):
        if b[j:j+2] in('{{','[['): d+=1;c+=b[j:j+2];j+=2;continue
        if b[j:j+2] in('}}',']]'): d-=1;c+=b[j:j+2];j+=2;continue
        if b[j]=='|' and d==0: p.append(c);c='';j+=1;continue
        c+=b[j];j+=1
    p.append(c); o={}
    for x in p[1:]:
        if '=' in x: k,v=x.split('=',1); o[re.sub(r'[\s]+','_',k.strip().lower())]=v.strip()
    return o
