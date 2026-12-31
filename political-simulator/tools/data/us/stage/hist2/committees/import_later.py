#!/usr/bin/env python3
"""Take over the later page revisions the verifier downloaded (2009: up to 15 April; 2017: up to 31 March; 2021 Senate: last of 2020) as raw files with a manifest.
usage: import_later.py <us root>    (source tmp/hist2/verify-federal/later/<page>@<limit>.json -> raw/hist2/wikipedia/committees/later/)"""
import sys,os,json,hashlib,shutil
U=sys.argv[1]; A=U+'/tmp/hist2/verify-federal/later/'; B=U+'/raw/hist2/wikipedia/committees/later/'; os.makedirs(B,exist_ok=True); out=[]
for f in sorted(os.listdir(A)):
    if '@' not in f: continue
    if not os.path.exists(B+f): shutil.copyfile(A+f,B+f)
    b=open(B+f,'rb').read(); j=json.loads(b); t=f.split('@')[0].replace('__',', ').replace('_',' ')
    out.append(dict(file='later/'+f,title=t,revid=j['rev'],timestamp=j['ts'],url=f"https://en.wikipedia.org/w/index.php?oldid={j['rev']}",date='2026-12-31',size=len(b),sha256=hashlib.sha256(b).hexdigest(),licence='CC BY-SA 4.0'))
# lead sections of the holders' articles that settle a post (dates of the committee post only are used)
b=json.load(open(U+'/tmp/hist2/verify-federal/bios.json'))['pages']; bio=[]
X=json.load(open(U+'/tmp/hist2/fix/extra.json')) if os.path.exists(U+'/tmp/hist2/fix/extra.json') else {}
b.update({k:dict(rev=v['revid'],t=v['text']) for k,v in X.items() if k=='Mark DeSaulnier'})
for n in ('Richard Shelby','Roy Blunt','Tom Udall','Jon Tester','Pat Roberts','Mark DeSaulnier'):
    if n not in b: print('missing',n); continue
    f='bio_'+n.replace(' ','_')+'.wiki'
    open(B+f,'w').write(b[n]['t']); c=open(B+f,'rb').read(); bio.append(dict(id=n.replace(' ','_'),file='later/'+f,revid=b[n]['rev'],url=f"https://en.wikipedia.org/w/index.php?oldid={b[n]['rev']}",date='2026-12-31',size=len(c),sha256=hashlib.sha256(c).hexdigest(),licence='CC BY-SA 4.0'))
open(B+'manifest_bio.jsonl','w').write(''.join(json.dumps(x)+'\n' for x in bio))
open(B+'manifest.jsonl','w').write(''.join(json.dumps(x)+'\n' for x in out)); print(len(out))
