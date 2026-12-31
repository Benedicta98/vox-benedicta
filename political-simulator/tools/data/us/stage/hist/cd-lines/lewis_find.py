"""Find and download the Lewis et al. GeoJSON files that cover the given Congresses (file names carry the range: <State>_<from>_to_<to>.geojson).
usage: python3 -I lewis_find.py <spine.json> <out_dir> <index.csv>"""
import sys, json, os, subprocess, urllib.parse, hashlib
sp, out, idx = sys.argv[1:4]; os.makedirs(out, exist_ok=True)
UA='GPS-data-builder/2.0 (open-source political simulation; data tool)'
B='https://raw.githubusercontent.com/JeffreyBLewis/congressional-district-boundaries/master/GeoJson/'
# ranges that do not follow the decade pattern (found by asking for the file names one by one)
EXTRA={('ID',107):'Idaho_093_to_120',('ID',111):'Idaho_093_to_120',('ID',115):'Idaho_093_to_120',('ID',117):'Idaho_093_to_120',('ME',107):'Maine_104_to_108',('RI',107):'Rhode Island_103_to_112',('RI',111):'Rhode Island_103_to_112',('RI',115):'Rhode Island_115_to_120',('RI',117):'Rhode Island_115_to_120'}
ONE={'AK','DE','DC','ND','SD','VT','WY','AS','GU','MP','PR','VI','MT'}
rows=[]
def dl(name):
    f=os.path.join(out,name)
    if os.path.exists(f): return True
    r=subprocess.run(['curl','-sS','--retry','3','-A',UA,'-o',f+'.part','-w','%{http_code}',B+urllib.parse.quote(name)],capture_output=True,text=True)
    if r.stdout=='200': os.rename(f+'.part',f); return True
    if os.path.exists(f+'.part'): os.remove(f+'.part')
    return False
DEC={107:(103,107),111:(108,112),115:(113,117),117:(113,117)}
for s in json.load(open(sp))['st']:
    if s['usps'] in ONE: continue
    got={}
    for c,(a,b) in DEC.items():
        hit=next((n for n,(x,y) in got.items() if x<=c<=y),None)
        if (s['usps'],c) in EXTRA:
            hit=EXTRA[(s['usps'],c)]+'.geojson'; assert dl(hit)
        elif not hit:
            cand=[(x,y) for x in range(a,c+1) for y in range(c,b+1)]
            cand.sort(key=lambda t:(-(t[1]-t[0]),t[0]))
            for x,y in cand:
                n=f"{s['name']}_{x}_to_{y}.geojson"
                if dl(n): got[n]=(x,y); hit=n; break
        rows.append((s['usps'],c,hit or ''))
        print(s['usps'],c,hit,flush=True)
with open(idx,'w') as f:
    f.write('usps,congress,file,url,size,sha256\n')
    for u,c,n in sorted(rows):
        p=os.path.join(out,n) if n else ''
        f.write(f"{u},{c},{n},{B+urllib.parse.quote(n) if n else ''},{os.path.getsize(p) if n else ''},{hashlib.sha256(open(p,'rb').read()).hexdigest() if n else ''}\n")
