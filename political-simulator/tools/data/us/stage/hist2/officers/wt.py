# wikitext helpers: tables -> expanded grids, dates, person cells
import re
MON={m:i+1 for i,m in enumerate('january february march april may june july august september october november december'.split())}
for m in list(MON): MON[m[:3]]=MON[m]
MON['sept']=9
def clean(t):
    t=re.sub(r'<!--.*?-->','',t,flags=re.S); t=re.sub(r'<ref[^>/]*/>','',t); t=re.sub(r'<ref[^>]*>.*?</ref>','',t,flags=re.S|re.I)
    t=re.sub(r'<(gallery|math|score)[^>]*>.*?</\1>','',t,flags=re.S|re.I); return t
def tpl(t):
    """resolve templates to plain text"""
    for _ in range(8):
        n=re.sub(r'\{\{([^{}]*)\}\}',_one,t)
        if n==t: break
        t=n
    return t
def _one(m):
    b=m.group(1); p=[x.strip() for x in re.split(r'\|(?![^\[]*\]\])',b)]; n=p[0].lower().replace('_',' ').strip(); a=[x for x in p[1:] if not re.match(r'^\w[\w -]*=',x)]
    if n in('dts','start date','end date','date','dates','date table sorting') or n.startswith('dts'):
        a=[x for x in a if x and not x.startswith('format')]
        if len(a)>=3 and a[0].isdigit() and len(a[0])==4 and a[1].isdigit(): return f"{list(MON)[int(a[1])-1].title()} {int(a[2])}, {a[0]}"
        if len(a)>=3: return f"{a[0]} {a[1]} {a[2]}"
        return ' '.join(a[:1])
    if n in('sortname','sort name'):
        dab=dict(x.split('=',1) for x in p[1:] if '=' in x); nm=f"{a[0]} {a[1]}" if len(a)>1 else ''.join(a)
        d={k.strip():v.strip() for k,v in dab.items()}
        if d.get('nolink'): return nm
        tgt=a[2] if len(a)>2 and a[2] else (nm+' ('+d['dab']+')' if d.get('dab') else nm); return f"[[{tgt}|{nm}]]"
    if n in('sort','hs','sortdate'): return a[-1] if n!='hs' and len(a)>1 else ''
    if n in('small','nowrap','center','nobold','big','smaller','larger','nobr','resize','font','abbr','avoid wrap','longitem','em','strong','ubl','unbulleted list','plainlist'): return '<br>'.join(a) if n in('ubl','unbulleted list') else (a[0] if n=='abbr' and a else (a[-1] if a else ''))
    if n in('efn','refn','note','notelist','cref','cref2','ref','r','sfn','efn-ua','efn-la','citation needed','cn','fact','ref label','flagicon','css image crop','reflist','cite web','cite news','dagger','double-dagger','color box','nts','ref label','note label','anchor','circa','as of'): return ''
    if n=='age in years, months and days' or n.startswith('age') or n.startswith('ayd') or n.startswith('duration'): return ''
    if n in('snd','spnd','spaced en dash','ndash','spaced ndash','en dash','–','dash','spd'): return ' – '
    if n=='birth-death years' or n.startswith('birth'): return ''
    if n in('party shading','party color cell','party name with color','party shortname with color','party name with colour','party color','party stripe','party shading/key') or n.startswith('party'):
        z=' '.join([n.split('/',1)[1] if '/' in n else '']+a); return ' §'+z+'§ '
    if n in('incumbent',) : return 'Incumbent'
    if n=='n/a' or n=='na': return a[0] if a else 'n/a'
    if n in('ushr','usbill'): return ''
    return ' '.join(a)
def plain(t):
    t=re.sub(r'\[\[(?:File|Image):(?:[^\[\]]|\[\[[^\]]*\]\])*\]\]','',t,flags=re.I); t=re.sub(r'\[\[([^|\]]*)\|([^\]]*)\]\]',r'\2',t); t=re.sub(r'\[\[([^\]]*)\]\]',r'\1',t)
    t=re.sub(r'\[https?:[^ \]]* ?([^\]]*)\]',r'\1',t); t=re.sub(r'<br ?/?>',' ',t,flags=re.I); t=re.sub(r'<[^>]*>','',t); t=t.replace("'''",'').replace("''",'').replace('&nbsp;',' ').replace('&ndash;','–').replace('&mdash;','—').replace('&thinsp;',' ')
    return re.sub(r'\s+',' ',t).strip()
