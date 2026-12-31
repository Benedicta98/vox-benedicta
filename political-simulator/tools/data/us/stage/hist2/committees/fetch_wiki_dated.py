#!/usr/bin/env python3
"""Revision lists of the committee pages (ids and timestamps back to 2008-12), then the last revision on or before each start day, fetched in batches.
usage: fetch_wiki_dated.py <outdir> <titles.txt> <date> [...]   (dates newest first or not; files as fetch_wiki.py writes them)"""
import sys,json,os,importlib.util
here=os.path.dirname(os.path.abspath(__file__)); days=sorted(sys.argv[3:]); sys.argv=sys.argv[:3]
s=importlib.util.spec_from_file_location('fw',os.path.join(here,'fetch_wiki.py')); fw=importlib.util.module_from_spec(s); s.loader.exec_module(fw)
out=fw.out; rd=os.path.join(out,'revlists'); os.makedirs(rd,exist_ok=True); want=[]
for t in fw.titles:
    if all(os.path.exists(os.path.join(out,fw.path(t,d))) for d in days): continue
    p=os.path.join(rd,fw.path(t,'revs'))
    if not os.path.exists(p):
        revs=[]; cont={}
        while True:
            j=fw.get(prop='revisions',rvprop='ids|timestamp',rvlimit='500',titles=t,rvstart=days[-1]+'T23:59:59Z',rvdir='older',**cont)
            pg=j['query']['pages'][0]; revs+=[[r['revid'],r['timestamp']] for r in pg.get('revisions',[])]
            if 'continue' not in j or (revs and revs[-1][1][:10]<=days[0]): break
            cont=j['continue']
        json.dump(dict(title=pg['title'],revs=revs),open(p,'w')); print('list',t,len(revs),flush=True)
    r=json.load(open(p))
    for d in days:
        if os.path.exists(os.path.join(out,fw.path(t,d))): continue
        x=[v for v in r['revs'] if v[1][:10]<=d]
        if x: want.append((x[0][0],t,d,r['title']))
        else: fw.save(t,d,r['title'],None)
for k in range(0,len(want),15):
    W=want[k:k+15]; got={}; cont={}
    while True:
        j=fw.get(prop='revisions',rvprop='ids|timestamp|content',rvslots='main',revids='|'.join(sorted({str(w[0]) for w in W})),**cont)
        for pg in j['query'].get('pages',[]):
            for r in pg.get('revisions',[]):
                if 'slots' in r: got[r['revid']]=r
        if 'continue' not in j: break
        cont=j['continue']
    for i,t,d,ti in W:
        if i in got: fw.save(t,d,ti,got[i])
        else: print('MISSING',t,d,i,flush=True)
