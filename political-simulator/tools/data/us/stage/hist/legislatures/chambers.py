"""python3 -I chambers.py <scripts dir> <wikipedia/chambers dir> : infobox political groups of each dated chamber page -> json lines"""
import sys,re,json,glob; sys.path.insert(0,sys.argv[1]); import wt
def party(s):
    q=s.lower()
    if 'vacan' in q: return 'vacant'
    if re.search(r'independent\s+democrat|independence',q): return re.search(r'independent\s+democrat\w*|independence',s,re.I)[0]
    if 'progressive' in q and 'new' not in q: return 'Progressive'
    for k,v in (('new progressive','PNP'),('pnp','PNP'),('popular democratic','PPD'),('ppd','PPD'),('puerto rican independence','PIP'),('citizens','MVC'),('mvc','MVC'),('project dignity','PD'),('dignity','PD')):
        if k in q: return v
    m=re.fullmatch(r'\W*(pip|pd|npp|pdp|write-in|ind)\W*',q)   # Puerto Rico: bare abbreviations
    if m: return {'pip':'PIP','pd':'PD','npp':'PNP','pdp':'PPD','write-in':'Independent','ind':'Independent'}[m[1]]
    if re.search(r'democrat|dfl|farmer',q): return 'D'
    if 'republican' in q: return 'R'
    for k in ('libertarian','independent','non-partisan','nonpartisan','nonaffiliated','unaffiliated','green','conservative','no party','caucusing'):
        if k in q: return k.capitalize()
    return '?'+s[:40]
for p in sorted(glob.glob(sys.argv[2]+'/*.wikitext')):
    m=json.load(open(p.replace('.wikitext','.meta.json'))); t,N=wt.notes_out(open(p).read())
    b=re.search(r'\{\{\s*Infobox',t,re.I)
    if not b: print(json.dumps(dict(title=m['asked'],wanted=m['wanted'],ts=m['timestamp'],revid=m['revid'],err='no infobox'))); continue
    box=wt.strip_balanced(t[b.start():],r'\{\{\s*Infobox',lambda x:'\x00'+x+'\x00').split('\x00')[1]
    # parameters at depth 1
    par={}; d=0; k=0; cur=''; box=box[2:-2]
    L=[]
    while k<len(box):
        two=box[k:k+2]
        if two in('{{','[['): d+=1; cur+=two; k+=2; continue
        if two in('}}',']]'): d-=1; cur+=two; k+=2; continue
        if box[k]=='|' and d==0: L.append(cur); cur=''
        else: cur+=box[k]
        k+=1
    L.append(cur)
    for x in L:
        if '=' in x: a,v=x.split('=',1); par[a.strip()]=v.strip()
    gr=[]; sec=''
    for f in ('political_groups1','political_groups'):
        if par.get(f):
            g=par[f]; g=re.sub(r'\{\{\s*legend\s*\|[^{}|]*\|([^{}]*)\}\}',lambda m:m[1]+'\n',g) if 'Puerto' in m['asked'] else g; g=re.sub(r'\{\{\s*(?:[Cc]olor ?box|[Ll]egend2?|[Pp]arty color cell|[Pp]arty color)\s*\|([^{}|]*)\|?((?:[^{}]|\{\{[^{}]*\}\})*)\}\}',lambda m:' '+m[2]+' ',g); g=re.sub(r'\{\{\s*(?:nowrap|small|nobold|ubl|plainlist|unbulleted list)\s*\|?','',g,flags=re.I); g=re.sub(r'\{\{\s*[Pp]arty color\|[^}]*\}\}','',g)
            for ln in re.split(r'\n|<br\s*/?>|\*',g):
                x=wt.plain(ln).replace('{','').replace('}','').strip(' |')
                if not x: continue
                q=re.search(r'\(\s*(\d+)\s*(?:seats?|members?)?\s*\)',x)
                if q and re.search('[A-Za-z]',x[:q.start()]): gr.append((sec,party(re.sub(r'border\s*=\s*\w+|#\w{6}','',x[:q.start()])),int(q[1]),x[:80]))
                elif re.search('[A-Za-z]',x): sec=re.sub(r'[^A-Za-z ()0-9-]','',x)[:50].strip()
            break
    # a bold heading 'Vacant (n)' repeated by its own line below it is one figure, not two
    v=[i for i,x in enumerate(gr) if x[1]=='vacant']
    if len(v)==2 and gr[v[0]][2]==gr[v[1]][2] and re.search(r"'''\s*Vacant\s*\(\d+\)\s*'''",par.get('political_groups1') or par.get('political_groups') or ''): del gr[v[0]]
    tot={}; 
    # group lines whose members are repeated as sub-lines are visible in 'groups'; totals are checked against the chamber size later
    for s,pn,n,_ in gr: tot[pn]=tot.get(pn,0)+n
    print(json.dumps(dict(title=m['asked'],wanted=m['wanted'],ts=m['timestamp'],revid=m['revid'],members=wt.plain(par.get('members',''))[:60],tot=tot,sum=sum(tot.values()),groups=gr),ensure_ascii=False))
