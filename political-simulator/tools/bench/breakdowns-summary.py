# A hirtelen összeomlások gyakorisága a dokumentált kereszttáblához mérve.   python3 -I tools/bench/breakdowns-summary.py <a breakdowns.ts kimenetei…>
import json,sys,collections
rows=[]
for f in sys.argv[1:]: rows+=json.load(open(f))
nr=len(sys.argv)-1
base=lambda r: r[0] in (1,2) and not r[5]
def rate(sel,name):
    n=sum(1 for r in rows if sel(r)); k=sum(1 for r in rows if sel(r) and r[4]>=2); print(f'  {name:46s} {k:3d}/{n:5d} = {100*k/max(1,n):.2f}%')
print('futások:',nr,'országév:',len(rows))
rate(lambda r: r[0]==0 and not r[5],'lib. dem. (mérce 0,06%)'); rate(lambda r: r[0]==1 and not r[5],'vál. dem. (mérce 0,90%)'); rate(lambda r: r[0]==2 and not r[5],'hibrid (mérce 1,49%)'); rate(base,'vál. dem. + hibrid (mérce 1,16%)')
INC=((0,1500),(1500,6000),(6000,12000),(12000,1e9)); CH=((0,0.6),(0.6,0.73),(0.73,2)); DOC=[[4.00,5.66,0.0],[1.75,0.0,0.36],[2.22,1.50,0.0],[0,0,0]]; DOCN=[[125,106,125],[286,152,280],[135,133,118],[82,177,172]]
exp=0
print(' jövedelem (névleges dollár) × a végrehajtó hatalom korlátai (alsó / középső / felső harmad): szimuláció (dokumentált)')
for i,(a,b) in enumerate(INC):
    out=[]
    for j,(c,d) in enumerate(CH):
        l=[r for r in rows if base(r) and a<=r[1]<b and c<=r[2]<d]; k=sum(1 for r in l if r[4]>=2); exp+=len(l)*DOC[i][j]/100; out.append(f'{k:2d}/{len(l):4d}={100*k/max(1,len(l)):.2f}% ({DOC[i][j]:.2f}%, n={DOCN[i][j]})')
    print(f'   {a}–{b:<8.0f}', '  '.join(out))
ev=[r for r in rows if base(r) and r[4]>=2]
print(f' a dokumentált arányok a szimuláció összetételére vetítve: {exp/nr:.1f} esemény futásonként; a szimulációban {len(ev)/nr:.1f}')
c=collections.Counter(r[6] for r in ev); print(' országok:',len(c),'| legtöbb:',', '.join(f'{k} {v}' for k,v in c.most_common(14)),'| futásonként:',[sum(1 for r in json.load(open(f)) if base(r) and r[4]>=2) for f in sys.argv[1:]])
