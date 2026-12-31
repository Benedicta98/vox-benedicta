"""Independent plausibility test: districts must be (nearly) equal in the census population they were drawn on. Census blocks (internal point, population) of the
2000 SF1 or the 2010 P.L. 94-171 geographic header are assigned to the district polygons; reports max |deviation| from the state mean.
usage: python3 -I equalpop.py <raw_hist_dir> <spine.json>"""
import sys, os, io, json, zipfile, glob
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from geo import *
raw, spine = sys.argv[1:3]
def pts(path, pick, plen):
    z = zipfile.ZipFile(path); nm = [n for n in z.namelist() if 'geo' in n.lower()][0]; X = []
    with z.open(nm) as fh:
        for l in io.TextIOWrapper(fh, encoding='latin-1'):
            if l[8:11] == pick: X.append((float(l[plen[2]:plen[2] + plen[3]]) / plen[4], float(l[plen[1]:plen[1] + (plen[2] - plen[1])]) / plen[4], int(l[plen[0]:plen[0] + 9])))
    return np.array(X)
def run(tag, X, polys):
    D = {}
    for d, g in polys: D.setdefault(d, []).extend(g)
    P = Points(X[:, 0], X[:, 1]); s = {}; seen = np.zeros(len(X), bool)
    for d in sorted(D): m = P.inside(edges(D[d])); s[d] = int(X[m, 2].sum()); seen |= m
    v = np.array(list(s.values())); t = v.mean(); print(tag, 'districts', len(s), 'total', int(X[:, 2].sum()), 'unmatched pop', int(X[~seen, 2].sum()), 'mean', round(t), 'max dev %.3f%%' % (100 * abs(v / t - 1).max()), 'range', v.max() - v.min(), flush=True)
for st in json.load(open(spine))['st']:
    f, u = st['fips'], st['usps'].lower(); p = os.path.join(raw, f'tl2010cd111/tl_2010_{f}_cd111.zip')
    if u == 'pr' or not os.path.exists(p): continue
    r = [(int(a['CD111FP']), g) for a, g in read_zip(p) if a['CD111FP'].isdigit()]
    if len({d for d, _ in r}) > 1: run('111 on 2000 pop ' + u.upper(), pts(os.path.join(raw, f'sf1geo2000/{u}geo_uf1.zip'), '101', (292, 310, 319, 10, 1e6)), r)
B = lambda u: pts(os.path.join(raw, f'pl2010/{u}2010.pl.zip'), '750', (318, 336, 347, 12, 1))
nc = B('nc'); run('117 NC on 2010 pop (Lewis file)', nc, [(int(a['district']), g) for a, g in read_geojson(os.path.join(raw, 'lewis/North Carolina_117_to_117.geojson'))])
n = read_zip(os.path.join(raw, 'tiger2016/tl_2016_us_cd115.zip'))
for u, f, X in (('NC', '37', nc), ('FL', '12', B('fl')), ('VA', '51', B('va'))): run(f'115 {u} on 2010 pop', X, [(int(a['CD115FP']), g) for a, g in n if a['STATEFP'] == f and a['CD115FP'].isdigit()])
