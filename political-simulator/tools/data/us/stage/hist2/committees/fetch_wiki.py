#!/usr/bin/env python3
"""Fetch pages from English Wikipedia: the current revision (batched) or the last revision on or before a given day.
Honours Retry-After; one request at a time.   usage: fetch_wiki.py <outdir> <titles.txt> <date|now> [...]"""
import sys,json,time,urllib.request,urllib.parse,urllib.error,os,hashlib,re
UA='GPS-data-builder/2.0 (open-source political simulation; data tool)'
out,titles=sys.argv[1],[l.strip() for l in open(sys.argv[2]) if l.strip()]
os.makedirs(out,exist_ok=True); man=os.path.join(out,'manifest.jsonl')
def get(**p):
    p.update(format='json',formatversion='2',action='query',redirects='1')
    u='https://en.wikipedia.org/w/api.php?'+urllib.parse.urlencode(p)
    for i in range(80):
        try:
            time.sleep(1.5); return json.load(urllib.request.urlopen(urllib.request.Request(u,headers={'User-Agent':UA}),timeout=60))
        except urllib.error.HTTPError as e:
            if e.code not in(429,503): raise
            time.sleep(min(30,int(e.headers.get('retry-after') or 5)+1+i%4))
    raise SystemExit('gave up')
def path(t,d): return re.sub(r'[^\w.-]','_',t)+'@'+d+'.json'
def save(t,d,title,r):
    fn=path(t,d); rec=dict(requested=t,asof=d,title=title,missing=r is None)
    if r: rec.update(revid=r['revid'],timestamp=r['timestamp'],content=r['slots']['main']['content'])
    b=json.dumps(rec,ensure_ascii=False,indent=0).encode(); open(os.path.join(out,fn),'wb').write(b)
    open(man,'a').write(json.dumps(dict(file=fn,title=title,asof=d,revid=rec.get('revid'),timestamp=rec.get('timestamp'),url=f"https://en.wikipedia.org/w/index.php?oldid={rec.get('revid')}",date='2026-12-31',size=len(b),sha256=hashlib.sha256(b).hexdigest(),licence='CC BY-SA 4.0'))+'\n')
    print(d,t,'->',title,rec.get('timestamp'),len(rec.get('content','')),flush=True)
for d in sys.argv[3:]:
    todo=[t for t in titles if not os.path.exists(os.path.join(out,path(t,d)))]
    if d=='now':
        for k in range(0,len(todo),12):
            T=todo[k:k+12]; cont={}; pages={}; step={}
            while True:
                j=get(prop='revisions',rvprop='ids|timestamp|content',rvslots='main',titles='|'.join(T),**cont); q=j['query']
                for x in q.get('normalized',[])+q.get('redirects',[]): step[x['from']]=x['to']
                for p in q['pages']:
                    if p.get('revisions') or p.get('missing'): pages[p['title']]=(p.get('revisions') or [None])[0]
                if 'continue' not in j: break
                cont=j['continue']
            for t in T:
                c=t
                for _ in range(5): c=step.get(c,c)
                save(t,d,c,pages.get(c))
    else:
        for t in todo:
            q=get(prop='revisions',rvprop='ids|timestamp|content',rvslots='main',rvlimit='1',titles=t,rvstart=d+'T23:59:59Z',rvdir='older')['query']['pages'][0]
            save(t,d,q['title'],(q.get('revisions') or [None])[0])
