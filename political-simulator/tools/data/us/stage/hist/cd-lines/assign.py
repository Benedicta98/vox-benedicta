"""Assigns every 2020 block (internal point) to a district of one line set, by polygons.
usage: python3 -I assign.py <set> <raw_hist_dir> <blocks_dir> <spine.json> <lewis_files.csv> <out_dir> [k/n]
sets: tl119 cb119 pv106 pv107 pv108 pv109 pv110 tl108 tl111 tl112 tl113 tl114 tl115 cb115 tl116 tl2021 tl118 lw107 lw111 lw115 lw117
Output <out_dir>/<set>/<SS>.npz: cd (int16, block order), how (0 polygon, 1 nearest in the county, 2 nearest in the state), nover (points in more than one polygon)"""
import sys, os, csv, json
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from geo import *
S, raw, bd, spine, lwf, out = sys.argv[1:7]; k, n = map(int, (sys.argv[7] if len(sys.argv) > 7 else '0/1').split('/'))
od = os.path.join(out, S); os.makedirs(od, exist_ok=True)
sts = [s for s in json.load(open(spine))['st'] if s['usps'] not in ('AS', 'GU', 'MP', 'VI')]
def num(c):
    c = str(c).strip(' \0')
    if c in ('', 'ZZ', '99'): return None
    v = int(float(c)); return 0 if v == 98 else v
nat = {}
def natl(path, sf, cf):
    if not nat:
        for a, g in read_zip(path): nat.setdefault(a[sf], []).append((num(a[cf]), g))
    return nat
def rows(st):
    f = st['fips']; R = lambda p: os.path.join(raw, p)
    if S == 'tl119': return [(num(a['CD119FP']), g) for a, g in read_zip(R(f'tl2025cd119/tl_2025_{f}_cd119.zip'))]
    if S == 'cb119': return natl(R('../census-geo/genz2025/cb_2025_us_cd119_500k.zip'), 'STATEFP', 'CD119FP').get(f, [])
    if S[:2] == 'pv':
        r = read_zip(R(f'prevgenz/cd{f}_{S[2:]}_shp.zip'))
        cf = [c for c in ('CD', 'CD' + S[2:], 'CD' + S[2:] + 'FP') if c in r[0][0]]; assert cf, r[0][0]
        return [(num(a[cf[0]]), g) for a, g in r]
    if S == 'tl108': return [(num(a['CD108FP']), g) for a, g in read_zip(R(f'tl2010cd108/tl_2010_{f}_cd108.zip'))]
    if S == 'tl118' and f == '27': return natl(R('genz/cb_2023_us_cd118_500k.zip'), 'STATEFP', 'CD118FP').get(f, [])  # tl_2023_27 is refused by the server's filter
    if S == 'tl118': return [(num(a['CD118FP']), g) for a, g in read_zip(R(f'tl2023cd118/tl_2023_{f}_cd118.zip'))]
    if S in ('tl112', 'tl113', 'tl114'): y = {'112': 2012, '113': 2013, '114': 2014}[S[2:]]; return natl(R(f'tiger{y}/tl_{y}_us_cd{S[2:]}.zip'), 'STATEFP', f'CD{S[2:]}FP').get(f, [])
    if S == 'tl111': return [(num(a['CD111FP']), g) for a, g in read_zip(R(f'tl2010cd111/tl_2010_{f}_cd111.zip'))]
    if S == 'tl115': return natl(R('tiger2016/tl_2016_us_cd115.zip'), 'STATEFP', 'CD115FP').get(f, [])
    if S == 'cb115': return natl(R('genz/cb_2016_us_cd115_500k.zip'), 'STATEFP', 'CD115FP').get(f, [])
    if S == 'tl116': return natl(R('tiger2020/tl_2020_us_cd116.zip'), 'STATEFP', 'CD116FP').get(f, [])
    if S == 'tl2021': return natl(R('tiger2021/tl_2021_us_cd116.zip'), 'STATEFP', 'CD116FP').get(f, [])
    if S.startswith('lw'):
        c = int(S[2:]); fn = {(r['usps'], int(r['congress'])): r['file'] for r in csv.DictReader(open(lwf))}.get((st['usps'], c))
        return [(num(a['district']), g) for a, g in read_geojson(R('lewis/' + fn)) if int(a['startcong']) <= c <= int(a['endcong'])] if fn else []
    raise SystemExit(S)
for st in sts[k::n]:
    r = [(d, g) for d, g in rows(st) if d is not None and g]
    if not r: print(S, st['usps'], 'no lines'); continue
    b = np.load(os.path.join(bd, st['fips'] + '.npz')); x, y = b['x'], b['y']; N = len(x)
    D = {}
    for d, g in r: D.setdefault(d, []).extend(g)
    P = Points(x, y); cd = np.full(N, -1, np.int16); hits = np.zeros(N, np.int8); E = {d: edges(g) for d, g in sorted(D.items())}
    for d, e in E.items():
        m = P.inside(e); hits += m; cd[m & (cd < 0)] = d
    how = np.zeros(N, np.int8); miss = np.flatnonzero(cd < 0); cty = b['geoid'].astype('U5')
    if len(miss):
        inc = {}
        for c in np.unique(cty[miss]): v = np.unique(cd[(cty == c) & (cd >= 0)]); inc[c] = list(v)
        for i in miss:
            c = inc[cty[i]]; how[i] = 1 if c else 2; c = c or list(E)
            cd[i] = c[0] if len(c) == 1 else min(c, key=lambda d: (dist_km(x[i], y[i], E[d]), d))
    np.savez(os.path.join(od, st['fips'] + '.npz'), cd=cd, how=how, nover=np.int64((hits > 1).sum()))
    print(S, st['usps'], 'districts', len(E), 'blocks', N, 'miss', len(miss), 'misspop', int(b['pop'][miss].sum()), 'nocounty', int((how == 2).sum()), 'overlap', int((hits > 1).sum()), flush=True)
