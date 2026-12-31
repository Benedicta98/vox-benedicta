#!/usr/bin/env python3
# usage: fetch_wiki.py <rawdir> <titles.txt> ; batches titles (10 per request) through the MediaWiki API, slow and polite; one JSON per requested title
import sys,os,json,time,hashlib,subprocess,urllib.parse
out,tf=sys.argv[1:3]; UA='GPS-data-builder/2.0 (open-source political simulation; data tool)'
os.makedirs(out+'/wikipedia',exist_ok=True); log=out+'/downloads.jsonl'
fn=lambda t:t.replace(' ','_').replace('/','_')+'.json'
T=[l.strip() for l in open(tf,encoding='utf8') if l.strip() and l[0]!='#']
todo=[t for t in T if not os.path.exists(f'{out}/wikipedia/{fn(t)}')]
while todo:
    b=todo[:14]; todo=todo[14:]
    url='https://en.wikipedia.org/w/api.php?'+urllib.parse.urlencode({'action':'query','prop':'revisions','rvprop':'ids|timestamp|content','rvslots':'main','redirects':1,'format':'json','formatversion':2,'maxlag':5,'titles':'|'.join(b)})
    for i in range(60):
        r=subprocess.run(['curl','-sS','--compressed','-A',UA,'-D','/dev/stderr','-w','\n%{http_code}',url],capture_output=True); body,code=r.stdout.rsplit(b'\n',1)
        if code==b'200':break
        ra=[l.split(b':')[1].strip() for l in r.stderr.lower().splitlines() if l.startswith(b'retry-after')]
        w=(int(ra[0]) if ra and ra[0].isdigit() else 10)+4+2*min(i,8); print('HTTP',code.decode(),'retry-after',ra,'wait',w,flush=True); time.sleep(w)
    else: sys.exit('gave up')
    q=json.loads(body)['query']; m={x['from']:x['to'] for x in q.get('normalized',[])}; rd={x['from']:x['to'] for x in q.get('redirects',[])}; pg={p['title']:p for p in q['pages']}
    for t in b:
        k=m.get(t,t); k=rd.get(k,k); p=pg.get(k)
        if not p or 'revisions' not in p: print('MISSING',t,k,p and p.get('missing')); 
        if p and 'revisions' in p or p and p.get('missing'):
            rv=p.get('revisions',[{}])[0]
            d={'requested':t,'title':p['title'],'revid':rv.get('revid'),'timestamp':rv.get('timestamp'),'content':rv.get('slots',{}).get('main',{}).get('content','')}
            s=json.dumps(d,ensure_ascii=False,sort_keys=True).encode(); open(f'{out}/wikipedia/{fn(t)}','wb').write(s)
            open(log,'a').write(json.dumps({'file':'wikipedia/'+fn(t),'url':f"https://en.wikipedia.org/w/index.php?title={urllib.parse.quote(p['title'].replace(' ','_'))}&oldid={rv.get('revid')}",'date':'2026-12-30','size':len(s),'sha256':hashlib.sha256(s).hexdigest(),'licence':'CC BY-SA 4.0'})+'\n')
            print(t,'->',p['title'],rv.get('revid'),len(d['content']),flush=True)
        else: todo.append(t)   # continuation needed
    time.sleep(6)
