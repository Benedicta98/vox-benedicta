"""python3 -I vacant.py <scripts dir> <wikipedia dir> <start yyyy-mm-dd> : seats vacant on the start day according to the special-election tables of that, the previous and the next calendar year -> json lines"""
import sys,re,json,subprocess; S,W,d0=sys.argv[1:4]; y=int(d0[:4]); M={m:i+1 for i,m in enumerate('January February March April May June July August September October November December'.split())}
for yy in (y,y-1,y+1): # y+1: a seat can stay empty until the next calendar year
    for l in subprocess.run([sys.executable,'-I',S+'/specials.py',S,W,str(yy)],capture_output=True,text=True).stdout.split('\n'):
        c=[x.strip() for x in l.split('|')]
        if len(c)<5: continue
        ds=[f"{int(q or yy):04d}-{M[a]:02d}-{int(b):02d}" for a,b,q in re.findall(r'([A-Z][a-z]+) (\d{1,2})(?:, (\d{4}))?',c[4])]
        if not ds: continue
        v=ds[0]; f=max(ds[1:3]) if len(ds)>1 else ''
        if v<=d0 and (not f or f>d0): print(json.dumps(dict(state=c[0],ch='U' if c[1].startswith('Senate') else 'L',district=c[2],party={'Democratic':'D','DFL':'D','Republican':'R'}.get(c[3],c[3]),vacant_since=v,filled=f,page=yy)))
