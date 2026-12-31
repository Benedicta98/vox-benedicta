#!/usr/bin/env python3
# usage: fetch.py <outdir>   ; idempotent: skips files that exist; log -> <outdir>/downloads.jsonl
import sys,os,json,time,hashlib,subprocess,urllib.parse
out=sys.argv[1]; UA='GPS-data-builder/2.0 (open-source political simulation; data tool)'
os.makedirs(out,exist_ok=True); log=os.path.join(out,'downloads.jsonl')
def get(url,rel,lic,wait=1.0,enc=False):
    p=os.path.join(out,rel); 
    if os.path.exists(p): return True
    os.makedirs(os.path.dirname(p),exist_ok=True)
    for i in range(6):
        r=subprocess.run(['curl','-sS','-L','--compressed','-A',UA,'-o',p+'.part','-w','%{http_code}',url],capture_output=True,text=True); time.sleep(wait)
        if r.stdout=='200': break
        if r.stdout in('429','503','500','502'): time.sleep(8*(i+1)); continue
        print('FAIL',r.stdout,url,r.stderr.strip()[:120]); 
        if os.path.exists(p+'.part'): os.remove(p+'.part')
        return False
    else: print('GAVE UP',url); return False
    os.rename(p+'.part',p); b=open(p,'rb').read()
    open(log,'a').write(json.dumps({'file':rel,'url':url,'date':'2026-12-30','size':len(b),'sha256':hashlib.sha256(b).hexdigest(),'licence':lic})+'\n'); return True
def wiki(titles):
    for t in titles:
        rel='wikipedia/'+t.replace(' ','_').replace('/','_')+'.json'
        q=urllib.parse.urlencode({'action':'query','prop':'revisions','rvprop':'ids|timestamp|content','rvslots':'main','redirects':1,'format':'json','formatversion':2,'titles':t})
        get('https://en.wikipedia.org/w/api.php?'+q,rel,'CC BY-SA 4.0',1.5)
        try:
            pg=json.load(open(os.path.join(out,rel)))['query']['pages'][0]
            print(t,'->',pg['title'],pg.get('missing'),pg['revisions'][0]['revid'] if 'revisions' in pg else None, len(pg['revisions'][0]['slots']['main']['content']) if 'revisions' in pg else 0)
        except Exception as e: print('ERR',t,e)
for l in open(sys.argv[2]):
    l=l.rstrip('\n')
    if not l or l[0]=='#': continue
    k,*a=l.split('\t')
    if k=='w': wiki([a[0]])
    else:
        ok=get(a[0],a[1],'US government work'); print(a[1],ok)
