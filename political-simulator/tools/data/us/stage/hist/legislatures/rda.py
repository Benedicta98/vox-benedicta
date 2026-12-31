"""Minimal reader of R .rda/.rds (XDR v2/v3): returns nested python values. usage as module."""
import struct, gzip, bz2, lzma, math
def openb(p):
    b=open(p,'rb').read()
    if b[:2]==b'\x1f\x8b': return gzip.decompress(b)
    if b[:3]==b'BZh': return bz2.decompress(b)
    if b[:6]==b'\xfd7zXZ\0': return lzma.decompress(b)
    return b
class R:
    def __init__(s,b): s.b=b; s.p=0; s.refs=[]
    def i(s): v=struct.unpack_from('>i',s.b,s.p)[0]; s.p+=4; return v
    def raw(s,n): v=s.b[s.p:s.p+n]; s.p+=n; return v
    def n(s):
        v=s.i()
        if v==-1: v=(s.i()<<32)+(s.i()&0xffffffff)
        return v
    def item(s):
        f=s.i(); t=f&255; at=f&0x200; tg=f&0x400; at0=at
        if t==254: return None
        if t in (253,242,241,251,252,250,247): return ('env',t)
        if t==255: 
            k=f>>8; k=k or s.i(); return s.refs[k-1]
        if t==1: v=s.item(); s.refs.append(v); return v
        if t in (2,5,6,3):
            a=s.item() if at else None; tag=s.item() if tg else None; car=s.item(); cdr=s.item()
            return [(tag,car)]+(cdr if isinstance(cdr,list) else [])
        if t==4:
            s.i(); s.refs.append(('env',)); [s.item() for _ in range(4)]; return ('env',)
        if t==9:
            n=s.i(); return None if n==-1 else s.raw(n).decode('utf-8','replace')
        if t in (10,13):
            n=s.n(); v=list(struct.unpack_from(f'>{n}i',s.b,s.p)); s.p+=4*n; v=[None if x==-2**31 else x for x in v]
        elif t==14:
            n=s.n(); v=list(struct.unpack_from(f'>{n}d',s.b,s.p)); s.p+=8*n; v=[None if math.isnan(x) else x for x in v]
        elif t in (16,19,20): v=[s.item() for _ in range(s.n())]
        elif t==24: v=s.raw(s.n())
        elif t==238:
            info=s.item(); st=s.item(); a=s.item(); nm=info[0][1]
            if nm=='compact_intseq': v=[int(st[2-2]*0+st[1]+k*st[2]) for k in range(int(st[0]))] if isinstance(st,list) else st
            elif nm.startswith('wrap_'): v=st[0] if not isinstance(st[0],tuple) else st[0][1]
            elif nm=='deferred_string': v=[str(x) for x in st[0][1]]
            else: raise Exception('altrep '+nm)
            return V(v,a)
        else: raise Exception(f'type {t} at {s.p}')
        return V(v,s.item()) if at0 else v
class V(list):
    def __init__(s,v,a): super().__init__(v); s.a={k:x for k,x in (a or [])}
def load(p):
    b=openb(p)
    if b[:5] in (b'RDX2\n',b'RDX3\n'): b=b[5:]
    assert b[:2]==b'X\n'; r=R(b[2:]); ver=r.i(); r.i(); r.i()
    if ver==3: r.raw(r.i())
    return r.item()
def frame(v):
    n=v.a['names']; out={}
    for k,c in zip(n,v):
        lv=getattr(c,'a',{}).get('levels'); out[k]=[None if x is None else lv[x-1] for x in c] if lv else list(c)
    return out
