import sys,re,json,hashlib; sys.path.insert(0,sys.argv[1]); import wt
W=sys.argv[2]
for t in sys.argv[3:]:
    r=[json.loads(l) for l in open(W+'/_index.jsonl') if json.loads(l)['asked']==t or json.loads(l)['title']==t][0]; x=open(W+'/'+r['file']).read(); print('#####',t,len(x))
    for T in wt.tables(x):
        G=wt.grid(T); print('--- table',len(G)); 
        for row in G[:2]+[r for r in G[2:] if re.search(r'20\d\d|19[89]\d',' '.join(c[0] for c in r))][-5:]:
            seen=[];o=[]
            for c in row:
                if any(c is s for s in seen): o.append('^'); continue
                seen.append(c); o.append(wt.plain(c[0])[:60])
            print('   ',' | '.join(o))
