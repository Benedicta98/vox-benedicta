"""Infobox of the dated city-article revisions -> tmp/hist2/mayors/snap_terms.json {geoid|day:{name,link,party,ref}} (snaps.json = start day + 30, snaps_a.json = start day, snaps_c.json = start day + 130)"""
import sys; sys.path.insert(0,sys.argv[1])
from net import *; from wikiparse import *; from s05_parse_lists import nameof,okname
import collections
vac={}
import csv
base={b['item']:b.get('enwiki','') for b in json.load(open(U+'/stage/local-officials/_wd_base.json'))}; base['Q6966932']='Nashville, Tennessee'
bt={r['geoid']:base.get(r['qid'],'') for r in csv.DictReader(open(U+'/stage/local-officials/_universe_step1.csv'))}
W=lambda t:set(re.findall(r'[a-z]{3,}',re.sub(r',.*','',t).lower()))-{'township','city','town','charter'}
def read(k,s):
    """(term or None, reason)"""
    if not s.get('text'): return None,'no revision'
    if not W(bt[k[:7]])&W(s['title']): print('other place',bt[k[:7]],s['title']); return None,'article of another place'
    b=infobox(strip(s['text']),True)
    if not b: return None,'no infobox'
    v=''
    for i in ('','1','2','3','4','5'):
        t=plain(clean(b.get('leader_title'+i,''))); n=b.get('leader_name'+i,'')
        if n.strip() and re.search(r'\b(mayor|supervisor|village president|town president|council president|mayor-president|metro mayor)\b',t,re.I) and not re.search(r'vice|deputy|pro[ -]?tem|manager|council members|council$',t,re.I): v=n; break
    if not v: v=b.get('mayor','')
    if not v and re.search(r'mayor|supervisor',plain(clean(b.get('leader_type',''))),re.I): v=b.get('leader','')
    if not v:
        # the council is listed in one cell and the mayor is marked in it
        for i in ('','1','2','3','4','5'):
            if not re.search(r'council|commission|board|member',plain(clean(b.get('leader_title'+i,'council' if i=='' else ''))),re.I): continue
            for q in re.split(r' ; |\n|\*',clean(b.get('leader_name'+i,''))):
                t=plain(q)
                if re.search(r'\bmayor\b',t,re.I) and not re.search(r'pro[ -]?tem|vice|deputy|former|mayor[- ]elect',t,re.I):
                    v=re.sub(r'\[\[(?:List of mayors[^|\]]*\|)?Mayors?(?:\|Mayors?)?\]\]','',q); v=re.sub(r'\(\s*(?:Mayor)?\s*\)|\bMayor\b\s*:?|^[\s:,–-]+|[\s:,–-]+$','',v); break
            if v: break
    if not v.strip():                                     # {{collapsible list | 1 = [[Mayor]] Name | 2 = ...}}
        m=re.search(r'\n\s*\|\s*1\s*=\s*\[?\[?Mayor\]?\]?:? +([^\n]+)',s['text']); v=m.group(1) if m else ''
    if not v.strip(): return None,'no mayor named'
    raw=clean(v); q=re.split(r' ; |\n|<br',raw)[0]; q=re.sub(r'\(.*|ref name=.*','',q) if 'ref name=' in q else q; nm,ln=nameof(q); nm=re.sub(r' (January|February|September|October|November|December)$','',nm) if re.search(re.escape(nm)+r' \d',plain(q)) else nm; nm=re.sub(r'^(Mayor|Honorable|Hon\.?|Dr\.?) ','',nm).strip()
    if re.search(r'vacant',q,re.I): vac[k]=f"{s['title']}@{s['revid']} ({s['ts'][:10]})"
    if not okname(nm): return None,'unreadable: '+q[:60]
    te=''
    m=re.search(r'term (?:ends|expires|ending|expired|ended|end|through)(?: on| in)? ((?:[A-Z][a-z]+ )?(?:\d{1,2}, )?\d{4})',plain(re.sub(r'<[^>]*>',' ',v)),re.I)
    if m: te=iso_(m.group(1))
    return {'name':nm,'link':ln,'party':party(raw),'acting':bool(re.search(r'acting|interim',raw,re.I)),'ref':f"{s['title']}@{s['revid']}",'date':s['ts'][:10],'kind':s['kind'],'term_end':te},''
MO='January February March April May June July August September October November December'.split()
def iso_(x):
    m=re.match(r'(?:([A-Z][a-z]+) )?(?:(\d{1,2}), )?(\d{4})',x)
    return m.group(3)+(f"-{MO.index(m.group(1))+1:02d}" if m.group(1) in MO else '')+(f"-{int(m.group(2)):02d}" if m.group(2) else '')
if __name__=='__main__':
    for w in ('','_a','_c','_d'):
        f=TMP+f'/snaps{w}.json'
        if not os.path.exists(f): continue
        S=json.load(open(f)); out={}; vac={}; no=collections.Counter()
        for k,s in S.items():
            t,why=read(k,s)
            if t: out[k]=t
            else: no[why.split(':')[0]]+=1
        json.dump(out,open(TMP+f'/snap_terms{w}.json','w'),indent=0,ensure_ascii=False); json.dump(vac,open(TMP+f'/snap_vacant{w}.json','w'),indent=0); print(w or 'b',len(S),len(out),dict(no))
