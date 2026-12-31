"""111th-Congress code of every 2010 block in the P.L. 94-171 (2010) geographic header (field CD, 0-based 153:155) against the TIGER 2010 cd111 polygons at the block's own internal point.
usage: python3 -I cd111_header.py <raw_hist_dir> <usps:fips>..."""
import sys, os, io, zipfile
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from geo import *
raw = sys.argv[1]
for a in sys.argv[2:]:
    u, f = a.split(':'); z = zipfile.ZipFile(os.path.join(raw, f'pl2010/{u}2010.pl.zip')); X = []; C = []
    with z.open([n for n in z.namelist() if 'geo' in n][0]) as fh:
        for l in io.TextIOWrapper(fh, encoding='latin-1'):
            if l[8:11] == '750': X.append((float(l[347:359]), float(l[336:347]), int(l[318:327]))); C.append(l[153:155])
    X = np.array(X); c = np.array([int(v) if v.strip().isdigit() else -1 for v in C]); D = {}
    for q, g in read_zip(os.path.join(raw, f'tl2010cd111/tl_2010_{f}_cd111.zip')):
        if q['CD111FP'].isdigit(): D.setdefault(int(q['CD111FP']), []).extend(g)
    P = Points(X[:, 0], X[:, 1]); cd = np.full(len(X), -1)
    for d in sorted(D): cd[P.inside(edges(D[d]))] = d
    print(u.upper(), 'blocks', len(X), 'pop', int(X[:, 2].sum()), 'codes', len(set(c)), 'differs blocks', int((cd != c).sum()), 'pop', int(X[cd != c, 2].sum()), flush=True)
