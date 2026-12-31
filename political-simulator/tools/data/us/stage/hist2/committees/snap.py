"""Parse a dated committee page: roster section(s) with sides, roles; returns [(heading, majority list, minority list)]"""
import re,wt
ROLE=re.compile(r"''+\s*(?:\[\[[^\]|]*\|)?([^']*?)(?:\]\])?\s*''+")
def items(cell):
    out=[]
    for l in cell.split('\n'):
        l=l.strip()
        if not l.startswith(('*','#')): continue
        l=l.lstrip('*# ').strip(); L=wt.link(re.sub(r'\[\[(File|Image):[^\]]*\]\]','',l,flags=re.I))
        role=' '.join(re.findall(r'(?i)(vice[- ]chair(?:man|woman|person)?|vice[- ]ranking member|chair(?:man|woman|person)?(?: emeritus)?|ranking member(?: emeritus)?|ex officio)',re.sub(r'\[\[([^\]|]*)\|?([^\]]*)\]\]',lambda m:(m.group(2) or m.group(1)),l)))
        if not L or re.match(r"(?i)'*\s*(vacan|TBD|TBA)",re.sub(r'\[\[|\]\]','',l)): out.append(dict(vac=1,raw=l[:80])) if re.search('(?i)vacan|TBD|TBA',l) else out.append(dict(raw=l[:80],odd=1)); continue
        rest=re.sub(r'<ref.*','',l)
        out.append(dict(link=L[0],name=L[1],role=role,raw=rest[:200]))
    return out
def rosters(t):
    t=wt.strip(t); out=[]
    for s,tb in wt.tables(t):
        rows=re.split(r'\n\|-',tb)
        hd=[m.group(1).strip() for m in re.finditer(r'\n==+(.*?)==+',t[:s])]; h=re.sub(r'\[\[[^\]|]*\|([^\]]*)\]\]',r'\1',hd[-1]) if hd else ''
        if not re.search(r'(?i)majority',tb[:400]): continue
        cs=[]
        for r in rows[1:]:
            for c in re.split(r'\n\|(?!\})',r):
                i=items(c)
                if i: cs.append(i)
        if len(cs)>=2: out.append((h,cs))
    return out
