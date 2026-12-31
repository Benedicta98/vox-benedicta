"""Population (and blocks) assigned differently by two line sets, per state. usage: python3 -I compare.py <blocks_dir> <asg_dir> <spine.json> <A:B>..."""
import sys, os, json
import numpy as np
bd, ad, sp = sys.argv[1:4]
for pr in sys.argv[4:]:
    A, B = pr.split(':'); T = W = NB = 0; per = []; none = []
    for s in json.load(open(sp))['st']:
        if s['usps'] in ('AS', 'GU', 'MP', 'VI'): continue
        fa, fb = (os.path.join(ad, x, s['fips'] + '.npz') for x in (A, B))
        if not (os.path.exists(fa) and os.path.exists(fb)): none.append(s['usps']); continue
        a, b = np.load(fa)['cd'], np.load(fb)['cd']; p = np.load(os.path.join(bd, s['fips'] + '.npz'))['pop']; ok = (a >= 0) & (b >= 0); d = ok & (a != b)
        T += int(p[ok].sum()); W += int(p[d].sum()); NB += int(d.sum())
        if p[d].sum(): per.append((round(100 * float(p[d].sum() / p.sum()), 3), s['usps'], int(p[d].sum())))
    print(pr, 'pop', T, 'differs', W, f'{100 * W / T:.4f}%', 'blocks', NB, 'without', ' '.join(none)); print('   ', ' '.join(f'{u}:{q}%' for q, u, w in sorted(per, reverse=True)[:16]))
