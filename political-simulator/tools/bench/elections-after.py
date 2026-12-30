# A besorolás a választás után 3, 5 és 10 évvel a szimulációban, a dokumentált értékekkel.   python3 -I tools/bench/elections-after.py <az elections.ts kimenetei…>
import json,sys
G=''
R=[]
for f in sys.argv[1:]: R+=json.load(open(G+f))
N=['lib. dem.','vál. dem.','hibrid','vers. aut.','zárt aut.','totális']; grp=lambda r: 0 if r<=1 else 1 if r==2 else 2 if r==3 else 3; GN=['dem','hibrid','vers.','zárt']
DOC={(3,1):['29/29/37/5 (+0,100)','33/28/28/10 (+0,111)','29/35/21/15 (+0,141)'],(3,0):['4/4/78/13 (−0,006)','5/8/67/19 (−0,007)','6/14/56/23 (−0,012)'],(2,1):['28/57/15/0 (+0,020)','30/42/23/5 (+0,013)','26/35/29/9 (−0,002)'],(2,0):['19/57/19/5 (−0,003)','21/50/19/9 (−0,006)','27/44/19/10 (+0,013)']}
for fr in (3,2):
    for ch in (1,0):
        line=[]
        for j,h in enumerate((3,5,10)):
            E=[e for e in R if e[2]==fr and e[8] and e[3]==ch and e[15][j]>=0]; c=[0,0,0,0]; dd=sorted(e[16][j] for e in E)
            for e in E: c[grp(e[15][j])]+=1
            n=max(1,len(E)); line.append(f"{h} év múlva (n={len(E)}): "+'/'.join(str(round(100*x/n)) for x in c)+f" ({dd[len(dd)//2]:+.3f})" if dd else '-')
            line[-1]+=f"  [dok. {DOC[(fr,ch)][j]}]"
        print(f"{N[fr]}, {'vezetőpárt-váltás' if ch else 'nincs váltás'} – dem/hibrid/vers./zárt (az index változásának mediánja): "+' | '.join(line))
