"""Control (c): polygon method on the 119th against the exact block equivalency codes. usage: python3 -I control.py <blocks_dir> <asg_dir> <set>..."""
import sys, os, glob, json
import numpy as np
bd, ad = sys.argv[1:3]
for S in sys.argv[3:]:
    T = W = WB = NB = 0; mult = 0; per = []
    for f in sorted(glob.glob(os.path.join(bd, '*.npz'))):
        b = np.load(f); a = np.load(os.path.join(ad, S, os.path.basename(f)))
        t = np.array([(-1 if c in (b'', b'ZZ') else 0 if c == b'98' else int(c)) for c in b['cd119']]); ok = t >= 0
        bad = ok & (t != a['cd']); T += int(b['pop'][ok].sum()); W += int(b['pop'][bad].sum()); WB += int(bad.sum()); NB += int(ok.sum())
        if len(set(t[ok])) > 1: mult += int(b['pop'].sum())
        per.append((int(b['pop'][bad].sum()), os.path.basename(f)[:2], int(bad.sum())))
    print(json.dumps(dict(set=S, blocks=NB, bad_blocks=WB, pop=T, bad_pop=W, share=round(W / T, 7), worst=sorted(per, reverse=True)[:6])))
