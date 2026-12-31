"""Wikitext helpers: links, names, leadership tables, rosters."""
import re
def strip(s):
    s=re.sub(r'<!--.*?-->','',s,flags=re.S); s=re.sub(r'<ref[^>]*/>|<ref.*?</ref>','',s,flags=re.S); return s
def link(s):
    """first person in a cell -> (page title, display)"""
    s=re.sub(r'\[\[(?:File|Image):[^\]]*\]\]','',s,flags=re.I)
    m=re.search(r'\{\{\s*sortname\s*\|([^{}]*)\}\}',s,re.I)
    a=re.search(r'\[\[([^\]|]+)(?:\|([^\]]*))?\]\]',s)
    if m and (not a or m.start()<a.start()):
        p=[x.strip() for x in m.group(1).split('|')]; pos=[x for x in p if '=' not in x]; kw=dict(x.split('=',1) for x in p if '=' in x); kw={k.strip():v.strip() for k,v in kw.items()}
        nm=(pos[0]+' '+pos[1]).strip(); t=pos[2] if len(pos)>2 and pos[2] else nm+(' ('+kw['dab']+')' if kw.get('dab') else '')
        return (kw.get('link') or t,nm)
    if a: return (a.group(1).strip(),(a.group(2) or a.group(1)).strip())
    return None
def cells(row):
    out=[]
    for l in re.split(r'\n(?=[|!])',row):
        l=l.strip()
        if not l or l[0] not in '|!': continue
        l=l[1:]
        for c in re.split(r'\|\||!!',l): out.append(c.strip())
    return out
def tables(t):
    for m in re.finditer(r'\{\|.*?\n\|\}',t,re.S): yield m.start(),m.group()
def leader_table(tb):
    """[(link, start, end)] of a Name/Party/State/Start/End table"""
    out=[]
    for r in re.split(r'\n\|-',tb)[1:]:
        c=cells(r)
        if not c: continue
        L=None
        for x in c:
            L=link(x)
            if L: break
        if not L or 'Party' in L[0]: continue
        ys=[]
        for x in c:
            two='colspan=2' in x.replace('"','')
            y=re.sub(r"^[^|\[\]{}]*\|(?!\|)",'',x).strip().strip("'").strip()
            y=re.sub(r'\{\{[^}]*\}\}|<[^>]+>','',y).strip()
            if re.fullmatch(r"((January|February|March|April|May|June|July|August|September|October|November|December)?\s*\d{0,2},?\s*)?(1[789]|20)\d\d.{0,40}|[Pp]resent|Designate",y): ys.append(y); 
            if ys and two and y==ys[-1]: ys.append(y)
        if ys: out.append((L,ys[0],ys[1] if len(ys)>1 else ys[0],re.sub(r'\s+',' ',r)))
    return out
