"""Exact water areas of the parts of the split faces that have neither population nor land (added after verification).
usage: python3 -I water.py <blocks_dir> <asg_dir> <stage cd-lines dir>  -> water_parts.csv : congress, face, st, usps, number, blocks, water_m2
The district of each block is chosen as in build.py; the parts, block counts and the shares d1/d2 of cd<NNN>_{parts,faces}.csv must come out again."""
import sys, os, csv
import numpy as np
bd, ad, out = sys.argv[1:4]; rows = []
FIPS = {'CA': '06', 'CT': '09', 'IL': '17', 'MI': '26', 'NY': '36', 'WI': '55'}; B = {}
def asg(S, f, k='cd'): return np.load(os.path.join(ad, S, f + '.npz'))[k]
def primary(c, f):
    if c == 107: a = asg('br106', f).copy(); m = a < 0; a[m] = asg('pv107', f)[m]; return a
    return asg({111: 'tl111', 115: 'tl115', 117: 'tl116'}[c], f)
for c in (107, 111, 115, 117):
    F = {r['face']: r for r in csv.DictReader(open(f'{out}/cd{c}_faces.csv')) if r['flag'].startswith('zero_pop_water')}; P = {}
    for r in csv.DictReader(open(f'{out}/cd{c}_parts.csv')):
        if r['face'] in F: P.setdefault(r['face'], []).append(r)
    for fc, l in sorted(P.items(), key=lambda x: int(x[0])):
        u = l[0]['usps']; f = FIPS[u]
        if f not in B: z = np.load(f'{bd}/{f}.npz'); B[f] = {k: z[k] for k in ('face', 'pop', 'land', 'water')}
        b = B[f]; m = b['face'] == int(fc); cd = primary(c, f)[m]; w = b['water'][m].astype(np.int64)
        assert b['pop'][m].sum() == 0 and b['land'][m].sum() == 0 and (cd >= 0).all() and w.sum() > 0
        got = {int(d): (int((cd == d).sum()), int(w[cd == d].sum())) for d in np.unique(cd)}
        assert {d: v[0] for d, v in got.items()} == {int(r['number']): int(r['blocks']) for r in l}, (c, fc)
        o = sorted(got, key=lambda d: (-got[d][1], d)); assert o[0] == int(F[fc]['d1'])
        s = got[o[1]][1] / int(w.sum()); assert (round(s, 4) == float(F[fc]['f2']) and o[1] == int(F[fc]['d2'])) if F[fc]['d2'] else round(s, 4) == 0, (c, fc, s)
        rows += [[c, fc, l[0]['st'], u, d, *got[d]] for d in sorted(got)]
with open(f'{out}/water_parts.csv', 'w', newline='') as fh:
    q = csv.writer(fh, lineterminator='\n'); q.writerow('congress,face,st,usps,number,blocks,water_m2'.split(',')); q.writerows(rows)
print(len(rows), 'rows')
