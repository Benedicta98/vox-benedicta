# Választási hatalomváltás a szimulációban a választás előtti besorolás szerint.   python3 -I tools/bench/elections-turnover.py <az elections.ts kimenetei…>
import json,sys,collections
G=''
R=[]
for f in sys.argv[1:]: R+=json.load(open(G+f))
N=['lib. dem.','vál. dem.','hibrid','vers. aut.','zárt aut.','totális']; DOC=[44,40,21,15,12,0]
print('választások:',len(R))
for r in range(6):
    E=[e for e in R if e[2]==r]; 
    if not E: continue
    G1=[e for e in E if e[8]]   # volt kormánypárt a választás előtt
    ch=sum(e[3] for e in G1); k=collections.Counter(x for e in E for x in e[7].split(',') if x)
    t=sorted(e[5] for e in G1); s=sorted(e[4] for e in G1)
    print(f'{N[r]:10s} választás {len(E):4d} (kormánypárttal {len(G1)}) | vezetőpárt-váltás {100*ch/max(1,len(G1)):.0f}% (dok. teljes váltás {DOC[r]}%) | torzítás medián {t[len(t)//2] if t else 0} | a kormányoldal támogatottsága a választás előtt (negyedek) {s[len(s)//4] if s else 0} / {s[len(s)//2] if s else 0} / {s[3*len(s)//4] if s else 0} | események {dict(k)}')
    if r in (2,3):
        for lo,hi in ((0,0.3),(0.3,0.4),(0.4,0.5),(0.5,2)):
            X=[e for e in G1 if lo<=e[4]<hi]
            if X: print(f'      támogatottság {lo}–{hi}: n={len(X)}, váltás {100*sum(e[3] for e in X)/len(X):.0f}%')
