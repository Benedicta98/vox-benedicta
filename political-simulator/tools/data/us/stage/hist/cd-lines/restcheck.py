"""python3 -I restcheck.py <stage/hist/cd-lines> : districts whose population is more than 5 % off when only two districts per face are kept.
a) the rest goes to d1; b) the rest is dropped and f2 = f2 / (1 - rest). Uses the staged faces and districts, for (a) also the exact parts tables."""
import csv, sys, collections
O = sys.argv[1]
for c in (107, 111, 115, 117):
    T = {(r['usps'], int(r['number'])): int(r['pop20']) for r in csv.DictReader(open(f'{O}/cd{c}_districts.csv')) if r['faces']}
    A = collections.Counter(); B = collections.Counter(); X = collections.Counter(); P = collections.defaultdict(dict)
    for r in csv.DictReader(open(f'{O}/cd{c}_parts.csv')): P[r['face']][int(r['number'])] = int(r['pop20'])
    for r in csv.DictReader(open(f'{O}/cd{c}_faces.csv')):
        p = int(r['pop20']); u = r['usps']; d1 = int(r['d1']); f2 = float(r['f2'] or 0); g = f2 / (1 - float(r['rest'])); A[u, d1] += p * (1 - f2); B[u, d1] += p * (1 - g)
        if r['d2']: d2 = int(r['d2']); A[u, d2] += p * f2; B[u, d2] += p * g
        q = P.get(r['face']); v = q.get(int(r['d2']), 0) if q and r['d2'] else 0; X[u, d1] += p - v
        if r['d2']: X[u, int(r['d2'])] += v
    for n, M in (('rest to d1', A), ('rest to d1, exact parts', X), ('renormalised f2', B)):
        L = sorted(((100 * (M[k] / t - 1), k) for k, t in T.items() if abs(M[k] / t - 1) > .05)); print(c, n, len(L), ' '.join(f'{k[0]}-{k[1]}:{v:+.2f}' for v, k in L))
