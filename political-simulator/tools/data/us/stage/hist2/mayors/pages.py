"""Batch page store: tmp/hist2/mayors/<store>.json {pages:{title:{revid,ts,text}},redir:{from:to},missing:[...]}"""
from net import *
def load(store):
    f=TMP+f'/{store}.json'
    return json.load(open(f)) if os.path.exists(f) else {'pages':{},'redir':{},'missing':[]}
def resolve(S,t):
    for _ in range(4):
        if t in S['pages']: return t
        if t not in S['redir']: return None
        t=S['redir'][t]
    return t if t in S['pages'] else None
def fetch(store,titles,section=None,n=50):
    S=load(store); miss=set(S['missing'])
    todo=[t for t in dict.fromkeys(titles) if t and t not in miss and resolve(S,t) is None and '|' not in t and '#' not in t]
    print(store,'have',len(S['pages']),'to fetch',len(todo),flush=True)
    for i,c in enumerate(chunks(todo,n)):
        p={'action':'query','prop':'revisions','rvprop':'content|timestamp|ids','rvslots':'main','redirects':'1','titles':'|'.join(c)}
        if section is not None: p['rvsection']=str(section)
        cont={}
        while 1:
            d=api({**p,**cont},store)
            if 'query' not in d: print('no query',str(d)[:300]); break
            q=d['query']
            for x in q.get('normalized',[])+q.get('redirects',[]): S['redir'][x['from']]=x['to']
            for x in q['pages']:
                if x.get('missing') or x.get('invalid'): miss.add(x['title'])
                elif x.get('revisions'):
                    r=x['revisions'][0]; S['pages'][x['title']]={'revid':r['revid'],'ts':r['timestamp'],'text':r['slots']['main'].get('content','')}
            if 'continue' not in d: break
            cont=d['continue']
        for t in c:
            if resolve(S,t) is None: miss.add(t)
        if i%10==9: print(store,i+1,'batches',len(S['pages']),flush=True)
    S['missing']=sorted(miss); json.dump(S,open(TMP+f'/{store}.json','w'),ensure_ascii=False)
    print(store,'done',len(S['pages']),'missing',len(miss),flush=True); return S
