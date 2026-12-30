"""Shared helpers: parse {{Infobox settlement}} / {{Infobox U.S. county}} parameters from wikitext (used by p09 and p17)."""
import re
def infobox(t):
    m=re.search(r'\{\{\s*Infobox (settlement|U\.S\. county|city|town)',t,re.I)
    if not m: return None
    i=m.start(); depth=0; j=i
    while j<len(t):
        if t.startswith('{{',j): depth+=1; j+=2; continue
        if t.startswith('}}',j):
            depth-=1; j+=2
            if depth==0: break
            continue
        j+=1
    body=t[i+2:j-2]
    # split on top-level pipes
    parts=[];cur=[];d1=d2=0;k=0
    while k<len(body):
        two=body[k:k+2]
        if two=='{{': d1+=1;cur.append(two);k+=2;continue
        if two=='}}': d1-=1;cur.append(two);k+=2;continue
        if two=='[[': d2+=1;cur.append(two);k+=2;continue
        if two==']]': d2-=1;cur.append(two);k+=2;continue
        c=body[k]
        if c=='|' and d1==0 and d2==0: parts.append(''.join(cur));cur=[]
        else: cur.append(c)
        k+=1
    parts.append(''.join(cur))
    out={}
    for p in parts[1:]:
        if '=' in p:
            a,b=p.split('=',1); out[a.strip().lower()]=b.strip()
    return out
def strip_refs(s):
    s=re.sub(r'<ref[^>]*?/>','',s); s=re.sub(r'<ref.*?</ref>','',s,flags=re.S); s=re.sub(r'<!--.*?-->','',s,flags=re.S); return s
PARTY=[(r'Democratic[ –-]Farmer[ –-]Labor|\bDFL\b','Democratic (DFL)'),(r'Democratic Party|\(\s*D\s*\)|\|D\]\]|\{\{\s*(?:Party stripe|party color)?[^}]*Democratic',"Democratic"),(r'Republican Party|\(\s*R\s*\)|\|R\]\]','Republican'),(r'Independent politician|Independent \(politician\)|\(\s*I\s*\)|\|I\]\]','Independent'),(r'Non-?partisan|\(\s*NP?\s*\)','Nonpartisan'),(r'Working Families','Working Families'),(r'Libertarian Party|\(\s*L\s*\)','Libertarian'),(r'Green Party|\(\s*G\s*\)','Green')]
def party_in(s):
    for pat,name in PARTY:
        if re.search(pat,s): return name
    return ''
def clean(s):
    s=strip_refs(s)
    s=re.sub(r'\{\{\s*(?:small|nowrap|nobr|nobold|smaller)\s*\|([^{}]*)\}\}',r'\1',s,flags=re.I)
    s=re.sub(r'\[\[(?:[^\]|]*\|)?([^\]]*)\]\]',r'\1',s)
    s=re.sub(r'\{\{[^{}]*\}\}','',s); s=re.sub(r'\{\{[^{}]*\}\}','',s)
    s=re.sub(r"'''?",'',s); s=re.sub(r'<br\s*/?>',' ; ',s); s=re.sub(r'<[^>]+>','',s); s=s.replace('&nbsp;',' ')
    return re.sub(r'\s+',' ',s).strip(' ;,')
def person(s):
    s0=strip_refs(s); p=party_in(s0)
    n=clean(s0); n=re.sub(r'\s*\((?:[^()]*)\)\s*',' ',n).strip(' ;,–-')
    n=re.split(r' ; |,| – | since | \(',n)[0].strip()
    return n,p
def members(s):
    s=strip_refs(s)
    m=re.search(r'\{\{\s*(?:plain ?list|unbulleted list|ubl|collapsible list|hlist|flatlist)',s,re.I)
    items=[]
    if '\n*' in s or s.lstrip().startswith('*'): items=[x for x in re.findall(r'(?m)^\*+\s*(.+)$',s)]
    elif m and '|' in s:
        inner=s[m.end():]; items=[x for x in re.split(r'\|',re.sub(r'\[\[([^\]|]*)\|([^\]]*)\]\]',r'[[\2]]',inner)) if x.strip() and '=' not in x.split('[[')[0]]
    elif '<br' in s: items=[x for x in re.split(r'<br\s*/?>',s) if x.strip()]
    items=[clean(x) for x in items]; items=[x for x in items if x and not re.match(r'(?i)^(title|bullets|framestyle|expand|list_style|class|style|indent)\b',x)]
    return items
