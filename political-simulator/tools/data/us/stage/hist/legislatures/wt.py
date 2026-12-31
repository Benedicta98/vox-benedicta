"""Small wikitext helpers: balanced template stripping, wikitable -> grid with row/col spans, seat-count parsing."""
import re
def strip_balanced(t, start_re, repl):
    out=[]; i=0
    for m in iter(lambda: re.compile(start_re,re.I).search(t,i), None):
        out.append(t[i:m.start()]); d=0; k=m.start()
        while k<len(t):
            if t.startswith('{{',k): d+=1; k+=2; continue
            if t.startswith('}}',k):
                d-=1; k+=2
                if d==0: break
                continue
            k+=1
        out.append(repl(t[m.start():k])); i=k
    out.append(t[i:]); return ''.join(out)
def notes_out(t):
    """removes refs/comments; replaces notes by a marker with an index into the returned list"""
    t=re.sub(r'<!--.*?-->','',t,flags=re.S); t=re.sub(r'<ref[^>/]*/>','',t); t=re.sub(r'<ref[^>]*>.*?</ref>','',t,flags=re.S|re.I)
    N=[]
    def f(x): N.append(x); return f'\x01{len(N)-1}\x02'
    t=strip_balanced(t,r'\{\{\s*(?:efn|refn|NoteTag|notetag|note)\b',f); return t,N
def tables(t):
    """list of (start offset, table source) for top-level {| ... |}"""
    out=[]; d=0; st=0
    for m in re.finditer(r'^[ :]*\{\||^[ ]*\|\}(?!\})',t,re.M):
        if '{|' in m.group(): 
            if d==0: st=m.start()
            d+=1
        elif d: 
            d-=1
            if d==0: out.append((st,t[st:m.end()]))
    return out
def cells_of(line, sep):
    """split a row line at || or !! outside links/templates"""
    out=[]; cur=''; d=0; i=0
    while i<len(line):
        two=line[i:i+2]
        if two in ('[[','{{'): d+=1; cur+=two; i+=2; continue
        if two in (']]','}}'): d=max(0,d-1); cur+=two; i+=2; continue
        if d==0 and (two=='||' or (sep=='!' and two=='!!')): out.append(cur); cur=''; i+=2; continue
        cur+=line[i]; i+=1
    out.append(cur); return out
def split_attr(c):
    d=0; i=0
    while i<len(c):
        two=c[i:i+2]
        if two in ('[[','{{'): d+=1; i+=2; continue
        if two in (']]','}}'): d-=1; i+=2; continue
        if c[i]=='|' and d==0: return c[:i],c[i+1:]
        i+=1
    return '',c
def grid(src):
    """rows of (text, attr) with spans expanded; attr holds the shading template"""
    rows=[]; cur=None; d=0
    for ln in src.split('\n')[1:]:
        s=ln.strip()
        if d<=0 and s.startswith('|}') : break
        if d<=0 and s.startswith('|-'): rows.append([]); cur=rows[-1]; continue
        if d<=0 and s.startswith('|+'): continue
        if d<=0 and s[:1] in '|!' and s and not s.startswith('|}}'):
            if cur is None: rows.append([]); cur=rows[-1]
            for c in cells_of(s[1:],s[0]): cur.append(c)
        elif cur: cur[-1]+='\n'+ln
        d=max(0,d+s.count('{{')-s.count('}}'))
    out=[]; carry={}
    for r in rows:
        if not r: continue
        o=[]; c=0; q=list(r)
        while q or c in carry:
            if c in carry:
                n,v=carry[c]; o.append(v); 
                if n>1: carry[c]=(n-1,v)
                else: del carry[c]
                c+=1; continue
            a,x=split_attr(q.pop(0)); rs=re.search(r'rowspan\s*=\s*"?\s*(\d+)',a,re.I); cs=re.search(r'colspan\s*=\s*"?\s*(\d+)',a,re.I)
            v=(x.strip(),a.strip()); rs=int(rs[1]) if rs else 1; cs=int(cs[1]) if cs else 1
            for _ in range(cs):
                o.append(v)
                if rs>1: carry[c]=(rs-1,v)
                c+=1
        # spans to the right of the last own cell
        for k in sorted(k for k in carry if k>=c):
            while len(o)<k: o.append(('',''))
            n,v=carry[k]; o.append(v)
            if n>1: carry[k]=(n-1,v)
            else: del carry[k]
        out.append(o)
    return out
def plain(x):
    x=re.sub(r'\x01\d+\x02','',x); x=re.sub(r'\{\{\s*(?:sort|#invoke:sort\|sort)\s*\|[^|{}]*\|','',x)
    x=re.sub(r"\{\{\s*(?:small|nowrap|abbr)\s*\|([^{}|]*)[^{}]*\}\}",r'\1',x); x=re.sub(r'\[\[(?:[^\]|]*\|)?([^\]]*)\]\]',r'\1',x)
    x=re.sub(r'<br\s*/?>',' ',x,flags=re.I); x=re.sub(r'<[^>]*>','',x); return x.replace("'''",'').replace('&nbsp;',' ').replace('\u2013','-').replace('&ndash;','-').strip()
def ns(x): return [int(k) for k in re.findall(r'\x01(\d+)\x02',x)]
