"""Per-state table of 2020 tabulation blocks with their face index (row of faces_blocks.csv), internal point, population and areas.
Repeats the key construction of the pack's faces.py and stops if the block sums do not reproduce every face row exactly.
usage: python3 -I blocks.py <pl_dir> <bef_split_dir> <grfc_ct.txt> <faces_blocks.csv> <out_dir> [k/n]"""
import sys, os, zipfile, io, csv
import numpy as np
pl_dir, bef_dir, grf_ct, faces, out = sys.argv[1:6]
k, n = map(int, (sys.argv[6] if len(sys.argv) > 6 else '0/1').split('/'))
os.makedirs(out, exist_ok=True)
KINDS = ['cd120', 'sldu26', 'sldl26', 'cd119']
F = list(csv.reader(open(faces)))[1:]
fidx = {tuple(r[:5]): i for i, r in enumerate(F)}
want = np.array([[int(x) for x in r[5:8]] for r in F], dtype=np.int64)
fst = np.array([r[0][:2] for r in F])
zs = [z for z in sorted(os.listdir(pl_dir)) if z.endswith('2020.pl.zip')]
ct = {}
for zn in zs[k::n]:
    z = zipfile.ZipFile(os.path.join(pl_dir, zn)); geo = [m for m in z.namelist() if 'geo2020' in m][0]
    G = []; V = []
    with z.open(geo) as fh:
        for line in io.TextIOWrapper(fh, encoding='latin-1'):
            p = line.split('|')
            if p[2] != '750': continue
            G.append(p[9]); V.append((float(p[93]), float(p[92]), int(p[90]), int(p[84]), int(p[85])))
    st = G[0][:2]
    if st == '09' and not ct:
        with open(grf_ct, encoding='utf-8-sig') as f:
            h = next(f).rstrip('\r\n').split('|'); ix = {a: i for i, a in enumerate(h)}
            for line in f:
                p = line.rstrip('\r\n').split('|')
                ct[p[ix['TABBLKST']] + p[ix['TABBLKCOU']] + p[ix['TABTRACTCE']] + p[ix['TABBLK']]] = p[ix['CURSTATE']] + p[ix['CURCOUNTY']]
    bef = []
    for kd in KINDS:
        d = {}; fn = os.path.join(bef_dir, f'{kd}_{st}.txt')
        if os.path.exists(fn):
            for line in open(fn):
                g, c = line.rstrip('\n').split(','); d[g] = c
        bef.append(d)
    face = np.array([fidx[(ct[g] if st == '09' else g[:5],) + tuple(d.get(g, '') for d in bef)] for g in G], dtype=np.int32)
    cd119 = np.array([bef[3].get(g, '') for g in G])
    V = np.array(V); o = np.argsort(np.array(G)); G = np.array(G)[o]; V = V[o]; face = face[o]; cd119 = cd119[o]
    got = np.stack([np.bincount(face, V[:, 2], len(F)), np.bincount(face, minlength=len(F)), np.bincount(face, V[:, 3], len(F))], 1).astype(np.int64)
    m = fst == st
    assert (got[m] == want[m]).all() and not got[~m].any(), st
    np.savez(os.path.join(out, st + '.npz'), geoid=G.astype('S15'), x=V[:, 0], y=V[:, 1], pop=V[:, 2].astype(np.int32), land=V[:, 3].astype(np.int64), water=V[:, 4].astype(np.int64), face=face, cd119=cd119.astype('S2'))
    print(st, len(G), 'faces', int(m.sum()), 'pop', int(V[:, 2].sum()), 'reproduced exactly', flush=True)
