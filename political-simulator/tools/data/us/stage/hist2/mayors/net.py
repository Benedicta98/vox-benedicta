"""Cached, polite fetcher (one request at a time, >=1.3 s apart, honours Retry-After). Every download is logged with URL, time, size, sha256."""
import os,sys,json,time,hashlib,urllib.request,urllib.parse,urllib.error,gzip
U='/tmp/claude-0/s/897627055868/scratchpad/us'; RAW=U+'/raw/hist2/mayors'; TMP=U+'/tmp/hist2/mayors'
UA='GPS-data-builder/2.0 (open-source political simulation; data tool)'
_last=[0.0]; GAP=float(os.environ.get('GAP','1.3'))
def get(url,name,data=None,tries=12):
    d=name.split('/')[0]; os.makedirs(RAW+'/'+d,exist_ok=True); f=RAW+'/'+name+'.gz'
    if os.path.exists(f): return gzip.open(f,'rb').read()
    body=urllib.parse.urlencode(data).encode() if data else None
    for i in range(tries):
        w=_last[0]+GAP-time.time()
        if w>0: time.sleep(w)
        try:
            r=urllib.request.urlopen(urllib.request.Request(url,data=body,headers={'User-Agent':UA,'Accept-Encoding':'gzip'}),timeout=90)
            b=r.read(); _last[0]=time.time()
            if r.headers.get('Content-Encoding')=='gzip': b=gzip.decompress(b)
            if b[:300].find(b'"error"')>=0 and b.find(b'maxlag')>=0: time.sleep(10); continue
            if b.startswith(b'{"error"') and i<4: print('api error',b[:200],file=sys.stderr,flush=True); time.sleep(20*(i+1)); continue
            if 'sparql' in name and not b.rstrip().endswith(b'}'): print('truncated',file=sys.stderr,flush=True); raise SystemExit('truncated sparql result: '+url[:200])
            with open(f+'.t','wb') as h: h.write(gzip.compress(b,6,mtime=0))
            os.rename(f+'.t',f)
            with open(RAW+'/downloads.jsonl','a') as h: h.write(json.dumps({'file':name+'.gz','url':url,'post':data and {k:v[:3000] for k,v in data.items()},'date':time.strftime('%Y-%m-%dT%H:%M:%SZ',time.gmtime()),'bytes':len(b),'sha256':hashlib.sha256(b).hexdigest()})+'\n')
            return b
        except urllib.error.HTTPError as e:
            _last[0]=time.time(); ra=e.headers.get('retry-after')
            if e.code in (429,500,502,503,504) and i<tries-1:
                s=min(300,int(ra)+2 if ra and ra.isdigit() else 15*(i+1)); print('HTTP',e.code,'wait',s,file=sys.stderr,flush=True); time.sleep(s); continue
            raise
        except (OSError,EOFError) as e:
            _last[0]=time.time()
            if i<tries-1: print('net',e,file=sys.stderr,flush=True); time.sleep(10*(i+1)); continue
            raise
def key(s): return hashlib.sha1(s.encode()).hexdigest()[:16]
def api(params,kind):
    p={'format':'json','formatversion':'2',**params}; q=urllib.parse.urlencode(sorted(p.items()))
    return json.loads(get('https://en.wikipedia.org/w/api.php',kind+'/'+key(q),data=p))
def sparql(q,kind='sparql'):
    d=json.loads(get('https://query.wikidata.org/sparql?format=json&query='+urllib.parse.quote(q),kind+'/'+key(q)))
    o=[]
    for b in d['results']['bindings']:
        r={}
        for k,v in b.items():
            x=v['value']
            if v['type']=='uri' and '/entity/' in x: x=x.rsplit('/',1)[1]
            r[k]=x
        o.append(r)
    return o
def chunks(l,n): return [l[i:i+n] for i in range(0,len(l),n)]