def tables(txt):
    """yield list of rows; each row list of (cell text, attrs, header?)"""
    txt=clean(txt); 
    # protect multi-line templates
    txt=tpl(txt); lines=txt.split('\n'); st=[]; out=[]
    for i,l in enumerate(lines):
        s=l.strip(); s=re.sub(r'^:+(?=\{\|)','',s)
        if s.startswith('{|'): st.append({'rows':[[]],'line':i}); continue
        if not st: continue
        T=st[-1]
        if s.startswith('|}'): T2=st.pop(); T2['rows']=[r for r in T2['rows'] if r]; out.append(T2); continue
        if s.startswith('|-'): T['rows'].append([]); continue
        if s.startswith('|+'): continue
        if s[:1] in '|!' and s:
            h=s[0]=='!'; body=s[1:]
            parts=re.split(r'\|\|' if not h else r'\|\||!!',body)
            for p in parts:
                m=re.match(r'^((?:[^\[\]|]|\[(?!\[))*)\|(?!\|)(.*)$',p,re.S); at,c=('',p)
                if m and (re.search(r'=|§|^\s*$|nowrap|scope',m.group(1))): at,c=m.group(1),m.group(2)
                T['rows'][-1].append([c.strip(),at,h])
        elif T['rows'][-1]: T['rows'][-1][-1][0]+='\n'+l
    while st: T2=st.pop(); T2['rows']=[r for r in T2['rows'] if r]; out.append(T2)
    return sorted(out,key=lambda t:t['line'])
def span(at,k):
    m=re.search(k+r'\s*=\s*["\']?\s*(\d+)',at,re.I); return int(m.group(1)) if m else 1
def grid(T):
    """expand row and column spans; returns rows of cell objects (shared identity)"""
    carry={}; G=[]
    for r in T['rows']:
        row=[]; c=0; it=iter(r); cells=list(r); k=0
        while k<len(cells) or c in carry:
            if c in carry:
                n,x=carry[c]; row.append(x); 
                if n<=1: del carry[c]
                else: carry[c]=(n-1,x)
                c+=1; continue
            x=cells[k]; k+=1; rs=span(x[1],'rowspan'); cs=min(span(x[1],'colspan'),30)
            for _ in range(cs):
                row.append(x)
                if rs>1: carry[c]=(rs-1,x)
                c+=1
        # trailing carries beyond gaps
        for cc in sorted(k2 for k2 in carry if k2>=c):
            while len(row)<cc: row.append(['','',False])
            n,x=carry[cc]; row.append(x)
            if n<=1: del carry[cc]
            else: carry[cc]=(n-1,x)
        G.append(row)
    return G
DATE=re.compile(r'\b(?:(January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sept|Sep|Oct|Nov|Dec)\.?\s+(?:(\d{1,2})(?:st|nd|rd|th)?,?\s+)?((?:1[789]|20)\d\d)|(\d{1,2})\s+(January|February|March|April|May|June|July|August|September|October|November|December)\s+((?:1[789]|20)\d\d)|((?:1[789]|20)\d\d)-(\d\d)-(\d\d)|((?:1[789]|20)\d\d))(?!\d)',re.I)
def dates(s):
    s=re.sub(r"\b(\d{1,2})/(\d{1,2})/((?:19|20)\d\d)\b",lambda m:f"{list(MON)[int(m.group(1))-1].title()} {int(m.group(2))}, {m.group(3)}" if 1<=int(m.group(1))<=12 else m.group(0),s) if "/" in s else s
    """list of (iso, precision d|m|y, pos, end)"""
    o=[]
    for m in DATE.finditer(s):
        g=m.groups()
        if g[0]: 
            mo=MON[g[0].lower()]; o.append((f"{g[2]}-{mo:02d}-{int(g[1]):02d}",'d',*m.span()) if g[1] else (f"{g[2]}-{mo:02d}-01",'m',*m.span()))
        elif g[3]: o.append((f"{g[5]}-{MON[g[4].lower()]:02d}-{int(g[3]):02d}",'d',*m.span()))
        elif g[6]: o.append((f"{g[6]}-{g[7]}-{g[8]}",'d',*m.span()))
        elif g[9]: o.append((f"{g[9]}-01-01",'y',*m.span()))
    return o
