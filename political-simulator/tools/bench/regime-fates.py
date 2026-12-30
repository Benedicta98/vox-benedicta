# A rezsimek sorsa a szimulációban (a tools/evolve.ts kimeneteiből), a dokumentált mércével együtt.   python3 -I tools/bench/regime-fates.py <mappa…>
# A versengő autoriter, a hibrid és a zárt rendszerek sorsa a szimulációban (a dokumentált megfelelővel összevetve): kilépő váltások iránya, állapot 10 és 25 év múlva
import json,glob,sys,collections
G=''
def yearly(d):
    Y=d['years']; y0=2027; ch=collections.defaultdict(list)
    for c,y,a,b in d['changes']: ch[c].append((y,a,b))
    out={}
    for c,p in d['paths'].items():
        start=int(str(p).split(':')[0])
        cur=start; seq=[]; evs=sorted(ch.get(c,[]))
        if evs: cur=evs[0][1]
        k=0
        for y in range(y0-1,y0+Y):
            while k<len(evs) and evs[k][0]<=y: cur=evs[k][2]; k+=1
            seq.append(cur)
        out[c]=seq
    return out
DOC={3:{'ex':'55% felfelé',10:'10/20/53/17',25:'20/30/30/19'},2:{'ex':'50% felfelé',10:'26/48/19/7',25:'41/27/18/15'},4:{'ex':'–',10:'8/8/18/67',25:'14/13/21/52'}}
for d in sys.argv[1:]:
    files=sorted(glob.glob(G+d+'/*.json')); print(d, len(files),'futás')
    for cls,name in ((3,'versengő autoriter'),(2,'hibrid'),(4,'zárt autokrácia')):
        up=dn=0; af={10:[0,0,0,0],25:[0,0,0,0]}
        for f in files:
            D=json.load(open(f))
            for c,y,a,b in D['changes']:
                if a==cls: 
                    if b<cls: up+=1
                    else: dn+=1
            for c,seq in yearly(D).items():
                for h in (10,25):
                    for y in range(0,len(seq)-h):
                        if seq[y]==cls: e=seq[y+h]; af[h][0 if e<=1 else 1 if e==2 else 2 if e==3 else 3]+=1
        s=f'  {name}: kilépő váltások felfelé {up}, lefelé {dn} ({100*up/max(1,up+dn):.0f}% felfelé; dok. {DOC[cls]["ex"]})'
        for h in (10,25):
            a=af[h]; n=sum(a)
            if n: s+=f' | {h} év múlva dem/hibrid/vers./zárt: '+'/'.join(f'{100*x/n:.0f}' for x in a)+f' (dok. {DOC[cls][h]})'
        print(s)
